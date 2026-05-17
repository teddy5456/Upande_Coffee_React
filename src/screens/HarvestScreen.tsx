import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';
import { useApp } from '../context/AppContext';
import Dropdown, { DropdownOption } from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import {
  fetchHarvesters,
  fetchBlocks,
  createHarvestLog,
  listHarvestLogs,
} from '../services/api';
import {
  getCachedHarvesters,
  getCachedBlocks,
} from '../database/settings';
import { onScanSuccess, onScanError, lightHaptic } from '../utils/feedback';
import { HarvestLog, Harvester } from '../types';

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

export default function HarvestScreen() {
  const { pushLog, isConnected } = useApp();

  const [harvesters, setHarvesters] = useState<Harvester[]>([]);
  const [blocks, setBlocks] = useState<{ name: string; warehouse_name: string }[]>([]);

  const [block, setBlock] = useState('');
  const [harvesterId, setHarvesterId] = useState('');
  const [buckets, setBuckets] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [recent, setRecent] = useState<HarvestLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const blockOptions: DropdownOption[] = useMemo(
    () => blocks.map((b) => ({ value: b.name, label: b.warehouse_name, sublabel: b.name })),
    [blocks]
  );
  const harvesterOptions: DropdownOption[] = useMemo(
    () =>
      harvesters.map((h) => ({
        value: h.harvester_id || h.name,
        label: h.harvester_id || h.name,
        sublabel: h.national_id || h.employee_id || '',
      })),
    [harvesters]
  );

  // Load cached lookups instantly, then refresh in background.
  useEffect(() => {
    (async () => {
      const [hc, bc] = await Promise.all([getCachedHarvesters(), getCachedBlocks()]);
      if (hc?.data) setHarvesters(hc.data);
      if (bc?.data) setBlocks(bc.data);
      try {
        const [hs, bs] = await Promise.all([fetchHarvesters(), fetchBlocks()]);
        setHarvesters(hs);
        setBlocks(bs);
      } catch {}
    })();
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const t = todayISO();
      const rows = await listHarvestLogs(t, t);
      setRecent(rows);
    } catch (e: any) {
      pushLog('error', `Could not load logs: ${e?.message ?? 'unknown error'}`);
    } finally {
      setLoadingRecent(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  async function save() {
    setError('');
    const n = parseInt(buckets, 10);
    if (!block) return setError('Pick a block');
    if (!harvesterId) return setError('Pick a harvester');
    if (!n || n < 1) return setError('Buckets must be at least 1');

    if (!isConnected) {
      setError('You are offline — connect to sync.');
      return;
    }

    setSaving(true);
    try {
      await createHarvestLog({ block, harvester_id: harvesterId, bucket_count: n });
      onScanSuccess();
      pushLog('success', `Logged ${n} bucket${n === 1 ? '' : 's'} for ${harvesterId} on ${block}`);
      setBuckets('1');
      loadRecent();
    } catch (e: any) {
      onScanError();
      setError(e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const totalBuckets = recent.reduce((s, r) => s + (r.bucket_count || 0), 0);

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
      <Text style={styles.lead}>Log a harvester's buckets — one entry per harvester per block per day works fine; multiple rows just add up.</Text>

      <View style={styles.card}>
        <Dropdown
          label="Block"
          value={block}
          options={blockOptions}
          onChange={(v) => { lightHaptic(); setBlock(v); }}
          placeholder="Pick the block being picked…"
          error={!!error && !block}
        />
        <View style={{ height: spacing.md }} />
        <Dropdown
          label="Harvester"
          value={harvesterId}
          options={harvesterOptions}
          onChange={(v) => { lightHaptic(); setHarvesterId(v); }}
          placeholder="Pick the harvester…"
          error={!!error && !harvesterId}
        />

        <View style={{ height: spacing.md }} />
        <Text style={styles.label}>Buckets</Text>
        <View style={[styles.bucketRow, !!error && (!parseInt(buckets, 10) || parseInt(buckets, 10) < 1) && styles.bucketRowError]}>
          <TouchableOpacity
            onPress={() => { lightHaptic(); setBuckets(String(Math.max(1, (parseInt(buckets, 10) || 1) - 1))); }}
            style={styles.stepBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="remove" size={20} color={colors.text} />
          </TouchableOpacity>
          <TextInput
            style={styles.bucketInput}
            value={buckets}
            onChangeText={setBuckets}
            keyboardType="number-pad"
            placeholder="1"
            placeholderTextColor={colors.textMuted}
            textAlign="center"
          />
          <TouchableOpacity
            onPress={() => { lightHaptic(); setBuckets(String((parseInt(buckets, 10) || 0) + 1)); }}
            style={styles.stepBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {error ? (
          <View style={styles.errBox}>
            <Ionicons name="alert-circle" size={14} color={colors.error} />
            <Text style={styles.errText}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={save}
          disabled={saving}
          activeOpacity={0.8}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              <Text style={styles.saveText}>Save Harvest Log</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>TODAY</Text>
          <Text style={styles.summaryValue}>{totalBuckets}</Text>
          <Text style={styles.summarySub}>buckets across estate</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>HARVESTERS</Text>
          <Text style={styles.summaryValue}>{new Set(recent.map((r) => r.harvester_id)).size}</Text>
          <Text style={styles.summarySub}>active today</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>LOGS</Text>
          <Text style={styles.summaryValue}>{recent.length}</Text>
          <Text style={styles.summarySub}>entries</Text>
        </View>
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
    </ScrollView>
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

  label: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.sm },

  bucketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  bucketRowError: { borderColor: colors.error, borderWidth: 1.5 },
  stepBtn: {
    width: 48, height: 48,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  bucketInput: {
    flex: 1,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xl,
    color: colors.text,
    paddingVertical: spacing.md,
  },

  errBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    padding: spacing.md,
    borderRadius: borderRadius.sm,
    marginTop: spacing.md,
  },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
  },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },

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
