import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner } from '../components/ui';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import { normalizeDomains, normalizeResources } from '../utils/pangolin';
import type { PangolinDomain } from '../types';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

export default function ResourceEditScreen() {
  const { client, settings, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const resourceId = Number(Array.isArray(params.id) ? params.id[0] : params.id);

  const [domains, setDomains] = useState<PangolinDomain[]>([]);
  const [name, setName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [domainId, setDomainId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client || !settings || !resourceId) return;
    setLoading(true);
    setError(null);
    try {
      const [rawResource, rawDomains] = await Promise.all([
        client.getResource(resourceId),
        client.listDomains(settings.orgId),
      ]);
      const resource = normalizeResources([rawResource])[0];
      const ds = normalizeDomains(rawDomains);
      setDomains(ds);
      if (resource) {
        setName(resource.name);
        setSubdomain(resource.subdomain || '');
        setDomainId(resource.domainId || ds[0]?.domainId || '');
      } else {
        setError(t('actionFailed'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [client, resourceId, settings, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const selectedDomain = useMemo(
    () => domains.find((d) => d.domainId === domainId) ?? null,
    [domains, domainId],
  );

  async function onSave() {
    if (!client) return;
    if (!name.trim() || !subdomain.trim() || !domainId) {
      setError(t('resource_required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await client.updateResource(resourceId, {
        name: name.trim(),
        subdomain: subdomain.trim().toLowerCase(),
        domainId,
      });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('resource_edit_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Stack.Screen options={{ title: t('resource_edit_title') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        {loading ? <Text style={styles.muted}>{t('list_loading')}</Text> : null}

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_name')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="tag" size={16} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="dockhand"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="resource-edit-name"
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
              onChangeText={setSubdomain}
              placeholder="dockhand"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              testID="resource-edit-subdomain"
            />
          </View>
          <Text style={styles.hint}>
            {selectedDomain ? `${subdomain || 'name'}.${selectedDomain.baseDomain}` : t('resource_subdomainHint')}
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('resource_domain')}</Text>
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
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        <Button
          label={busy ? t('connect_connecting') : t('resource_edit_save')}
          icon="check"
          loading={busy}
          disabled={busy || loading}
          onPress={() => void onSave()}
          style={{ marginTop: 16 }}
          testID="resource-edit-save"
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
  });
