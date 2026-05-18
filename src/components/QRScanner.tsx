import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';
import { onScanSuccess, onScanError } from '../utils/feedback';

export interface RecentScan {
  /** Stable key — typically the local queue row id. */
  key: string | number;
  label: string;
  sublabel?: string;
  /** When true, the row shows a small offline pill instead of a sync tick. */
  pending?: boolean;
}

interface QRScannerProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  /**
   * Called with the raw scanned QR string. Resolve with display text (e.g. the
   * resolved harvester ID) for the success overlay. Throw with a message to
   * surface as a red error toast.
   */
  onScan: (rawData: string) => Promise<{ label: string; sublabel?: string }>;
  onClose: () => void;
  /**
   * Recent scans to display at the top of the scanner — newest first. The
   * parent owns the source of truth; we just render and forward undo taps.
   */
  recentScans?: RecentScan[];
  onUndo?: (scan: RecentScan) => void;
}

export default function QRScanner({
  visible,
  title,
  subtitle,
  onScan,
  onClose,
  recentScans = [],
  onUndo,
}: QRScannerProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [overlay, setOverlay] = useState<{ label: string; sublabel?: string } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState(0);
  const lastDataRef = useRef<string | null>(null);
  const lineAnim = useRef(new Animated.Value(0)).current;

  // Looping scan-line animation
  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(lineAnim, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(lineAnim, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible]);

  // Request permission on first open
  useEffect(() => {
    if (visible && permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  }, [visible, permission]);

  // Reset state every time the modal opens
  useEffect(() => {
    if (visible) {
      setBusy(false);
      setOverlay(null);
      setErrorText(null);
      setScanCount(0);
      lastDataRef.current = null;
    }
  }, [visible]);

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (busy || overlay) return;
    if (!data) return;
    if (lastDataRef.current === data) return;
    lastDataRef.current = data;

    setBusy(true);
    setErrorText(null);
    try {
      const result = await onScan(data);
      onScanSuccess();
      setOverlay(result);
      setScanCount((n) => n + 1);
    } catch (e: any) {
      onScanError();
      setErrorText(e?.message ?? 'Scan failed');
      // Allow the same code to be retried after a short delay
      setTimeout(() => {
        lastDataRef.current = null;
        setErrorText(null);
      }, 2500);
    } finally {
      setBusy(false);
    }
  };

  const continueScanning = () => {
    setOverlay(null);
    lastDataRef.current = null;
  };

  const translateY = lineAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 220] });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={overlay || busy ? undefined : handleBarcodeScanned}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.permissionBox]}>
            <Ionicons name="camera-outline" size={48} color="#fff" />
            <Text style={styles.permissionTitle}>Camera permission needed</Text>
            <Text style={styles.permissionBody}>
              {permission?.canAskAgain
                ? 'Allow camera access so the app can scan QR codes.'
                : 'Camera access was denied. Open device settings to allow it for Kahawa Trail.'}
            </Text>
            {permission?.canAskAgain && (
              <TouchableOpacity onPress={requestPermission} style={styles.permissionBtn} activeOpacity={0.8}>
                <Text style={styles.permissionBtnText}>Allow camera</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Top header */}
        <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Recent scans rail — last 3, newest first; tap trash to undo */}
        {permission?.granted && recentScans.length > 0 && (
          <View
            pointerEvents="box-none"
            style={[styles.recentRail, { top: insets.top + 64 }]}
          >
            {recentScans.slice(0, 3).map((r) => (
              <View key={String(r.key)} style={styles.recentChip}>
                <View style={[styles.recentDot, { backgroundColor: r.pending ? '#F59E0B' : '#22C55E' }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.recentLabel} numberOfLines={1}>{r.label}</Text>
                  {r.sublabel ? <Text style={styles.recentSub} numberOfLines={1}>{r.sublabel}</Text> : null}
                </View>
                {onUndo && (
                  <TouchableOpacity
                    style={styles.recentDelete}
                    onPress={() => onUndo(r)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={14} color="#fff" />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}

        {/* Reticle + scanning line */}
        {permission?.granted && !overlay && (
          <View pointerEvents="none" style={styles.reticleWrap}>
            <View style={styles.reticle}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
              <Animated.View style={[styles.scanLine, { transform: [{ translateY }] }]} />
            </View>
            <Text style={styles.hint}>Hold steady · QR code in the frame</Text>
          </View>
        )}

        {/* Error toast */}
        {errorText && (
          <View style={[styles.errorToast, { top: insets.top + 64 }]}>
            <Ionicons name="alert-circle" size={14} color="#fff" />
            <Text style={styles.errorToastText}>{errorText}</Text>
          </View>
        )}

        {/* Busy indicator over frame */}
        {busy && !overlay && (
          <View pointerEvents="none" style={styles.busyOverlay}>
            <View style={styles.busyCard}>
              <ActivityIndicator color="#fff" />
              <Text style={styles.busyText}>Saving…</Text>
            </View>
          </View>
        )}

        {/* Success overlay */}
        {overlay && (
          <View style={styles.successOverlay}>
            <View style={styles.successCard}>
              <View style={styles.successTick}>
                <Ionicons name="checkmark" size={38} color="#fff" />
              </View>
              <Text style={styles.successLabel}>{overlay.label}</Text>
              {overlay.sublabel ? <Text style={styles.successSub}>{overlay.sublabel}</Text> : null}
              <TouchableOpacity onPress={continueScanning} style={styles.continueBtn} activeOpacity={0.85}>
                <Ionicons name="scan" size={16} color={colors.text} />
                <Text style={styles.continueText}>Scan next</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.finishBtn} activeOpacity={0.7}>
                <Text style={styles.finishText}>Finish</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Counter chip at bottom */}
        {permission?.granted && (
          <View style={[styles.countChip, { bottom: insets.bottom + spacing.lg }]}>
            <View style={styles.countDot} />
            <Text style={styles.countText}>
              {scanCount} scanned this session
            </Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const RETICLE = 240;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },

  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 5,
  },
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.lg, color: '#fff' },
  subtitle: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: '#ffffffcc', marginTop: 2 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff22', justifyContent: 'center', alignItems: 'center' },

  reticleWrap: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  reticle: { width: RETICLE, height: RETICLE, overflow: 'hidden' },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: '#fff', borderWidth: 3 },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 8 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 8 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 8 },
  scanLine: { position: 'absolute', left: 8, right: 8, height: 2, backgroundColor: '#22C55E', shadowColor: '#22C55E', shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  hint: {
    marginTop: spacing.lg,
    fontFamily: fontFamily.medium,
    fontSize: fontSize.xs,
    color: '#ffffffcc',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },

  errorToast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.error,
    borderRadius: borderRadius.full,
    zIndex: 6,
  },
  errorToastText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#fff' },

  busyOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  busyCard: { backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: borderRadius.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  busyText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: '#fff' },

  successOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  successCard: { alignItems: 'center', maxWidth: 320 },
  successTick: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#16A34A', justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg },
  successLabel: { fontFamily: fontFamily.bold, fontSize: fontSize.xxl, color: '#fff', letterSpacing: -0.5 },
  successSub: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: '#ffffffaa', marginTop: 4, textAlign: 'center' },
  continueBtn: {
    marginTop: spacing.xl,
    backgroundColor: '#fff',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  continueText: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: colors.text },
  finishBtn: { marginTop: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  finishText: { fontFamily: fontFamily.medium, fontSize: fontSize.sm, color: '#ffffff99' },

  countChip: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  countDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  countText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: '#fff' },

  recentRail: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    gap: 6,
    zIndex: 4,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: borderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#ffffff22',
  },
  recentDot: { width: 6, height: 6, borderRadius: 3 },
  recentLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#fff' },
  recentSub: { fontFamily: fontFamily.regular, fontSize: 10, color: '#ffffffaa', marginTop: 1 },
  recentDelete: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#ffffff22',
    justifyContent: 'center', alignItems: 'center',
  },

  permissionBox: { backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  permissionTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.lg, color: '#fff', marginTop: spacing.md },
  permissionBody: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: '#ffffffaa', marginTop: spacing.sm, textAlign: 'center', lineHeight: 20 },
  permissionBtn: { marginTop: spacing.xl, backgroundColor: '#fff', paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: borderRadius.full },
  permissionBtnText: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: colors.text },
});
