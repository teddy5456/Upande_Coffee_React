import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { getDatabase } from '../database/database';
import {
  getSid,
  clearAuth as clearAuthStorage,
  getFullName as getStoredFullName,
  getUserEmail as getStoredUserEmail,
  getUserRoles as getStoredUserRoles,
} from '../database/settings';
import { registerAuthFailureHandler, getActiveSeason } from '../services/api';
import { syncPendingHarvestScans } from '../services/harvest_sync';
import { getPendingCount } from '../database/harvest_queue';
import { getBiometricEnabled, setBiometricEnabled as storeBiometricEnabled } from '../database/settings';
import { preloadSounds, unloadSounds } from '../utils/feedback';
import { ActiveSeason } from '../types';

export interface SyncLog {
  id: string;
  type: 'error' | 'success' | 'warning' | 'info';
  message: string;
  time: string;
}

interface AppContextType {
  isReady: boolean;
  isLoggedIn: boolean;
  isHarvestManager: boolean;
  isHarvestUser: boolean;
  userRoles: string[];
  fullName: string;
  userEmail: string;
  isConnected: boolean;
  isSyncing: boolean;
  logs: SyncLog[];
  activeSeason: ActiveSeason | null;
  refreshActiveSeason: () => Promise<void>;
  pendingScans: number;
  refreshPendingScans: () => Promise<void>;
  triggerHarvestSync: () => Promise<void>;
  biometricEnabled: boolean;
  setBiometricEnabledPersisted: (on: boolean) => Promise<void>;
  biometricLocked: boolean;
  setBiometricLocked: (v: boolean) => void;
  pushLog: (type: SyncLog['type'], message: string) => void;
  setLoggedIn: (value: boolean) => void;
  setFullName: (name: string) => void;
  setUserEmail: (email: string) => void;
  setUserRoles: (roles: string[]) => void;
  retryConnection: () => Promise<void>;
  logout: () => Promise<void>;
  forgetDevice: () => Promise<void>;
}

const AppContext = createContext<AppContextType>({
  isReady: false,
  isLoggedIn: false,
  isHarvestManager: false,
  isHarvestUser: false,
  userRoles: [],
  fullName: '',
  userEmail: '',
  isConnected: true,
  isSyncing: false,
  logs: [],
  activeSeason: null,
  refreshActiveSeason: async () => {},
  pendingScans: 0,
  refreshPendingScans: async () => {},
  triggerHarvestSync: async () => {},
  biometricEnabled: false,
  setBiometricEnabledPersisted: async () => {},
  biometricLocked: false,
  setBiometricLocked: () => {},
  pushLog: () => {},
  setLoggedIn: () => {},
  setFullName: () => {},
  setUserEmail: () => {},
  setUserRoles: () => {},
  retryConnection: async () => {},
  logout: async () => {},
  forgetDevice: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setLoggedIn] = useState(false);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [fullName, setFullName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeSeason, setActiveSeason] = useState<ActiveSeason | null>(null);
  const [pendingScans, setPendingScans] = useState(0);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  // biometricLocked starts true on launch only if a session sid is found
  // AND biometric is enabled — otherwise the lock screen never shows.
  const [biometricLocked, setBiometricLocked] = useState(false);
  const { isConnected, forceCheck } = useNetworkStatus();
  const prevConnected = useRef<boolean | null>(null);
  const syncInProgress = useRef(false);

  const isHarvestManager = userRoles.some(
    (r) => r === 'System Manager' || r.toLowerCase().includes('coffee harvest manager')
  );
  const isHarvestUser = userRoles.some((r) => r.toLowerCase().includes('coffee harvest')) || isHarvestManager;

  const pushLog = useCallback((type: SyncLog['type'], message: string) => {
    const entry: SyncLog = {
      id: `${Date.now()}-${Math.random()}`,
      type,
      message,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setLogs((prev) => [entry, ...prev].slice(0, 50));
  }, []);

  useEffect(() => {
    // Mount-time init. Every step is wrapped so a single failure can't
    // strand the user on the boot spinner — `setIsReady(true)` lives in a
    // `finally` so the navigator always renders eventually.
    (async () => {
      try {
        try { await getDatabase(); } catch (e) { console.warn('init: getDatabase', e); }
        try { await preloadSounds(); } catch (e) { console.warn('init: preloadSounds', e); }

        let auth: string | null = null;
        try { auth = await getSid(); } catch (e) { console.warn('init: getSid', e); }

        let bio = false;
        try { bio = await getBiometricEnabled(); } catch (e) { console.warn('init: getBiometricEnabled', e); }
        setBiometricEnabledState(bio);

        if (auth) {
          setLoggedIn(true);
          try {
            const name = await getStoredFullName();
            if (name) setFullName(name);
          } catch (e) { console.warn('init: getStoredFullName', e); }
          try {
            const email = await getStoredUserEmail();
            if (email) setUserEmail(email);
          } catch (e) { console.warn('init: getStoredUserEmail', e); }
          try {
            const roles = await getStoredUserRoles();
            if (roles.length > 0) setUserRoles(roles);
          } catch (e) { console.warn('init: getStoredUserRoles', e); }
          // Lock the app behind the fingerprint/face prompt only when both
          // biometric is enabled AND we already have a session — otherwise
          // we'd lock new users out before they even sign in.
          if (bio) setBiometricLocked(true);
        }
      } finally {
        setIsReady(true);
      }
    })();
    return () => { unloadSounds(); };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    if (prevConnected.current === null) {
      prevConnected.current = isConnected;
      return;
    }
    if (prevConnected.current !== isConnected) {
      if (!isConnected) pushLog('warning', 'Went offline');
      else pushLog('info', 'Back online');
      prevConnected.current = isConnected;
    }
  }, [isConnected, isReady, pushLog]);

  const retryConnection = useCallback(async () => {
    pushLog('info', 'Checking connection…');
    await forceCheck();
  }, [forceCheck, pushLog]);

  const refreshActiveSeason = useCallback(async () => {
    try {
      const s = await getActiveSeason();
      setActiveSeason(s);
    } catch {
      // Endpoint may not be deployed yet on older servers — fail silently.
    }
  }, []);

  const refreshPendingScans = useCallback(async () => {
    try {
      setPendingScans(await getPendingCount());
    } catch {
      // ignore — DB read failures shouldn't break the UI
    }
  }, []);

  const triggerHarvestSync = useCallback(async () => {
    if (syncInProgress.current) return;
    syncInProgress.current = true;
    setIsSyncing(true);
    try {
      const r = await syncPendingHarvestScans();
      if (r.synced > 0) {
        pushLog('success', `Synced ${r.synced} scan${r.synced === 1 ? '' : 's'}`);
      }
      if (r.failed > 0) {
        pushLog('error', `${r.failed} scan${r.failed === 1 ? '' : 's'} failed to sync`);
      }
      await refreshPendingScans();
    } catch (err: any) {
      pushLog('error', `Sync error: ${err?.message ?? 'unknown'}`);
    } finally {
      setIsSyncing(false);
      syncInProgress.current = false;
    }
  }, [pushLog, refreshPendingScans]);

  const setBiometricEnabledPersisted = useCallback(async (on: boolean) => {
    await storeBiometricEnabled(on);
    setBiometricEnabledState(on);
  }, []);

  // Refresh active season + pending-scan counter on login + reconnect.
  useEffect(() => {
    if (isReady && isLoggedIn) {
      refreshActiveSeason();
      refreshPendingScans();
    }
  }, [isReady, isLoggedIn, refreshActiveSeason, refreshPendingScans]);
  useEffect(() => {
    if (isConnected && isReady && isLoggedIn) {
      refreshActiveSeason();
      // Best-effort auto-sync when we come back online with queued scans
      getPendingCount().then((n) => {
        if (n > 0) triggerHarvestSync();
      });
    }
  }, [isConnected, isReady, isLoggedIn, refreshActiveSeason, triggerHarvestSync]);

  /**
   * Soft sign-out. Drops the user back to the LoginScreen but keeps the
   * stored session so a biometric tap (or fresh password sign-in) can
   * restore them quickly. Used for the drawer / settings 'Sign Out' button.
   *
   * Why not wipe sid here? Because users who set up biometric expect their
   * device to still recognise them after Sign Out — the fingerprint is the
   * gate. To fully unauthorize the device we expose `forgetDevice` below.
   */
  const logout = useCallback(async () => {
    setLoggedIn(false);
    setBiometricLocked(false);
  }, []);

  /**
   * Hard sign-out. Wipes the saved session, name/email/roles, and disables
   * biometric. Use this when handing the phone to a different harvest clerk
   * or when actually leaving the device.
   */
  const forgetDevice = useCallback(async () => {
    await clearAuthStorage();
    await storeBiometricEnabled(false);
    setBiometricEnabledState(false);
    setBiometricLocked(false);
    setLoggedIn(false);
    setFullName('');
    setUserEmail('');
    setUserRoles([]);
  }, []);

  useEffect(() => {
    // 401 from the server means the stored sid no longer works — that's a
    // hard auth failure, so call forgetDevice (drops sid + biometric).
    registerAuthFailureHandler(() => forgetDevice());
  }, [forgetDevice]);

  return (
    <AppContext.Provider
      value={{
        isReady,
        isLoggedIn,
        isHarvestManager,
        isHarvestUser,
        userRoles,
        fullName,
        userEmail,
        isConnected,
        isSyncing,
        logs,
        activeSeason,
        refreshActiveSeason,
        pendingScans,
        refreshPendingScans,
        triggerHarvestSync,
        biometricEnabled,
        setBiometricEnabledPersisted,
        biometricLocked,
        setBiometricLocked,
        pushLog,
        setLoggedIn,
        setFullName,
        setUserEmail,
        setUserRoles,
        retryConnection,
        logout,
        forgetDevice,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
