import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { Text } from './Text';
import { useSettings } from '../state/SettingsContext';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

interface Props {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  title?: string;
  subtitle?: string;
  error?: string | null;
  busy?: boolean;
}

const ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'back'],
];

export function PinPad({ value, onChange, length = 4, title, subtitle, error, busy = false }: Props) {
  const { t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  function press(key: string) {
    if (busy) return;
    if (key === 'back') {
      if (value.length > 0) onChange(value.slice(0, -1));
      return;
    }
    if (key && value.length < length) onChange(value + key);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.lockCircle}>
        <Icon name="lock" size={26} color={colors.accent} />
      </View>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <View style={styles.dots}>
        {Array.from({ length }).map((_, i) => (
          <View key={i} style={[styles.dot, i < value.length && styles.dotFilled]} />
        ))}
      </View>
      <View style={styles.errorSlot}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {ROWS.map((row, ri) => (
        <View key={ri} style={styles.row}>
          {row.map((key, ki) =>
            key ? (
              <Pressable
                key={ki}
                onPress={() => press(key)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={key === 'back' ? t('applock_backspace') : key}
                style={({ pressed }) => [styles.key, pressed && styles.keyPressed, busy && styles.keyDisabled]}
                testID={key === 'back' ? 'pin-backspace' : `pin-${key}`}
              >
                {key === 'back' ? (
                  <Icon name="close" size={18} color={colors.text} />
                ) : (
                  <Text style={styles.keyText}>{key}</Text>
                )}
              </Pressable>
            ) : (
              <View key={ki} style={styles.keyPlaceholder} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: { alignItems: 'center', paddingHorizontal: 24 },
    lockCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 10,
    },
    title: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
    subtitle: { color: colors.textDim, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
    dots: { flexDirection: 'row', gap: 14, marginTop: 18 },
    dot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: colors.textMuted,
      backgroundColor: 'transparent',
    },
    dotFilled: { backgroundColor: colors.accent, borderColor: colors.accent },
    errorSlot: { minHeight: 24, justifyContent: 'center', marginTop: 8 },
    error: { color: colors.red, fontSize: 12, textAlign: 'center' },
    row: { flexDirection: 'row', gap: 16, marginTop: 10 },
    key: {
      width: 58,
      height: 58,
      borderRadius: 29,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    keyPressed: { backgroundColor: colors.surfaceAlt, opacity: 0.8 },
    keyDisabled: { opacity: 0.5 },
    keyPlaceholder: { width: 58, height: 58 },
    keyText: { color: colors.text, fontSize: 22, fontWeight: '700' },
  });
