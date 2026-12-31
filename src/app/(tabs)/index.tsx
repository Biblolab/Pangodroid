import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { EmptyState, ErrorBanner, IconButton } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { SearchInput } from '../../components/SearchInput';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import { normalizeResources, normalizeSites } from '../../utils/pangolin';
import type { PangolinResource, PangolinSite } from '../../types';
import { alpha, radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

export default function ResourcesScreen() {
  const { client, settings, status, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const [resources, setResources] = useState<PangolinResource[]>([]);
  const [sites, setSites] = useState<PangolinSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(
    async (soft = false) => {
      if (!client || !settings) return;
      if (soft) setRefreshing(true);
      else setLoading(true);
      try {
        const [list, rawSites] = await Promise.all([
          client.listResources(settings.orgId),
          client.listSites(settings.orgId).catch(() => []),
        ]);
        setResources(normalizeResources(list));
        setSites(normalizeSites(rawSites));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, settings],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return resources;
    return resources.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.fullDomain || '').toLowerCase().includes(q) ||
        r.targets.some((x) => `${x.ip}:${x.port}`.toLowerCase().includes(q)),
    );
  }, [resources, query]);

  if (status === 'disconnected') return <Redirect href="/connect" />;

  return (
    <View style={styles.flex}>
      <View style={styles.topRow}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('resources_search')}
          testID="resource-search"
        />
        <IconButton
          icon="plus"
          accessibilityLabel={t('resources_create')}
          variant="primary"
          onPress={() => router.push('/resource-new')}
          style={styles.addButton}
          testID="resource-add"
        />
      </View>

      {sites.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.siteRow}>
          {sites.map((s) => {
            const status = s.type === 'local'
              ? t('resources_site_local')
              : s.online
                ? t('resources_site_online')
                : t('resources_site_offline');
            const online = s.type === 'local' || s.online === true;
            return (
              <View key={s.siteId} style={styles.siteChip}>
                <Icon name="serverNetwork" size={12} color={online ? colors.green : colors.red} />
                <Text style={styles.siteName} numberOfLines={1}>{s.name}</Text>
                <Text style={[styles.siteStatus, { color: online ? colors.green : colors.red }]}>{status}</Text>
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <Text style={styles.muted}>{t('list_loading')}</Text>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.resourceId)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            query.trim() ? (
              <EmptyState title={t('resources_noSearch')} icon="search" />
            ) : (
              <EmptyState title={t('resources_empty')} hint={t('resources_emptyHint')} icon="server" />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/resource/[id]', params: { id: String(item.resourceId) } })}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              testID={`resource-${item.resourceId}`}
            >
              <View style={styles.cardHeader}>
                <Icon name="server" size={16} color={item.enabled ? colors.accent : colors.textMuted} />
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { borderColor: item.enabled ? alpha(colors.green, 0.6) : colors.border, backgroundColor: item.enabled ? alpha(colors.green, 0.1) : colors.surfaceAlt },
                  ]}
                >
                  <Text style={[styles.badgeText, { color: item.enabled ? colors.green : colors.textMuted }]}>
                    {item.enabled ? 'on' : 'off'}
                  </Text>
                </View>
              </View>
              {item.fullDomain ? (
                <Text style={styles.domain} numberOfLines={1} selectable>
                  {item.fullDomain}
                </Text>
              ) : null}
              <View style={styles.metaRow}>
                <Icon name="lan" size={12} color={colors.textDim} />
                <Text style={styles.metaText} numberOfLines={1}>
                  {item.targets.length > 0
                    ? item.targets.map((x) => `${x.ip}:${x.port}`).join(', ')
                    : '—'}
                </Text>
                {item.mode ? (
                  <View style={styles.modeBadge}>
                    <Text style={styles.modeText}>{item.mode}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    topRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
    siteRow: { gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
    siteChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      backgroundColor: colors.surface,
    },
    siteName: { color: colors.text, fontSize: 11, fontWeight: '600', maxWidth: 140 },
    siteStatus: { fontSize: 10, fontWeight: '700' },
    addButton: { marginLeft: 4 },
    list: { paddingHorizontal: 16, paddingBottom: 32, gap: 8 },
    muted: { color: colors.textDim, padding: 16 },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: 12,
      gap: 5,
    },
    pressed: { borderColor: colors.accent },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
    badge: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
    badgeText: { fontSize: 10, fontWeight: '700' },
    domain: { color: colors.accent, fontSize: 12, fontFamily: 'monospace' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    metaText: { color: colors.textDim, fontSize: 11, fontFamily: 'monospace', flex: 1 },
    modeBadge: { backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, paddingHorizontal: 5, paddingVertical: 1 },
    modeText: { color: colors.textDim, fontSize: 10, fontWeight: '700' },
  });
