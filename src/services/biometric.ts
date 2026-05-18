/**
 * Safe wrapper around expo-local-authentication.
 *
 * Background: expo-local-authentication is a native module. Its JS shim
 * calls into a native binary that has to be compiled into the running APK.
 * If the OTA JS bundle loads the shim on an APK that doesn't ship the
 * native side, the failure can manifest as a native-layer crash that JS
 * cannot catch — that's what was force-closing the Settings screen.
 *
 * Detection strategy (in order):
 *
 *   1. `expo-modules-core.requireOptionalNativeModule('ExpoLocalAuthentication')`
 *      This is the official way to probe an Expo-module native binding
 *      without throwing. Returns null when the native side is missing.
 *      Works for modules registered with expo-modules-core (SDK 50+),
 *      which includes expo-local-authentication.
 *
 *   2. Legacy `NativeModules.ExpoLocalAuthentication` (older bridge).
 *
 *   3. `TurboModuleRegistry.get('ExpoLocalAuthentication')` (new RN arch).
 *
 * Only if one of these confirms the native module is present do we
 * `require('expo-local-authentication')`. That keeps users on OTA-only
 * (older APK without the native binary) safe while still enabling the
 * feature for users who've installed a rebuilt APK.
 */
import { NativeModules } from 'react-native';

let _module: any = null;
let _attempted = false;

function nativeRegistered(): boolean {
  // 1) Preferred path — expo-modules-core's official "optional" probe.
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const core = require('expo-modules-core');
    if (core && typeof core.requireOptionalNativeModule === 'function') {
      const native = core.requireOptionalNativeModule('ExpoLocalAuthentication');
      if (native) return true;
    }
  } catch {
    // expo-modules-core may not expose requireOptionalNativeModule on
    // every SDK — fall through to the next probe.
  }

  // 2) Legacy bridge — still useful on older Expo SDKs.
  try {
    if (NativeModules && (NativeModules as any).ExpoLocalAuthentication) return true;
  } catch {}

  // 3) TurboModule registry — for new RN architecture builds.
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native');
    const reg = rn?.TurboModuleRegistry;
    if (reg && typeof reg.get === 'function') {
      if (reg.get('ExpoLocalAuthentication')) return true;
    }
  } catch {}

  return false;
}

function getModule(): any {
  if (_attempted) return _module;
  _attempted = true;
  if (!nativeRegistered()) return null;
  try {
    _module = require('expo-local-authentication');
    if (!_module || typeof _module.hasHardwareAsync !== 'function') {
      _module = null;
    }
  } catch {
    _module = null;
  }
  return _module;
}

export function isModuleAvailable(): boolean {
  return getModule() !== null;
}

export async function hasHardware(): Promise<boolean> {
  const m = getModule();
  if (!m) return false;
  try {
    return await m.hasHardwareAsync();
  } catch {
    return false;
  }
}

export async function isEnrolled(): Promise<boolean> {
  const m = getModule();
  if (!m) return false;
  try {
    return await m.isEnrolledAsync();
  } catch {
    return false;
  }
}

export interface BiometricAuthOptions {
  promptMessage?: string;
  cancelLabel?: string;
  fallbackLabel?: string;
  disableDeviceFallback?: boolean;
}

export interface BiometricAuthResult {
  success: boolean;
  /** 'user_cancel' | 'system_cancel' | 'authentication_failed' | 'biometric_unavailable' | other */
  error?: string;
}

export async function authenticate(opts: BiometricAuthOptions = {}): Promise<BiometricAuthResult> {
  const m = getModule();
  if (!m) return { success: false, error: 'biometric_unavailable' };
  try {
    const res = await m.authenticateAsync(opts);
    return { success: !!res?.success, error: res?.error };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'auth_failed' };
  }
}
