import React, { useCallback, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner, IconButton } from '../../components/ui';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import { normalizeResources, normalizeRules, normalizeTargets } from '../../utils/pangolin';
import type { PangolinResource, PangolinRule, PangolinTarget } from '../../types';
import { alpha, radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

export default function ResourceDetailScreen() {
  const { client, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const dialog = useDialog();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const resourceId = Number(Array.isArray(params.id) ? params.id[0] : params.id);

  const [resource, setResource] = useState<PangolinResource | null>(null);
  const [targets, setTargets] = useState<PangolinTarget[]>([]);
  const [rules, setRules] = useState<PangolinRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (soft = false) => {
      if (!client || !resourceId) return;
      if (soft) setRefreshing(true);
      else setLoading(true);
      try {
        const [rawResource, rawTargets, rawRules] = await Promise.all([
          client.getResource(resourceId),
          client.listTargets(resourceId),
          client.listRules(resourceId),
        ]);
        const normalized = normalizeResources([rawResource])[0] ?? null;
        setResource(normalized);
        setTargets(normalizeTargets(rawTargets));
        setRules(normalizeRules(rawRules));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, resourceId],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function toggleResource(next: boolean) {
    if (!client) return;
    setResource((prev) => (prev ? { ...prev, enabled: next } : prev));
    try {
      await client.updateResource(resourceId, { enabled: next });
    } catch (e) {
      setResource((prev) => (prev ? { ...prev, enabled: !next } : prev));
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : t('resource_disableFailed'),
        tone: 'error',
      });
    }
  }

  async function togglePolicy(field: 'sso' | 'blockAccess', next: boolean) {
    if (!client) return;
    setResource((prev) => (prev ? { ...prev, [field]: next } : prev));
    try {
      await client.updateResource(resourceId, { [field]: next });
    } catch (e) {
      setResource((prev) => (prev ? { ...prev, [field]: !next } : prev));
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : t('resource_accessFailed'),
        tone: 'error',
      });
    }
  }

  async function toggleTarget(target: PangolinTarget, next: boolean) {
    if (!client) return;
    setTargets((prev) => prev.map((x) => (x.targetId === target.targetId ? { ...x, enabled: next } : x)));
    try {
      await client.updateTarget(target.targetId, {
        siteId: target.siteId,
        ip: target.ip,
        port: target.port,
        enabled: next,
        mode: target.mode,
        method: target.method || 'http',
      });
    } catch (e) {
      setTargets((prev) => prev.map((x) => (x.targetId === target.targetId ? { ...x, enabled: !next } : x)));
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    }
  }

  async function toggleRule(rule: PangolinRule, next: boolean) {
    if (!client) return;
    setRules((prev) => prev.map((x) => (x.ruleId === rule.ruleId ? { ...x, enabled: next } : x)));
    try {
      await client.updateRule(resourceId, rule.ruleId, {
        action: rule.action,
        match: rule.match,
        value: rule.value,
        priority: rule.priority,
        enabled: next,
      });
    } catch (e) {
      setRules((prev) => prev.map((x) => (x.ruleId === rule.ruleId ? { ...x, enabled: !next } : x)));
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    }
  }

  function deleteTarget(target: PangolinTarget) {
    if (!client) return;
    dialog.confirm({
      title: t('target_deleteTitle', { name: `${target.ip}:${target.port}` }),
      message: t('target_deleteMessage'),
      confirmLabel: t('target_delete'),
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        client
          .deleteTarget(target.targetId)
          .then(() => load(true))
          .catch((e) => {
            dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
          })
          .finally(() => setBusy(false));
      },
    });
  }

  function deleteRule(rule: PangolinRule) {
    if (!client) return;
    dialog.confirm({
      title: t('rule_deleteTitle'),
      message: t('rule_deleteMessage'),
      confirmLabel: t('rule_delete'),
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        client
          .deleteRule(resourceId, rule.ruleId)
          .then(() => load(true))
          .catch((e) => {
            dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
          })
          .finally(() => setBusy(false));
      },
    });
  }

  async function moveRule(index: number, dir: -1 | 1) {
    if (!client) return;
    const target = index + dir;
    if (target < 0 || target >= rules.length) return;
    const previous = rules;
    const next = [...rules];
    [next[index], next[target]] = [next[target], next[index]];
    const renumbered = next.map((r, i) => ({ ...r, priority: i + 1 }));
    setRules(renumbered);
    setBusy(true);
    try {
      for (const rule of renumbered) {
        const original = previous.find((r) => r.ruleId === rule.ruleId);
        if (!original || original.priority !== rule.priority) {
          await client.updateRule(resourceId, rule.ruleId, {
            action: rule.action,
            match: rule.match,
            value: rule.value,
            priority: rule.priority,
            enabled: rule.enabled,
          });
        }
      }
      await load(true);
    } catch (e) {
      setRules(previous);
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  }

  function deleteResource() {
    if (!client || !resource) return;
    dialog.confirm({
      title: t('resource_deleteTitle', { name: resource.name }),
      message: t('resource_deleteMessage'),
      confirmLabel: t('resource_delete'),
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        client
          .deleteResource(resourceId)
          .then(() => router.back())
          .catch((e) => {
            setBusy(false);
            dialog.alert({
              title: t('actionFailed'),
              message: e instanceof Error ? e.message : t('resource_deleteFailed'),
              tone: 'error',
            });
          });
      },
    });
  }

  const actionLabel = (a: PangolinRule['action']): string =>
    t(a === 'PASS' ? 'rule_action_pass' : a === 'DROP' ? 'rule_action_drop' : 'rule_action_accept');

  if (loading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: t('resource_detail_title') }} />
        <Text style={styles.muted}>{t('list_loading')}</Text>
      </View>
    );
  }

  if (!resource) {
    return (
      <View style={styles.flex}>
        <Stack.Screen options={{ title: t('resource_detail_title') }} />
        <ErrorBanner message={error || t('resource_deleteFailed')} onRetry={() => void load()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.accent} />
      }
    >
      <Stack.Screen options={{ title: resource.name }} />
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Icon name="server" size={18} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{resource.name}</Text>
            {resource.fullDomain ? (
              <Text style={styles.domain} selectable>
                {resource.fullDomain}
              </Text>
            ) : null}
          </View>
          <Switch
            value={resource.enabled}
            onValueChange={(v) => void toggleResource(v)}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>
        <View style={styles.metaRow}>
          {resource.mode ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{resource.mode}</Text>
            </View>
          ) : null}
          {resource.health ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{resource.health}</Text>
            </View>
          ) : null}
          {resource.ssl ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>ssl</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.actionRow}>
          <Button
            label={t('resource_edit')}
            icon="pencil"
            small
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/resource-edit', params: { id: String(resourceId) } })
            }
            testID="resource-edit"
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('resource_access')}</Text>
        <View style={styles.accessRow}>
          <View style={styles.accessText}>
            <Text style={styles.rowTitle}>{t('resource_sso')}</Text>
            <Text style={styles.rowMeta}>{t('resource_ssoHint')}</Text>
          </View>
          <Switch
            value={resource.sso === true}
            onValueChange={(v) => void togglePolicy('sso', v)}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
            testID="resource-sso"
          />
        </View>
        <View style={styles.accessRow}>
          <View style={styles.accessText}>
            <Text style={styles.rowTitle}>{t('resource_blockAccess')}</Text>
            <Text style={styles.rowMeta}>{t('resource_blockAccessHint')}</Text>
          </View>
          <Switch
            value={resource.blockAccess === true}
            onValueChange={(v) => void togglePolicy('blockAccess', v)}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
            testID="resource-block"
          />
        </View>
        <Text style={[styles.rowMeta, { marginTop: 2 }]}>{t('resource_accessNote')}</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('resource_targets')}</Text>
        <Button
          label={t('resource_addTarget')}
          icon="plus"
          small
          variant="secondary"
          onPress={() =>
            router.push({ pathname: '/target-edit', params: { resourceId: String(resourceId) } })
          }
          testID="add-target"
        />
      </View>
      {targets.length === 0 ? (
        <Text style={styles.muted}>{t('resource_noTargets')}</Text>
      ) : (
        targets.map((target) => (
          <View key={target.targetId} style={styles.card}>
            <View style={styles.headerRow}>
              <Icon name="lan" size={15} color={target.enabled ? colors.accent : colors.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} selectable>
                  {target.ip}:{target.port}
                </Text>
                <Text style={styles.rowMeta}>
                  {target.siteName || `site ${target.siteId}`}
                  {target.mode ? ` · ${target.mode}` : ''}
                  {target.hcHealth ? ` · ${target.hcHealth}` : ''}
                </Text>
              </View>
              <Switch
                value={target.enabled}
                onValueChange={(v) => void toggleTarget(target, v)}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor="#fff"
              />
            </View>
            <View style={styles.actionRow}>
              <Button
                label={t('stack_edit')}
                icon="pencil"
                small
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/target-edit',
                    params: { resourceId: String(resourceId), targetId: String(target.targetId) },
                  })
                }
              />
              <Button
                label={t('target_delete')}
                icon="trash"
                small
                variant="danger"
                disabled={busy}
                onPress={() => deleteTarget(target)}
              />
            </View>
          </View>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('resource_rules')}</Text>
        <Button
          label={t('resource_addRule')}
          icon="plus"
          small
          variant="secondary"
          onPress={() =>
            router.push({ pathname: '/rule-edit', params: { resourceId: String(resourceId) } })
          }
          testID="add-rule"
        />
      </View>
      {rules.length === 0 ? (
        <Text style={styles.muted}>{t('resource_noRules')}</Text>
      ) : (
        rules.map((rule, index) => (
          <View key={rule.ruleId} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={styles.priorityBadge}>
                <Text style={styles.priorityText}>{rule.priority}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {actionLabel(rule.action)}
                </Text>
                <Text style={styles.rowMeta} selectable>
                  {rule.match}: {rule.value}
                </Text>
              </View>
              <Switch
                value={rule.enabled}
                onValueChange={(v) => void toggleRule(rule, v)}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor="#fff"
              />
            </View>
            <View style={styles.actionRow}>
              <IconButton
                icon="chevronUp"
                accessibilityLabel={t('rule_moveUp')}
                disabled={index === 0 || busy}
                onPress={() => void moveRule(index, -1)}
                variant="ghost"
              />
              <IconButton
                icon="chevronDown"
                accessibilityLabel={t('rule_moveDown')}
                disabled={index === rules.length - 1 || busy}
                onPress={() => void moveRule(index, 1)}
                variant="ghost"
              />
              <Button
                label={t('stack_edit')}
                icon="pencil"
                small
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/rule-edit',
                    params: { resourceId: String(resourceId), ruleId: String(rule.ruleId) },
                  })
                }
              />
              <Button
                label={t('rule_delete')}
                icon="trash"
                small
                variant="danger"
                disabled={busy}
                onPress={() => deleteRule(rule)}
              />
            </View>
          </View>
        ))
      )}

      <Button
        label={t('resource_delete')}
        icon="trash"
        variant="danger"
        disabled={busy}
        onPress={deleteResource}
        style={{ marginTop: 24 }}
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 16, paddingBottom: 48, gap: 8 },
    muted: { color: colors.textDim, fontSize: 13, paddingVertical: 6 },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: 12,
      gap: 8,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { color: colors.text, fontSize: 16, fontWeight: '800' },
    domain: { color: colors.accent, fontSize: 12, fontFamily: 'monospace', marginTop: 2 },
    rowTitle: { color: colors.text, fontSize: 13, fontWeight: '600', fontFamily: 'monospace' },
    rowMeta: { color: colors.textDim, fontSize: 11, marginTop: 2 },
    metaRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    badge: {
      borderWidth: 1,
      borderColor: alpha(colors.accent, 0.5),
      backgroundColor: alpha(colors.accent, 0.1),
      borderRadius: radius.sm,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    badgeText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
    priorityBadge: {
      width: 26,
      height: 26,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    priorityText: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
    },
    sectionTitle: {
      color: colors.textDim,
      fontSize: 12,
      fontWeight: '800',
      textTransform: 'uppercase',
    },
    actionRow: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
    accessRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6 },
    accessText: { flex: 1 },
  });
