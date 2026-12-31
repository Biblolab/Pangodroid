import React, { useCallback, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Button, EmptyState, ErrorBanner } from '../../components/ui';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import { canSuggestRule, formatDateTime, normalizeLogEntry, reasonLabel, suggestRulePattern } from '../../utils/pangolin';
import type { RequestLogEntry } from '../../types';
import { alpha, radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

type ActionFilter = 'all' | 'allowed' | 'blocked';
const PAGE = 100;

export default function RequestsScreen() {
  const { client, settings, status, t, lang } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();

  const [logs, setLogs] = useState<RequestLogEntry[]>([]);
  const [resources, setResources] = useState<{ id: number; name: string }[]>([]);
  const [resourceFilter, setResourceFilter] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (opts: { offset?: number; append?: boolean; resource?: string; action?: ActionFilter } = {}) => {
      if (!client || !settings) return;
      const resource = opts.resource ?? resourceFilter;
      const action = opts.action ?? actionFilter;
      const offset = opts.offset ?? 0;
      const append = opts.append === true;
      if (append) setLoadingMore(true);
      else if (offset === 0 && !opts.append) setLoading(true);
      try {
        const end = new Date();
        const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
        const res = await client.getRequestLogs(settings.orgId, {
          timeStart: start.toISOString(),
          timeEnd: end.toISOString(),
          limit: PAGE,
          offset,
          ...(resource ? { resourceId: resource } : {}),
          ...(action === 'allowed' ? { action: 'true' } : action === 'blocked' ? { action: 'false' } : {}),
        });
        const entries = res.log.map(normalizeLogEntry);
        setLogs((prev) => (append ? [...prev, ...entries] : entries));
        setTotal(Number(res.pagination.total ?? entries.length));
        if (Array.isArray(res.filterAttributes.resources) && res.filterAttributes.resources.length > 0) {
          setResources(res.filterAttributes.resources);
        }
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [actionFilter, client, resourceFilter, settings],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function changeAction(next: ActionFilter) {
    setActionFilter(next);
    void load({ offset: 0, action: next, resource: resourceFilter });
  }

  function changeResource(next: string) {
    setResourceFilter(next);
    void load({ offset: 0, resource: next, action: actionFilter });
  }

  const locale = lang === 'nb' ? 'nb-NO' : lang === 'es' ? 'es-ES' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  const hasMore = logs.length < total;

  if (status === 'disconnected') return <Redirect href="/connect" />;

  return (
    <View style={styles.flex}>
      <View style={styles.filters}>
        <View style={styles.segmentRow}>
          {(['all', 'allowed', 'blocked'] as ActionFilter[]).map((f) => (
            <Button
              key={f}
              label={f === 'all' ? t('requests_all') : f === 'allowed' ? t('requests_filter_allowed') : t('requests_filter_blocked')}
              small
              variant={actionFilter === f ? 'primary' : 'secondary'}
              onPress={() => changeAction(f)}
              style={styles.segmentButton}
              testID={`requests-filter-${f}`}
            />
          ))}
        </View>
        {resources.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.resourceRow}>
            <Button
              label={t('requests_allResources')}
              small
              variant={resourceFilter === '' ? 'primary' : 'secondary'}
              onPress={() => changeResource('')}
            />
            {resources.map((r) => (
              <Button
                key={r.id}
                label={r.name}
                small
                variant={resourceFilter === String(r.id) ? 'primary' : 'secondary'}
                onPress={() => changeResource(String(r.id))}
              />
            ))}
          </ScrollView>
        ) : null}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load({ offset: 0 })} /> : null}

      {loading ? (
        <Text style={styles.muted}>{t('list_loading')}</Text>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item, index) => `${item.timestamp}-${index}`}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load({ offset: 0 });
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={<EmptyState title={t('requests_empty')} icon="list" />}
          renderItem={({ item }) => {
            const pattern = canSuggestRule(item) ? suggestRulePattern(item.path) : null;
            return (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.badge,
                      {
                        borderColor: item.action ? alpha(colors.green, 0.6) : alpha(colors.red, 0.6),
                        backgroundColor: item.action ? alpha(colors.green, 0.1) : alpha(colors.red, 0.1),
                      },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: item.action ? colors.green : colors.red }]}>
                      {item.action ? t('requests_allowed') : t('requests_blocked')}
                    </Text>
                  </View>
                  <Text style={styles.time}>{formatDateTime(item.timestamp, locale)}</Text>
                </View>
                <Text style={styles.requestLine} numberOfLines={2} selectable>
                  {item.method ? `${item.method} ` : ''}
                  {item.host || ''}
                  {item.path || ''}
                </Text>
                <View style={styles.metaRow}>
                  {item.resourceName ? (
                    <Text style={styles.meta} numberOfLines={1}>
                      {item.resourceName}
                    </Text>
                  ) : null}
                  {item.ip ? (
                    <Text style={styles.meta}>
                      {item.ip}
                      {item.location ? ` (${item.location})` : ''}
                    </Text>
                  ) : null}
                  {item.reason !== null && item.reason !== undefined ? (
                    <Text style={[styles.reason, item.action && { color: colors.textDim }]}>
                      {reasonLabel(item.reason, t)}
                    </Text>
                  ) : null}
                </View>
                {pattern && item.resourceId ? (
                  <View style={styles.suggestRow}>
                    <Text style={styles.suggestText} numberOfLines={2}>
                      {t('requests_suggestRuleText', { value: pattern })}
                    </Text>
                    <Button
                      label={t('requests_suggestBypass')}
                      icon="plus"
                      small
                      variant="secondary"
                      onPress={() =>
                        router.push({
                          pathname: '/rule-edit',
                          params: {
                            resourceId: String(item.resourceId),
                            action: 'ACCEPT',
                            match: 'PATH',
                            value: pattern,
                            priority: '1',
                          },
                        })
                      }
                      testID="suggest-rule-button"
                    />
                  </View>
                ) : null}
              </View>
            );
          }}
          ListFooterComponent={
            hasMore ? (
              <Button
                label={loadingMore ? t('list_loading') : t('requests_loadMore')}
                icon="chevronDown"
                variant="secondary"
                small
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => void load({ offset: logs.length, append: true })}
                style={{ marginTop: 8 }}
              />
            ) : null
          }
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    filters: {
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 6,
      gap: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    segmentRow: { flexDirection: 'row', gap: 6 },
    segmentButton: { flex: 1 },
    resourceRow: { gap: 6, paddingRight: 12 },
    muted: { color: colors.textDim, padding: 16 },
    list: { padding: 12, paddingBottom: 40, gap: 8 },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: 10,
      gap: 5,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    badge: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 2 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    time: { color: colors.textDim, fontSize: 10 },
    requestLine: { color: colors.text, fontSize: 12, fontFamily: 'monospace' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    meta: { color: colors.textDim, fontSize: 11 },
    reason: { color: colors.amber, fontSize: 11, fontWeight: '700' },
    suggestRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    suggestText: { color: colors.textDim, fontSize: 11, flex: 1, fontFamily: 'monospace' },
  });
