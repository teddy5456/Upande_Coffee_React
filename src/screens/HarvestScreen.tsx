import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';
import { useApp } from '../context/AppContext';
import Dropdown, { DropdownOption } from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import QRScanner, { RecentScan } from '../components/QRScanner';
import { fetchBlocks, parseScanPayload, ensureHarvester, deleteHarvestLog } from '../services/api';
import { getCachedBlocks } from '../database/settings';
import {
  enqueueScan,
  listRecentScans,
  deleteScan,
  PendingScan,
} from '../database/harvest_queue';
import { lightHaptic, onScanError } from '../utils/feedback';

export default function HarvestScreen() {
  const { pushLog, isConnected, refreshPendingScans, triggerHarvestSync, pendingScans } = useApp();

  const [blocks, setBlocks] = useState<{ name: string; warehouse_name: string }[]>([]);
  const [block, setBlock] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // For pair-mode scanning: when a bucket QR is scanned first, hold its
  // bucket_id here until the next harvester scan, then attach it to the log.
  const [pendingBucketId, setPendingBucketId] = useState<string | null>(null);

  const [recent, setRecent] = useState<PendingScan[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const blockOptions: DropdownOption[] = useMemo(
    () => blocks.map((b) => ({ value: b.name, label: b.warehouse_name, sublabel: b.name })),
    [blocks]
  );

  const selectedBlockLabel = useMemo(() => {
    const b = blocks.find((x) => x.name === block);
    return b?.warehouse_name ?? block;
  }, [blocks, block]);

  useEffect(() => {
    (async () => {
      const bc = await getCachedBlocks();
      if (bc?.data) setBlocks(bc.data);
      try { setBlocks(await fetchBlocks()); } catch {}
    })();
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      // Local queue is the source of truth — shows offline + synced scans
      // ordered newest first.
      const rows = await listRecentScans(50);
      setRecent(rows);
      refreshPendingScans();
    } catch (e: any) {
      pushLog('error', `Could not load scans: ${e?.message ?? 'unknown error'}`);
    } finally {
      setLoadingRecent(false);
      setRefreshing(false);
    }
  }, [pushLog, refreshPendingScans]);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  function startScanning() {
    if (!block) {
      pushLog('warning', 'Pick a block before scanning');
      return;
    }
    lightHaptic();
    setScannerOpen(true);
  }

  /**
   * The scanner calls this on every successful read. We:
   *   1. Parse the QR — could be harvester only, bucket only, or both.
   *   2. If bucket only and we don't have one queued, hold it for the next
   *      harvester scan and tell the user.
   *   3. Otherwise enqueue locally, kick off a background sync, refresh.
   */
  const handleScan = useCallback(
    async (raw: string): Promise<{ label: string; sublabel?: string }> => {
      const parsed = parseScanPayload(raw);

      // Bucket-only scan → store it and prompt for the harvester next
      if (!parsed.harvester_id && parsed.bucket_id) {
        setPendingBucketId(parsed.bucket_id);
        return {
          label: parsed.bucket_id,
          sublabel: 'Bucket scanned — now scan the harvester',
        };
      }

      if (!parsed.harvester_id) {
        onScanError();
        throw new Error('Invalid QR — no harvester ID');
      }

      // Pair the bucket from the previous scan if we have one
      const bucket_id = parsed.bucket_id ?? pendingBucketId ?? undefined;
      const enq = await enqueueScan({
        block,
        harvester_id: parsed.harvester_id,
        bucket_id,
      });
      setPendingBucketId(null);

      // Kick off a non-blocking sync — the scan is already safe in SQLite
      triggerHarvestSync();
      loadRecent();

      const sub =
        bucket_id
          ? `${bucket_id} · ${selectedBlockLabel}`
          : `Logged on ${selectedBlockLabel}`;
      return { label: parsed.harvester_id, sublabel: sub };
    },
    [block, selectedBlockLabel, pendingBucketId, triggerHarvestSync, loadRecent]
  );

  /**
   * The scanner calls this when the user taps the trash icon next to a
   * recent scan. If the scan has already synced to Frappe, we ask the
   * server to delete the Harvest Log too.
   */
  const handleUndo = useCallback(
    async (s: RecentScan) => {
      try {
        const { remote_name, was_synced } = await deleteScan(Number(s.key));
        if (was_synced && remote_name) {
          try {
            await deleteHarvestLog(remote_name);
          } catch (e: any) {
            pushLog('warning', `Removed locally but ERP delete failed: ${e?.message ?? ''}`);
          }
        }
        pushLog('info', `Removed ${s.label}`);
        loadRecent();
      } catch (e: any) {
        pushLog('error', `Undo failed: ${e?.message ?? 'unknown'}`);
      }
    },
    [pushLog, loadRecent]
  );

  // Convert the most recent 3 local rows into the shape QRScanner wants
  const recentForScanner: RecentScan[] = useMemo(
    () =>
      recent.slice(0, 3).map((r) => ({
        key: r.id,
        label: r.harvester_id,
        sublabel: r.bucket_id ? `${r.bucket_id} · ${r.block}` : r.block,
        pending: r.synced === 0,
      })),
    [recent]
  );

  // Derived metrics for today (local DB)
  const today = new Date().toISOString().slice(0, 10);
  const todays = recent.filter((r) => r.date === today);
  const totalBuckets = todays.reduce((s, r) => s + (r.bucket_count || 0), 0);
  const uniqueHarvesters = new Set(todays.map((r) => r.harvester_id)).size;
  const myBlockBuckets = block
    ? todays.filter((r) => r.block === block).reduce((s, r) => s + r.bucket_count, 0)
    : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            triggerHarvestSync().finally(loadRecent);
          }}
          tintColor={colors.text}
        />
      }
    >
      <Text style={styles.lead}>
        Pick the block being harvested, then keep scanning. Each scan saves
        locally first — works fine offline and syncs the moment you reconnect.
      </Text>

      {/* Pending-sync banner — only appears when there's something queued */}
      {pendingScans > 0 && (
        <TouchableOpacity
          style={styles.pendingBanner}
          onPress={() => triggerHarvestSync()}
          activeOpacity={0.85}
        >
          <Ionicons name="cloud-upload-outline" size={16} color="#B45309" />
          <Text style={styles.pendingText}>
            {pendingScans} scan{pendingScans === 1 ? '' : 's'} waiting to sync · tap to retry
          </Text>
          {!isConnected ? (
            <Text style={styles.pendingTag}>OFFLINE</Text>
          ) : (
            <Ionicons name="refresh" size={14} color="#B45309" />
          )}
        </TouchableOpacity>
      )}

      {pendingBucketId && (
        <View style={styles.bucketPaired}>
          <Ionicons name="cube" size={14} color="#7C3AED" />
          <Text style={styles.bucketPairedText}>
            Bucket {pendingBucketId} paired · scan a harvester to log it
          </Text>
          <TouchableOpacity onPress={() => setPendingBucketId(null)} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Dropdown
          label="Block"
          value={block}
          options={blockOptions}
          onChange={(v) => { lightHaptic(); setBlock(v); }}
          placeholder="Pick the block being picked…"
        />

        {block ? (
          <View style={styles.blockSummary}>
            <View style={styles.blockSummaryRow}>
              <Ionicons name="leaf" size={14} color="#16A34A" />
              <Text style={styles.blockSummaryText}>
                {myBlockBuckets} bucket{myBlockBuckets === 1 ? '' : 's'} logged on this block today
              </Text>
            </View>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.scanBtn, !block && styles.scanBtnDisabled]}
          onPress={startScanning}
          activeOpacity={0.85}
          disabled={!block}
        >
          <View style={styles.scanIconWrap}>
            <Ionicons name="scan" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.scanBtnTitle}>{block ? 'Start scanning' : 'Pick a block first'}</Text>
            <Text style={styles.scanBtnSub}>
              {block
                ? 'Scan harvester QR (or bucket then harvester) — works offline'
                : 'The scanner opens once you pick a block'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <SummaryCol label="TODAY" value={totalBuckets} sub="buckets logged" />
        <View style={styles.summaryDivider} />
        <SummaryCol label="HARVESTERS" value={uniqueHarvesters} sub="active today" />
        <View style={styles.summaryDivider} />
        <SummaryCol label="QUEUED" value={pendingScans} sub="awaiting sync" />
      </View>

      <SectionHeader title="Recent scans" />

      {loadingRecent ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : recent.length === 0 ? (
        <EmptyState icon="leaf-outline" title="No scans yet" subtitle="Logged buckets show here as you scan." />
      ) : (
        <View style={styles.logList}>
          {recent.slice(0, 20).map((r) => {
            const pending = r.synced === 0;
            const failed = pending && !!r.error;
            return (
              <View key={r.id} style={styles.logRow}>
                <View
                  style={[
                    styles.logIcon,
                    {
                      backgroundColor: failed ? '#FEF2F2' : pending ? '#FEF3C7' : '#DCFCE7',
                    },
                  ]}
                >
                  <Ionicons
                    name={failed ? 'alert' : pending ? 'cloud-upload-outline' : 'checkmark'}
                    size={14}
                    color={failed ? colors.error : pending ? '#B45309' : '#16A34A'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.logTitle}>{r.harvester_id}</Text>
                  <Text style={styles.logSub}>
                    {r.block}
                    {r.bucket_id ? ` · ${r.bucket_id}` : ''} · {r.bucket_count} bucket{r.bucket_count === 1 ? '' : 's'}
                  </Text>
                  {failed ? <Text style={styles.logErr} numberOfLines={1}>{r.error}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.logFlag, pending ? { color: '#B45309' } : { color: '#16A34A' }]}>
                    {pending ? 'QUEUED' : 'SYNCED'}
                  </Text>
                  <Text style={styles.logName}>{r.remote_name || r.date.slice(5)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={{ height: spacing.xxl }} />

      <QRScanner
        visible={scannerOpen}
        title={pendingBucketId ? 'Scan harvester' : 'Scan harvester or bucket'}
        subtitle={
          pendingBucketId
            ? `Pairing with bucket ${pendingBucketId} on ${selectedBlockLabel}`
            : `Logging on ${selectedBlockLabel}`
        }
        onScan={handleScan}
        onClose={() => setScannerOpen(false)}
        recentScans={recentForScanner}
        onUndo={handleUndo}
      />
    </ScrollView>
  );
}

function SummaryCol({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summarySub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },

  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },

  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#FCD34D',
    marginBottom: spacing.md,
  },
  pendingText: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#92400E' },
  pendingTag: { fontFamily: fontFamily.bold, fontSize: 9, color: '#B45309', backgroundColor: '#fff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, letterSpacing: 0.5 },

  bucketPaired: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#EDE9FE',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    marginBottom: spacing.md,
  },
  bucketPairedText: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#5B21B6' },

  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadow.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },

  blockSummary: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  blockSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  blockSummaryText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: colors.textSecondary },

  scanBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  scanBtnDisabled: { opacity: 0.5 },
  scanIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#ffffff22',
    justifyContent: 'center', alignItems: 'center',
  },
  scanBtnTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
  scanBtnSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: '#ffffffaa', marginTop: 2 },

  summaryRow: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryLabel: { fontFamily: fontFamily.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 1 },
  summaryValue: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text, marginTop: 2 },
  summarySub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  summaryDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },

  logList: { backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  logIcon: { width: 30, height: 30, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  logTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  logSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  logErr: { fontFamily: fontFamily.medium, fontSize: 11, color: colors.error, marginTop: 2 },
  logFlag: { fontFamily: fontFamily.bold, fontSize: 10, letterSpacing: 0.5 },
  logName: { fontFamily: fontFamily.regular, fontSize: 10, color: colors.textMuted, marginTop: 2 },
});
