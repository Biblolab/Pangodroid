import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider, useSettings } from '../state/SettingsContext';
import { AppLockProvider, useAppLock } from '../state/AppLockContext';
import { LockScreen } from '../components/LockScreen';
import { DialogProvider } from '../components/Dialog';
import { font } from '../theme';
import { useTheme } from '../theme/styles';

const SPLASH_BG = '#0b1d3a';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [font.regular]: require('../../assets/fonts/JetBrainsMonoNerdFont-Regular.ttf'),
    [font.bold]: require('../../assets/fonts/JetBrainsMonoNerdFont-Bold.ttf'),
  });

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <DialogProvider>
          <AppLockProvider>
            <Root fontsLoaded={fontsLoaded} fontError={fontError} />
          </AppLockProvider>
        </DialogProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

function Root({ fontsLoaded, fontError }: { fontsLoaded: boolean; fontError: Error | null }) {
  const { ready } = useSettings();
  const { ready: lockReady } = useAppLock();

  React.useEffect(() => {
    if (fontError) {
      console.warn('[RootLayout] Could not load fonts:', fontError);
    }
  }, [fontError]);

  if (!ready || !lockReady || (!fontsLoaded && !fontError)) {
    return <View style={{ flex: 1, backgroundColor: SPLASH_BG }} />;
  }
  return <RootNavigator />;
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { t } = useSettings();
  const { locked } = useAppLock();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: font.bold, fontSize: 15 },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: t('setup_title') }} />
        <Stack.Screen name="signin" options={{ title: t('signin_title') }} />
        <Stack.Screen name="resource-new" options={{ title: t('resource_new_title') }} />
        <Stack.Screen name="resource-edit" options={{ title: t('resource_edit_title') }} />
        <Stack.Screen name="resource/[id]" options={{ title: t('resource_detail_title') }} />
        <Stack.Screen name="rule-edit" options={{ title: t('rule_edit_title') }} />
        <Stack.Screen name="target-edit" options={{ title: t('target_edit_title') }} />
      </Stack>
      {locked ? <LockScreen /> : null}
    </>
  );
}
