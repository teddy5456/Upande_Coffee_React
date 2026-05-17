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
import { createBooking, listBookings, listCustomers } from '../services/api';
import { Booking } from '../types';
import { successHaptic } from '../utils/feedback';

const PARCHMENT_TYPES = ['P1', 'P2', 'P3', 'PL', 'Mbuni', 'Naturals', 'Estate Cured'];

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

export default function BookingsScreen() {
  const insets = useSafeAreaInsets();
  const { pushLog } = useApp();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customers, setCustomers] = useState<{ name: string; customer_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'All' | 'Draft' | 'Booked' | 'Milling' | 'Completed'>('All');

  // Form
  const [outturnNumber, setOutturnNumber] = useState('');
  const [grower, setGrower] = useState('');
  const [isInternal, setIsInternal] = useState<0 | 1>(0);
  const [parchmentType, setParchmentType] = useState('P1');
  const [bookingDate, setBookingDate] = useState(todayISO());
  const [expectedDate, setExpectedDate] = useState('');
  const [cafe, setCafe] = useState<0 | 1>(0);
  const [ra, setRa] = useState<0 | 1>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const customerOptions: DropdownOption[] = useMemo(
    () => customers.map((c) => ({ value: c.name, label: c.customer_name, sublabel: c.name })),
    [customers]
  );

  useEffect(() => {
    (async () => {
      try { setCustomers(await listCustomers('', 200)); } catch {}
    })();
  }, []);

  const load = useCallback(async () => {
    try {
      const rows = await listBookings(80);
      setBookings(rows);
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setError('');
    if (!outturnNumber.trim()) return setError('Outturn number is required');
    if (!grower) return setError('Pick the grower');
    if (!parchmentType) return setError('Pick a parchment type');

    setSaving(true);
    try {
      const r = await createBooking({
        outturn_number: outturnNumber.trim(),
        grower,
        is_internal: isInternal,
        parchment_type: parchmentType,
        booking_date: bookingDate,
        expected_delivery_date: expectedDate || undefined,
        cafe, ra,
      });
      successHaptic();
      pushLog('success', `Booking ${r.name} created`);
      setOutturnNumber('');
      setGrower('');
      setIsInternal(0);
      setCafe(0); setRa(0);
      setOpen(false);
      load();
    } catch (e: any) {
      setError(e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const filtered = bookings.filter((b) => filter === 'All' ? true : b.status === filter);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
      >
        <Text style={styles.lead}>Outturn bookings register coffee with the dry mill. Internal = Endebess; otherwise it's an outgrower.</Text>

        <View style={styles.filterRow}>
          {(['All', 'Draft', 'Booked', 'Milling', 'Completed'] as const).map((f) => (
            <TouchableOpacity key={f} onPress={() => setFilter(f)} style={[styles.filterChip, filter === f && styles.filterChipActive]} activeOpacity={0.7}>
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>{f}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
        ) : filtered.length === 0 ? (
          <EmptyState icon="bookmark-outline" title="No bookings" subtitle="Tap + to register the first outturn booking." />
        ) : (
          filtered.map((b) => (
            <View key={b.name} style={styles.card}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text style={styles.outturn}>{b.outturn_number}</Text>
                    {b.is_internal ? <View style={styles.internalPill}><Text style={styles.internalText}>INTERNAL</Text></View> : null}
                  </View>
                  <Text style={styles.cardSub}>{b.grower}{b.grower_code ? ` · ${b.grower_code}` : ''}</Text>
                </View>
                <View style={[styles.statusPill, statusStyle(b.status)]}>
                  <Text style={[styles.statusText, { color: statusStyle(b.status).color }]}>{b.status}</Text>
                </View>
              </View>

              <View style={styles.metaGrid}>
                <Meta label="Parchment" value={b.parchment_type} />
                <Meta label="Booked" value={b.booking_date} />
                <Meta label="Bags" value={b.no_of_bags ? `${b.no_of_bags}` : '—'} />
                <Meta label="Net" value={b.net_weight ? `${b.net_weight.toFixed(0)} kg` : '—'} />
              </View>

              {(b.cafe || b.ra) ? (
                <View style={styles.flagsRow}>
                  {b.cafe ? <Flag color="#16A34A" bg="#DCFCE7" label="CAFE" /> : null}
                  {b.ra ? <Flag color="#B45309" bg="#FEF3C7" label="RA" /> : null}
                </View>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

      <TouchableOpacity style={[styles.fab, { bottom: spacing.xl + insets.bottom }]} onPress={() => setOpen(true)} activeOpacity={0.85}>
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>New Booking</Text>
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Outturn Number</Text>
              <View style={styles.input}>
                <TextInput style={styles.inputText} value={outturnNumber} onChangeText={setOutturnNumber} placeholder="e.g. K-2026-042" placeholderTextColor={colors.textMuted} autoCapitalize="characters" />
              </View>

              <View style={{ height: spacing.md }} />
              <Dropdown label="Grower" value={grower} options={customerOptions} onChange={setGrower} placeholder="Pick grower / customer…" />

              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Internal (Endebess Estate)</Text>
                  <Text style={styles.toggleSub}>Tick if this is estate coffee</Text>
                </View>
                <TouchableOpacity onPress={() => setIsInternal((v) => (v ? 0 : 1))} style={[styles.toggle, !!isInternal && styles.toggleOn]} activeOpacity={0.8}>
                  <View style={[styles.toggleDot, !!isInternal && styles.toggleDotOn]} />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Parchment Type</Text>
              <View style={styles.chipsRow}>
                {PARCHMENT_TYPES.map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setParchmentType(p)}
                    style={[styles.parchmentChip, parchmentType === p && styles.parchmentChipActive]}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.parchmentChipText, parchmentType === p && styles.parchmentChipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Booking Date</Text>
                  <View style={styles.input}><TextInput style={styles.inputText} value={bookingDate} onChangeText={setBookingDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} /></View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Expected</Text>
                  <View style={styles.input}><TextInput style={styles.inputText} value={expectedDate} onChangeText={setExpectedDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} /></View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Certifications</Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <CertToggle label="CAFE" active={!!cafe} color="#16A34A" onPress={() => setCafe((v) => (v ? 0 : 1))} />
                <CertToggle label="RA" active={!!ra} color="#B45309" onPress={() => setRa((v) => (v ? 0 : 1))} />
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
                    <Text style={styles.saveText}>Save Booking</Text>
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

function CertToggle({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.certChip, active && { backgroundColor: color + '15', borderColor: color }]}
      activeOpacity={0.8}
    >
      <View style={[styles.certDot, { backgroundColor: active ? color : '#E5E5E5' }]} />
      <Text style={[styles.certText, active && { color, fontFamily: fontFamily.bold }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Meta({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

function Flag({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: bg, borderRadius: borderRadius.full }}>
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ fontFamily: fontFamily.semiBold, fontSize: 10, color, letterSpacing: 0.5 }}>{label}</Text>
    </View>
  );
}

function statusStyle(status: string): { color: string; backgroundColor: string; borderColor: string } {
  switch (status) {
    case 'Completed': return { color: '#16A34A', backgroundColor: '#DCFCE7', borderColor: '#86EFAC' };
    case 'Milling': return { color: '#7C3AED', backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' };
    case 'Transferred': return { color: '#2563EB', backgroundColor: '#DBEAFE', borderColor: '#93C5FD' };
    case 'Booked': return { color: '#B45309', backgroundColor: '#FEF3C7', borderColor: '#FCD34D' };
    default: return { color: '#525252', backgroundColor: '#F5F5F5', borderColor: '#E5E5E5' };
  }
}

const styles = StyleSheet.create({
  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },

  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  filterChip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  filterText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textSecondary, letterSpacing: 0.3 },
  filterTextActive: { color: '#fff' },

  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  outturn: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text },
  cardSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },

  internalPill: { paddingHorizontal: 6, paddingVertical: 2, backgroundColor: colors.text, borderRadius: 4 },
  internalText: { fontFamily: fontFamily.bold, fontSize: 9, color: '#fff', letterSpacing: 0.5 },

  statusPill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, borderWidth: 1 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs },

  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md, gap: spacing.md },
  metaCell: { flexBasis: '22%', flexGrow: 1, minWidth: 60 },
  metaLabel: { fontFamily: fontFamily.medium, fontSize: 10, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  metaValue: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginTop: 2 },

  flagsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },

  fab: { position: 'absolute', right: spacing.lg, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', ...shadow.md },

  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, maxHeight: '92%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  sheetTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center' },

  fieldLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.sm, marginTop: spacing.md },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, minHeight: 46, justifyContent: 'center' },
  inputText: { fontFamily: fontFamily.regular, fontSize: fontSize.md, color: colors.text, padding: 0 },

  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: borderRadius.md },
  toggleTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  toggleSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  toggle: { width: 46, height: 26, borderRadius: 13, backgroundColor: '#E5E5E5', padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.text },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleDotOn: { transform: [{ translateX: 20 }] },

  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  parchmentChip: { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: borderRadius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  parchmentChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  parchmentChipText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.textSecondary },
  parchmentChipTextActive: { color: '#fff' },

  certChip: {
    flex: 1,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  certDot: { width: 12, height: 12, borderRadius: 6 },
  certText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.textSecondary, letterSpacing: 0.5 },

  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginTop: spacing.md },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: { marginTop: spacing.lg, marginBottom: spacing.md, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
});
