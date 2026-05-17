import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';
import EmptyState from '../components/EmptyState';
import { useApp } from '../context/AppContext';
import { listOutturnStatements } from '../services/api';
import { OutturnStatement } from '../types';

export default function OutturnScreen() {
  const { pushLog } = useApp();
  const [rows, setRows] = useState<OutturnStatement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listOutturnStatements(50));
    } catch (e: any) {
      pushLog('error', e?.message ?? 'Could not load outturns');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushLog]);

  useEffect(() => { load(); }, [load]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.text} />}
    >
      <Text style={styles.lead}>Outturn statements come back from the dry mill with the milled weight and grade breakdown. Create and submit them in ERP.</Text>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.text} />
      ) : rows.length === 0 ? (
        <EmptyState icon="cube-outline" title="No outturn statements" subtitle="Milled outputs from the dry mill will show here." />
      ) : (
        rows.map((r) => {
          const loss = r.milling_loss ?? (r.parchment_weight ? ((r.parchment_weight - r.output_weight) / r.parchment_weight) * 100 : 0);
          return (
            <View key={r.name} style={styles.card}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{r.name}</Text>
                  <Text style={styles.sub}>{r.grower || '—'} {r.outturn_number ? `· ${r.outturn_number}` : ''}</Text>
                </View>
                <View style={[styles.typePill, r.outturn_type === 'Super Outturn' && { backgroundColor: '#FCE7E7', borderColor: '#FECACA' }]}>
                  <Text style={[styles.typeText, r.outturn_type === 'Super Outturn' && { color: '#A8261C' }]}>
                    {r.outturn_type === 'Super Outturn' ? 'Super' : 'Normal'}
                  </Text>
                </View>
              </View>

              <View style={styles.weights}>
                <View style={styles.weightCol}>
                  <Text style={styles.weightLabel}>Parchment in</Text>
                  <Text style={styles.weightValue}>{r.parchment_weight ? `${r.parchment_weight.toFixed(0)} kg` : '—'}</Text>
                </View>
                <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
                <View style={styles.weightCol}>
                  <Text style={styles.weightLabel}>Output</Text>
                  <Text style={styles.weightValue}>{r.output_weight ? `${r.output_weight.toFixed(0)} kg` : '—'}</Text>
                </View>
                <View style={styles.weightCol}>
                  <Text style={styles.weightLabel}>Loss</Text>
                  <Text style={[styles.weightValue, loss > 0 ? { color: '#A8261C' } : undefined]}>
                    {loss ? `${loss.toFixed(1)}%` : '—'}
                  </Text>
                </View>
              </View>
            </View>
          );
        })
      )}
      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  name: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  typePill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  typeText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.textSecondary },

  weights: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, gap: spacing.md },
  weightCol: { flex: 1 },
  weightLabel: { fontFamily: fontFamily.medium, fontSize: 10, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  weightValue: { fontFamily: fontFamily.bold, fontSize: fontSize.md, color: colors.text, marginTop: 2 },
});
