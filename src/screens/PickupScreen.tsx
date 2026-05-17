import React, { useCallback, useEffect, useState } from 'react';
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
  fetchBlocks,
  createHarvestPickup,
  submitHarvestPickup,
  listHarvestPickups,
} from '../services/api';
import { getCachedBlocks } from '../database/settings';
import { lightHaptic, successHaptic } from '../utils/feedback';
import { HarvestPickup } from '../types';

interface PickupRow { id: string; block: string; bucket_count: string; weight_kg: string; }

function todayISO(): string { return new Date().toISOString().slice(0, 10); }

export default function PickupScreen() {
  const { pushLog } = useApp();
  const insets = useSafeAreaInsets();

  const [blocks, setBlocks] = useState<{ name: string; warehouse_name: string }[]>([]);
  const [pickups, setPickups] = useState<HarvestPickup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);

  const [date, setDate] = useState(todayISO());
  const [tractor, setTractor] = useState('');
  const [withWeights, setWithWeights] = useState(false);
  const [rows, setRows] = useState<PickupRow[]>([{ id: '1', block: '', bucket_count: '', weight_kg: '' }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const blockOptions: DropdownOption[] = blocks.map((b) => ({ value: b.name, label: b.warehouse_name }));

  useEffect(() => {
    (async () => {
      const bc = await getCachedBlocks();
      if (bc?.data) setBlocks(bc.data);
      try { setBlocks(await fetchBlocks()); } catch {}
    })();
  }, []);

  const load = useCallback(async () => {
    try {
      const rows = await listHarvestPickups(50);
      setPickups(rows);
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load pickups');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  function addRow() {
    setRows((r) => [...r, { id: String(Date.now()), block: '', bucket_count: '', weight_kg: '' }]);
  }

  function removeRow(id: string) {
    setRows((r) => (r.length === 1 ? r : r.filter((x) => x.id !== id)));
  }

  function updateRow(id: string, patch: Partial<PickupRow>) {
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  async function save() {
    setError('');
    const valid = rows.filter((r) => r.block && Number(r.bucket_count) > 0);
    if (valid.length === 0) return setError('Add at least one block with buckets');
    if (withWeights && valid.some((r) => !(Number(r.weight_kg) > 0))) {
      return setError('All rows need a weight to mark Weighed');
    }

    setSaving(true);
    try {
      const created = await createHarvestPickup({
        date,
        tractor: tractor || undefined,
        status: withWeights ? 'Weighed' : 'Pending Weighbridge',
        block_pickups: valid.map((r) => ({
          block: r.block,
          bucket_count: Number(r.bucket_count),
          weight_kg: Number(r.weight_kg || 0),
        })),
      });

      if (withWeights && created.name) {
        try {
          await submitHarvestPickup(created.name);
        } catch (e: any) {
          // Submission failed but pickup was created — surface as a warning
          pushLog('warning', `Pickup ${created.name} created but submit failed: ${e?.message ?? ''}`);
        }
      }

      successHaptic();
      pushLog('success', `Pickup ${created.name} created`);
      setRows([{ id: '1', block: '', bucket_count: '', weight_kg: '' }]);
      setTractor('');
      setWithWeights(false);
      setCreatorOpen(false);
      load();
    } catch (e: any) {
      setError(e?.message ?? 'Could not create pickup');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + 60 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />
        }
      >
        <Text style={styles.lead}>
          Pickups move cherry from blocks to the wet mill. Create one for each tractor trip, then weigh at the bridge.
        </Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
        ) : pickups.length === 0 ? (
          <EmptyState
            icon="car-outline"
            title="No pickups yet"
            subtitle="Tap the + button to record the first one."
          />
        ) : (
          <View style={styles.list}>
            {pickups.map((p) => (
              <View key={p.name} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.name}</Text>
                  <Text style={styles.rowSub}>
                    {p.date} · {p.total_buckets} buckets · {(p.total_weight_kg || 0).toFixed(1)} kg
                  </Text>
                  {p.tractor ? <Text style={styles.rowMeta}>Tractor: {p.tractor}</Text> : null}
                </View>
                <View style={[styles.statusPill, statusStyle(p.status)]}>
                  <Text style={[styles.statusText, { color: statusStyle(p.status).color }]}>{p.status}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { bottom: spacing.xl + insets.bottom }]}
        onPress={() => { lightHaptic(); setCreatorOpen(true); }}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <Modal visible={creatorOpen} transparent animationType="slide" onRequestClose={() => setCreatorOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}
        >
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md, maxHeight: '92%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>New Pickup</Text>
              <TouchableOpacity onPress={() => setCreatorOpen(false)} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Date</Text>
              <View style={styles.input}>
                <TextInput
                  style={styles.inputText}
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <Text style={styles.fieldLabel}>Tractor (optional)</Text>
              <View style={styles.input}>
                <TextInput
                  style={styles.inputText}
                  value={tractor}
                  onChangeText={setTractor}
                  placeholder="Tractor Asset ID, e.g. T-001"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Mark as Weighed</Text>
                  <Text style={styles.toggleSub}>Submits and moves stock to wet mill</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setWithWeights((v) => !v)}
                  style={[styles.toggle, withWeights && styles.toggleOn]}
                  activeOpacity={0.8}
                >
                  <View style={[styles.toggleDot, withWeights && styles.toggleDotOn]} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Block pickups</Text>

              {rows.map((r, idx) => (
                <View key={r.id} style={styles.pickupRow}>
                  <View style={styles.pickupHeader}>
                    <Text style={styles.pickupIdx}>#{idx + 1}</Text>
                    {rows.length > 1 && (
                      <TouchableOpacity onPress={() => removeRow(r.id)} style={styles.removeBtn} activeOpacity={0.7}>
                        <Ionicons name="trash-outline" size={14} color={colors.error} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <Dropdown
                    placeholder="Block"
                    value={r.block}
                    options={blockOptions}
                    onChange={(v) => updateRow(r.id, { block: v })}
                  />
                  <View style={{ height: spacing.sm }} />
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <View style={[styles.input, { flex: 1 }]}>
                      <TextInput
                        style={styles.inputText}
                        keyboardType="number-pad"
                        value={r.bucket_count}
                        onChangeText={(v) => updateRow(r.id, { bucket_count: v })}
                        placeholder="Buckets"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                    {withWeights && (
                      <View style={[styles.input, { flex: 1 }]}>
                        <TextInput
                          style={styles.inputText}
                          keyboardType="decimal-pad"
                          value={r.weight_kg}
                          onChangeText={(v) => updateRow(r.id, { weight_kg: v })}
                          placeholder="kg"
                          placeholderTextColor={colors.textMuted}
                        />
                      </View>
                    )}
                  </View>
                </View>
              ))}

              <TouchableOpacity onPress={addRow} style={styles.addRow} activeOpacity={0.7}>
                <Ionicons name="add-circle-outline" size={16} color={colors.text} />
                <Text style={styles.addRowText}>Add another block</Text>
              </TouchableOpacity>

              {error ? (
                <View style={styles.errBox}>
                  <Ionicons name="alert-circle" size={14} color={colors.error} />
                  <Text style={styles.errText}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.7 }]} onPress={save} disabled={saving} activeOpacity={0.8}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                    <Text style={styles.saveText}>{withWeights ? 'Create & Submit' : 'Save Pickup'}</Text>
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

function statusStyle(status: string): { color: string; backgroundColor: string; borderColor: string } {
  if (status === 'Weighed') return { color: '#16A34A', backgroundColor: '#DCFCE7', borderColor: '#86EFAC' };
  if (status === 'Cancelled') return { color: '#A3A3A3', backgroundColor: '#F5F5F5', borderColor: '#E5E5E5' };
  return { color: '#B45309', backgroundColor: '#FEF3C7', borderColor: '#FCD34D' };
}

const styles = StyleSheet.create({
  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },

  list: { backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  row: { padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  rowSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  rowMeta: { fontFamily: fontFamily.regular, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  statusPill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, borderWidth: 1 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, letterSpacing: 0.3 },

  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center',
    ...shadow.md,
  },

  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  sheetTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center' },

  fieldLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.sm, marginTop: spacing.sm },
  input: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    justifyContent: 'center',
  },
  inputText: { fontFamily: fontFamily.regular, fontSize: fontSize.md, color: colors.text, padding: 0 },

  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: borderRadius.md },
  toggleTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  toggleSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  toggle: { width: 46, height: 26, borderRadius: 13, backgroundColor: '#E5E5E5', padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.text },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleDotOn: { transform: [{ translateX: 20 }] },

  pickupRow: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  pickupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  pickupIdx: { fontFamily: fontFamily.bold, fontSize: fontSize.xs, color: colors.textMuted, letterSpacing: 0.5 },
  removeBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(239, 68, 68, 0.08)', justifyContent: 'center', alignItems: 'center' },

  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md, justifyContent: 'center' },
  addRowText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },

  errBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    padding: spacing.md, borderRadius: borderRadius.sm,
    marginTop: spacing.md,
  },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: {
    marginTop: spacing.lg, marginBottom: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md, paddingVertical: spacing.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
});
