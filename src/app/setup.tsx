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
  PangolinSetupClient,
} from '../api/pangolin';
import { slugifyOrgId } from '../utils/pangolin';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

const PASSWORD_RE = /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[~!`@#$%^&*()_\-+={}[\]|\\:;"'<>,./?]).{8,128}$/;

export default function SetupScreen() {
  const { saveConnection, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ baseUrl?: string | string[] }>();
  const rawBase = Array.isArray(params.baseUrl) ? params.baseUrl[0] : params.baseUrl ?? '';
  const baseUrl = rawBase ? normalizeServerUrl(rawBase) : '';
  const insecure = /^http:\/\//i.test(baseUrl);

  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [orgName, setOrgName] = useState('Homelab');
  const [siteName, setSiteName] = useState('oracle-vps');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!baseUrl) return <Redirect href="/connect" />;

  async function onSubmit() {
    if (!token.trim() || !email.trim() || !password || !orgName.trim() || !siteName.trim()) {
      setError(t('setup_missing_fields'));
      return;
    }
    if (password !== confirm) {
      setError(t('setup_mismatch'));
      return;
    }
    if (!PASSWORD_RE.test(password)) {
      setError(t('setup_bad_password'));
      return;
    }
    setBusy(true);
    setError(null);
    const setup = new PangolinSetupClient({ baseUrl, timeoutMs: 30000 });
    try {
      setStep(t('setup_step_token'));
      const valid = await setup.validateSetupToken(token.trim());
      if (!valid) throw new Error(t('setup_invalid_token'));

      setStep(t('setup_step_admin'));
      await setup.setServerAdmin(email.trim(), password, token.trim());

      setStep(t('setup_step_login'));
      await setup.login(email.trim(), password);

      setStep(t('setup_step_org'));
      const defaults = await setup.pickOrgDefaults();
      const org = await setup.createOrg({
        orgId: slugifyOrgId(orgName),
        name: orgName.trim(),
        subnet: defaults.subnet,
        utilitySubnet: defaults.utilitySubnet,
      });

      setStep(t('setup_step_site'));
      const site = await setup.createLocalSite(org.orgId, siteName.trim());

      setStep(t('setup_step_key'));
      const key = await setup.createApiKey(org.orgId, 'Pangodroid');
      await setup.setApiKeyActions(org.orgId, key.apiKeyId, API_KEY_ACTIONS);

      setStep(t('setup_step_done'));
      await saveConnection({
        baseUrl: setup.baseUrl,
        apiKey: `${key.apiKeyId}.${key.apiKey}`,
        orgId: org.orgId,
        orgName: org.name,
        siteId: site.siteId || null,
        siteName: site.name,
      });
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      await setup.logout().catch(() => {});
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
      <Stack.Screen options={{ title: t('setup_title') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
      >
        <Text style={styles.heading}>{t('setup_title')}</Text>
        <Text style={styles.subtitle}>{t('setup_subtitle')}</Text>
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

        <Field icon="key" label={t('setup_token')} hint={t('setup_token_hint')}>
          <TextInput
            style={styles.input}
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('setup_token')}
            placeholderTextColor={colors.textDim}
            testID="setup-token"
          />
        </Field>

        <Field icon="server" label={t('setup_email')}>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            importantForAutofill="yes"
            placeholder="you@example.com"
            placeholderTextColor={colors.textDim}
            testID="setup-email"
          />
        </Field>

        <Field icon="lock" label={t('setup_password')} hint={t('setup_password_hint')}>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            importantForAutofill="yes"
            placeholder="••••••••"
            placeholderTextColor={colors.textDim}
            testID="setup-password"
          />
        </Field>

        <Field icon="lock" label={t('setup_confirm')}>
          <TextInput
            style={styles.input}
            value={confirm}
            onChangeText={setConfirm}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            importantForAutofill="yes"
            placeholder="••••••••"
            placeholderTextColor={colors.textDim}
            testID="setup-confirm"
          />
        </Field>

        <Field icon="layers" label={t('setup_org')}>
          <TextInput
            style={styles.input}
            value={orgName}
            onChangeText={setOrgName}
            autoCapitalize="words"
            autoCorrect={false}
            placeholder="Homelab"
            placeholderTextColor={colors.textDim}
            testID="setup-org"
          />
        </Field>

        <Field icon="serverNetwork" label={t('setup_site')}>
          <TextInput
            style={styles.input}
            value={siteName}
            onChangeText={setSiteName}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="oracle-vps"
            placeholderTextColor={colors.textDim}
            testID="setup-site"
          />
        </Field>

        {error ? <ErrorBanner message={error} /> : null}
        {step ? <Text style={styles.step}>{step}</Text> : null}

        <Button
          label={t('setup_submit')}
          icon="shield-check"
          loading={busy}
          disabled={busy}
          onPress={() => void onSubmit()}
          style={{ marginTop: 16 }}
          testID="setup-submit"
        />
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
  icon: 'key' | 'server' | 'lock' | 'layers' | 'serverNetwork';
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
