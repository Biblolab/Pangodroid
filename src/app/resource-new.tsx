import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Button, ErrorBanner } from '../components/ui';
import { useDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import { normalizeDomains, normalizeSites } from '../utils/pangolin';
import type { PangolinDomain, PangolinSite } from '../types';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

function suggestSubdomain(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function ResourceNewScreen() {
  const { client, settings, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const dialog = useDialog();

  const [domains, setDomains] = useState<PangolinDomain[]>([]);
  const [sites, setSites] = useState<PangolinSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [subdomainTouched, setSubdomainTouched] = useState(false);
  const [domainId, setDomainId] = useState('');
  const [siteId, setSiteId] = useState<number | null>(null);
  const [addTarget, setAddTarget] = useState(true);
  const [targetHost, setTargetHost] = useState('');
  const [targetPort, setTargetPort] = useState('3000');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client || !settings) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [rawDomains, rawSites] = await Promise.all([
        client.listDomains(settings.orgId),
        client.listSites(settings.orgId),
      ]);
      const ds = normalizeDomains(rawDomains);
      const ss = normalizeSites(rawSites);
      setDomains(ds);
      setSites(ss);
      setDomainId((prev) => prev || ds[0]?.domainId || '');
      setSiteId((prev) => prev ?? settings.siteId ?? ss[0]?.siteId ?? null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [client, settings]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  function onChangeName(v: string) {
    setName(v);
    if (!subdomainTouched) setSubdomain(suggestSubdomain(v));
  }

  async function onCreate() {
    if (!client || !settings) return;
    const cleanName = name.trim();
    const cleanSub = subdomain.trim().toLowerCase();
    const selectedSite = sites.find((s) => s.siteId === siteId) ?? null;
    if (!cleanName || !cleanSub || !domainId || !selectedSite) {
      setError(t('resource_required'));
      return;
    }
    if (addTarget) {
      const port = Number(targetPort);
      if (!targetHost.trim() || !Number.isInteger(port) || port < 1 || port > 65535) {
        setError(targetPort && (port < 1 || port > 65535 || !Number.isInteger(port)) ? t('resource_invalidPort') : t('resource_required'));
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const created = await client.createResource(settings.orgId, {
        name: cleanName,
        subdomain: cleanSub,
        domainId,
        mode: 'http',
      });
      const resourceId = Number((created as { resourceId?: number } | null)?.resourceId ?? 0);
      if (!resourceId) throw new Error(t('resource_required'));
      if (addTarget) {
        try {
          await client.createTarget(resourceId, {
            siteId: selectedSite.siteId,
            ip: targetHost.trim(),
            port: Number(targetPort),
            mode: 'http',
            method: 'http',
            enabled: true,
          });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          dialog.alert({
            title: t('resource_new_title'),
            message: t('resource_targetFailed', { message }),
            tone: 'error',
            onClose: () =>
              router.replace({ pathname: '/resource/[id]', params: { id: String(resourceId) } }),
          });
          return;
        }
      }
      router.replace({ pathname: '/resource/[id]', params: { id: String(resourceId) } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const selectedDomain = useMemo(
    () => domains.find((d) => d.domainId === domainId) ?? null,
    [domains, domainId],
  );

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Stack.Screen options={{ title: t('resource_new_title') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        {loading ? <Text style={styles.muted}>{t('list_loading')}</Text> : null}
        {loadError ? <ErrorBanner message={loadError} onRetry={() => void load()} /> : null}

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_name')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="tag" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={onChangeName}
              placeholder="dockhand"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="resource-name"
            />
          </View>
          <Text style={styles.hint}>{t('resource_nameHint')}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_subdomain')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="link" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={subdomain}
              onChangeText={(v) => {
                setSubdomainTouched(true);
                setSubdomain(v);
              }}
              placeholder="dockhand"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="resource-subdomain"
            />
          </View>
          <Text style={styles.hint}>
            {selectedDomain ? `${subdomain || 'name'}.${selectedDomain.baseDomain}` : t('resource_subdomainHint')}
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_domain')}</Text>
          {domains.length === 0 ? (
            <Text style={styles.errorText}>{t('resource_domainEmpty')}</Text>
          ) : (
            <View style={styles.chips}>
              {domains.map((d) => (
                <Button
                  key={d.domainId}
                  label={d.baseDomain}
                  small
                  variant={d.domainId === domainId ? 'primary' : 'secondary'}
                  onPress={() => setDomainId(d.domainId)}
                />
              ))}
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_site')}</Text>
          {sites.length === 0 ? (
            <Text style={styles.errorText}>{t('pango_noSite')}</Text>
          ) : (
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
          )}
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleLabelWrap}>
            <Icon name="lan" size={17} color={colors.accent} />
            <Text style={styles.toggleLabel}>{t('resource_target_section')}</Text>
          </View>
          <Switch
            value={addTarget}
            onValueChange={setAddTarget}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>

        {addTarget ? (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>{t('resource_target_host')}</Text>
              <View style={styles.inputWrap}>
                <Icon name="server" size={16} color={colors.textDim} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={targetHost}
                  onChangeText={setTargetHost}
                  placeholder="dockhand"
                  placeholderTextColor={colors.textDim}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="resource-target-host"
                />
              </View>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{t('resource_target_port')}</Text>
              <View style={styles.inputWrap}>
                <Icon name="network" size={16} color={colors.textDim} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={targetPort}
                  onChangeText={setTargetPort}
                  placeholder="3000"
                  placeholderTextColor={colors.textDim}
                  keyboardType="number-pad"
                  testID="resource-target-port"
                />
              </View>
              <Text style={styles.hint}>{t('resource_target_hint')}</Text>
            </View>
          </>
        ) : null}

        {error ? <ErrorBanner message={error} /> : null}

        <Button
          label={busy ? t('connect_connecting') : t('resource_create')}
          icon="plus"
          loading={busy}
          disabled={busy || loading || domains.length === 0 || sites.length === 0}
          onPress={() => void onCreate()}
          style={{ marginTop: 16 }}
          testID="resource-create-button"
        />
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
    hint: { color: colors.textDim, fontSize: 12, lineHeight: 17, marginTop: 5 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    errorText: { color: colors.amber, fontSize: 12, lineHeight: 17 },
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
