import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';
import { useApp } from '../context/AppContext';
import StatCard from '../components/StatCard';
import SectionHeader from '../components/SectionHeader';
import EmptyState from '../components/EmptyState';
import {
  listHarvestLogs,
  listHarvestPickups,
  listDryingAssignments,
  listBookings,
} from '../services/api';
import { HarvestLog, HarvestPickup, DryingAssignment, Booking } from '../types';

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function fmtNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function fmtKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}t`;
  return `${n.toFixed(0)} kg`;
}

export default function DashboardScreen() {
  const navigation = useNavigation<any>();
  const { fullName, isConnected, isHarvestUser, activeSeason } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [todayLogs, setTodayLogs] = useState<HarvestLog[]>([]);
  const [pickups, setPickups] = useState<HarvestPickup[]>([]);
  const [drying, setDrying] = useState<DryingAssignment[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setErr('');
    try {
      const today = todayISO();
      const [l, p, d, b] = await Promise.all([
        listHarvestLogs(today, today).catch(() => [] as HarvestLog[]),
        listHarvestPickups(15).catch(() => [] as HarvestPickup[]),
        listDryingAssignments(15).catch(() => [] as DryingAssignment[]),
        listBookings(15).catch(() => [] as Booking[]),
      ]);
      setTodayLogs(l);
      setPickups(p);
      setDrying(d);
      setBookings(b);
    } catch (e: any) {
      setErr(e?.message ?? 'Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  const todayBuckets = todayLogs.reduce((s, r) => s + (r.bucket_count || 0), 0);
  const pendingPickups = pickups.filter((p) => p.status === 'Pending Weighbridge').length;
  const dryingInProgress = drying.filter((d) => d.drying_status === 'In Progress').length;
  const openBookings = bookings.filter((b) => b.status !== 'Completed' && b.status !== 'Cancelled').length;
  const totalParchmentBags = bookings.reduce((s, b) => s + (b.no_of_bags ?? 0), 0);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const firstName = fullName.split(' ')[0] || 'there';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Greeting hero */}
      <View style={styles.hero}>
        <View>
          <Text style={styles.greeting}>{greeting},</Text>
          <Text style={styles.name}>{firstName}</Text>
          <Text style={styles.subtitle}>
            {isHarvestUser ? 'Coffee Harvest dashboard' : 'Coffee Harvest viewer'}
          </Text>
        </View>
        {!isConnected && (
          <View style={styles.offlineBadge}>
            <Ionicons name="cloud-offline-outline" size={12} color={colors.warning} />
            <Text style={styles.offlineText}>Offline</Text>
          </View>
        )}
      </View>

      {/* Season banner */}
      {activeSeason ? (
        <TouchableOpacity
          style={styles.seasonBanner}
          onPress={() => navigation.navigate('Season')}
          activeOpacity={0.85}
        >
          <View style={styles.seasonBannerIcon}>
            <Ionicons name="calendar" size={14} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.seasonBannerLabel}>SEASON</Text>
            <Text style={styles.seasonBannerName} numberOfLines={1}>{activeSeason.season_name}</Text>
          </View>
          <Text style={styles.seasonBannerDates} numberOfLines={1}>
            {activeSeason.start_date?.slice(5)} → {activeSeason.end_date?.slice(5)}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.text} />
        </View>
      ) : (
        <>
          {err ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={14} color={colors.error} />
              <Text style={styles.errorText}>{err}</Text>
            </View>
          ) : null}

          {/* Today stats */}
          <Text style={styles.kicker}>TODAY</Text>
          <View style={styles.row}>
            <StatCard icon="leaf-outline" label="Buckets" value={fmtNumber(todayBuckets)} hint={`${todayLogs.length} logs`} accent="#16A34A" />
            <View style={{ width: spacing.sm }} />
            <StatCard icon="people-outline" label="Harvesters" value={new Set(todayLogs.map((r) => r.harvester_id)).size} hint="picking" accent="#0EA5E9" />
          </View>

          <View style={[styles.row, { marginTop: spacing.sm }]}>
            <StatCard icon="car-outline" label="Pending pickups" value={pendingPickups} hint="awaiting weighbridge" accent="#F59E0B" />
            <View style={{ width: spacing.sm }} />
            <StatCard icon="sunny-outline" label="Drying" value={dryingInProgress} hint="batches active" accent="#EAB308" />
          </View>

          <View style={[styles.row, { marginTop: spacing.sm }]}>
            <StatCard icon="bookmark-outline" label="Open bookings" value={openBookings} hint={`${fmtNumber(totalParchmentBags)} bags`} accent="#A8261C" />
            <View style={{ width: spacing.sm }} />
            <StatCard icon="cube-outline" label="Drying yield" value={`${dryingMeanYield(drying)}%`} hint="avg, recent" accent="#7C3AED" />
          </View>

          {/* Quick actions */}
          <SectionHeader title="Quick actions" />
          <View style={styles.quickGrid}>
            {QUICK.map((q) => (
              <TouchableOpacity
                key={q.tab}
                style={styles.quickCard}
                onPress={() => navigation.navigate(q.tab)}
                activeOpacity={0.85}
              >
                <View style={[styles.quickIcon, { backgroundColor: q.bg }]}>
                  <Ionicons name={q.icon} size={18} color={q.color} />
                </View>
                <Text style={styles.quickLabel}>{q.label}</Text>
                <Text style={styles.quickHint} numberOfLines={1}>{q.hint}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Recent activity */}
          <SectionHeader title="Recent pickups" actionLabel="See all" actionIcon="arrow-forward" onAction={() => navigation.navigate('Pickup')} />
          {pickups.length === 0 ? (
            <EmptyState icon="car-outline" title="No pickups yet" subtitle="Build the first pickup once tractors start loading from the blocks." />
          ) : (
            <View style={styles.list}>
              {pickups.slice(0, 4).map((p) => (
                <View key={p.name} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{p.name}</Text>
                    <Text style={styles.listSub}>
                      {p.date} · {p.total_buckets} buckets · {fmtKg(p.total_weight_kg)}
                    </Text>
                  </View>
                  <View style={[styles.pillBadge, statusPill(p.status)]}>
                    <Text style={[styles.pillText, { color: statusPill(p.status).color }]}>{p.status}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <SectionHeader title="Recent bookings" actionLabel="See all" actionIcon="arrow-forward" onAction={() => navigation.navigate('Bookings')} />
          {bookings.length === 0 ? (
            <EmptyState icon="bookmark-outline" title="No bookings yet" subtitle="Outturns booked at the dry mill will appear here." />
          ) : (
            <View style={styles.list}>
              {bookings.slice(0, 4).map((b) => (
                <View key={b.name} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{b.outturn_number}</Text>
                    <Text style={styles.listSub}>
                      {b.grower}{b.is_internal ? ' · Internal' : ''} · {b.parchment_type}
                    </Text>
                  </View>
                  <View style={[styles.pillBadge, bookingPill(b.status)]}>
                    <Text style={[styles.pillText, { color: bookingPill(b.status).color }]}>{b.status}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={{ height: spacing.xxl }} />
        </>
      )}
    </ScrollView>
  );
}

const QUICK: { tab: string; label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; bg: string; color: string }[] = [
  { tab: 'Harvest', label: 'Log Harvest', hint: 'scan a harvester', icon: 'leaf-outline', bg: '#DCFCE7', color: '#16A34A' },
  { tab: 'Pickup', label: 'New Pickup', hint: 'tractor → bridge', icon: 'car-outline', bg: '#FEF3C7', color: '#B45309' },
  { tab: 'Moisture', label: 'Moisture', hint: 'daily reading', icon: 'water-outline', bg: '#DBEAFE', color: '#2563EB' },
  { tab: 'Bookings', label: 'Booking', hint: 'register outturn', icon: 'bookmark-outline', bg: '#FCE7E7', color: '#A8261C' },
  { tab: 'Payments', label: 'Payment', hint: 'pay harvester', icon: 'cash-outline', bg: '#EDE9FE', color: '#7C3AED' },
  { tab: 'Reports', label: 'Reports', hint: 'blocks, yield', icon: 'bar-chart-outline', bg: '#F5F5F5', color: '#171717' },
];

function dryingMeanYield(rows: DryingAssignment[]): string {
  const withYield = rows.filter((r) => r.yield_percentage != null);
  if (withYield.length === 0) return '—';
  const m = withYield.reduce((s, r) => s + (r.yield_percentage ?? 0), 0) / withYield.length;
  return m.toFixed(1);
}

function statusPill(status: string): { color: string; backgroundColor: string; borderColor: string } {
  if (status === 'Weighed') return { color: '#16A34A', backgroundColor: '#DCFCE7', borderColor: '#86EFAC' };
  if (status === 'Cancelled') return { color: '#A3A3A3', backgroundColor: '#F5F5F5', borderColor: '#E5E5E5' };
  return { color: '#B45309', backgroundColor: '#FEF3C7', borderColor: '#FCD34D' };
}

function bookingPill(status: string): { color: string; backgroundColor: string; borderColor: string } {
  switch (status) {
    case 'Completed':
      return { color: '#16A34A', backgroundColor: '#DCFCE7', borderColor: '#86EFAC' };
    case 'Milling':
      return { color: '#7C3AED', backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' };
    case 'Transferred':
      return { color: '#2563EB', backgroundColor: '#DBEAFE', borderColor: '#93C5FD' };
    case 'Booked':
      return { color: '#B45309', backgroundColor: '#FEF3C7', borderColor: '#FCD34D' };
    default:
      return { color: '#525252', backgroundColor: '#F5F5F5', borderColor: '#E5E5E5' };
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  hero: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  greeting: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary },
  name: { fontFamily: fontFamily.bold, fontSize: fontSize.xxl, color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },

  offlineBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  offlineText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.warning },

  kicker: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textMuted, letterSpacing: 1.5, marginBottom: spacing.sm },

  seasonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  seasonBannerIcon: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#A8261C',
    justifyContent: 'center', alignItems: 'center',
  },
  seasonBannerLabel: { fontFamily: fontFamily.semiBold, fontSize: 9, color: colors.textMuted, letterSpacing: 1 },
  seasonBannerName: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginTop: 1 },
  seasonBannerDates: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: colors.textMuted },

  row: { flexDirection: 'row' },

  loadingBox: { paddingVertical: spacing.xxl, alignItems: 'center' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderRadius: borderRadius.sm,
    marginBottom: spacing.md,
  },
  errorText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  quickIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.sm },
  quickLabel: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  quickHint: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },

  list: { backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  listTitle: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  listSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  pillBadge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, borderWidth: 1 },
  pillText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, letterSpacing: 0.3 },
});
