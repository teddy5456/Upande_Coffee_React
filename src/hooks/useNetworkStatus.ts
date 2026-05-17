import { useState, useEffect, useRef, useCallback } from 'react';
import * as Network from 'expo-network';
import { AppState, AppStateStatus } from 'react-native';
import { getApiUrl } from '../database/settings';

const ONLINE_INTERVAL = 12_000;
const OFFLINE_INTERVAL = 8_000;
const FAILURE_THRESHOLD = 2;
const PROBE_TIMEOUT_MS = 4_000;

let _consecutiveFailures = 0;
let _forcedOffline = false;
let _setConnectedFn: ((v: boolean) => void) | null = null;
let _forceCheckFn: (() => void) | null = null;

export function notifyNetworkSuccess(): void {
  _consecutiveFailures = 0;
  if (_forcedOffline) {
    _forcedOffline = false;
    _setConnectedFn?.(true);
  }
}

export function notifyNetworkError(): void {
  _consecutiveFailures++;
  if (_consecutiveFailures >= FAILURE_THRESHOLD && !_forcedOffline) {
    _forcedOffline = true;
    _setConnectedFn?.(false);
  }
  _forceCheckFn?.();
}

async function probeServer(): Promise<boolean> {
  try {
    let base = await getApiUrl();
    if (!base) return false;
    if (!base.startsWith('http')) base = `https://${base}`;
    base = base.replace(/\/+$/, '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      await fetch(base, { method: 'HEAD', signal: controller.signal });
      clearTimeout(timer);
      return true;
    } catch {
      clearTimeout(timer);
      return false;
    }
  } catch {
    return false;
  }
}

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState(true);
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    _setConnectedFn = (v) => { if (mountedRef.current) setIsConnected(v); };
    return () => { _setConnectedFn = null; };
  }, []);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const scheduleNextRef = useRef<(connected: boolean) => void>(() => {});

  const check = useCallback(async (): Promise<boolean> => {
    if (appState.current !== 'active') return false;

    if (_forcedOffline) {
      const reachable = await probeServer();
      if (reachable) {
        _forcedOffline = false;
        _consecutiveFailures = 0;
      }
      if (mountedRef.current) setIsConnected(reachable);
      return reachable;
    }

    try {
      const state = await Network.getNetworkStateAsync();
      const connected = state.isConnected === true && state.isInternetReachable !== false;
      if (mountedRef.current) setIsConnected(connected);
      return connected;
    } catch {
      if (mountedRef.current) setIsConnected(false);
      return false;
    }
  }, []);

  const scheduleNext = useCallback((connected: boolean) => {
    clearTimer();
    if (!mountedRef.current) return;
    const delay = connected ? ONLINE_INTERVAL : OFFLINE_INTERVAL;
    timerRef.current = setTimeout(async () => {
      const result = await check();
      scheduleNextRef.current(result);
    }, delay);
  }, [check]);

  useEffect(() => { scheduleNextRef.current = scheduleNext; }, [scheduleNext]);

  const forceCheck = useCallback(async () => {
    clearTimer();
    const result = await check();
    scheduleNextRef.current(result);
  }, [check]);

  useEffect(() => {
    _forceCheckFn = forceCheck;
    return () => { _forceCheckFn = null; };
  }, [forceCheck]);

  useEffect(() => {
    mountedRef.current = true;

    const handleAppStateChange = (nextState: AppStateStatus) => {
      const prev = appState.current;
      appState.current = nextState;
      if (prev !== 'active' && nextState === 'active') {
        forceCheck();
      } else if (nextState === 'background' || nextState === 'inactive') {
        clearTimer();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    let networkListener: { remove: () => void } | null = null;
    try {
      networkListener = Network.addNetworkStateListener(() => {
        if (mountedRef.current) forceCheck();
      });
    } catch {}

    (async () => {
      const result = await check();
      scheduleNextRef.current(result);
    })();

    return () => {
      mountedRef.current = false;
      clearTimer();
      subscription.remove();
      networkListener?.remove();
    };
  }, [check, forceCheck]);

  return { isConnected, forceCheck };
}
