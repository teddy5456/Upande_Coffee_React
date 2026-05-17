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
import QRScanner from '../components/QRScanner';
import {
  fetchBlocks,
  listHarvestLogs,
  logScannedHarvest,
} from '../services/api';
import { getCachedBlocks } from '../database/settings';
import { lightHaptic } from '../utils/feedback';
import { HarvestLog } from '../types';

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

export default function HarvestScreen() {
  const { pushLog, isConnected } = useApp();

  const [blocks, setBlocks] = useState<{ name: string; warehouse_name: string }[]>([]);
  const [block, setBlock] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [recent, setRecent] = useState<HarvestLog[]>([]);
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
      const t = todayISO();
      setRecent(await listHarvestLogs(t, t));
    } catch (e: any) {
      pushLog('error', `Could not load logs: ${e?.message ?? 'unknown error'}`);
    } finally {
      setLoadingRecent(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  function startScanning() {
    if (!block) {
      pushLog('warning', 'Pick a block before scanning');
      return;
    }
    if (!isConnected) {
      pushLog('warning', 'You are offline — connect to scan');
      return;
    }
    lightHaptic();
    setScannerOpen(true);
  }

  // Called by QRScanner on each successful scan
  const handleScan = useCallback(
    async (raw: string) => {
      const { harvester_id, log_name } = await logScannedHarvest(raw, block);
      pushLog('success', `${harvester_id} → 1 bucket on ${selectedBlockLabel}`);
      // Refresh the today list in the background so the new row shows up when
      // the user closes the scanner.
      loadRecent();
      return {
        label: harvester_id,
        sublabel: `Logged on ${selectedBlockLabel} · ${log_name}`,
      };
    },
    [block, selectedBlockLabel, pushLog, loadRecent]
  );

  // ── Derived metrics for today ────────────────────────────────────────────
  const totalBuckets = recent.reduce((s, r) => s + (r.bucket_count || 0), 0);
  const uniqueHarvesters = new Set(recent.map((r) => r.harvester_id)).size;
  const myBlockBuckets = block
    ? recent.filter((r) => r.block === block).reduce((s, r) => s + r.bucket_count, 0)
    : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); loadRecent(); }}
          tintColor={colors.text}
        />
      }
    >
      <Text style={styles.lead}>
        Pick the block being harvested, then keep scanning harvester QR codes — each scan logs one bucket.
      </Text>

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
              {block ? 'Scan one harvester after another — 1 bucket per scan' : 'The scanner opens once you pick a block'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <SummaryCol label="TODAY" value={totalBuckets} sub="buckets across estate" />
        <View style={styles.summaryDivider} />
        <SummaryCol label="HARVESTERS" value={uniqueHarvesters} sub="active today" />
        <View style={styles.summaryDivider} />
        <SummaryCol label="LOGS" value={recent.length} sub="entries" />
      </View>

      <SectionHeader title="Today's logs" />

      {loadingRecent ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : recent.length === 0 ? (
        <EmptyState icon="leaf-outline" title="No logs yet today" subtitle="Logs added today will show here." />
      ) : (
        <View style={styles.logList}>
          {recent.map((r) => (
            <View key={r.name} style={styles.logRow}>
              <View style={[styles.logIcon, { backgroundColor: r.picked_up ? '#DCFCE7' : '#FEF3C7' }]}>
                <Ionicons
                  name={r.picked_up ? 'checkmark' : 'time-outline'}
                  size={14}
                  color={r.picked_up ? '#16A34A' : '#B45309'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logTitle}>{r.harvester_id}</Text>
                <Text style={styles.logSub}>{r.block} · {r.bucket_count} bucket{r.bucket_count === 1 ? '' : 's'}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.logFlag, r.paid ? { color: '#16A34A' } : { color: colors.textMuted }]}>
                  {r.paid ? 'PAID' : 'UNPAID'}
                </Text>
                <Text style={styles.logName}>{r.name}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ height: spacing.xxl }} />

      <QRScanner
        visible={scannerOpen}
        title="Scan harvester"
        subtitle={`Logging buckets on ${selectedBlockLabel}`}
        onScan={handleScan}
        onClose={() => setScannerOpen(false)}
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

  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.lg, lineHeight: 20 },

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
  logFlag: { fontFamily: fontFamily.bold, fontSize: 10, letterSpacing: 0.5 },
  logName: { fontFamily: fontFamily.regular, fontSize: 10, color: colors.textMuted, marginTop: 2 },
});
