import { Ghost, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GhostGuidePayload, GhostGuideTip } from '../../lib/agentMessagePayload';

type Props = {
  visible: boolean;
  guide: GhostGuidePayload | null;
  darkMode?: boolean;
  onClose: () => void;
};

type SectionBlock = {
  section: string;
  tips: GhostGuideTip[];
};

function groupTipsBySection(tips: GhostGuideTip[]): SectionBlock[] {
  const blocks: SectionBlock[] = [];
  let current: SectionBlock | null = null;
  for (const tip of tips) {
    const section = tip.section?.trim() || 'Guidelines';
    if (!current || current.section !== section) {
      current = { section, tips: [] };
      blocks.push(current);
    }
    current.tips.push(tip);
  }
  return blocks;
}

export function GhostCircleGuideModal({
  visible,
  guide,
  darkMode = false,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();

  const sections = useMemo(
    () => (guide?.tips?.length ? groupTipsBySection(guide.tips) : []),
    [guide?.tips]
  );

  if (!guide) return null;

  const tipCount = guide.tips?.length ?? 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Pressable
          style={[
            styles.sheet,
            darkMode ? styles.sheetDark : styles.sheetLight,
            { marginBottom: Math.max(insets.bottom, 12) },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <View style={[styles.iconWrap, darkMode && styles.iconWrapDark]}>
              <Ghost size={18} color={darkMode ? '#fecaca' : '#991b1b'} strokeWidth={2.3} />
            </View>
            <View style={styles.headerText}>
              <Text style={[styles.title, darkMode && styles.titleDark]}>{guide.title}</Text>
              {guide.subtitle ? (
                <Text style={[styles.subtitle, darkMode && styles.subtitleDark]}>
                  {guide.subtitle}
                </Text>
              ) : null}
              {tipCount > 0 ? (
                <Text style={[styles.countPill, darkMode && styles.countPillDark]}>
                  {tipCount} rules & reasons
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} color={darkMode ? '#94a3b8' : '#64748b'} strokeWidth={2.2} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator
          >
            {sections.map((block) => (
              <View key={block.section} style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, darkMode && styles.sectionTitleDark]}>
                  {block.section}
                </Text>
                {block.tips.map((tip) => (
                  <View
                    key={tip.id || tip.title}
                    style={[styles.tipCard, darkMode ? styles.tipCardDark : styles.tipCardLight]}
                  >
                    <Text style={[styles.tipTitle, darkMode && styles.tipTitleDark]}>{tip.title}</Text>
                    <Text style={[styles.tipBody, darkMode && styles.tipBodyDark]}>{tip.body}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
          <Text style={[styles.footer, darkMode && styles.footerDark]}>
            {guide.footerLabel ||
              'Ghost keeps circles safer — thanks for helping the community stay welcoming.'}
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingTop: 24,
  },
  sheet: {
    borderRadius: 16,
    maxHeight: '88%',
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetLight: {
    backgroundColor: '#fff7f7',
    borderColor: 'rgba(220, 38, 38, 0.22)',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 20px 50px rgba(127, 29, 29, 0.28)' }
      : {
          shadowColor: '#7f1d1d',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.28,
          shadowRadius: 20,
          elevation: 12,
        }),
  },
  sheetDark: {
    backgroundColor: '#1c1917',
    borderColor: 'rgba(248, 113, 113, 0.28)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(254, 226, 226, 0.9)',
  },
  iconWrapDark: {
    backgroundColor: 'rgba(127, 29, 29, 0.65)',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#7f1d1d',
  },
  titleDark: {
    color: '#fecaca',
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    color: '#991b1b',
    opacity: 0.85,
    lineHeight: 18,
  },
  subtitleDark: {
    color: '#fca5a5',
  },
  countPill: {
    marginTop: 6,
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    color: '#b91c1c',
    backgroundColor: 'rgba(254, 226, 226, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  countPillDark: {
    color: '#fecaca',
    backgroundColor: 'rgba(127, 29, 29, 0.55)',
  },
  scroll: {
    flexGrow: 0,
    maxHeight: Platform.OS === 'web' ? 'min(62vh, 520px)' : 520,
  },
  scrollContent: {
    paddingBottom: 12,
  },
  sectionBlock: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    color: '#b91c1c',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  sectionTitleDark: {
    color: '#fca5a5',
  },
  tipCard: {
    borderRadius: 10,
    padding: 11,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
  },
  tipCardLight: {
    backgroundColor: '#ffffff',
    borderColor: 'rgba(248, 113, 113, 0.22)',
  },
  tipCardDark: {
    backgroundColor: 'rgba(69, 10, 10, 0.45)',
    borderColor: 'rgba(248, 113, 113, 0.2)',
  },
  tipTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#991b1b',
    marginBottom: 3,
  },
  tipTitleDark: {
    color: '#fecaca',
  },
  tipBody: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
  tipBodyDark: {
    color: '#cbd5e1',
  },
  footer: {
    marginTop: 4,
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 17,
  },
  footerDark: {
    color: '#64748b',
  },
});
