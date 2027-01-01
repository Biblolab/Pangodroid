import React, { useRef, useState } from 'react';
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
import type { PangolinSite } from '../types';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

type Mode = 'login' | 'key';
type OrgChoice = { orgId: string; name: string };
type PendingConnection = { apiKey: string; orgId: string; orgName: string; sites: PangolinSite[] };

export default function SigninScreen() {
  const { saveConnection, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ baseUrl?: string | string[] }>();
  const rawBase = Array.isArray(params.baseUrl) ? params.baseUrl[0] : params.baseUrl ?? '';
  const baseUrl = rawBase ? normalizeServerUrl(rawBase) : '';
  const insecure = /^http:\/\//i.test(baseUrl);

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [orgId, setOrgId] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orgChoices, setOrgChoices] = useState<OrgChoice[]>([]);
  const [pending, setPending] = useState<PendingConnection | null>(null);
  const setupRef = useRef<PangolinSetupClient | null>(null);

  if (!baseUrl) return <Redirect href="/connect" />;

  async function commitConnection(apiKeyValue: string, org: { orgId: string; name: string }, site: PangolinSite | null) {
    await saveConnection({
      baseUrl,
      apiKey: apiKeyValue,
      orgId: org.orgId,
      orgName: org.name,
      siteId: site?.siteId ?? null,
      siteName: site?.name ?? null,
    });
    setOrgChoices([]);
    setPending(null);
    router.replace('/');
  }

  async function handleSites(apiKeyValue: string, org: { orgId: string; name: string }, sites: PangolinSite[]) {
    if (sites.length > 1) {
      setPending({ apiKey: apiKeyValue, orgId: org.orgId, orgName: org.name, sites });
      return;
    }
    await commitConnection(apiKeyValue, org, sites[0] ?? null);
  }

  async function createKeyAndFinish(setup: PangolinSetupClient, org: OrgChoice) {
    setStep(t('signin_step_key'));
    const key = await setup.createApiKey(org.orgId, 'Pangodroid');
    await setup.setApiKeyActions(org.orgId, key.apiKeyId, API_KEY_ACTIONS);
    const apiKeyValue = `${key.apiKeyId}.${key.apiKey}`;
    const api = new PangolinApiClient({ baseUrl: setup.baseUrl, apiKey: apiKeyValue });
    setStep(t('setup_step_done'));
    const sites = normalizeSites(await api.listSites(org.orgId).catch(() => []));
    await handleSites(apiKeyValue, { orgId: org.orgId, name: org.name }, sites);
  }

  async function onLogin() {
    if (!email.trim() || !password) {
      setError(t('setup_missing_fields'));
      return;
    }
    setBusy(true);
    setError(null);
    setOrgChoices([]);
    setPending(null);
    setupRef.current = null;
    const setup = new PangolinSetupClient({ baseUrl, timeoutMs: 30000 });
    let keepSession = false;
    try {
      setStep(t('signin_step_login'));
      await setup.login(email.trim(), password);

      setStep(t('signin_step_org'));
      const orgs = await setup.listOrgs();
      if (orgs.length === 0) throw new Error(t('signin_no_org'));
      if (orgs.length > 1) {
        setupRef.current = setup;
        keepSession = true;
        setOrgChoices(orgs);
        return;
      }
      await createKeyAndFinish(setup, orgs[0]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!keepSession) await setup.logout().catch(() => {});
      setBusy(false);
      setStep(null);
    }
  }

  async function chooseOrg(org: OrgChoice) {
    const setup = setupRef.current;
    if (!setup || busy) return;
    setBusy(true);
    setError(null);
    setOrgChoices([]);
    try {
      await createKeyAndFinish(setup, org);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setupRef.current = null;
      await setup.logout().catch(() => {});
      setBusy(false);
      setStep(null);
    }
  }

  function cancelOrgChoice() {
    const setup = setupRef.current;
    setupRef.current = null;
    setOrgChoices([]);
    setError(null);
    if (setup) void setup.logout().catch(() => {});
  }

  async function onApiKey() {
    if (!apiKey.trim() || !orgId.trim()) {
      setError(t('setup_missing_fields'));
      return;
    }
    setBusy(true);
    setError(null);
    setOrgChoices([]);
    setPending(null);
    try {
      const api = new PangolinApiClient({ baseUrl, apiKey: apiKey.trim() });
      setStep(t('signin_step_org'));
      const org = await api.getOrg(orgId.trim());
      setStep(t('setup_step_done'));
      const sites = normalizeSites(await api.listSites(org.orgId).catch(() => []));
      await handleSites(apiKey.trim(), { orgId: org.orgId, name: org.name }, sites);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  async function chooseSite(site: PangolinSite | null) {
    if (!pending || busy) return;
    setBusy(true);
    setError(null);
    try {
      await commitConnection(pending.apiKey, { orgId: pending.orgId, name: pending.orgName }, site);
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
        {insecure ? (
          <View style={styles.warningRow}>
            <Icon name="warning" size={13} color={colors.amber} />
            <Text style={styles.warningText}>{t('connect_httpWarning')}</Text>
          </View>
        ) : null}

        {orgChoices.length > 0 ? (
          <View style={styles.selection}>
            <Text style={styles.selectionTitle}>{t('signin_choose_org')}</Text>
            {orgChoices.map((org) => (
              <Button
                key={org.orgId}
                label={org.name || org.orgId}
                icon="layers"
                variant="secondary"
                disabled={busy}
                onPress={() => void chooseOrg(org)}
                style={{ marginTop: 8 }}
                testID={`choose-org-${org.orgId}`}
              />
            ))}
            {error ? <ErrorBanner message={error} /> : null}
            <Button
              label={t('signin_cancel')}
              variant="secondary"
              disabled={busy}
              onPress={cancelOrgChoice}
              style={{ marginTop: 8 }}
            />
          </View>
        ) : pending ? (
          <View style={styles.selection}>
            <Text style={styles.selectionTitle}>{t('signin_choose_site')}</Text>
            <Text style={styles.selectionHint}>{pending.orgName}</Text>
            {pending.sites.map((site) => (
              <Button
                key={site.siteId}
                label={site.name}
                icon="serverNetwork"
                variant="secondary"
                disabled={busy}
                onPress={() => void chooseSite(site)}
                style={{ marginTop: 8 }}
                testID={`choose-site-${site.siteId}`}
              />
            ))}
            <Button
              label={t('signin_no_site')}
              variant="secondary"
              disabled={busy}
              onPress={() => void chooseSite(null)}
              style={{ marginTop: 8 }}
            />
            {error ? <ErrorBanner message={error} /> : null}
          </View>
        ) : (
          <>
            <View style={styles.segmentRow}>
              <Button
                label={t('signin_login_tab')}
                icon="lock"
                small
                variant={mode === 'login' ? 'primary' : 'secondary'}
                onPress={() => {
                  setMode('login');
                  setError(null);
                }}
                style={styles.segmentButton}
              />
              <Button
                label={t('signin_key_tab')}
                icon="key"
                small
                variant={mode === 'key' ? 'primary' : 'secondary'}
                onPress={() => {
                  setMode('key');
                  setError(null);
                }}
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
                    autoComplete="username"
                    textContentType="username"
                    importantForAutofill="yes"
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
                    autoComplete="current-password"
                    textContentType="password"
                    importantForAutofill="yes"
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
                    autoComplete="username"
                    textContentType="username"
                    importantForAutofill="yes"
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
                    autoComplete="password"
                    textContentType="password"
                    importantForAutofill="yes"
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
    warningRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
    warningText: { color: colors.amber, fontSize: 12, lineHeight: 18, flex: 1 },
    selection: { marginTop: 18 },
    selectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
    selectionHint: { color: colors.textDim, fontSize: 12, marginTop: 4 },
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
