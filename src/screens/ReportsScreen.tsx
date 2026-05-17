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
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';
import { useApp } from '../context/AppContext';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import { getBlockSummary, runFrappeReport } from '../services/api';
import { BlockSummaryRow } from '../types';

function fmtKES(n: number): string {
  return `KES ${n.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

function fmtKg(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)} t`;
  return `${n.toFixed(0)} kg`;
}

function todayISO(): string { return new Date().toISOString().slice(0, 10); }
function isoMinus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function ReportsScreen() {
  const { pushLog } = useApp();
  const [tab, setTab] = useState<'blocks' | 'dispatch' | 'conversion'>('blocks');
  const [fromDate, setFromDate] = useState(isoMinus(30));
  const [toDate, setToDate] = useState(todayISO());

  const [blockRows, setBlockRows] = useState<BlockSummaryRow[]>([]);
  const [dispatchRows, setDispatchRows] = useState<any[]>([]);
  const [dispatchCols, setDispatchCols] = useState<any[]>([]);
  const [conversionRows, setConversionRows] = useState<any[]>([]);
  const [conversionCols, setConversionCols] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      if (tab === 'blocks') {
        const rows = await getBlockSummary(fromDate, toDate);
        setBlockRows(rows);
      } else if (tab === 'dispatch') {
        const { columns, result } = await runFrappeReport('Coffee Dispatch Summary', { from_date: fromDate, to_date: toDate });
        setDispatchCols(columns);
        setDispatchRows(result);
      } else if (tab === 'conversion') {
        const { columns, result } = await runFrappeReport('Cherry to Clean Conversion', { from_date: fromDate, to_date: toDate });
        setConversionCols(columns);
        setConversionRows(result);
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not load report');
      pushLog('error', e?.message ?? 'Could not load report');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, fromDate, toDate, pushLog]);

  useEffect(() => { load(); }, [load]);

  // Block report aggregates
  const blockTotals = useMemo(() => {
    const cherry = blockRows.reduce((s, r) => s + r.total_cherry_kg, 0);
    const buckets = blockRows.reduce((s, r) => s + r.total_buckets, 0);
    const cost = blockRows.reduce((s, r) => s + r.estimated_cost, 0);
    return { cherry, buckets, cost, cpk: cherry > 0 ? cost / cherry : 0 };
  }, [blockRows]);

  const maxCherry = Math.max(...blockRows.map((r) => r.total_cherry_kg), 1);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
    >
      {/* Tab switcher */}
      <View style={styles.tabBar}>
        {[
          { key: 'blocks', label: 'Blocks' },
          { key: 'dispatch', label: 'Dispatch' },
          { key: 'conversion', label: 'Cherry→Clean' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setTab(t.key as any)}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Date range */}
      <View style={styles.dateRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dateLabel}>FROM</Text>
          <View style={styles.dateInput}>
            <TextInput style={styles.dateText} value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.dateLabel}>TO</Text>
          <View style={styles.dateInput}>
            <TextInput style={styles.dateText} value={toDate} onChangeText={setToDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} />
          </View>
        </View>
        <TouchableOpacity style={styles.runBtn} onPress={load} activeOpacity={0.7}>
          <Ionicons name="refresh" size={16} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.quickRanges}>
        {[
          { label: '7d', days: 7 },
          { label: '30d', days: 30 },
          { label: '90d', days: 90 },
          { label: 'Season', days: 365 },
        ].map((q) => (
          <TouchableOpacity
            key={q.label}
            onPress={() => { setFromDate(isoMinus(q.days)); setToDate(todayISO()); }}
            style={styles.quickChip}
            activeOpacity={0.7}
          >
            <Text style={styles.quickChipText}>{q.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
      ) : error ? (
        <View style={styles.errBox}>
          <Ionicons name="alert-circle" size={14} color={colors.error} />
          <Text style={styles.errText}>{error}</Text>
        </View>
      ) : tab === 'blocks' ? (
        <>
          {blockRows.length === 0 ? (
            <EmptyState icon="bar-chart-outline" title="No data in range" subtitle="Try expanding the date range above." />
          ) : (
            <>
              <View style={styles.totalsRow}>
                <Total label="CHERRY" value={fmtKg(blockTotals.cherry)} />
                <Total label="BUCKETS" value={blockTotals.buckets.toLocaleString()} />
                <Total label="LABOUR" value={fmtKES(blockTotals.cost)} />
                <Total label="KES/kg" value={blockTotals.cpk.toFixed(1)} />
              </View>

              <SectionHeader title="Cherry per block" />
              {blockRows.map((r) => {
                const w = (r.total_cherry_kg / maxCherry) * 100;
                return (
                  <View key={r.block} style={styles.blockCard}>
                    <View style={styles.blockHead}>
                      <Text style={styles.blockName}>{r.block}</Text>
                      <Text style={styles.blockCherry}>{fmtKg(r.total_cherry_kg)}</Text>
                    </View>
                    <View style={styles.barBg}>
                      <View style={[styles.barFill, { width: `${w}%` }]} />
                    </View>
                    <View style={styles.blockMeta}>
                      <Text style={styles.blockMetaText}>{r.total_buckets} buckets · {r.harvest_days} days</Text>
                      <Text style={styles.blockMetaText}>{fmtKES(r.estimated_cost)} · KES {r.cost_per_kg}/kg</Text>
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </>
      ) : tab === 'dispatch' ? (
        <ReportTable columns={dispatchCols} rows={dispatchRows} />
      ) : (
        <ReportTable columns={conversionCols} rows={conversionRows} />
      )}
    </ScrollView>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalCol}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  );
}

function ReportTable({ columns, rows }: { columns: any[]; rows: any[] }) {
  if (rows.length === 0) {
    return <EmptyState icon="document-text-outline" title="No rows" subtitle="Try expanding the date range." />;
  }
  // Use the first 4 columns to keep the mobile view readable.
  const cols = columns.slice(0, 4);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.md }}>
      <View>
        <View style={styles.tableHeader}>
          {cols.map((c: any, i: number) => (
            <Text key={i} style={[styles.headerCell, { width: 130 }]} numberOfLines={1}>{String(c.label ?? c.fieldname ?? '')}</Text>
          ))}
        </View>
        {rows.map((r: any, ri: number) => (
          <View key={ri} style={[styles.tableRow, ri % 2 === 1 && { backgroundColor: colors.surfaceAlt }]}>
            {cols.map((c: any, i: number) => {
              const key = c.fieldname ?? c.label ?? String(i);
              const v = Array.isArray(r) ? r[i] : r[key];
              return (
                <Text key={i} style={[styles.cell, { width: 130 }]} numberOfLines={1}>
                  {v == null ? '—' : typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v)}
                </Text>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: borderRadius.md,
    padding: 4,
    marginBottom: spacing.md,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: borderRadius.sm },
  tabActive: { backgroundColor: colors.surface, ...{ shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 } },
  tabText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textSecondary, letterSpacing: 0.3 },
  tabTextActive: { color: colors.text },

  dateRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  dateLabel: { fontFamily: fontFamily.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 1, marginBottom: 4 },
  dateInput: { backgroundColor: colors.surface, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, minHeight: 42, justifyContent: 'center' },
  dateText: { fontFamily: fontFamily.medium, fontSize: fontSize.sm, color: colors.text, padding: 0 },
  runBtn: { width: 42, height: 42, borderRadius: borderRadius.sm, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },

  quickRanges: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.md },
  quickChip: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: borderRadius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  quickChipText: { fontFamily: fontFamily.medium, fontSize: fontSize.xs, color: colors.textSecondary },

  totalsRow: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: spacing.md },
  totalCol: { flex: 1 },
  totalLabel: { fontFamily: fontFamily.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 1 },
  totalValue: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text, marginTop: 4 },

  blockCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  blockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  blockName: { fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  blockCherry: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: colors.text },
  barBg: { height: 6, backgroundColor: colors.surfaceAlt, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#A8261C', borderRadius: 3 },
  blockMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  blockMetaText: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary },

  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.sm, backgroundColor: colors.surfaceAlt },
  headerCell: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textMuted, paddingHorizontal: spacing.md, letterSpacing: 0.3, textTransform: 'uppercase' },
  tableRow: { flexDirection: 'row', paddingVertical: spacing.sm },
  cell: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.text, paddingHorizontal: spacing.md },

  errBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(239, 68, 68, 0.06)', padding: spacing.md, borderRadius: borderRadius.sm, marginTop: spacing.md },
  errText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error },
});
