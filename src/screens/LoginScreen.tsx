import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { loginToServer, fetchUserRoles } from '../services/api';
import {
  setSetting,
  getApiUrl,
  getUserEmail,
  setUserRoles as storeUserRoles,
  setSid,
  setCsrfToken,
  setFullName as storeFullName,
  setUserEmail as storeUserEmail,
  getSid,
  getBiometricEnabled,
} from '../database/settings';
import * as Biometric from '../services/biometric';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';

export default function LoginScreen() {
  const { setLoggedIn, setFullName, setUserEmail, setUserRoles } = useApp();
  const [serverUrl, setServerUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState<{ url: boolean; email: boolean }>({ url: false, email: false });
  // Biometric login is available when:
  //   1. biometric_enabled was turned on in Settings, AND
  //   2. a session sid is still stored (Sign Out preserves it on purpose,
  //      Forget Device wipes it), AND
  //   3. the native biometric module is in the running APK.
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    (async () => {
      const [savedUrl, savedEmail, savedSid, bioOn] = await Promise.all([
        getApiUrl(),
        getUserEmail(),
        getSid(),
        getBiometricEnabled(),
      ]);
      if (savedUrl) {
        setServerUrl(savedUrl);
        setRestored((r) => ({ ...r, url: true }));
      }
      if (savedEmail) {
        setEmail(savedEmail);
        setRestored((r) => ({ ...r, email: true }));
      }
      setBioAvailable(bioOn && !!savedSid && Biometric.isModuleAvailable());
    })();
  }, []);

  const handleBiometricLogin = async () => {
    setBioBusy(true);
    setError('');
    try {
      const res = await Biometric.authenticate({
        promptMessage: 'Unlock Kahawa Trail',
        fallbackLabel: 'Use password',
        cancelLabel: 'Cancel',
      });
      if (res.success) {
        // Session sid is still in storage from the previous login. Flipping
        // logged-in to true takes the existing context the rest of the way.
        setLoggedIn(true);
      } else if (res.error && res.error !== 'user_cancel' && res.error !== 'system_cancel') {
        setError('Biometric sign-in failed. Use your password instead.');
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleLogin = async () => {
    if (!serverUrl.trim()) return setError('Server URL is required');
    if (!email.trim()) return setError('Email is required');
    if (!password) return setError('Password is required');

    setError('');
    setLoading(true);

    try {
      const response = await loginToServer(serverUrl.trim(), email.trim(), password);

      await setSetting('api_url', serverUrl.trim().replace(/\/+$/, ''));
      await setSid(response.sid);
      if (response.csrf_token) await setCsrfToken(response.csrf_token);
      await storeFullName(response.full_name);
      await storeUserEmail(response.user);

      setFullName(response.full_name);
      setUserEmail(response.user);

      try {
        const rolesResp = await fetchUserRoles();
        const roles = rolesResp.roles ?? [];
        await storeUserRoles(roles);
        setUserRoles(roles);
      } catch {}

      setLoggedIn(true);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Ionicons name="cafe" size={32} color={colors.primary} />
          </View>
          <Text style={styles.appName}>Kahawa Trail</Text>
          <Text style={styles.subtitle}>From cherry to dispatch</Text>
        </View>

        {bioAvailable ? (
          <View style={styles.bioBlock}>
            <TouchableOpacity
              style={[styles.bioButton, bioBusy && { opacity: 0.7 }]}
              onPress={handleBiometricLogin}
              disabled={bioBusy || loading}
              activeOpacity={0.85}
            >
              {bioBusy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="finger-print" size={20} color="#fff" />
              )}
              <Text style={styles.bioButtonText}>Continue with fingerprint</Text>
            </TouchableOpacity>
            <View style={styles.bioDivider}>
              <View style={styles.bioDividerLine} />
              <Text style={styles.bioDividerText}>OR USE PASSWORD</Text>
              <View style={styles.bioDividerLine} />
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.inputGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Server URL</Text>
              {restored.url ? <Text style={styles.savedHint}>SAVED</Text> : null}
            </View>
            <View style={styles.inputWrapper}>
              <Ionicons name="globe-outline" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="kaitet.local"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                editable={!loading}
                returnKeyType="next"
                onSubmitEditing={() => emailRef.current?.focus()}
                blurOnSubmit={false}
                autoComplete="url"
                textContentType="URL"
                importantForAutofill="yes"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Email</Text>
              {restored.email ? <Text style={styles.savedHint}>SAVED</Text> : null}
            </View>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                ref={emailRef}
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@kaitet.com"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!loading}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                blurOnSubmit={false}
                // 'username' (rather than 'email') is what Google Password
                // Manager looks for to pair this field with the password
                // field below — without it, no save-credentials prompt fires.
                autoComplete="username"
                textContentType="username"
                importantForAutofill="yes"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                ref={passwordRef}
                style={[styles.input, styles.passwordInput]}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                editable={!loading}
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                // 'current-password' triggers Google Smart Lock / iOS
                // Keychain to offer saving credentials after a successful
                // login (and to autofill on subsequent opens).
                autoComplete="current-password"
                textContentType="password"
                importantForAutofill="yes"
              />
              <TouchableOpacity style={styles.eyeButton} onPress={() => setShowPassword(!showPassword)}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          </View>

          {error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={16} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.loginButton, loading && styles.loginButtonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="log-in-outline" size={20} color="#fff" />
                <Text style={styles.loginButtonText}>Sign In</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  header: { alignItems: 'center', marginBottom: spacing.xxl },
  logoCircle: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.primaryMuted,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.lg,
  },
  appName: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xxl,
    color: colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    ...shadow.md,
  },
  inputGroup: { marginBottom: spacing.lg },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  label: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
    color: colors.text,
  },
  savedHint: {
    fontFamily: fontFamily.semiBold,
    fontSize: 9,
    color: '#16A34A',
    letterSpacing: 0.8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: '#DCFCE7',
    borderRadius: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputIcon: { paddingLeft: spacing.md },
  input: {
    flex: 1,
    fontFamily: fontFamily.regular,
    padding: spacing.md,
    fontSize: fontSize.md,
    color: colors.text,
  },
  passwordInput: { paddingRight: 44 },
  eyeButton: { position: 'absolute', right: 0, padding: spacing.md },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(220, 38, 38, 0.06)',
    borderRadius: borderRadius.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  errorText: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    color: colors.error,
  },
  bioBlock: { marginBottom: spacing.lg },
  bioButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...shadow.sm,
  },
  bioButtonText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
  bioDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  bioDividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  bioDividerText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 10,
    color: colors.textMuted,
    letterSpacing: 1.2,
  },
  loginButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loginButtonDisabled: { opacity: 0.7 },
  loginButtonText: {
    fontFamily: fontFamily.bold,
    color: '#fff',
    fontSize: fontSize.md,
  },
});
