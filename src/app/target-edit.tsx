import React, { useCallback, useEffect, useState } from 'react';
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
import { normalizeSites, normalizeTargets } from '../utils/pangolin';
import type { PangolinSite } from '../types';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

export default function TargetEditScreen() {
  const { client, settings, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const dialog = useDialog();
  const params = useLocalSearchParams<{ resourceId?: string; targetId?: string }>();
  const resourceId = Number(Array.isArray(params.resourceId) ? params.resourceId[0] : params.resourceId);
  const targetId = params.targetId
    ? Number(Array.isArray(params.targetId) ? params.targetId[0] : params.targetId)
    : null;
  const editing = !!targetId;

  const [sites, setSites] = useState<PangolinSite[]>([]);
  const [siteId, setSiteId] = useState<number | null>(null);
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('3000');
  const [enabled, setEnabled] = useState(true);
  const [mode, setMode] = useState('http');
  const [method, setMethod] = useState('http');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client || !settings) return;
    setLoading(true);
    setError(null);
    try {
      const rawSites = await client.listSites(settings.orgId);
      const ss = normalizeSites(rawSites);
      setSites(ss);
      let selectedSite = settings.siteId ?? ss[0]?.siteId ?? null;
      if (editing && targetId) {
        const targets = normalizeTargets(await client.listTargets(resourceId));
        const target = targets.find((x) => x.targetId === targetId);
        if (target) {
          setIp(target.ip);
          setPort(String(target.port));
          setEnabled(target.enabled);
          setMode(target.mode || 'http');
          setMethod(target.method || 'http');
          selectedSite = target.siteId || selectedSite;
        }
      }
      setSiteId(selectedSite);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [client, editing, resourceId, settings, targetId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function onSave() {
    if (!client) return;
    const portNum = Number(port);
    if (!ip.trim() || !siteId) {
      setError(t('target_required'));
      return;
    }
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setError(t('target_invalidPort'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = {
        siteId,
        ip: ip.trim(),
        port: portNum,
        enabled,
        mode,
        method,
      };
      if (editing && targetId) {
        await client.updateTarget(targetId, body);
      } else {
        await client.createTarget(resourceId, body);
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('target_saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  function onDelete() {
    if (!client || !targetId) return;
    dialog.confirm({
      title: t('target_deleteTitle', { name: `${ip}:${port}` }),
      message: t('target_deleteMessage'),
      confirmLabel: t('target_delete'),
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        client
          .deleteTarget(targetId)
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
      <Stack.Screen options={{ title: editing ? t('target_edit_title') : t('target_edit_newTitle') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        {loading ? <Text style={styles.muted}>{t('list_loading')}</Text> : null}

        <View style={styles.field}>
          <Text style={styles.label}>{t('target_site')}</Text>
          <View style={styles.chips}>
            {sites.map((s) => (
              <Button
                key={s.siteId}
                label={`${s.name}${s.type ? ` · ${s.type}` : ''}`}
                small
                variant={s.siteId === siteId ? 'primary' : 'secondary'}
                onPress={() => setSiteId(s.siteId)}
              />
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('target_host')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="server" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={ip}
              onChangeText={setIp}
              placeholder="dockhand"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="target-ip"
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('target_port')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="network" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={port}
              onChangeText={setPort}
              placeholder="3000"
              placeholderTextColor={colors.textDim}
              keyboardType="number-pad"
              testID="target-port"
            />
          </View>
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleLabelWrap}>
            <Icon name="check" size={17} color={colors.accent} />
            <Text style={styles.toggleLabel}>{t('target_enabled')}</Text>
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
          label={busy ? t('connect_connecting') : t('target_save')}
          icon="check"
          loading={busy}
          disabled={busy || loading}
          onPress={() => void onSave()}
          style={{ marginTop: 16 }}
          testID="target-save"
        />
        {editing ? (
          <Button
            label={t('target_delete')}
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
    input: { flex: 1, color: colors.text, paddingVertical: 11, fontSize: 14 },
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
