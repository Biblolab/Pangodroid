import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  clearLockout,
  hashPin,
  isHashedPin,
  isLockedOut,
  normalizeLockout,
  registerFailedAttempt,
  verifyPin as verifyPinValue,
  type PinLockoutState,
} from '../utils/pinSecurity';

const KEY_PIN = 'pangolin.lockPin';
const KEY_LOCKOUT = 'pangolin.lockout';

interface AppLockValue {
  ready: boolean;
  enabled: boolean;
  locked: boolean;
  lockoutUntil: number;
  verifyPin: (pin: string) => Promise<boolean>;
  unlock: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  clearPin: () => Promise<void>;
  lock: () => void;
}

const AppLockContext = createContext<AppLockValue | null>(null);

function parseLockout(raw: string | null): PinLockoutState {
  if (!raw) return clearLockout();
  try {
    const parsed = JSON.parse(raw) as Partial<PinLockoutState>;
    if (typeof parsed.failed !== 'number' || typeof parsed.until !== 'number') return clearLockout();
    return normalizeLockout({ failed: parsed.failed, until: parsed.until }, Date.now());
  } catch {
    return clearLockout();
  }
}

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lockoutUntil, setLockoutUntil] = useState(0);
  const enabledRef = useRef(false);
  const lockoutRef = useRef<PinLockoutState>(clearLockout());

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const persistLockout = useCallback(async (state: PinLockoutState) => {
    lockoutRef.current = state;
    setLockoutUntil(state.until);
    try {
      if (state.failed === 0 && state.until === 0) {
        await SecureStore.deleteItemAsync(KEY_LOCKOUT);
      } else {
        await SecureStore.setItemAsync(KEY_LOCKOUT, JSON.stringify(state));
      }
    } catch {
      // Keep the in-memory state even if SecureStore fails.
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          let pin = await SecureStore.getItemAsync(KEY_PIN);
          if (pin && !isHashedPin(pin)) {
            const migrated = hashPin(pin);
            await SecureStore.setItemAsync(KEY_PIN, migrated);
            pin = migrated;
          }
          const state = parseLockout(await SecureStore.getItemAsync(KEY_LOCKOUT));
          lockoutRef.current = state;
          if (!alive) return;
          setLockoutUntil(state.until);
          setEnabled(!!pin);
          setLocked(!!pin);
          if (state.failed === 0 && state.until === 0) {
            await SecureStore.deleteItemAsync(KEY_LOCKOUT).catch(() => {});
          }
        } catch {
          // If storage fails the app still opens with the lock disabled.
        } finally {
          if (alive) setReady(true);
        }
      })();
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && enabledRef.current) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const verifyPin = useCallback(
    async (pin: string): Promise<boolean> => {
      try {
        const now = Date.now();
        const current = normalizeLockout(lockoutRef.current, now);
        if (isLockedOut(current, now)) {
          lockoutRef.current = current;
          setLockoutUntil(current.until);
          return false;
        }
        const stored = await SecureStore.getItemAsync(KEY_PIN);
        if (!stored) return false;

        if (verifyPinValue(pin, stored)) {
          if (!isHashedPin(stored)) {
            await SecureStore.setItemAsync(KEY_PIN, hashPin(pin)).catch(() => {});
          }
          if (current.failed !== 0 || current.until !== 0) {
            await persistLockout(clearLockout());
          }
          return true;
        }

        const next = registerFailedAttempt(current, now);
        await persistLockout(next);
        return false;
      } catch {
        return false;
      }
    },
    [persistLockout],
  );

  const unlock = useCallback(
    async (pin: string): Promise<boolean> => {
      const ok = await verifyPin(pin);
      if (ok) setLocked(false);
      return ok;
    },
    [verifyPin],
  );

  const setPin = useCallback(
    async (pin: string): Promise<void> => {
      await SecureStore.setItemAsync(KEY_PIN, hashPin(pin));
      await persistLockout(clearLockout());
      setEnabled(true);
      setLocked(false);
    },
    [persistLockout],
  );

  const clearPin = useCallback(async (): Promise<void> => {
    await SecureStore.deleteItemAsync(KEY_PIN).catch(() => {});
    await persistLockout(clearLockout());
    setEnabled(false);
    setLocked(false);
  }, [persistLockout]);

  const lock = useCallback(() => {
    if (enabledRef.current) setLocked(true);
  }, []);

  const value = useMemo<AppLockValue>(
    () => ({ ready, enabled, locked, lockoutUntil, verifyPin, unlock, setPin, clearPin, lock }),
    [ready, enabled, locked, lockoutUntil, verifyPin, unlock, setPin, clearPin, lock],
  );

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

export function useAppLock(): AppLockValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error('useAppLock must be used inside AppLockProvider');
  return ctx;
}
