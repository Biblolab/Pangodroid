import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Button, ErrorBanner } from '../components/ui';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import { normalizeServerUrl, PangolinSetupClient } from '../api/pangolin';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

export default function ConnectScreen() {
  const { status, t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'connected') {
    return <Redirect href="/" />;
  }

  async function onContinue() {
    const raw = url.trim();
    if (!raw) return;
    setBusy(true);
    setError(null);
    try {
      const baseUrl = normalizeServerUrl(raw);
      const setup = new PangolinSetupClient({ baseUrl, timeoutMs: 12000 });
      const complete = await setup.isInitialSetupComplete();
      if (!complete) {
        router.push({ pathname: '/setup', params: { baseUrl } });
      } else {
        router.push({ pathname: '/signin', params: { baseUrl } });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.logoWrap}>
          <Icon name="network" size={48} color={colors.accent} />
        </View>
        <Text style={styles.title}>Pangodroid</Text>
        <Text style={styles.subtitle}>{t('pango_connect_subtitle')}</Text>

        <View style={styles.form}>
          <Text style={styles.label}>{t('connect_server')}</Text>
          <View style={styles.inputWrap}>
            <Icon name="server" size={17} color={colors.textDim} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={url}
              onChangeText={setUrl}
              placeholder="https://pangolin.example.com"
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              testID="pangolin-url"
            />
          </View>

          {error ? <ErrorBanner message={error} /> : null}

          <Button
            label={busy ? t('pango_checking') : t('pango_continue')}
            icon="arrowRight"
            loading={busy}
            disabled={!url.trim() || busy}
            onPress={() => void onContinue()}
            style={{ marginTop: 16 }}
            testID="pangolin-continue"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 24, paddingTop: 72, flexGrow: 1 },
    logoWrap: { alignItems: 'center', marginBottom: 4 },
    title: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '800',
      textAlign: 'center',
      marginTop: 8,
    },
    subtitle: {
      color: colors.textDim,
      fontSize: 14,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 20,
      paddingHorizontal: 12,
    },
    form: { marginTop: 32 },
    label: { color: colors.text, fontSize: 13, fontWeight: '700' },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      marginTop: 6,
    },
    inputIcon: { marginRight: 10 },
    input: {
      flex: 1,
      color: colors.text,
      paddingVertical: 12,
      fontSize: 15,
    },
  });
