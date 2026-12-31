import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Button, EmptyState, ErrorBanner } from '../../components/ui';
import { SearchInput } from '../../components/SearchInput';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import { canSuggestRule, formatDateTime, normalizeLogEntry, reasonLabel, suggestRulePattern } from '../../utils/pangolin';
import type { RequestLogEntry } from '../../types';
import { alpha, radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

type ActionFilter = 'all' | 'allowed' | 'blocked';
type TimeRange = '1h' | '24h' | '7d';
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
  const [range, setRange] = useState<TimeRange>('24h');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<RequestLogEntry | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (
      opts: { offset?: number; append?: boolean; resource?: string; action?: ActionFilter; range?: TimeRange } = {},
    ) => {
      if (!client || !settings) return;
      const resource = opts.resource ?? resourceFilter;
      const action = opts.action ?? actionFilter;
      const rangeValue = opts.range ?? range;
      const offset = opts.offset ?? 0;
      const append = opts.append === true;
      if (append) setLoadingMore(true);
      else if (offset === 0 && !opts.append) setLoading(true);
      try {
        const end = new Date();
        const span = rangeValue === '1h' ? 60 * 60 * 1000 : rangeValue === '7d' ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
        const start = new Date(end.getTime() - span);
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
    [actionFilter, client, range, resourceFilter, settings],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function changeAction(next: ActionFilter) {
    setActionFilter(next);
  }

  function changeResource(next: string) {
    setResourceFilter(next);
  }

  function changeRange(next: TimeRange) {
    setRange(next);
  }

  const locale = lang === 'nb' ? 'nb-NO' : lang === 'es' ? 'es-ES' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  const hasMore = logs.length < total;
  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((item) =>
      [item.host, item.path, item.method, item.ip, item.resourceName, item.actor]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [logs, query]);

  if (status === 'disconnected') return <Redirect href="/connect" />;

  return (
    <View style={styles.flex}>
      <View style={styles.filters}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('requests_search')}
          testID="requests-search"
        />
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
        <View style={styles.segmentRow}>
          {(['1h', '24h', '7d'] as TimeRange[]).map((r) => (
            <Button
              key={r}
              label={r === '1h' ? t('requests_range_1h') : r === '7d' ? t('requests_range_7d') : t('requests_range_24h')}
              small
              variant={range === r ? 'primary' : 'secondary'}
              onPress={() => changeRange(r)}
              style={styles.segmentButton}
              testID={`requests-range-${r}`}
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
          data={filteredLogs}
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
          ListEmptyComponent={<EmptyState title={query.trim() ? t('requests_noSearch') : t('requests_empty')} icon="list" />}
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
                <View style={styles.detailRow}>
                  <Button
                    label={t('requests_details')}
                    small
                    variant="secondary"
                    icon="info"
                    onPress={() => setDetail(item)}
                    testID="request-details"
                  />
                </View>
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

      <Modal
        visible={detail !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setDetail(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setDetail(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('requests_detailTitle')}</Text>
              <Button label={t('requests_close')} small variant="secondary" onPress={() => setDetail(null)} />
            </View>
            {detail ? (
              <ScrollView style={styles.modalBody} contentContainerStyle={styles.modalContent}>
                <DetailRow
                  label="Request"
                  value={`${detail.method ? `${detail.method} ` : ''}${detail.host || ''}${detail.path || ''}`}
                />
                <DetailRow
                  label="Result"
                  value={`${detail.action ? t('requests_allowed') : t('requests_blocked')}${detail.reason != null ? ` · ${reasonLabel(detail.reason, t)}` : ''}`}
                />
                {detail.resourceName ? <DetailRow label="Resource" value={detail.resourceName} /> : null}
                {detail.actor || detail.actorDisplayName ? (
                  <DetailRow
                    label={t('requests_actor')}
                    value={[detail.actorDisplayName, detail.actor, detail.actorType, detail.actorId].filter(Boolean).join(' · ')}
                  />
                ) : null}
                {detail.ip ? <DetailRow label="IP" value={`${detail.ip}${detail.location ? ` (${detail.location})` : ''}`} /> : null}
                {detail.userAgent ? <DetailRow label={t('requests_userAgent')} value={detail.userAgent} /> : null}
                {detail.scheme ? <DetailRow label={t('requests_scheme')} value={detail.scheme} /> : null}
                {detail.tls !== null && detail.tls !== undefined ? (
                  <DetailRow label={t('requests_tls')} value={detail.tls ? 'yes' : 'no'} />
                ) : null}
                {detail.originalRequestURL ? <DetailRow label={t('requests_url')} value={detail.originalRequestURL} /> : null}
                {detail.query ? <DetailRow label={t('requests_query')} value={detail.query} /> : null}
                {detail.headers ? <DetailRow label={t('requests_headers')} value={detail.headers} /> : null}
                {detail.metadata ? <DetailRow label={t('requests_metadata')} value={detail.metadata} /> : null}
                {!detail.headers && !detail.metadata && !detail.userAgent && !detail.query ? (
                  <Text style={styles.muted}>{t('requests_detailEmpty')}</Text>
                ) : null}
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.detailBlock}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable>
        {value}
      </Text>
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
    detailRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 4 },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    modalCard: {
      maxHeight: '85%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderColor: colors.border,
      borderWidth: 1,
      padding: 14,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    modalTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    modalBody: { minHeight: 120 },
    modalContent: { paddingBottom: 20, gap: 10 },
    detailBlock: { gap: 2 },
    detailLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
    detailValue: { color: colors.text, fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },
  });
