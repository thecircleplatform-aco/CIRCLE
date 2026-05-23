import { ChevronRight, Eye } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ThreadCommenter } from '../../lib/messageThread';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';
import { BUBBLE_TAIL_RADIUS } from '../../lib/chatBubbleChrome';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';

type AgentTone = 'eddie' | 'ghost' | 'member';

type Props = {
  count: number;
  commenters: ThreadCommenter[];
  tone: AgentTone;
  darkMode?: boolean;
  /** Host bubble fill — footer uses a solid shade of this (no translucent overlay). */
  bubbleBackgroundColor?: string;
  bubbleCornerRadius?: number;
  onPress: () => void;
};

type InlineMetaProps = {
  viewCount: number;
  time?: string;
  darkMode?: boolean;
  /** Show eye + count even when zero (member outgoing bubbles). */
  alwaysShowViews?: boolean;
};

type FooterColors = {
  bg: string;
  borderTop: string;
  label: string;
  chevron: string;
};

function normalizeBubbleHex(bg?: string): string {
  const b = (bg || '').trim().toUpperCase();
  if (b === '#FFF') return '#FFFFFF';
  return b;
}

function agentCommentFooterColors(
  tone: AgentTone,
  darkMode: boolean,
  bubbleBackgroundColor?: string
): FooterColors {
  if (tone === 'member') {
    return darkMode
      ? {
          bg: '#1e293b',
          borderTop: '#334155',
          label: '#94a3b8',
          chevron: '#94a3b8',
        }
      : {
          bg: '#f1f5f9',
          borderTop: '#e2e8f0',
          label: '#475569',
          chevron: '#64748b',
        };
  }
  if (tone === 'ghost') {
    const bubble = normalizeBubbleHex(bubbleBackgroundColor);
    return darkMode
      ? {
          bg: bubble || '#1E293B',
          borderTop: '#7f1d1d',
          label: '#fca5a5',
          chevron: '#fca5a5',
        }
      : {
          bg: bubble || '#FEE2E2',
          borderTop: '#FECACA',
          label: '#b91c1c',
          chevron: '#b91c1c',
        };
  }
  const bubble = normalizeBubbleHex(bubbleBackgroundColor);
  if (darkMode || bubble === '#1E293B') {
    const fill = bubble || '#1E293B';
    return {
      bg: fill,
      borderTop: '#334155',
      label: '#7DD3FC',
      chevron: '#7DD3FC',
    };
  }
  /** Match incoming Eddie bubble (usually pure white) — not a separate blue tint strip. */
  if (bubble === '#FFFFFF' || bubble === '#F8FAFC' || bubble === '#F1F5F9') {
    return {
      bg: bubble,
      borderTop: '#E2E8F0',
      label: '#475569',
      chevron: '#64748B',
    };
  }
  return {
    bg: bubble || '#FFFFFF',
    borderTop: '#E2E8F0',
    label: '#475569',
    chevron: '#64748B',
  };
}

/** Telegram-style views label (7.2K, 7202, …). */
export function formatAgentPostViews(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}K`;
  if (v >= 1_000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

/** Views + time at the bottom-right of the agent post body (above the comment strip). */
export function AgentPostInlineMeta({
  viewCount,
  time,
  darkMode = false,
  alwaysShowViews = false,
}: InlineMetaProps) {
  const metaColor = darkMode ? '#94a3b8' : '#64748b';
  const viewsLabel = formatAgentPostViews(viewCount);
  const showViews = alwaysShowViews || viewCount > 0;

  return (
    <View style={styles.inlineMetaRow}>
      {showViews ? (
        <>
          <Eye size={14} color={metaColor} strokeWidth={2.2} />
          <Text style={[styles.inlineViews, { color: metaColor }]}>{viewsLabel}</Text>
        </>
      ) : null}
      {time ? <Text style={[styles.inlineTime, { color: metaColor }]}>{time}</Text> : null}
    </View>
  );
}

/** Comment strip — solid fill, one pressable, corners match the host bubble. */
export function AgentMessageCommentsBar({
  count,
  commenters,
  tone,
  darkMode = false,
  bubbleBackgroundColor,
  bubbleCornerRadius = 18,
  onPress,
}: Props) {
  const label =
    tone === 'member'
      ? count === 0
        ? 'Reply in thread'
        : count === 1
          ? '1 reply'
          : `${count} replies`
      : count === 0
        ? 'Leave a comment'
        : count === 1
          ? '1 comment'
          : `${count} comments`;
  const colors = useMemo(
    () => agentCommentFooterColors(tone, darkMode, bubbleBackgroundColor),
    [tone, darkMode, bubbleBackgroundColor]
  );

  return (
    <Pressable
      {...(Platform.OS === 'web' ? { dataSet: { agentCommentsBar: 'true' } } : {})}
      onPress={onPress}
      style={({ pressed }) => [
        styles.footerPress,
        CHAT_BUBBLE_WEB_FLAT,
        {
          backgroundColor: colors.bg,
          borderTopColor: colors.borderTop,
        },
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${tone === 'member' ? 'Open thread' : 'Open comments'}, ${label}`}
    >
      <View style={styles.row}>
        <View style={styles.left}>
          {commenters.length > 0 ? (
            <View style={styles.avatarStack}>
              {commenters.map((c, i) => {
                const uri = c.avatarUrl ? sanitizePublicMediaUrl(c.avatarUrl) : null;
                return (
                  <View
                    key={c.id}
                    style={[
                      styles.avatarWrap,
                      {
                        borderColor: colors.bg,
                        zIndex: commenters.length - i,
                      },
                      i > 0 && styles.avatarOverlap,
                    ]}
                  >
                    {uri ? (
                      <Image source={{ uri }} style={styles.avatarImg} />
                    ) : (
                      <View
                        style={[
                          styles.avatarFallback,
                          darkMode ? styles.avatarFallbackDark : styles.avatarFallbackLight,
                        ]}
                      >
                        <Text style={styles.avatarInitial}>{c.initials}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ) : null}
          <Text style={[styles.label, { color: colors.label }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.chevron} strokeWidth={2.4} />
      </View>
    </Pressable>
  );
}

const AVATAR = 22;

const styles = StyleSheet.create({
  inlineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    alignSelf: 'stretch',
    gap: 5,
    paddingTop: 4,
    paddingBottom: 2,
    minHeight: 20,
  },
  inlineViews: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  inlineTime: {
    fontSize: 11,
    fontWeight: '500',
    marginLeft: 2,
  },
  footerPress: {
    alignSelf: 'stretch',
    marginTop: 0,
    marginHorizontal: 0,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 0,
    boxShadow: 'none',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowColor: 'transparent',
    ...(Platform.OS === 'web' ? ({ isolation: 'isolate' } as const) : {}),
  },
  pressed: {
    opacity: 0.92,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    height: AVATAR,
    minWidth: AVATAR,
  },
  avatarWrap: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 1.5,
    overflow: 'hidden',
    backgroundColor: '#e2e8f0',
  },
  avatarOverlap: {
    marginLeft: -7,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackLight: {
    backgroundColor: '#cbd5e1',
  },
  avatarFallbackDark: {
    backgroundColor: '#475569',
  },
  avatarInitial: {
    fontSize: 10,
    fontWeight: '800',
    color: '#f8fafc',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
});
