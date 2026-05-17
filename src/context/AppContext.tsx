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
  pushLog: (type: SyncLog['type'], message: string) => void;
  setLoggedIn: (value: boolean) => void;
  setFullName: (name: string) => void;
  setUserEmail: (email: string) => void;
  setUserRoles: (roles: string[]) => void;
  retryConnection: () => Promise<void>;
  logout: () => Promise<void>;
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
  pushLog: () => {},
  setLoggedIn: () => {},
  setFullName: () => {},
  setUserEmail: () => {},
  setUserRoles: () => {},
  retryConnection: async () => {},
  logout: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setLoggedIn] = useState(false);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [fullName, setFullName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [isSyncing] = useState(false);
  const [activeSeason, setActiveSeason] = useState<ActiveSeason | null>(null);
  const { isConnected, forceCheck } = useNetworkStatus();
  const prevConnected = useRef<boolean | null>(null);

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
    (async () => {
      await getDatabase();
      await preloadSounds();
      const auth = await getSid();
      if (auth) {
        setLoggedIn(true);
        const name = await getStoredFullName();
        const email = await getStoredUserEmail();
        const roles = await getStoredUserRoles();
        if (name) setFullName(name);
        if (email) setUserEmail(email);
        if (roles.length > 0) setUserRoles(roles);
      }
      setIsReady(true);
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

  // Refresh active season on login + whenever we come back online.
  useEffect(() => {
    if (isReady && isLoggedIn) refreshActiveSeason();
  }, [isReady, isLoggedIn, refreshActiveSeason]);
  useEffect(() => {
    if (isConnected && isReady && isLoggedIn) refreshActiveSeason();
  }, [isConnected, isReady, isLoggedIn, refreshActiveSeason]);

  const logout = useCallback(async () => {
    await clearAuthStorage();
    setLoggedIn(false);
    setFullName('');
    setUserEmail('');
    setUserRoles([]);
  }, []);

  useEffect(() => {
    registerAuthFailureHandler(() => logout());
  }, [logout]);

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
        pushLog,
        setLoggedIn,
        setFullName,
        setUserEmail,
        setUserRoles,
        retryConnection,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
