/**
 * Safe wrapper around expo-local-authentication.
 *
 * Background: expo-local-authentication is a native module. Its JS shim
 * calls into a native binary that has to be compiled into the running APK.
 * Loading the shim (`require('expo-local-authentication')`) is risky when
 * the native side is missing:
 *
 *   - On some Expo SDK versions a missing native module raises a JS error
 *     at module-evaluation time — our try/catch catches that.
 *   - On other devices / Android builds the failure happens in native code
 *     while expo-modules-core probes the registry, producing a native crash
 *     that JS can NOT catch. The app process dies. That's what was crashing
 *     the Settings screen for users running the OTA bundle on top of an APK
 *     that predates the biometric feature.
 *
 * The safe path is to check the native module registry FIRST and only
 * `require()` the shim if 'ExpoLocalAuthentication' is registered with
 * either the legacy bridge (NativeModules) or the TurboModule registry.
 * Until the APK includes the native module, both will be empty and we
 * never touch the JS shim.
 */
import { NativeModules } from 'react-native';

let _module: any = null;
let _attempted = false;

/**
 * Returns true iff the expo-local-authentication native module is present
 * in the running APK. Detects both legacy bridge modules and TurboModules.
 * Never throws — failure modes all collapse to `false`.
 */
function nativeRegistered(): boolean {
  try {
    if (NativeModules && (NativeModules as any).ExpoLocalAuthentication) return true;
  } catch {
    // Reading the property can throw in some debug bridge configurations.
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native');
    const reg = rn?.TurboModuleRegistry;
    if (reg && typeof reg.get === 'function') {
      if (reg.get('ExpoLocalAuthentication')) return true;
    }
  } catch {
    // TurboModuleRegistry isn't exported on older versions — that's fine.
  }
  return false;
}

function getModule(): any {
  if (_attempted) return _module;
  _attempted = true;
  // Don't even attempt the require() unless the APK contains the native
  // binary — that's the change that prevents the native crash on devices
  // running the OTA bundle on top of an older APK.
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
