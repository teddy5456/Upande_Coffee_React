/**
 * Safe wrapper around expo-local-authentication.
 *
 * expo-local-authentication is a *native* module — its JS shim calls into a
 * native binary that has to be compiled into the APK. If a user gets a new
 * JS bundle via OTA but their installed APK predates the native module,
 * `import 'expo-local-authentication'` itself throws on evaluation and the
 * whole bundle fails to launch (expo-updates then auto-rolls back).
 *
 * To avoid that, we lazy-require the module inside a try/catch. If the
 * native side is missing we set _module = null and every wrapper below
 * returns a safe default. The Settings toggle uses `isModuleAvailable()`
 * to show a "Rebuild the app" hint instead of crashing.
 */

let _module: any = null;
let _attempted = false;

function getModule(): any {
  if (_attempted) return _module;
  _attempted = true;
  try {
    // require (not import) so the resolution happens at call time, not
    // module evaluation. Wrapped in try/catch so a missing native module
    // doesn't crash the JS bundle.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    _module = require('expo-local-authentication');
    // Some platforms return an object whose function calls throw. Verify
    // that the expected function exists before considering the module live.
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
