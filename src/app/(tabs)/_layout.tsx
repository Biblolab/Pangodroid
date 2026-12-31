import React from 'react';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { useSettings } from '../../state/SettingsContext';
import { font } from '../../theme';
import { useTheme } from '../../theme/styles';

const tabIcon = (name: IconName) => {
  function TabBarIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} size={size ?? 18} color={String(color)} />;
  }
  return TabBarIcon;
};

export default function TabsLayout() {
  const { t } = useSettings();
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: font.bold, fontSize: 15 },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: font.regular, fontSize: 10 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('nav_resources'), tabBarIcon: tabIcon('server') }}
      />
      <Tabs.Screen
        name="requests"
        options={{ title: t('nav_requests'), tabBarIcon: tabIcon('list') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t('nav_settings'), tabBarIcon: tabIcon('cog') }}
      />
    </Tabs>
  );
}
