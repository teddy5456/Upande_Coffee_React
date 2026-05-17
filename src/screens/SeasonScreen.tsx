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
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';
import { useApp } from '../context/AppContext';
import EmptyState from '../components/EmptyState';
import {
  listCoffeeSeasons,
  createCoffeeSeason,
  setSeasonActive,
} from '../services/api';
import { CoffeeSeason } from '../types';
import { lightHaptic, successHaptic } from '../utils/feedback';

function fmtDate(d?: string) {
  if (!d) return '—';
  return d.slice(0, 10);
}

function fmtKES(n: number) {
  return `KES ${n.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

function fmtT(kg?: number) {
  if (!kg) return '—';
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)} t`;
  return `${kg.toFixed(0)} kg`;
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  return Math.max(0, Math.round((db - da) / 86400000));
}

function todayProgress(start?: string, end?: string): number {
  if (!start || !end) return 0;
  const total = daysBetween(start, end);
  if (total <= 0) return 0;
  const elapsed = daysBetween(start, new Date().toISOString().slice(0, 10));
  return Math.min(100, Math.max(0, (elapsed / total) * 100));
}

export default function SeasonScreen() {
  const insets = useSafeAreaInsets();
  const { pushLog, activeSeason, refreshActiveSeason, isHarvestManager } = useApp();
  const [seasons, setSeasons] = useState<CoffeeSeason[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);

  // Form state
  const [seasonName, setSeasonName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rate, setRate] = useState('100');
  const [target, setTarget] = useState('');
  const [cafe, setCafe] = useState<0 | 1>(0);
  const [ra, setRa] = useState<0 | 1>(0);
  const [makeActive, setMakeActive] = useState<0 | 1>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setSeasons(await listCoffeeSeasons());
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load seasons');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  async function activate(s: CoffeeSeason) {
    if (s.is_active) return;
    Alert.alert(
      'Switch active season?',
      `Make "${s.season_name}" the active season? The previous active season will be deactivated automatically.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate',
          onPress: async () => {
            try {
              await setSeasonActive(s.name);
              successHaptic();
              pushLog('success', `Active season: ${s.season_name}`);
              await Promise.all([load(), refreshActiveSeason()]);
            } catch (e: any) {
              pushLog('error', e?.message ?? 'Could not activate season');
            }
          },
        },
      ]
    );
  }

  async function save() {
    setError('');
    if (!seasonName.trim()) return setError('Season name is required');
    if (!startDate) return setError('Start date is required');
    if (!endDate) return setError('End date is required');
    if (endDate < startDate) return setError('End date must be on or after start date');

    setSaving(true);
    try {
      await createCoffeeSeason({
        season_name: seasonName.trim(),
        start_date: startDate,
        end_date: endDate,
        default_bucket_rate: Number(rate) || 0,
        target_cherry_kg: Number(target) || 0,
        cafe_certified: cafe,
        ra_certified: ra,
        is_active: makeActive,
        notes: '',
      });
      successHaptic();
      pushLog('success', `Season ${seasonName.trim()} created`);
      // Reset
      setSeasonName('');
      setStartDate('');
      setEndDate('');
      setRate('100');
      setTarget('');
      setCafe(0);
      setRa(0);
      setMakeActive(1);
      setOpen(false);
      await Promise.all([load(), refreshActiveSeason()]);
    } catch (e: any) {
      setError(e?.message ?? 'Could not create season');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
      >
        {/* Active season hero */}
        {activeSeason ? (
          <View style={styles.hero}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <View style={styles.heroDot} />
                <Text style={styles.heroBadgeText}>ACTIVE SEASON</Text>
              </View>
              {(activeSeason.cafe_certified || activeSeason.ra_certified) ? (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {activeSeason.cafe_certified ? <View style={styles.certPill}><Text style={styles.certText}>CAFE</Text></View> : null}
                  {activeSeason.ra_certified ? <View style={[styles.certPill, { backgroundColor: '#92400E' }]}><Text style={styles.certText}>RA</Text></View> : null}
                </View>
              ) : null}
            </View>
            <Text style={styles.heroName}>{activeSeason.season_name}</Text>
            <Text style={styles.heroRange}>{fmtDate(activeSeason.start_date)} → {fmtDate(activeSeason.end_date)}</Text>

            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${todayProgress(activeSeason.start_date, activeSeason.end_date)}%` }]} />
            </View>

            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>BUCKET RATE</Text>
                <Text style={styles.heroStatValue}>
                  {activeSeason.default_bucket_rate ? fmtKES(activeSeason.default_bucket_rate) : '—'}
                </Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>TARGET</Text>
                <Text style={styles.heroStatValue}>{fmtT(activeSeason.target_cherry_kg)}</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>WINDOW</Text>
                <Text style={styles.heroStatValue}>
                  {daysBetween(activeSeason.start_date, activeSeason.end_date)}d
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.noActiveBox}>
            <Ionicons name="alert-circle" size={18} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.noActiveTitle}>No active season</Text>
              <Text style={styles.noActiveBody}>
                Create one below — the app uses the active season's default bucket rate when paying harvesters.
              </Text>
            </View>
          </View>
        )}

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>All seasons</Text>
          <Text style={styles.listCount}>{seasons.length}</Text>
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
        ) : seasons.length === 0 ? (
          <EmptyState icon="calendar-outline" title="No seasons yet" subtitle="Tap + to create the first one." />
        ) : (
          <View style={styles.list}>
            {seasons.map((s) => (
              <TouchableOpacity
                key={s.name}
                style={styles.row}
                activeOpacity={isHarvestManager ? 0.8 : 1}
                onPress={() => isHarvestManager && activate(s)}
                disabled={!isHarvestManager || !!s.is_active}
              >
                <View style={[styles.rowIcon, s.is_active ? styles.rowIconActive : null]}>
                  <Ionicons
                    name={s.is_active ? 'star' : 'calendar-outline'}
                    size={14}
                    color={s.is_active ? '#fff' : colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.rowTitle}>{s.season_name}</Text>
                    {s.is_active ? <Text style={styles.activeChip}>ACTIVE</Text> : null}
                  </View>
                  <Text style={styles.rowSub}>
                    {fmtDate(s.start_date)} → {fmtDate(s.end_date)}{' '}
                    {s.default_bucket_rate ? `· ${fmtKES(s.default_bucket_rate)}/bucket` : ''}
                  </Text>
                </View>
                {isHarvestManager && !s.is_active && (
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { bottom: spacing.xl + insets.bottom }]}
        onPress={() => { lightHaptic(); setOpen(true); }}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md, maxHeight: '92%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>New Season</Text>
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Season Name</Text>
              <View style={styles.input}>
                <TextInput
                  style={styles.inputText}
                  value={seasonName}
                  onChangeText={setSeasonName}
                  placeholder="e.g. 2026 Main, 2025/2026 Fly Crop"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Start Date</Text>
                  <View style={styles.input}>
                    <TextInput style={styles.inputText} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>End Date</Text>
                  <View style={styles.input}>
                    <TextInput style={styles.inputText} value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Default Rate (KES/bucket)</Text>
                  <View style={styles.input}>
                    <TextInput style={[styles.inputText, { fontFamily: fontFamily.bold }]} keyboardType="decimal-pad" value={rate} onChangeText={setRate} placeholder="100" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Target Cherry (kg)</Text>
                  <View style={styles.input}>
                    <TextInput style={styles.inputText} keyboardType="number-pad" value={target} onChangeText={setTarget} placeholder="0" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Certifications</Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <CertToggle label="CAFE" active={!!cafe} color="#16A34A" onPress={() => setCafe((v) => (v ? 0 : 1))} />
                <CertToggle label="RA" active={!!ra} color="#B45309" onPress={() => setRa((v) => (v ? 0 : 1))} />
              </View>

              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Set as active</Text>
                  <Text style={styles.toggleSub}>Replaces the current active season</Text>
                </View>
                <TouchableOpacity onPress={() => setMakeActive((v) => (v ? 0 : 1))} style={[styles.toggle, !!makeActive && styles.toggleOn]} activeOpacity={0.8}>
                  <View style={[styles.toggleDot, !!makeActive && styles.toggleDotOn]} />
                </TouchableOpacity>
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
                    <Text style={styles.saveText}>Save Season</Text>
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
      style={[ctStyle.chip, active && { backgroundColor: color + '15', borderColor: color }]}
      activeOpacity={0.8}
    >
      <View style={[ctStyle.dot, { backgroundColor: active ? color : '#E5E5E5' }]} />
      <Text style={[ctStyle.text, active && { color, fontFamily: fontFamily.bold }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const ctStyle = StyleSheet.create({
  chip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  text: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.textSecondary, letterSpacing: 0.5 },
});

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.text,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingVertical: 3, backgroundColor: '#ffffff15', borderRadius: borderRadius.full },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  heroBadgeText: { fontFamily: fontFamily.semiBold, fontSize: 10, letterSpacing: 1, color: '#fff' },
  certPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: '#16A34A' },
  certText: { fontFamily: fontFamily.bold, fontSize: 9, color: '#fff', letterSpacing: 0.5 },

  heroName: { fontFamily: fontFamily.bold, fontSize: 30, color: '#fff', marginTop: spacing.md, letterSpacing: -0.8 },
  heroRange: { fontFamily: fontFamily.medium, fontSize: fontSize.sm, color: '#A3A3A3', marginTop: 4 },

  progressBar: { height: 6, backgroundColor: '#ffffff15', borderRadius: 3, marginTop: spacing.lg, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#A8261C', borderRadius: 3 },

  heroStats: { flexDirection: 'row', marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff15' },
  heroStat: { flex: 1 },
  heroStatLabel: { fontFamily: fontFamily.semiBold, fontSize: 9, letterSpacing: 1, color: '#A3A3A3' },
  heroStatValue: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff', marginTop: 4 },
  heroStatDivider: { width: StyleSheet.hairlineWidth, backgroundColor: '#ffffff15' },

  noActiveBox: { flexDirection: 'row', gap: spacing.sm, backgroundColor: '#FEF3C7', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: '#FCD34D', marginBottom: spacing.lg },
  noActiveTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: '#B45309' },
  noActiveBody: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: '#92400E', marginTop: 2, lineHeight: 18 },

  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  listTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.lg, color: colors.text, letterSpacing: -0.3 },
  listCount: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textMuted },

  list: { backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, justifyContent: 'center', alignItems: 'center' },
  rowIconActive: { backgroundColor: colors.text },
  rowTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  rowSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  activeChip: { fontFamily: fontFamily.bold, fontSize: 9, color: '#16A34A', letterSpacing: 0.5, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: '#DCFCE7', borderRadius: 4 },

  fab: { position: 'absolute', right: spacing.lg, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', ...shadow.md },

  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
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

  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: borderRadius.md },
  toggleTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  toggleSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  toggle: { width: 46, height: 26, borderRadius: 13, backgroundColor: '#E5E5E5', padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.text },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleDotOn: { transform: [{ translateX: 20 }] },

  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginTop: spacing.md },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  saveBtn: { marginTop: spacing.lg, marginBottom: spacing.md, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  saveText: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: '#fff' },
});
