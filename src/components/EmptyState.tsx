import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing } from '../theme';

interface EmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
}

export default function EmptyState({ icon, title, subtitle }: EmptyStateProps) {
  return (
    <View style={styles.root}>
      <View style={styles.iconBadge}>
        <Ionicons name={icon} size={28} color={colors.textMuted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl },
  iconBadge: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.surfaceAlt,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: { fontFamily: fontFamily.semiBold, fontSize: fontSize.md, color: colors.text, textAlign: 'center' },
  subtitle: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, textAlign: 'center', marginTop: 4, lineHeight: 20 },
});
