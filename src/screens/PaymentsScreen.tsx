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
import QRScanner from '../components/QRScanner';
import {
  fetchHarvesters,
  createCoffeePayment,
  submitCoffeePayment,
  listCoffeePayments,
  getUnpaidBucketsForHarvester,
  parseScanPayload,
  ensureHarvester,
} from '../services/api';
import { getCachedHarvesters } from '../database/settings';
import { successHaptic } from '../utils/feedback';
import { CoffeePayment, Harvester } from '../types';

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

function fmtKES(n: number): string {
  return `KES ${n.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

export default function PaymentsScreen() {
  const insets = useSafeAreaInsets();
  const { pushLog, activeSeason } = useApp();
  const [harvesters, setHarvesters] = useState<Harvester[]>([]);
  const [rows, setRows] = useState<CoffeePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);

  const [date, setDate] = useState(todayISO());
  const [harvester, setHarvester] = useState('');
  const [buckets, setBuckets] = useState('');
  // Default rate comes from the active season; otherwise fall back to KES 100.
  const seasonRate = activeSeason?.default_bucket_rate?.toString() ?? '100';
  const [rate, setRate] = useState(seasonRate);
  const [remark, setRemark] = useState('');

  // If the active season's rate changes (e.g. user switches active season
  // while this screen is mounted) update the default unless the user has
  // already typed something different.
  useEffect(() => {
    setRate((prev) => (prev === '100' || prev === '' ? seasonRate : prev));
  }, [seasonRate]);
  const [unpaid, setUnpaid] = useState<{ buckets: number; logs: string[] }>({ buckets: 0, logs: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const harvesterOptions: DropdownOption[] = useMemo(
    () => harvesters.map((h) => ({ value: h.harvester_id || h.name, label: h.harvester_id || h.name, sublabel: h.national_id ?? '' })),
    [harvesters]
  );

  useEffect(() => {
    (async () => {
      const c = await getCachedHarvesters();
      if (c?.data) setHarvesters(c.data);
      try { setHarvesters(await fetchHarvesters()); } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!harvester) {
      setUnpaid({ buckets: 0, logs: [] });
      return;
    }
    getUnpaidBucketsForHarvester(harvester).then(setUnpaid).catch(() => setUnpaid({ buckets: 0, logs: [] }));
  }, [harvester]);

  const load = useCallback(async () => {
    try {
      setRows(await listCoffeePayments(80));
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load payments');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setError('');
    const b = Number(buckets);
    const r = Number(rate);
    if (!harvester) return setError('Pick a harvester');
    if (!b || b < 1) return setError('Buckets must be at least 1');
    if (!r || r < 1) return setError('Rate must be at least 1');

    setSaving(true);
    try {
      const created = await createCoffeePayment({
        date,
        harvester_id: harvester,
        total_buckets: b,
        rate: r,
        remark,
      });
      if (created.name) {
        try { await submitCoffeePayment(created.name); }
        catch (e: any) { pushLog('warning', `Payment ${created.name} saved but not submitted: ${e?.message ?? ''}`); }
      }
      successHaptic();
      pushLog('success', `Paid ${fmtKES(b * r)} to ${harvester}`);
      setBuckets('');
      setRemark('');
      setHarvester('');
      setOpen(false);
      load();
    } catch (e: any) {
      setError(e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const totalPaid = rows.reduce((s, r) => s + (r.total_payment || 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
      >
        <View style={styles.heroCard}>
          <Text style={styles.heroLabel}>RECENT PAYMENTS</Text>
          <Text style={styles.heroValue}>{fmtKES(totalPaid)}</Text>
          <Text style={styles.heroSub}>{rows.length} payment{rows.length === 1 ? '' : 's'}</Text>
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
        ) : rows.length === 0 ? (
          <EmptyState icon="cash-outline" title="No payments yet" subtitle="Tap + to pay a harvester for picked-up buckets." />
        ) : (
          rows.map((r) => (
            <View key={r.name} style={styles.row}>
              <View style={styles.rowIcon}>
                <Ionicons name="cash" size={16} color="#16A34A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{r.harvester_id}</Text>
                <Text style={styles.rowSub}>{r.date} · {r.total_buckets} bucket{r.total_buckets === 1 ? '' : 's'} @ KES {r.rate}</Text>
              </View>
              <Text style={styles.rowAmount}>{fmtKES(r.total_payment)}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <TouchableOpacity style={[styles.fab, { bottom: spacing.xl + insets.bottom }]} onPress={() => setOpen(true)} activeOpacity={0.85}>
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <QRScanner
        visible={scannerOpen}
        title="Scan harvester to pay"
        subtitle={activeSeason?.season_name ? `Season: ${activeSeason.season_name}` : undefined}
        onScan={async (raw) => {
          const parsed = parseScanPayload(raw);
          if (!parsed.harvester_id) throw new Error('Not a harvester QR');
          const id = parsed.harvester_id;
          // Auto-create the harvester if we've never seen them — same flow as
          // the Harvest Log scanner.
          await ensureHarvester(id);
          const u = await getUnpaidBucketsForHarvester(id);
          setHarvester(id);
          setUnpaid(u);
          if (u.buckets > 0) setBuckets(String(u.buckets));
          // Reset rate to the season default so a previous edit doesn't stick
          setRate(seasonRate);
          setScannerOpen(false);
          return {
            label: id,
            sublabel: u.buckets > 0
              ? `${u.buckets} unpaid bucket${u.buckets === 1 ? '' : 's'} · ${(u.buckets * Number(seasonRate)).toLocaleString('en-KE')} KES`
              : 'No unpaid buckets',
          };
        }}
        onClose={() => setScannerOpen(false)}
      />

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>New Payment</Text>
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <TouchableOpacity
                style={styles.scanCard}
                onPress={() => setScannerOpen(true)}
                activeOpacity={0.85}
              >
                <View style={styles.scanCardIcon}>
                  <Ionicons name="scan" size={20} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scanCardTitle}>Scan harvester QR</Text>
                  <Text style={styles.scanCardSub}>Auto-fills harvester + unpaid bucket count</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#fff" />
              </TouchableOpacity>

              <Text style={[styles.fieldLabel, { marginTop: spacing.lg }]}>OR pick manually</Text>
              <Dropdown label="" value={harvester} options={harvesterOptions} onChange={setHarvester} placeholder="Pick harvester…" />

              {harvester && unpaid.buckets > 0 && (
                <TouchableOpacity
                  style={styles.unpaidHint}
                  onPress={() => setBuckets(String(unpaid.buckets))}
                  activeOpacity={0.8}
                >
                  <Ionicons name="information-circle" size={14} color="#B45309" />
                  <Text style={styles.unpaidText}>
                    {unpaid.buckets} unpaid bucket{unpaid.buckets === 1 ? '' : 's'} — tap to fill
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={styles.fieldLabel}>Date</Text>
              <View style={styles.input}>
                <TextInput style={styles.inputText} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
              </View>

              {activeSeason ? (
                <View style={styles.seasonHint}>
                  <Ionicons name="calendar" size={12} color={colors.textSecondary} />
                  <Text style={styles.seasonHintText}>
                    {activeSeason.season_name} · default {activeSeason.default_bucket_rate ?? 100} KES/bucket
                  </Text>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Buckets</Text>
                  <View style={styles.input}>
                    <TextInput style={[styles.inputText, { fontFamily: fontFamily.bold, fontSize: fontSize.xl }]} value={buckets} onChangeText={setBuckets} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Rate (KES)</Text>
                  <View style={styles.input}>
                    <TextInput style={[styles.inputText, { fontFamily: fontFamily.bold, fontSize: fontSize.xl }]} value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="100" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
              </View>

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total Payment</Text>
                <Text style={styles.totalValue}>{fmtKES((Number(buckets) || 0) * (Number(rate) || 0))}</Text>
              </View>

              <Text style={styles.fieldLabel}>Remark (optional)</Text>
              <View style={[styles.input, { minHeight: 56 }]}>
                <TextInput style={[styles.inputText, { paddingVertical: spacing.sm }]} value={remark} onChangeText={setRemark} placeholder="e.g. Advance, full payment" placeholderTextColor={colors.textMuted} multiline />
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
                    <Text style={styles.saveText}>Save & Submit</Text>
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
  heroCard: {
    backgroundColor: colors.text,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  heroLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#A3A3A3', letterSpacing: 1 },
  heroValue: { fontFamily: fontFamily.bold, fontSize: 32, color: '#fff', marginTop: spacing.xs, letterSpacing: -1 },
  heroSub: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: '#A3A3A3', marginTop: 2 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rowIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  rowSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text },

  fab: { position: 'absolute', right: spacing.lg, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', ...shadow.md },

  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, maxHeight: '92%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  sheetTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center' },

  fieldLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.sm, marginTop: spacing.md },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, minHeight: 46, justifyContent: 'center' },
  inputText: { fontFamily: fontFamily.regular, fontSize: fontSize.md, color: colors.text, padding: 0 },

  unpaidHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#FEF3C7',
    borderRadius: borderRadius.sm,
    marginTop: spacing.md,
  },
  unpaidText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: '#B45309' },

  seasonHint: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.md, paddingHorizontal: spacing.sm },
  seasonHintText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: colors.textSecondary },

  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
  },
  scanCardIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#ffffff22',
    justifyContent: 'center', alignItems: 'center',
  },
  scanCardTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: '#fff' },
  scanCardSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: '#ffffffaa', marginTop: 2 },

  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: borderRadius.md,
  },
  totalLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.textSecondary },
  totalValue: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },

  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginTop: spacing.md },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: { marginTop: spacing.lg, marginBottom: spacing.md, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
});
