import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Dimensions,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getSetting, setSetting } from '../database/settings';
import { colors, fontFamily, fontSize, spacing, borderRadius, shadow } from '../theme';

const CHANGELOG_VERSION = '1.0';
const { width: SW } = Dimensions.get('window');

const ENTRIES = [
  {
    id: 'welcome',
    bg: '#1F1108',
    accent: '#D6A35C',
    accentSoft: '#3A2517',
    tag: 'New',
    tagColor: '#D6A35C',
    title: 'Welcome to Kahawa Trail',
    body: "Follow every cherry from the block to dispatch — log harvests, weigh pickups, track drying, register outturns and pay harvesters, all from your phone.",
    illustration: 'cherry',
  },
  {
    id: 'harvest-log',
    bg: '#0D1F12',
    accent: '#4ADE80',
    accentSoft: '#14532D',
    tag: 'New',
    tagColor: '#4ADE80',
    title: 'Scan & Log Harvests',
    body: 'Scan the harvester QR, tap the block, set buckets. Entries save offline and sync the moment you have signal again.',
    illustration: 'qr',
  },
  {
    id: 'pickup',
    bg: '#0F172A',
    accent: '#6366F1',
    accentSoft: '#1E1B4B',
    tag: 'New',
    tagColor: '#6366F1',
    title: 'Tractor Pickups',
    body: 'Build a pickup from any blocks with available buckets, then capture weighbridge weights when the tractor arrives at the wet mill.',
    illustration: 'pickup',
  },
  {
    id: 'moisture',
    bg: '#022C22',
    accent: '#22C55E',
    accentSoft: '#14532D',
    tag: 'New',
    tagColor: '#22C55E',
    title: 'Daily Moisture',
    body: 'Tap a drying table, enter the moisture %, save. Readings show against the same table on the next day so you can see it dropping.',
    illustration: 'moisture',
  },
  {
    id: 'booking',
    bg: '#1C0A00',
    accent: '#F59E0B',
    accentSoft: '#431407',
    tag: 'New',
    tagColor: '#F59E0B',
    title: 'Bookings & Outturns',
    body: 'Register grower bookings on the move. Parchment type, certification flags, expected delivery — all captured in seconds.',
    illustration: 'booking',
  },
  {
    id: 'offline',
    bg: '#12101E',
    accent: '#A78BFA',
    accentSoft: '#1E1B4B',
    tag: 'Improved',
    tagColor: '#A78BFA',
    title: 'Built for the Estate',
    body: "Patchy WiFi at the bench? No problem. The app keeps working — entries are queued locally and pushed automatically the moment you're back online.",
    illustration: 'offline',
  },
];

// ─── Illustrations ─────────────────────────────────────────────────────────────

function IllustrationCherry({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 240, height: 240, borderRadius: 120, backgroundColor: accentSoft, top: -20, alignSelf: 'center' }]} />
      <View style={[il.blob, { width: 140, height: 140, borderRadius: 70, backgroundColor: accentSoft, bottom: 0, right: -20, opacity: 0.6 }]} />

      {/* Two stylized cherries */}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 2, height: 28, backgroundColor: accent, transform: [{ rotate: '-10deg' }] }} />
          <View style={[il.cherry, { backgroundColor: '#A8261C', borderColor: accent + '99' }]}>
            <View style={[il.cherryShine, { backgroundColor: '#fff3' }]} />
          </View>
        </View>
        <View style={{ alignItems: 'center', marginLeft: -10 }}>
          <View style={{ width: 2, height: 36, backgroundColor: accent, transform: [{ rotate: '8deg' }] }} />
          <View style={[il.cherry, { backgroundColor: '#7F1D1D', borderColor: accent + 'AA', width: 56, height: 56, borderRadius: 28 }]}>
            <View style={[il.cherryShine, { backgroundColor: '#fff3' }]} />
          </View>
        </View>
      </View>

      <View style={[il.pill, { backgroundColor: accent + '22', borderColor: accent + '66', bottom: 24 }]}>
        <Ionicons name="cafe" size={12} color={accent} />
        <Text style={[il.pillText, { color: accent }]}>From block to bin</Text>
      </View>
    </View>
  );
}

function IllustrationQR({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: accentSoft, top: -30, left: -40 }]} />
      <View style={[il.blob, { width: 140, height: 140, borderRadius: 70, backgroundColor: accentSoft, bottom: 0, right: -20, opacity: 0.6 }]} />

      <View style={[il.card, { borderColor: accent + '55' }]}>
        <View style={il.qrGrid}>
          {[...Array(5)].map((_, r) =>
            [...Array(5)].map((_, c) => {
              const corner = (r < 2 && c < 2) || (r < 2 && c > 2) || (r > 2 && c < 2);
              const filled = corner || (r === 2 && c === 2) || Math.random() > 0.45;
              return (
                <View
                  key={`${r}-${c}`}
                  style={[il.qrCell, { backgroundColor: filled ? '#fff' : 'transparent', opacity: filled ? 1 : 0 }]}
                />
              );
            })
          )}
        </View>
        <View style={[il.jsonBadge, { backgroundColor: accent }]}>
          <Text style={il.jsonText}>{`H-042`}</Text>
        </View>
      </View>

      <View style={[il.checkBadge, { backgroundColor: '#22C55E' }]}>
        <Ionicons name="checkmark" size={18} color="#fff" />
      </View>
    </View>
  );
}

function IllustrationPickup({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: accentSoft, top: -10, alignSelf: 'center' }]} />

      {/* Three crates flowing into a weighbridge */}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[il.crate, { backgroundColor: accentSoft, borderColor: accent + '88' }]}>
            <Ionicons name="cube-outline" size={20} color={accent} />
          </View>
        ))}
        <Ionicons name="chevron-forward" size={20} color={accent} />
        <View style={[il.scale, { borderColor: accent + 'AA' }]}>
          <Text style={[il.scaleText, { color: accent }]}>kg</Text>
        </View>
      </View>

      <View style={[il.pill, { backgroundColor: accent + '22', borderColor: accent + '66', bottom: 24 }]}>
        <Ionicons name="speedometer-outline" size={12} color={accent} />
        <Text style={[il.pillText, { color: accent }]}>Weighed at the bridge</Text>
      </View>
    </View>
  );
}

function IllustrationMoisture({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: accentSoft, top: -10, alignSelf: 'center' }]} />

      <View style={[il.gauge, { borderColor: accent + '55' }]}>
        <View style={[il.gaugeFill, { backgroundColor: accent, height: '38%' }]} />
        <Text style={[il.gaugeNumber, { color: '#fff' }]}>12%</Text>
        <Text style={[il.gaugeLabel, { color: accent }]}>moisture</Text>
      </View>

      <View style={[il.pill, { backgroundColor: accent + '22', borderColor: accent + '66', bottom: 24 }]}>
        <Ionicons name="water-outline" size={12} color={accent} />
        <Text style={[il.pillText, { color: accent }]}>One tap per table</Text>
      </View>
    </View>
  );
}

function IllustrationBooking({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: accentSoft, top: -10, alignSelf: 'center' }]} />

      <View style={[il.card, { width: 200, height: 150, borderColor: accent + '44', padding: 14, justifyContent: 'flex-start', gap: 8 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontFamily: fontFamily.bold, color: '#fff', fontSize: 12 }}>OS-2026-0042</Text>
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, backgroundColor: accent + '55', borderRadius: 8 }}>
            <Text style={{ fontSize: 9, color: '#fff', fontFamily: fontFamily.semiBold }}>P1</Text>
          </View>
        </View>
        {[
          { label: 'Grower', value: 'Endebess' },
          { label: 'Bags', value: '40 × 60 kg' },
          { label: 'Moisture', value: '10.5%' },
        ].map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fontFamily.regular, color: '#ffffff88', fontSize: 11 }}>{r.label}</Text>
            <Text style={{ fontFamily: fontFamily.semiBold, color: '#fff', fontSize: 11 }}>{r.value}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#22C55E33', borderRadius: 6 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#22C55E' }} />
            <Text style={{ fontSize: 9, color: '#22C55E', fontFamily: fontFamily.semiBold }}>CAFE</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#F59E0B33', borderRadius: 6 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#F59E0B' }} />
            <Text style={{ fontSize: 9, color: '#F59E0B', fontFamily: fontFamily.semiBold }}>RA</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function IllustrationOffline({ accent, accentSoft }: { accent: string; accentSoft: string }) {
  return (
    <View style={il.root}>
      <View style={[il.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: accentSoft, top: -10, alignSelf: 'center' }]} />

      <View style={[il.centerIcon, { backgroundColor: accent, width: 88, height: 88, borderRadius: 44 }]}>
        <Ionicons name="cloud-upload-outline" size={42} color="#fff" />
      </View>

      <View style={[il.pill, { backgroundColor: accentSoft, borderColor: accent + '66', bottom: 52 }]}>
        <Ionicons name="time-outline" size={12} color={accent} />
        <Text style={[il.pillText, { color: accent }]}>Queued offline · auto-sync</Text>
      </View>

      {[0, 1].map((i) => (
        <View key={i} style={{
          position: 'absolute',
          bottom: 14 + i * 28,
          left: SW * 0.06,
          right: SW * 0.06,
          height: 20,
          borderRadius: 6,
          backgroundColor: accent + (i === 0 ? '22' : '11'),
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 8,
          gap: 6,
        }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: accent + (i === 0 ? 'CC' : '66') }} />
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: accent + (i === 0 ? '55' : '33') }} />
        </View>
      ))}
    </View>
  );
}

const ILLUSTRATIONS: Record<string, React.ComponentType<any>> = {
  cherry: IllustrationCherry,
  qr: IllustrationQR,
  pickup: IllustrationPickup,
  moisture: IllustrationMoisture,
  booking: IllustrationBooking,
  offline: IllustrationOffline,
};

interface ChangelogModalProps {
  forceVisible?: boolean;
  onClose?: () => void;
}

export default function ChangelogModal({ forceVisible = false, onClose }: ChangelogModalProps) {
  const [visible, setVisible] = useState(false);
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (forceVisible) { open(); return; }
    getSetting('changelog_seen').then((val) => {
      if (val !== CHANGELOG_VERSION) open();
    });
  }, [forceVisible]);

  function open() {
    setPage(0);
    setVisible(true);
    Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }

  function close() {
    setSetting('changelog_seen', CHANGELOG_VERSION);
    Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setVisible(false);
      onClose?.();
    });
  }

  function goTo(index: number) {
    setPage(index);
    scrollRef.current?.scrollTo({ x: index * SW, animated: true });
  }

  const entry = ENTRIES[page];
  const isLast = page === ENTRIES.length - 1;

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent>
      <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
        <View style={[styles.sheet, { backgroundColor: entry.bg }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={close} activeOpacity={0.7}>
            <Ionicons name="close" size={20} color="#ffffff88" />
          </TouchableOpacity>

          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEnabled={false}
            style={styles.ilScroll}
          >
            {ENTRIES.map((e) => {
              const Ill = ILLUSTRATIONS[e.illustration];
              return (
                <View key={e.id} style={[styles.ilPage, { width: SW }]}>
                  <Ill accent={e.accent} accentSoft={e.accentSoft} />
                </View>
              );
            })}
          </ScrollView>

          <View style={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}>
            <View style={styles.topRow}>
              <View style={[styles.tag, { backgroundColor: entry.accent + '22', borderColor: entry.accent + '55' }]}>
                <Text style={[styles.tagText, { color: entry.accent }]}>{entry.tag}</Text>
              </View>
              <Text style={styles.counter}>{page + 1} / {ENTRIES.length}</Text>
            </View>

            <Text style={styles.title}>{entry.title}</Text>
            <View style={{ flex: 1, justifyContent: 'flex-start', paddingTop: spacing.xs }}>
              <Text style={styles.body}>{entry.body}</Text>
            </View>

            <View style={styles.dots}>
              {ENTRIES.map((_, i) => (
                <TouchableOpacity key={i} onPress={() => goTo(i)} activeOpacity={0.7}>
                  <View style={[
                    styles.dot,
                    i === page ? { backgroundColor: entry.accent, width: 20 } : { backgroundColor: '#ffffff33' },
                  ]} />
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.actions}>
              {page > 0 && (
                <TouchableOpacity style={styles.backBtn} onPress={() => goTo(page - 1)} activeOpacity={0.7}>
                  <Ionicons name="chevron-back" size={18} color="#ffffffaa" />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.nextBtn, { backgroundColor: entry.accent, flex: 1 }]}
                onPress={isLast ? close : () => goTo(page + 1)}
                activeOpacity={0.8}
              >
                <Text style={styles.nextBtnText}>{isLast ? 'Get started' : 'Next'}</Text>
                {!isLast && <Ionicons name="arrow-forward" size={16} color="#fff" />}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const il = StyleSheet.create({
  root: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  blob: { position: 'absolute' },
  card: {
    width: 130, height: 130, borderRadius: borderRadius.xl,
    backgroundColor: '#ffffff0f',
    borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
    ...shadow.md,
  },
  qrGrid: { width: 80, height: 80, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  qrCell: { width: 12, height: 12, borderRadius: 2 },
  jsonBadge: { position: 'absolute', bottom: -12, right: -16, paddingHorizontal: 10, paddingVertical: 4, borderRadius: borderRadius.full },
  jsonText: { fontFamily: 'monospace', fontSize: 11, color: '#fff', fontWeight: '700' },
  checkBadge: {
    position: 'absolute',
    bottom: 28, right: SW * 0.14,
    width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
    ...shadow.md,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    position: 'absolute',
  },
  pillText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs },
  centerIcon: {
    width: 80, height: 80, borderRadius: 40,
    justifyContent: 'center', alignItems: 'center',
    ...shadow.md,
  },
  cherry: {
    width: 48, height: 48, borderRadius: 24,
    borderWidth: 2,
    justifyContent: 'flex-start', alignItems: 'flex-end',
    paddingTop: 8, paddingRight: 8,
  },
  cherryShine: { width: 10, height: 10, borderRadius: 5 },
  crate: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  scale: {
    width: 56, height: 40, borderRadius: 8, borderWidth: 1.5,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#ffffff10',
  },
  scaleText: { fontFamily: fontFamily.bold, fontSize: 14 },
  gauge: {
    width: 120, height: 160, borderRadius: 16, borderWidth: 2,
    backgroundColor: '#ffffff10',
    justifyContent: 'flex-end', alignItems: 'center',
    overflow: 'hidden',
    paddingBottom: 12,
  },
  gaugeFill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  gaugeNumber: { fontFamily: fontFamily.bold, fontSize: 28, zIndex: 1 },
  gaugeLabel: { fontFamily: fontFamily.medium, fontSize: 11, zIndex: 1, marginTop: 2 },
});

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: { height: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  closeBtn: {
    position: 'absolute', top: spacing.lg, right: spacing.lg, zIndex: 10,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#ffffff15',
    justifyContent: 'center', alignItems: 'center',
  },
  ilScroll: { height: '52%' },
  ilPage: { height: '100%' },
  content: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  tag: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: borderRadius.full, borderWidth: 1 },
  tagText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.xs, letterSpacing: 0.5, textTransform: 'uppercase' },
  counter: { fontFamily: fontFamily.regular, fontSize: fontSize.xs, color: '#ffffff55' },
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.xxl, color: '#fff', marginBottom: spacing.sm, letterSpacing: -0.5 },
  body: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: '#ffffffcc', lineHeight: 22 },
  dots: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.lg },
  dot: { height: 6, borderRadius: 3, width: 6 },
  actions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  backBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#ffffff15',
    justifyContent: 'center', alignItems: 'center',
  },
  nextBtn: { height: 48, borderRadius: borderRadius.lg, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  nextBtnText: { fontFamily: fontFamily.semiBold, fontSize: fontSize.md, color: '#fff' },
});
