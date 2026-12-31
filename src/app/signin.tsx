import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner } from '../components/ui';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import {
  API_KEY_ACTIONS,
  normalizeServerUrl,
  PangolinApiClient,
  PangolinSetupClient,
} from '../api/pangolin';
import { normalizeSites } from '../utils/pangolin';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

type Mode = 'login' | 'key';

export default function SigninScreen() {
  const { saveConnection, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ baseUrl?: string | string[] }>();
  const rawBase = Array.isArray(params.baseUrl) ? params.baseUrl[0] : params.baseUrl ?? '';
  const baseUrl = rawBase ? normalizeServerUrl(rawBase) : '';

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [orgId, setOrgId] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!baseUrl) return <Redirect href="/connect" />;

  async function onLogin() {
    if (!email.trim() || !password) {
      setError(t('setup_missing_fields'));
      return;
    }
    setBusy(true);
    setError(null);
    const setup = new PangolinSetupClient({ baseUrl, timeoutMs: 30000 });
    try {
      setStep(t('signin_step_login'));
      await setup.login(email.trim(), password);

      setStep(t('signin_step_org'));
      const orgs = await setup.listOrgs();
      if (orgs.length === 0) throw new Error(t('signin_no_org'));
      const org = orgs[0];

      setStep(t('signin_step_key'));
      const key = await setup.createApiKey(org.orgId, 'Pangodroid');
      await setup.setApiKeyActions(org.orgId, key.apiKeyId, API_KEY_ACTIONS);
      await setup.logout();

      setStep(t('setup_step_done'));
      const api = new PangolinApiClient({
        baseUrl: setup.baseUrl,
        apiKey: `${key.apiKeyId}.${key.apiKey}`,
      });
      const sites = normalizeSites(await api.listSites(org.orgId).catch(() => []));
      const site = sites[0] ?? null;
      await saveConnection({
        baseUrl: setup.baseUrl,
        apiKey: `${key.apiKeyId}.${key.apiKey}`,
        orgId: org.orgId,
        orgName: org.name,
        siteId: site?.siteId ?? null,
        siteName: site?.name ?? null,
      });
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  async function onApiKey() {
    if (!apiKey.trim() || !orgId.trim()) {
      setError(t('setup_missing_fields'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const api = new PangolinApiClient({ baseUrl, apiKey: apiKey.trim() });
      setStep(t('signin_step_org'));
      const org = await api.getOrg(orgId.trim());
      setStep(t('setup_step_done'));
      const sites = normalizeSites(await api.listSites(org.orgId).catch(() => []));
      const site = sites[0] ?? null;
      await saveConnection({
        baseUrl,
        apiKey: apiKey.trim(),
        orgId: org.orgId,
        orgName: org.name,
        siteId: site?.siteId ?? null,
        siteName: site?.name ?? null,
      });
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Stack.Screen options={{ title: t('signin_title') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        <Text style={styles.heading}>{t('signin_title')}</Text>
        <Text style={styles.subtitle}>{t('signin_subtitle')}</Text>
        <View style={styles.serverRow}>
          <Icon name="server" size={14} color={colors.accent} />
          <Text style={styles.serverText} selectable>
            {baseUrl}
          </Text>
        </View>

        <View style={styles.segmentRow}>
          <Button
            label={t('signin_login_tab')}
            icon="lock"
            small
            variant={mode === 'login' ? 'primary' : 'secondary'}
            onPress={() => setMode('login')}
            style={styles.segmentButton}
          />
          <Button
            label={t('signin_key_tab')}
            icon="key"
            small
            variant={mode === 'key' ? 'primary' : 'secondary'}
            onPress={() => setMode('key')}
            style={styles.segmentButton}
          />
        </View>

        {mode === 'login' ? (
          <>
            <Field icon="server" label={t('signin_email')}>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={colors.textDim}
              />
            </Field>
            <Field icon="lock" label={t('signin_password')}>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.textDim}
              />
            </Field>
            {error ? <ErrorBanner message={error} /> : null}
            {step ? <Text style={styles.step}>{step}</Text> : null}
            <Button
              label={t('signin_submit')}
              icon="arrowRight"
              loading={busy}
              disabled={busy}
              onPress={() => void onLogin()}
              style={{ marginTop: 16 }}
            />
          </>
        ) : (
          <>
            <Field icon="server" label={t('signin_org_id')}>
              <TextInput
                style={styles.input}
                value={orgId}
                onChangeText={setOrgId}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="my-org"
                placeholderTextColor={colors.textDim}
              />
            </Field>
            <Field icon="key" label={t('signin_api_key')} hint={t('signin_key_hint')}>
              <TextInput
                style={styles.input}
                value={apiKey}
                onChangeText={setApiKey}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="apiKeyId.secret"
                placeholderTextColor={colors.textDim}
              />
            </Field>
            {error ? <ErrorBanner message={error} /> : null}
            {step ? <Text style={styles.step}>{step}</Text> : null}
            <Button
              label={t('signin_key_submit')}
              icon="arrowRight"
              loading={busy}
              disabled={busy}
              onPress={() => void onApiKey()}
              style={{ marginTop: 16 }}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  icon,
  label,
  hint,
  children,
}: {
  icon: 'key' | 'server' | 'lock';
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        <Icon name={icon} size={16} color={colors.textDim} style={styles.inputIcon} />
        {children}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, paddingBottom: 80 },
    heading: { color: colors.text, fontSize: 22, fontWeight: '800' },
    subtitle: { color: colors.textDim, fontSize: 13, lineHeight: 19, marginTop: 4 },
    serverRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    serverText: { color: colors.accent, fontSize: 12, fontFamily: 'monospace', flex: 1 },
    segmentRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
    segmentButton: { flex: 1 },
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
    step: { color: colors.accent, fontSize: 12, marginTop: 12 },
  });
