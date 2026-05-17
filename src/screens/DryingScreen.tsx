import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import { useApp } from '../context/AppContext';
import { listDryingAssignments, fetchDryingTables } from '../services/api';
import { getCachedDryingTables } from '../database/settings';
import { DryingAssignment, DryingTable } from '../types';

export default function DryingScreen() {
  const { pushLog } = useApp();
  const [assignments, setAssignments] = useState<DryingAssignment[]>([]);
  const [tables, setTables] = useState<DryingTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'In Progress' | 'Completed' | 'All'>('In Progress');

  const load = useCallback(async () => {
    try {
      const [a, t] = await Promise.all([
        listDryingAssignments(80),
        fetchDryingTables().catch(async () => (await getCachedDryingTables())?.data ?? []),
      ]);
      setAssignments(a);
      setTables(t);
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load drying data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  const filtered = assignments.filter((a) =>
    filter === 'All' ? true : a.drying_status === filter
  );

  const tablesByStatus = {
    Occupied: tables.filter((t) => t.status === 'Occupied'),
    Available: tables.filter((t) => t.status === 'Available'),
    Maintenance: tables.filter((t) => t.status === 'Under Maintenance'),
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: spacing.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
    >
      <Text style={styles.lead}>Track drying progress, table occupancy and yield. Manage individual batches and removals from ERP — this view is read-only.</Text>

      {/* Table heatmap */}
      <SectionHeader title="Drying tables" />
      <View style={styles.tableGrid}>
        {tables.map((t) => {
          const color =
            t.status === 'Occupied' ? '#A8261C' :
            t.status === 'Under Maintenance' ? '#A3A3A3' :
            '#E5E5E5';
          const textColor = t.status === 'Occupied' ? '#fff' : colors.text;
          return (
            <View key={t.name} style={[styles.tableCell, { backgroundColor: color }]}>
              <Text style={[styles.tableCellId, { color: textColor }]}>{t.table_id}</Text>
              {t.current_debes != null && (
                <Text style={[styles.tableCellSub, { color: textColor + 'CC' }]}>{t.current_debes}d</Text>
              )}
            </View>
          );
        })}
      </View>
      <View style={styles.legendRow}>
        <Legend color="#A8261C" label={`Occupied · ${tablesByStatus.Occupied.length}`} />
        <Legend color="#E5E5E5" label={`Available · ${tablesByStatus.Available.length}`} dark />
        <Legend color="#A3A3A3" label={`Maintenance · ${tablesByStatus.Maintenance.length}`} />
      </View>

      {/* Filter tabs */}
      <SectionHeader title="Drying assignments" />
      <View style={styles.filterRow}>
        {(['In Progress', 'Completed', 'All'] as const).map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterChip, filter === f && styles.filterChipActive]}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="sunny-outline" title="No drying assignments" subtitle="Drying batches created in ERP will show here." />
      ) : (
        filtered.map((a) => (
          <View key={a.name} style={styles.assignCard}>
            <View style={styles.assignHead}>
              <View>
                <Text style={styles.assignName}>{a.batch}</Text>
                <Text style={styles.assignSub}>{a.start_date} {a.end_date ? `→ ${a.end_date}` : ''}</Text>
              </View>
              <View style={[styles.statusPill, statusStyle(a.drying_status)]}>
                <Text style={[styles.statusText, { color: statusStyle(a.drying_status).color }]}>{a.drying_status}</Text>
              </View>
            </View>

            <View style={styles.metricsRow}>
              <Metric label="Initial" value={`${(a.total_initial_weight_kg ?? 0).toFixed(0)} kg`} />
              <Metric label="Final" value={a.total_final_weight_kg ? `${a.total_final_weight_kg.toFixed(0)} kg` : '—'} />
              <Metric label="Debes" value={a.total_debes ?? '—'} />
              <Metric label="Yield" value={a.yield_percentage != null ? `${a.yield_percentage.toFixed(1)}%` : '—'} />
            </View>
          </View>
        ))
      )}
      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

function Legend({ color, label, dark }: { color: string; label: string; dark?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color, borderWidth: dark ? 1 : 0, borderColor: colors.border }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function statusStyle(status: string): { color: string; backgroundColor: string; borderColor: string } {
  if (status === 'Completed') return { color: '#16A34A', backgroundColor: '#DCFCE7', borderColor: '#86EFAC' };
  return { color: '#B45309', backgroundColor: '#FEF3C7', borderColor: '#FCD34D' };
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },

  tableGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tableCell: { width: 56, height: 50, borderRadius: borderRadius.sm, justifyContent: 'center', alignItems: 'center' },
  tableCellId: { fontFamily: fontFamily.bold, fontSize: fontSize.xs },
  tableCellSub: { fontFamily: fontFamily.regular, fontSize: 9, marginTop: 2 },

  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: colors.textSecondary },

  filterRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  filterChip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  filterText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textSecondary, letterSpacing: 0.3 },
  filterTextActive: { color: '#fff' },

  assignCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  assignHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  assignName: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text },
  assignSub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  statusPill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, borderWidth: 1 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs },

  metricsRow: { flexDirection: 'row', marginTop: spacing.md, gap: spacing.sm },
  metric: { flex: 1 },
  metricLabel: { fontFamily: fontFamily.medium, fontSize: 10, color: colors.textMuted, letterSpacing: 0.5, textTransform: 'uppercase' },
  metricValue: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text, marginTop: 2 },
});
