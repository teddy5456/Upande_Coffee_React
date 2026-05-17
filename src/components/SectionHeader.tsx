import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing } from '../theme';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
}

export default function SectionHeader({ title, actionLabel, actionIcon, onAction }: SectionHeaderProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{title}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity onPress={onAction} style={styles.action} activeOpacity={0.7}>
          {actionIcon && <Ionicons name={actionIcon} size={14} color={colors.text} />}
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },
  title: { fontFamily: fontFamily.semiBold, fontSize: fontSize.lg, color: colors.text, letterSpacing: -0.3 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, color: colors.text, textTransform: 'uppercase', letterSpacing: 0.4 },
});
