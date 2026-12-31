import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Button } from './ui';
import { Icon } from './Icon';
import { PinPad } from './PinPad';
import { Text } from './Text';
import { useAppLock } from '../state/AppLockContext';
import { useSettings } from '../state/SettingsContext';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

type FlowMode = 'create' | 'change' | 'disable';
type Step = 'current' | 'new' | 'confirm';

export function AppLockSettings() {
  const { enabled } = useAppLock();
  const { t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [flow, setFlow] = useState<FlowMode | null>(null);

  return (
    <>
      <Text style={styles.groupTitle}>{t('applock_section')}</Text>
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.iconWrap}>
            <Icon name={enabled ? 'lock' : 'lockOpen'} size={18} color={colors.accent} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>{t('applock_title')}</Text>
            <Text style={styles.desc}>{t('applock_desc')}</Text>
          </View>
        </View>
        {!enabled ? (
          <Button
            label={t('applock_enable')}
            icon="lock"
            onPress={() => setFlow('create')}
            style={{ marginTop: 10 }}
            testID="applock-enable"
          />
        ) : (
          <>
            <Button
              label={t('applock_change')}
              icon="key"
              variant="secondary"
              onPress={() => setFlow('change')}
              style={{ marginTop: 10 }}
              testID="applock-change"
            />
            <Button
              label={t('applock_disable')}
              icon="lockOpen"
              variant="danger"
              onPress={() => setFlow('disable')}
              style={{ marginTop: 8 }}
              testID="applock-disable"
            />
          </>
        )}
      </View>
      {flow ? <PinFlow mode={flow} onCancel={() => setFlow(null)} onDone={() => setFlow(null)} /> : null}
    </>
  );
}

function PinFlow({ mode, onCancel, onDone }: { mode: FlowMode; onCancel: () => void; onDone: () => void }) {
  const { verifyPin, setPin, clearPin } = useAppLock();
  const { t } = useSettings();
  const styles = useThemedStyles(makeStyles);
  const [step, setStep] = useState<Step>(mode === 'create' ? 'new' : 'current');
  const [newPin, setNewPin] = useState('');
  const [pin, setPinValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title =
    step === 'current'
      ? t('applock_enterCurrent')
      : step === 'new'
        ? t('applock_enterNew')
        : t('applock_confirmNew');

  async function complete(value: string) {
    setBusy(true);
    setError(null);
    try {
      if (step === 'current') {
        const ok = await verifyPin(value);
        if (!ok) {
          setError(t('applock_wrong'));
          setPinValue('');
          return;
        }
        if (mode === 'disable') {
          await clearPin();
          onDone();
          return;
        }
        setStep('new');
        setPinValue('');
      } else if (step === 'new') {
        setNewPin(value);
        setStep('confirm');
        setPinValue('');
      } else {
        if (value !== newPin) {
          setError(t('applock_mismatch'));
          setStep('new');
          setNewPin('');
          setPinValue('');
          return;
        }
        await setPin(value);
        onDone();
      }
    } finally {
      setBusy(false);
    }
  }

  function handleChange(next: string) {
    setPinValue(next);
    setError(null);
    if (next.length === 4 && !busy) void complete(next);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel(); }}>
      <Pressable style={styles.backdrop} onPress={() => { if (!busy) onCancel(); }}>
        <Pressable style={styles.modalCard} onPress={() => {}}>
          <PinPad
            value={pin}
            onChange={handleChange}
            title={title}
            error={error}
            busy={busy}
          />
          <Button
            label={t('common_cancel')}
            variant="secondary"
            small
            disabled={busy}
            onPress={onCancel}
            style={styles.cancelButton}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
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
      borderRadius: 14,
      padding: 14,
    },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
    },
    icon: { color: colors.accent },
    headerText: { flex: 1 },
    title: { color: colors.text, fontSize: 14, fontWeight: '800' },
    desc: { color: colors.textDim, fontSize: 12, lineHeight: 17, marginTop: 2 },
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 16,
      paddingVertical: 20,
      paddingHorizontal: 12,
      alignItems: 'center',
    },
    cancelButton: { marginTop: 12 },
  });
