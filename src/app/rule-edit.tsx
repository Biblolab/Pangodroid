import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner } from '../components/ui';
import { useDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import { normalizeRules } from '../utils/pangolin';
import type { RuleAction, RuleMatch } from '../types';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

const ACTIONS: RuleAction[] = ['ACCEPT', 'PASS', 'DROP'];
const MATCHES: RuleMatch[] = ['PATH', 'COUNTRY', 'COUNTRY_IS_NOT', 'IP', 'CIDR', 'ASN', 'REGION', 'METHOD'];

export default function RuleEditScreen() {
  const { client, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const dialog = useDialog();
  const params = useLocalSearchParams<{
    resourceId?: string;
    ruleId?: string;
    action?: string;
    match?: string;
    value?: string;
    priority?: string;
  }>();
  const q = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const resourceId = Number(q(params.resourceId));
  const ruleId = params.ruleId ? Number(q(params.ruleId)) : null;
  const editing = !!ruleId;
  const pAction = q(params.action);
  const pMatch = q(params.match);
  const pValue = q(params.value);
  const pPriority = q(params.priority);

  const [action, setAction] = useState<RuleAction>(
    pAction === 'PASS' || pAction === 'DROP' || pAction === 'ACCEPT' ? pAction : 'ACCEPT',
  );
  const [match, setMatch] = useState<RuleMatch>(
    MATCHES.includes(pMatch as RuleMatch) ? (pMatch as RuleMatch) : 'PATH',
  );
  const [value, setValue] = useState(pValue ?? '');
  const [priority, setPriority] = useState(pPriority ?? '1');
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !resourceId) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const rules = normalizeRules(await client.listRules(resourceId));
        if (editing && ruleId) {
          const rule = rules.find((r) => r.ruleId === ruleId);
          if (rule) {
            setAction(rule.action);
            setMatch(rule.match);
            setValue(rule.value);
            setPriority(String(rule.priority));
            setEnabled(rule.enabled);
          }
        } else if (!pPriority) {
          const max = rules.reduce((m, r) => Math.max(m, r.priority), 0);
          setPriority(String(max + 1));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [client, editing, pPriority, resourceId, ruleId]);

  const actionLabel = (a: RuleAction): string => t(a === 'PASS' ? 'rule_action_pass' : a === 'DROP' ? 'rule_action_drop' : 'rule_action_accept');

  const valueHint = useMemo(() => {
    switch (match) {
      case 'PATH':
        return t('rule_value_pathHint');
      case 'COUNTRY':
      case 'COUNTRY_IS_NOT':
        return t('rule_value_countryHint');
      case 'IP':
        return t('rule_value_ipHint');
      case 'CIDR':
        return t('rule_value_cidrHint');
      case 'ASN':
        return t('rule_value_asnHint');
      case 'REGION':
        return t('rule_value_regionHint');
      case 'METHOD':
        return t('rule_value_methodHint');
      default:
        return '';
    }
  }, [match, t]);

  async function onSave() {
    if (!client || !resourceId) return;
    const priorityNum = Number(priority);
    if (!value.trim() || !Number.isInteger(priorityNum)) {
      setError(t('rule_required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = {
        action,
        match,
        value: value.trim(),
        priority: priorityNum,
        enabled,
      };
      if (editing && ruleId) {
        await client.updateRule(resourceId, ruleId, body);
      } else {
        await client.createRule(resourceId, body);
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('rule_saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  function onDelete() {
    if (!client || !resourceId || !ruleId) return;
    dialog.confirm({
      title: t('rule_deleteTitle'),
      message: t('rule_deleteMessage'),
      confirmLabel: t('rule_delete'),
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        client
          .deleteRule(resourceId, ruleId)
          .then(() => router.back())
          .catch((e) => {
            setBusy(false);
            dialog.alert({
              title: t('actionFailed'),
              message: e instanceof Error ? e.message : String(e),
              tone: 'error',
            });
          });
      },
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Stack.Screen options={{ title: editing ? t('rule_edit_title') : t('rule_edit_newTitle') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        {loading ? <Text style={styles.muted}>{t('list_loading')}</Text> : null}

        <View style={styles.field}>
          <Text style={styles.label}>{t('rule_action')}</Text>
          <View style={styles.chips}>
            {ACTIONS.map((a) => (
              <Button
                key={a}
                label={actionLabel(a)}
                small
                variant={action === a ? 'primary' : 'secondary'}
                onPress={() => setAction(a)}
                testID={`rule-action-${a}`}
              />
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('rule_match')}</Text>
          <View style={styles.chips}>
            {MATCHES.map((m) => (
              <Button
                key={m}
                label={m}
                small
                variant={match === m ? 'primary' : 'secondary'}
                onPress={() => setMatch(m)}
                testID={`rule-match-${m}`}
              />
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('rule_value')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="file" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={value}
              onChangeText={setValue}
              placeholder={valueHint}
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="rule-value"
            />
          </View>
          <Text style={styles.hint}>{valueHint}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('rule_priority')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="list" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={priority}
              onChangeText={setPriority}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={colors.textDim}
              testID="rule-priority"
            />
          </View>
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleLabelWrap}>
            <Icon name="check" size={17} color={colors.accent} />
            <Text style={styles.toggleLabel}>{t('rule_enabled')}</Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>

        {error ? <ErrorBanner message={error} /> : null}

        <Button
          label={busy ? t('connect_connecting') : t('rule_save')}
          icon="check"
          loading={busy}
          disabled={busy || loading}
          onPress={() => void onSave()}
          style={{ marginTop: 16 }}
          testID="rule-save"
        />
        {editing ? (
          <Button
            label={t('rule_delete')}
            icon="trash"
            variant="danger"
            disabled={busy}
            onPress={onDelete}
            style={{ marginTop: 10 }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, paddingBottom: 80 },
    muted: { color: colors.textDim },
    field: { marginTop: 14 },
    label: { color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 4 },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: 12,
    },
    inputIcon: { marginRight: 8 },
    input: { flex: 1, color: colors.text, paddingVertical: 11, fontSize: 14, fontFamily: 'monospace' },
    hint: { color: colors.textDim, fontSize: 12, lineHeight: 17, marginTop: 5 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 18,
      paddingVertical: 8,
    },
    toggleLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    toggleLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  });
