import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Biometric from '../services/biometric';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';
import { useApp } from '../context/AppContext';
import { getApiUrl, setSetting } from '../database/settings';
import { resetDatabase } from '../database/database';

export default function SettingsScreen() {
  const {
    fullName, userEmail, userRoles, isConnected, retryConnection, logout, forgetDevice,
    biometricEnabled, setBiometricEnabledPersisted,
    pendingScans, isSyncing, triggerHarvestSync,
  } = useApp();
  const [serverUrl, setServerUrl] = useState('');
  const [savedHint, setSavedHint] = useState('');
  const [bioHardwareReady, setBioHardwareReady] = useState<boolean | null>(null);
  const bioModuleAvailable = Biometric.isModuleAvailable();

  useEffect(() => {
    (async () => {
      if (!bioModuleAvailable) {
        setBioHardwareReady(false);
        return;
      }
      const hw = await Biometric.hasHardware();
      const enrolled = hw && (await Biometric.isEnrolled());
      setBioHardwareReady(!!enrolled);
    })();
  }, [bioModuleAvailable]);

  async function toggleBiometric() {
    if (!biometricEnabled) {
      if (!bioModuleAvailable) {
        Alert.alert(
          'Update needed',
          'Biometric unlock needs a newer build of the app. Reinstall the latest APK from your usual install link, then come back here.'
        );
        return;
      }
      if (!bioHardwareReady) {
        Alert.alert(
          'Biometric unavailable',
          'Add a fingerprint or face in your device settings first, then come back here.'
        );
        return;
      }
      const res = await Biometric.authenticate({
        promptMessage: 'Confirm biometric unlock for Kahawa Trail',
        cancelLabel: 'Cancel',
        disableDeviceFallback: true,
      });
      if (!res.success) return;
    }
    await setBiometricEnabledPersisted(!biometricEnabled);
  }

  useEffect(() => {
    (async () => setServerUrl(await getApiUrl()))();
  }, []);

  async function saveServer() {
    if (!serverUrl.trim()) return;
    await setSetting('api_url', serverUrl.trim().replace(/\/+$/, ''));
    setSavedHint('Server URL saved');
    setTimeout(() => setSavedHint(''), 1500);
  }

  function confirmReset() {
    Alert.alert(
      'Reset local data?',
      'This clears cached lookups and queued offline entries. Your account and saved server URL stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await resetDatabase();
            Alert.alert('Done', 'Local data cleared.');
          },
        },
      ]
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <Row label="Name" value={fullName || '—'} />
          <Row label="Email" value={userEmail || '—'} />
          <Row label="Roles" value={userRoles.length > 0 ? userRoles.slice(0, 2).join(', ') + (userRoles.length > 2 ? ` +${userRoles.length - 2}` : '') : '—'} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>SECURITY</Text>
        <View style={styles.card}>
          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Biometric unlock</Text>
              <Text style={styles.rowHint}>
                {!bioModuleAvailable
                  ? 'Install the latest app build to enable fingerprint or face unlock.'
                  : biometricEnabled
                    ? 'Open the app with your fingerprint or face. Falls back to password.'
                    : bioHardwareReady
                      ? 'Use fingerprint or face to skip the password next time.'
                      : 'Enroll a fingerprint or face in device settings to enable.'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={toggleBiometric}
              style={[
                styles.toggle,
                biometricEnabled && styles.toggleOn,
                (!bioModuleAvailable || (!bioHardwareReady && !biometricEnabled)) && { opacity: 0.5 },
              ]}
              activeOpacity={0.8}
              disabled={!bioModuleAvailable || (!bioHardwareReady && !biometricEnabled)}
            >
              <View style={[styles.toggleDot, biometricEnabled && styles.toggleDotOn]} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>SYNC</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Queued scans</Text>
              <Text style={styles.rowHint}>
                {pendingScans > 0
                  ? `${pendingScans} scan${pendingScans === 1 ? '' : 's'} waiting to upload`
                  : 'All scans synced'}
              </Text>
            </View>
            {pendingScans > 0 ? (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>{pendingScans}</Text>
              </View>
            ) : (
              <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
            )}
          </View>
          <TouchableOpacity onPress={triggerHarvestSync} disabled={isSyncing} style={[styles.linkBtn, isSyncing && { opacity: 0.6 }]} activeOpacity={0.7}>
            {isSyncing ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name="cloud-upload-outline" size={14} color={colors.text} />}
            <Text style={styles.linkText}>{isSyncing ? 'Syncing…' : 'Sync now'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>CONNECTION</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Status</Text>
            <View style={[styles.statusPill, { backgroundColor: isConnected ? '#DCFCE7' : '#FEF3C7', borderColor: isConnected ? '#86EFAC' : '#FCD34D' }]}>
              <View style={[styles.statusDot, { backgroundColor: isConnected ? '#16A34A' : colors.warning }]} />
              <Text style={[styles.statusText, { color: isConnected ? '#16A34A' : '#B45309' }]}>{isConnected ? 'Online' : 'Offline'}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={retryConnection} style={styles.linkBtn} activeOpacity={0.7}>
            <Ionicons name="refresh" size={14} color={colors.text} />
            <Text style={styles.linkText}>Re-check connection</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>SERVER URL</Text>
        <View style={styles.card}>
          <View style={styles.inputWrap}>
            <Ionicons name="globe-outline" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.input}
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder="kaitet.local"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <TouchableOpacity onPress={saveServer} style={styles.saveBtn} activeOpacity={0.8}>
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
          {savedHint ? (
            <View style={styles.savedHint}>
              <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
              <Text style={styles.savedHintText}>{savedHint}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>DATA</Text>
        <View style={styles.card}>
          <TouchableOpacity onPress={confirmReset} style={styles.dangerRow} activeOpacity={0.7}>
            <View style={styles.dangerIcon}>
              <Ionicons name="trash-outline" size={16} color={colors.error} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowLabel, { color: colors.error }]}>Reset local data</Text>
              <Text style={styles.rowHint}>Clears caches and queued entries on this device.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity onPress={logout} style={styles.dangerRow} activeOpacity={0.7}>
            <View style={styles.dangerIcon}>
              <Ionicons name="log-out-outline" size={16} color={colors.error} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowLabel, { color: colors.error }]}>Sign Out</Text>
              <Text style={styles.rowHint}>
                {biometricEnabled
                  ? 'Drops you back to the login screen. Fingerprint will still recognise you on return.'
                  : "You'll need to log in again."}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>

          {biometricEnabled ? (
            <TouchableOpacity
              onPress={() =>
                Alert.alert(
                  'Forget this device?',
                  'Wipes the saved session and turns off biometric. Use this if a different harvest clerk is taking over the phone.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Forget', style: 'destructive', onPress: () => forgetDevice() },
                  ]
                )
              }
              style={styles.dangerRow}
              activeOpacity={0.7}
            >
              <View style={styles.dangerIcon}>
                <Ionicons name="trash-bin-outline" size={16} color={colors.error} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.error }]}>Forget this device</Text>
                <Text style={styles.rowHint}>Clear session and disable fingerprint completely.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <Text style={styles.version}>Kahawa Trail v1.0.0</Text>
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.lg },
  sectionLabel: { fontFamily: fontFamily.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 1, marginBottom: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: spacing.md },
  rowLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  rowValue: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, flexShrink: 1, textAlign: 'right' },
  rowHint: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },

  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, borderWidth: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs },

  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: spacing.md },
  linkText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },

  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  input: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.md, color: colors.text, padding: 0 },

  saveBtn: { paddingVertical: spacing.md, alignItems: 'center' },
  saveBtnText: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: colors.text },
  savedHint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  savedHintText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: '#16A34A' },

  dangerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  dangerIcon: { width: 30, height: 30, borderRadius: 8, backgroundColor: '#FEF2F2', justifyContent: 'center', alignItems: 'center' },

  toggle: { width: 46, height: 26, borderRadius: 13, backgroundColor: '#E5E5E5', padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.text },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleDotOn: { transform: [{ translateX: 20 }] },

  pendingBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.full, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D' },
  pendingBadgeText: { fontFamily: fontFamily.bold, fontSize: fontSize.xs, color: '#B45309' },

  version: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg, paddingBottom: spacing.xl },
});
