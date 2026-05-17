import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';

interface TutorialModalProps {
  visible: boolean;
  onClose: () => void;
}

const TOPICS: { id: string; icon: keyof typeof Ionicons.glyphMap; title: string; body: string }[] = [
  {
    id: 'harvest',
    icon: 'leaf-outline',
    title: 'Logging a harvest',
    body: 'Tap Harvest Log. Pick the block, pick the harvester (or scan their QR), set bucket count, hit Save. Each bucket is one cycle through the picker\'s tin — the standard at Kaitet is one harvester per row per day.',
  },
  {
    id: 'pickup',
    icon: 'car-outline',
    title: 'Sending a pickup to the bridge',
    body: 'Open Pickups → New. Pick the date and tractor, then add each block being collected and how many buckets. Mark Pending Weighbridge. When you arrive at the bridge, open the pickup and enter the weighbridge weight per block — submit moves the stock to the wet mill automatically.',
  },
  {
    id: 'moisture',
    icon: 'water-outline',
    title: 'Reading moisture daily',
    body: 'Open Moisture → New. Tap the drying table, tap the batch loaded on it, enter the meter reading. Take a reading every morning until the parchment hits 11% — that\'s when you can remove and bag it.',
  },
  {
    id: 'booking',
    icon: 'bookmark-outline',
    title: 'Booking an outturn',
    body: 'Open Bookings → New. Enter the outturn number issued by the dry mill, select the grower (Customer), choose parchment type (P1, P2, etc.) and tick CAFE / RA if certified. Booking a Kaitet (internal) outturn ticks the Internal flag automatically.',
  },
  {
    id: 'payments',
    icon: 'cash-outline',
    title: 'Paying harvesters',
    body: 'Open Payments → New. Pick the harvester — Kahawa Trail shows how many of their picked-up buckets are still unpaid. Set the rate (default KES 100/bucket), Save, then Submit to lock the payment and mark those logs paid.',
  },
];

export default function TutorialModal({ visible, onClose }: TutorialModalProps) {
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState<string | null>(TOPICS[0].id);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay]}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
          <View style={styles.header}>
            <Text style={styles.title}>How to Use</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl }} showsVerticalScrollIndicator={false}>
            <Text style={styles.intro}>Quick guide to the five core workflows.</Text>

            {TOPICS.map((t) => {
              const open = expanded === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.topic, open && styles.topicOpen]}
                  onPress={() => setExpanded(open ? null : t.id)}
                  activeOpacity={0.85}
                >
                  <View style={styles.topicHeader}>
                    <View style={styles.iconBadge}>
                      <Ionicons name={t.icon} size={16} color={colors.text} />
                    </View>
                    <Text style={styles.topicTitle}>{t.title}</Text>
                    <Ionicons
                      name={open ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </View>
                  {open && <Text style={styles.topicBody}>{t.body}</Text>}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, color: colors.text },
  closeBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.surfaceAlt,
    justifyContent: 'center', alignItems: 'center',
  },
  intro: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.lg },
  topic: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  topicOpen: { backgroundColor: colors.surfaceAlt },
  topicHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconBadge: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: colors.primaryMuted,
    justifyContent: 'center', alignItems: 'center',
  },
  topicTitle: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: fontSize.sm, color: colors.text },
  topicBody: {
    marginTop: spacing.sm,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
    paddingLeft: 40,
  },
});
