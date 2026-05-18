import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Biometric from '../services/biometric';
import { useApp } from '../context/AppContext';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';

/**
 * Shown on app launch when biometric is enabled AND a session sid exists in
 * the local store. Successful biometric → unlock. User can also fall back to
 * "Use password" to log in again (which clears the sid and lands them on the
 * LoginScreen).
 */
export default function BiometricLockScreen() {
  const { fullName, userEmail, setBiometricLocked, logout } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasHardware, setHasHardware] = useState<boolean | null>(null);

  const attempt = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (!Biometric.isModuleAvailable()) {
        // Bundle was OTA-shipped to an older binary without the native
        // module. Don't strand the user — auto-unlock and prompt them to
        // re-enable biometric after rebuilding.
        setBiometricLocked(false);
        return;
      }
      const compat = await Biometric.hasHardware();
      setHasHardware(compat);
      const enrolled = compat && (await Biometric.isEnrolled());
      if (!compat || !enrolled) {
        setError(
          compat
            ? 'No fingerprint or face is enrolled on this device. Use your password.'
            : "This device doesn't support biometric unlock. Use your password."
        );
        return;
      }
      const res = await Biometric.authenticate({
        promptMessage: 'Unlock Kahawa Trail',
        fallbackLabel: 'Use password',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (res.success) {
        setBiometricLocked(false);
      } else if (res.error === 'user_cancel' || res.error === 'system_cancel') {
        // user explicitly cancelled — leave the screen up so they can retry
        setError('Authentication cancelled.');
      } else {
        setError('Authentication failed. Try again.');
      }
    } catch (e: any) {
      setError(e?.message ?? 'Authentication error');
    } finally {
      setBusy(false);
    }
  }, [setBiometricLocked]);

  // Auto-trigger the prompt on mount so the user lands on the OS dialog
  // rather than an empty screen they have to tap.
  useEffect(() => { attempt(); }, [attempt]);

  const initials =
    (fullName || userEmail || '?')
      .split(/[\s@]/)
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.greeting}>Welcome back</Text>
        <Text style={styles.name}>{fullName || userEmail}</Text>

        <View style={styles.fingerprintCircle}>
          <Ionicons name="finger-print" size={48} color={colors.text} />
        </View>

        <Text style={styles.hint}>
          {hasHardware === false
            ? 'Use your password to continue.'
            : 'Use your fingerprint or face to unlock Kahawa Trail.'}
        </Text>

        {error ? (
          <View style={styles.errBox}>
            <Ionicons name="alert-circle" size={14} color={colors.error} />
            <Text style={styles.errText}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.unlockBtn, busy && { opacity: 0.7 }]}
          onPress={attempt}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="finger-print" size={18} color="#fff" />
              <Text style={styles.unlockText}>Unlock</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={logout} style={styles.signOutBtn} activeOpacity={0.7}>
          <Text style={styles.signOutText}>Use password instead</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  card: {
    width: '100%', maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xxl,
    alignItems: 'center',
    ...shadow.md,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.textOnPrimary },
  greeting: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary },
  name: {
    fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text,
    marginTop: 4, marginBottom: spacing.xl, textAlign: 'center', letterSpacing: -0.3,
  },
  fingerprintCircle: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: colors.surfaceAlt,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.lg,
  },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: spacing.lg },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginBottom: spacing.md, alignSelf: 'stretch' },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.error },
  unlockBtn: {
    width: '100%',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
  },
  unlockText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
  signOutBtn: { paddingVertical: spacing.md, marginTop: spacing.xs },
  signOutText: { fontFamily: fontFamily.medium, fontSize: fontSize.sm, color: colors.textMuted },
});
