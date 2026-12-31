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

const KEY_PIN = 'pangolin.lockPin';

function pinsMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface AppLockValue {
  ready: boolean;
  enabled: boolean;
  locked: boolean;
  verifyPin: (pin: string) => Promise<boolean>;
  unlock: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  clearPin: () => Promise<void>;
  lock: () => void;
}

const AppLockContext = createContext<AppLockValue | null>(null);

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const enabledRef = useRef(false);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    let alive = true;
    SecureStore.getItemAsync(KEY_PIN)
      .then((pin) => {
        if (!alive) return;
        const has = !!pin;
        setEnabled(has);
        setLocked(has);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && enabledRef.current) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const verifyPin = useCallback(async (pin: string): Promise<boolean> => {
    try {
      const stored = await SecureStore.getItemAsync(KEY_PIN);
      return !!stored && pinsMatch(stored, pin);
    } catch {
      return false;
    }
  }, []);

  const unlock = useCallback(
    async (pin: string): Promise<boolean> => {
      const ok = await verifyPin(pin);
      if (ok) setLocked(false);
      return ok;
    },
    [verifyPin],
  );

  const setPin = useCallback(async (pin: string): Promise<void> => {
    await SecureStore.setItemAsync(KEY_PIN, pin);
    setEnabled(true);
    setLocked(false);
  }, []);

  const clearPin = useCallback(async (): Promise<void> => {
    await SecureStore.deleteItemAsync(KEY_PIN);
    setEnabled(false);
    setLocked(false);
  }, []);

  const lock = useCallback(() => {
    if (enabledRef.current) setLocked(true);
  }, []);

  const value = useMemo<AppLockValue>(
    () => ({ ready, enabled, locked, verifyPin, unlock, setPin, clearPin, lock }),
    [ready, enabled, locked, verifyPin, unlock, setPin, clearPin, lock],
  );

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

export function useAppLock(): AppLockValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error('useAppLock must be used inside AppLockProvider');
  return ctx;
}
