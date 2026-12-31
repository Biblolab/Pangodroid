import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useDialog } from '../../components/Dialog';
import { AppLockSettings } from '../../components/AppLockSettings';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import type { LangChoice } from '../../i18n/translations';
import { CHANGELOG } from '../../changelog';
import { alpha, radius } from '../../theme';
import { palettes, THEME_NAMES, themeMeta, type Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

export default function SettingsScreen() {
  const {
    settings,
    disconnect,
    client,
    t,
    langChoice,
    setLangChoice,
    themeName,
    setThemeName,
  } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const dialog = useDialog();
  const [testing, setTesting] = useState(false);

  async function testConnection() {
    if (!client || !settings) return;
    setTesting(true);
    try {
      const org = await client.getOrg(settings.orgId);
      dialog.alert({
        title: t('settings_testOk'),
        message: t('settings_connectedOne', { url: settings.baseUrl, env: org.name || settings.orgName }),
        tone: 'success',
      });
    } catch (e) {
      dialog.alert({
        title: t('settings_testFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    } finally {
      setTesting(false);
    }
  }

  function confirmDisconnect() {
    dialog.confirm({
      title: t('settings_confirmRemoveTitle'),
      message: t('settings_confirmRemoveMessage'),
      confirmLabel: t('settings_removeConfirm'),
      destructive: true,
      onConfirm: () => void disconnect(),
    });
  }

  const langLabel = (choice: LangChoice): string => {
    switch (choice) {
      case 'nb':
        return 'Norsk';
      case 'en':
        return 'English';
      case 'es':
        return 'Español';
      case 'fr':
        return 'Français';
      default:
        return t('settings_langSystem');
    }
  };

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
      <Text style={styles.groupTitle}>{t('settings_connection')}</Text>
      <View style={styles.card}>
        <Row label={t('pango_server')} value={settings?.baseUrl ?? '–'} />
        <Row label={t('pango_org')} value={settings?.orgName ?? '–'} />
        <Row label={t('pango_site')} value={settings?.siteName ?? t('pango_noSite')} />
        <Row label={t('pango_apiKey')} value={'…' + (settings?.apiKey?.slice(-8) ?? '')} />
        <Button
          label={t('settings_test')}
          icon="refresh"
          variant="secondary"
          loading={testing}
          onPress={() => void testConnection()}
          style={{ marginTop: 10 }}
        />
      </View>

      <AppLockSettings />

      <Text style={styles.groupTitle}>{t('settings_language')}</Text>
      <View style={styles.card}>
        <Text style={styles.note}>{t('settings_langNote')}</Text>
        {(['system', 'nb', 'en', 'es', 'fr'] as LangChoice[]).map((choice) => (
          <Button
            key={choice}
            label={langLabel(choice)}
            icon={langChoice === choice ? 'check' : undefined}
            variant={langChoice === choice ? 'primary' : 'secondary'}
            onPress={() => void setLangChoice(choice)}
            style={{ marginTop: 8 }}
            testID={`lang-${choice}`}
          />
        ))}
      </View>

      <Text style={styles.groupTitle}>{t('settings_appearance')}</Text>
      <View style={styles.card}>
        <Text style={styles.note}>{t('settings_themeNote')}</Text>
        {THEME_NAMES.map((name) => {
          const active = themeName === name;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => void setThemeName(name)}
              style={({ pressed }) => [
                styles.themeRow,
                active && styles.themeRowActive,
                pressed && styles.themeRowPressed,
              ]}
              testID={`theme-${name}`}
            >
              <View style={styles.swatches}>
                <View style={[styles.swatch, { backgroundColor: palettes[name].bg }]} />
                <View style={[styles.swatch, { backgroundColor: palettes[name].surface }]} />
                <View style={[styles.swatch, { backgroundColor: palettes[name].accent }]} />
              </View>
              <Text style={[styles.themeLabel, active && { color: colors.accent }]}>
                {themeMeta[name].label}
              </Text>
              {active ? <Icon name="check" size={16} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.groupTitle}>{t('settings_about')}</Text>
      <View style={styles.card}>
        <Row label={t('settings_version')} value={Constants.expoConfig?.version ?? '–'} />
        <Button
          label={t('settings_changelog')}
          icon="file"
          variant="secondary"
          onPress={() => dialog.info({ title: t('settings_changelogTitle'), body: CHANGELOG })}
          style={{ marginTop: 10 }}
        />
        <Text style={styles.about}>{t('settings_about1')}</Text>
        <Text style={styles.about}>{t('settings_about2')}</Text>
      </View>

      <Button
        label={t('settings_remove')}
        icon="trash"
        variant="danger"
        onPress={confirmDisconnect}
        style={{ marginTop: 20 }}
      />
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} selectable>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 48 },
  groupTitle: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 10,
  },
  row: { gap: 2 },
  rowLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  rowValue: { color: colors.text, fontSize: 14 },
  about: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  note: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  themeRowActive: { borderColor: alpha(colors.accent, 0.6), backgroundColor: alpha(colors.accent, 0.12) },
  themeRowPressed: { opacity: 0.75 },
  swatches: { flexDirection: 'row', gap: 3 },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1, borderColor: alpha(colors.textMuted, 0.5) },
  themeLabel: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
});
