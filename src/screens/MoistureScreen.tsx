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
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';
import { useApp } from '../context/AppContext';
import Dropdown, { DropdownOption } from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import {
  fetchDryingTables,
  fetchBatches,
  createMoistureReading,
  listMoistureReadings,
} from '../services/api';
import { getCachedDryingTables, getCachedBatches } from '../database/settings';
import { successHaptic } from '../utils/feedback';
import { DryingTable, MoistureReading } from '../types';

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

function moistureColor(pct: number) {
  if (pct >= 30) return '#EF4444';
  if (pct >= 18) return '#F59E0B';
  if (pct >= 13) return '#16A34A';
  return '#0EA5E9';
}

export default function MoistureScreen() {
  const { pushLog } = useApp();
  const insets = useSafeAreaInsets();
  const [tables, setTables] = useState<DryingTable[]>([]);
  const [batches, setBatches] = useState<{ name: string; item: string }[]>([]);
  const [readings, setReadings] = useState<MoistureReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);

  const [table, setTable] = useState('');
  const [batch, setBatch] = useState('');
  const [readingDate, setReadingDate] = useState(todayISO());
  const [pct, setPct] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const tableOptions: DropdownOption[] = useMemo(
    () =>
      tables.map((t) => ({
        value: t.name,
        label: t.table_id,
        sublabel: t.current_batch ? `Loaded: ${t.current_batch}` : t.status,
      })),
    [tables]
  );
  const batchOptions: DropdownOption[] = useMemo(
    () => batches.map((b) => ({ value: b.name, label: b.name, sublabel: b.item })),
    [batches]
  );

  useEffect(() => {
    (async () => {
      const [tc, bc] = await Promise.all([getCachedDryingTables(), getCachedBatches()]);
      if (tc?.data) setTables(tc.data);
      if (bc?.data) setBatches(bc.data);
      try {
        const [ts, bs] = await Promise.all([fetchDryingTables(), fetchBatches(200)]);
        setTables(ts);
        setBatches(bs);
      } catch {}
    })();
  }, []);

  // When a table with a loaded batch is picked, pre-select that batch.
  useEffect(() => {
    if (!table) return;
    const t = tables.find((x) => x.name === table);
    if (t?.current_batch) setBatch(t.current_batch);
  }, [table, tables]);

  const load = useCallback(async () => {
    try {
      const from = new Date();
      from.setDate(from.getDate() - 14);
      const rows = await listMoistureReadings(from.toISOString().slice(0, 10), todayISO());
      setReadings(rows);
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load moisture readings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setError('');
    const n = Number(pct);
    if (!table) return setError('Pick a drying table');
    if (!batch) return setError('Pick a batch');
    if (!n || n <= 0 || n > 100) return setError('Moisture % must be between 0 and 100');

    setSaving(true);
    try {
      await createMoistureReading({
        drying_table: table,
        batch,
        reading_date: readingDate,
        moisture_percentage: n,
        notes,
      });
      successHaptic();
      pushLog('success', `Recorded ${n}% on ${table}`);
      setPct('');
      setNotes('');
      setOpen(false);
      load();
    } catch (e: any) {
      setError(e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  // Group readings by table for the "drop curve" view
  const byTable = useMemo(() => {
    const map = new Map<string, MoistureReading[]>();
    for (const r of readings) {
      const arr = map.get(r.drying_table) ?? [];
      arr.push(r);
      map.set(r.drying_table, arr);
    }
    return Array.from(map.entries()).map(([k, v]) => [k, v.sort((a, b) => a.reading_date.localeCompare(b.reading_date))] as const);
  }, [readings]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
      >
        <Text style={styles.lead}>Daily moisture readings show parchment drying down to ~11% ready for milling.</Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
        ) : byTable.length === 0 ? (
          <EmptyState icon="water-outline" title="No readings yet" subtitle="Tap + to log the first one." />
        ) : (
          byTable.map(([tableName, rows]) => {
            const latest = rows[rows.length - 1];
            const first = rows[0];
            const drop = first.moisture_percentage - latest.moisture_percentage;
            return (
              <View key={tableName} style={styles.tableCard}>
                <View style={styles.tableHead}>
                  <View>
                    <Text style={styles.tableId}>{tableName}</Text>
                    <Text style={styles.tableSub}>{latest.batch} · {rows.length} reading{rows.length === 1 ? '' : 's'}</Text>
                  </View>
                  <View style={[styles.pctBadge, { backgroundColor: moistureColor(latest.moisture_percentage) + '22', borderColor: moistureColor(latest.moisture_percentage) + '55' }]}>
                    <Text style={[styles.pctValue, { color: moistureColor(latest.moisture_percentage) }]}>
                      {latest.moisture_percentage.toFixed(1)}%
                    </Text>
                  </View>
                </View>

                {/* Mini drop chart */}
                <View style={styles.chart}>
                  {rows.map((r, i) => {
                    const h = Math.min(100, Math.max(8, (r.moisture_percentage / 60) * 100));
                    return (
                      <View key={i} style={styles.chartCol}>
                        <View style={[styles.bar, { height: `${h}%`, backgroundColor: moistureColor(r.moisture_percentage) }]} />
                        <Text style={styles.chartDate}>{r.reading_date.slice(5)}</Text>
                      </View>
                    );
                  })}
                </View>

                {drop > 0 && (
                  <View style={styles.dropPill}>
                    <Ionicons name="trending-down" size={12} color="#16A34A" />
                    <Text style={styles.dropText}>Dropped {drop.toFixed(1)}% since start</Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <TouchableOpacity style={[styles.fab, { bottom: spacing.xl + insets.bottom }]} onPress={() => setOpen(true)} activeOpacity={0.85}>
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Moisture Reading</Text>
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Dropdown label="Drying Table" value={table} options={tableOptions} onChange={setTable} placeholder="Pick a table…" />
              <View style={{ height: spacing.md }} />
              <Dropdown label="Batch" value={batch} options={batchOptions} onChange={setBatch} placeholder="Pick a batch…" />

              <Text style={styles.fieldLabel}>Reading Date</Text>
              <View style={styles.input}>
                <TextInput style={styles.inputText} value={readingDate} onChangeText={setReadingDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
              </View>

              <Text style={styles.fieldLabel}>Moisture %</Text>
              <View style={styles.input}>
                <TextInput
                  style={[styles.inputText, { fontSize: fontSize.xl, fontFamily: fontFamily.bold }]}
                  value={pct}
                  onChangeText={setPct}
                  placeholder="e.g. 12.5"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                />
              </View>

              <Text style={styles.fieldLabel}>Notes (optional)</Text>
              <View style={[styles.input, { minHeight: 70 }]}>
                <TextInput
                  style={[styles.inputText, { paddingVertical: spacing.sm }]}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Weather, turning, etc."
                  placeholderTextColor={colors.textMuted}
                  multiline
                />
              </View>

              {error ? (
                <View style={styles.errBox}>
                  <Ionicons name="alert-circle" size={14} color={colors.error} />
                  <Text style={styles.errText}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.7 }]} onPress={save} disabled={saving} activeOpacity={0.8}>
                {saving ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                    <Text style={styles.saveText}>Save Reading</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.lg, lineHeight: 20 },

  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tableHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  tableId: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text },
  tableSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  pctBadge: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: borderRadius.full, borderWidth: 1 },
  pctValue: { fontFamily: fontFamily.bold, fontSize: fontSize.lg },

  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 6, paddingHorizontal: spacing.xs },
  chartCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  bar: { width: '70%', borderRadius: 3, minHeight: 6 },
  chartDate: { fontFamily: fontFamily.regular, fontSize: 9, color: colors.textMuted, marginTop: 4 },

  dropPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    backgroundColor: '#DCFCE7',
    borderRadius: borderRadius.full,
    marginTop: spacing.sm,
  },
  dropText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#16A34A' },

  fab: {
    position: 'absolute', right: spacing.lg,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center',
    ...shadow.md,
  },

  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg, paddingTop: spacing.lg,
    maxHeight: '92%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  sheetTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center' },

  fieldLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.sm, marginTop: spacing.md },
  input: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    justifyContent: 'center',
  },
  inputText: { fontFamily: fontFamily.regular, fontSize: fontSize.md, color: colors.text, padding: 0 },

  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginTop: spacing.md },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: { marginTop: spacing.lg, marginBottom: spacing.md, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
});
