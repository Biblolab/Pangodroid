import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from './PinPad';
import { useSettings } from '../state/SettingsContext';
import { useAppLock } from '../state/AppLockContext';
import type { Palette } from '../theme/palettes';
import { useThemedStyles } from '../theme/styles';

export function LockScreen() {
  const { locked, unlock, lockoutUntil } = useAppLock();
  const { t } = useSettings();
  const styles = useThemedStyles(makeStyles);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const remainingMs = lockoutUntil > now ? lockoutUntil - now : 0;
  const waitSeconds = Math.ceil(remainingMs / 1000);

  async function handleChange(next: string) {
    setPin(next);
    setError(null);
    if (next.length !== 4 || busy || waitSeconds > 0) return;
    setBusy(true);
    const ok = await unlock(next);
    if (!ok) {
      setError(t('applock_wrong'));
      setPin('');
    }
    setBusy(false);
  }

  return (
    <Modal visible={locked} animationType="fade" onRequestClose={() => {}}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <PinPad
            value={pin}
            onChange={(next) => void handleChange(next)}
            title={t('applock_unlockTitle')}
            subtitle={t('applock_unlockSubtitle')}
            error={waitSeconds > 0 ? t('applock_lockedOut', { seconds: waitSeconds }) : error}
            busy={busy || waitSeconds > 0}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 24 },
  });
