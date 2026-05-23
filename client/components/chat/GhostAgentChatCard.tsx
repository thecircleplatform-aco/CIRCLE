import { ChevronDown, Ghost, Languages, Shield } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { GhostGuidePayload } from '../../lib/agentMessagePayload';
import { resolveGhostGuideForLang } from '../../lib/agentMessagePayload';
import { useChatAppearancePrefs } from '../../lib/chatAppearancePrefs';
import { buildChatBubbleSkin, chatBubbleFlatExtras } from '../../lib/chatBubbleChrome';
import { chatBubbleFromTheme } from '../../lib/chatBubbleTheme';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';
import { ghostUiLabels, resolveGhostUiLang } from '../../lib/ghostModerationUi';
import { getShellTheme } from '../../lib/shellTheme';
import { GhostCircleGuideModal } from './GhostCircleGuideModal';
import { GhostCircleStatusSheet } from './GhostCircleStatusSheet';

type Props = {
  guide: GhostGuidePayload;
  darkMode?: boolean;
  lang?: string | null;
  trustSessionUserId?: string | null;
  maxWidth?: number;
  /** Member whose message Ghost removed (shown on the warning tag). */
  warnedUserName?: string;
  /** Sits directly under a Ghost tombstone — tighter stack, no duplicate time. */
  linkedAfterTombstone?: boolean;
};

function normalizeLang(raw?: string | null): string {
  return resolveGhostUiLang(raw);
}

function splitReasonLabel(reason: string): { detail: string } {
  const m = reason.match(/^Reason:\s*(.+)$/i);
  if (m) return { detail: m[1].trim() };
  return { detail: reason.trim() };
}

function AnimatedShield() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Shield size={18} color="#22c55e" fill="rgba(34, 197, 94, 0.28)" strokeWidth={2.2} />
    </Animated.View>
  );
}

/** Ghost moderation notice — matches deleted-message chrome; stacks under tombstone. */
export function GhostAgentChatCard({
  guide,
  darkMode = false,
  lang,
  trustSessionUserId,
  maxWidth,
  warnedUserName = 'You',
  linkedAfterTombstone = false,
}: Props) {
  const [guideOpen, setGuideOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const offenseLang = normalizeLang(guide.offenseLang || guide.lang || lang);
  const [displayLang, setDisplayLang] = useState(offenseLang);
  const ui = ghostUiLabels(displayLang);
  const shell = useMemo(() => getShellTheme(darkMode ? 'dark' : 'light'), [darkMode]);
  const tokens = useMemo(() => chatBubbleFromTheme(shell), [shell]);
  const { prefs: chatAppearance } = useChatAppearancePrefs();
  const bubbleSkin = useMemo(
    () => buildChatBubbleSkin('incoming', tokens, chatAppearance.bubbleRadius),
    [tokens, chatAppearance.bubbleRadius]
  );
  const bubbleMax = maxWidth ?? 420;
  const bodyColor = darkMode ? '#94a3b8' : '#64748b';
  const nameColor = darkMode ? '#f87171' : '#dc2626';

  const localized = useMemo(
    () => resolveGhostGuideForLang(guide, displayLang),
    [guide, displayLang]
  );

  const canFlipLang = offenseLang !== 'en';
  const showingEnglish = displayLang === 'en' && canFlipLang;

  const warning =
    localized.warningBody?.trim() ||
    guide.warningBody?.trim() ||
    ui.warningBody;
  const reasonRaw =
    localized.reasonLabel?.trim() || guide.reasonLabel?.trim() || ui.reasonLabel;
  const { detail: reasonDetail } = splitReasonLabel(reasonRaw);
  const reasonHint = reasonOpen ? 'Reason' : ui.tapToSeeReason;
  const warnedLabel = warnedUserName.trim() || 'You';

  return (
    <>
      <View
        style={[
          styles.wrap,
          { maxWidth: bubbleMax },
          linkedAfterTombstone && styles.wrapLinked,
        ]}
      >
        <View style={styles.incomingRow}>
          <View style={[styles.avatar, darkMode ? styles.avatarDark : styles.avatarLight]}>
            <Ghost size={16} color={nameColor} strokeWidth={2.3} />
          </View>
          <View style={[styles.content, { maxWidth: bubbleMax - 40 }]}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: nameColor }]} numberOfLines={1}>
                Ghost
              </Text>
              <View style={[styles.warnTag, darkMode ? styles.warnTagDark : styles.warnTagLight]}>
                <Text style={[styles.warnTagText, { color: nameColor }]} numberOfLines={1}>
                  {`Warning · ${warnedLabel}`}
                </Text>
              </View>
              {canFlipLang ? (
                <Pressable
                  onPress={() => setDisplayLang((prev) => (prev === 'en' ? offenseLang : 'en'))}
                  hitSlop={8}
                  style={({ pressed }) => [styles.langBtn, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showingEnglish ? ui.showInOffenseLang : ui.showInEnglish
                  }
                >
                  <Languages size={15} color={nameColor} strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </View>

            <View
              {...(Platform.OS === 'web' ? { dataSet: { chatBubble: 'true' } } : {})}
              style={[
                ...bubbleSkin,
                styles.bubbleFlat,
                CHAT_BUBBLE_WEB_FLAT,
                chatBubbleFlatExtras,
                { maxWidth: bubbleMax - 40 },
              ]}
            >
              <Text style={[styles.warning, { color: bodyColor }]}>{warning}</Text>

              <Pressable
                onPress={() => setReasonOpen((v) => !v)}
                style={({ pressed }) => [
                  styles.reasonChip,
                  darkMode ? styles.reasonChipDark : styles.reasonChipLight,
                  pressed && styles.reasonChipPressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ expanded: reasonOpen }}
                accessibilityLabel={reasonOpen ? 'Hide reason' : ui.tapToSeeReason}
              >
                <AnimatedShield />
                <Text style={[styles.reasonChipLabel, { color: bodyColor }]} numberOfLines={1}>
                  {reasonHint}
                </Text>
                <ChevronDown
                  size={18}
                  color={bodyColor}
                  strokeWidth={2.5}
                  style={reasonOpen ? styles.chevronOpen : undefined}
                />
              </Pressable>

              {reasonOpen ? (
                <View
                  style={[
                    styles.reasonHighlight,
                    darkMode ? styles.reasonHighlightDark : styles.reasonHighlightLight,
                  ]}
                >
                  <Text
                    style={[
                      styles.reasonDetail,
                      { color: darkMode ? '#fecaca' : '#b91c1c' },
                    ]}
                  >
                    {reasonDetail}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.actionsBelow}>
              <Pressable
                onPress={() => setGuideOpen(true)}
                style={({ pressed }) => [
                  styles.actionPill,
                  styles.actionPillGreen,
                  pressed && styles.actionPillPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={ui.seeGuideline}
              >
                <Text style={styles.actionPillText}>{ui.seeGuideline}</Text>
              </Pressable>
              <Pressable
                onPress={() => setStatusOpen(true)}
                style={({ pressed }) => [
                  styles.actionPill,
                  styles.actionPillRed,
                  pressed && styles.actionPillPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={ui.seeStatus}
              >
                <Text style={styles.actionPillText}>{ui.seeStatus}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>

      <GhostCircleGuideModal
        visible={guideOpen}
        guide={localized}
        darkMode={darkMode}
        onClose={() => setGuideOpen(false)}
      />
      <GhostCircleStatusSheet
        visible={statusOpen}
        darkMode={darkMode}
        trustSessionUserId={trustSessionUserId}
        onClose={() => setStatusOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'flex-start',
    marginBottom: 8,
    marginTop: 2,
  },
  wrapLinked: {
    marginTop: -2,
  },
  incomingRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  avatarLight: {
    backgroundColor: 'rgba(100, 116, 139, 0.12)',
  },
  avatarDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  content: {
    flexShrink: 1,
    minWidth: 0,
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 4,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  name: {
    fontWeight: '800',
    fontSize: 12,
  },
  warnTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '72%',
  },
  warnTagLight: {
    backgroundColor: 'rgba(100, 116, 139, 0.1)',
    borderColor: 'rgba(100, 116, 139, 0.28)',
  },
  warnTagDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  warnTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  langBtn: {
    padding: 2,
    marginLeft: 'auto',
  },
  bubbleFlat: {
    elevation: 0,
    boxShadow: 'none',
    opacity: 1,
  },
  warning: {
    fontSize: 14,
    fontWeight: '500',
    fontStyle: 'italic',
    lineHeight: 19,
    letterSpacing: -0.1,
  },
  reasonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 36,
  },
  reasonChipLight: {
    backgroundColor: 'rgba(100, 116, 139, 0.08)',
    borderColor: 'rgba(100, 116, 139, 0.22)',
  },
  reasonChipDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    borderColor: 'rgba(148, 163, 184, 0.24)',
  },
  reasonChipPressed: {
    opacity: 0.88,
  },
  reasonChipLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  chevronOpen: {
    transform: [{ rotate: '180deg' }],
  },
  reasonHighlight: {
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reasonHighlightLight: {
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderColor: 'rgba(239, 68, 68, 0.22)',
  },
  reasonHighlightDark: {
    backgroundColor: 'rgba(127, 29, 29, 0.35)',
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  reasonDetail: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  actionsBelow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 8,
    marginLeft: 0,
    width: '100%',
  },
  actionPill: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPillGreen: {
    backgroundColor: '#16a34a',
  },
  actionPillRed: {
    backgroundColor: '#dc2626',
  },
  actionPillPressed: {
    opacity: 0.88,
  },
  actionPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
  },
});
