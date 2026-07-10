import React, { memo, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pencil } from 'lucide-react-native';

import { MentionTextParts } from '@/components/MentionTextParts';
import { AnimatedNotoEmoji } from '@/components/chat/AnimatedNotoEmoji';
import { ChatTranslationFooter } from '@/screens/chat/ChatTranslationFooter';
import type { OutgoingReceiptStatus } from '@/src/chats/utils/chatMessageMerge';
import {
  analyzeEmojiOnlyMessage,
  BUBBLE_INLINE_EMOJI_PX,
  countEmojiGraphemes,
  isAllEmojiMessage,
  segmentDraftWithEmojis,
  splitEmojiGraphemes,
} from '@/lib/emojiOnlyMessage';
import { prefetchEmojisLottie } from '@/lib/emojiCacheManager';
import { prefetchEmojisFromTexts } from '@/lib/notoEmojiDeviceCache';
import { parseInlineRichText, parseTextTokens } from '@/src/shared/composer/textParser';

import { MessageReceiptTicksWrap } from './MessageReceiptTicks';

export function normalizePlainMessageBody(raw: string | undefined): string {
  return (raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

function formatViews(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}K`;
  if (v >= 1_000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

export type MessageBubbleKitProps = {
  text?: string;
  time: string;
  isOutgoing: boolean;
  edited?: boolean;
  showInlineMeta?: boolean;
  /** Circle/group post views — Telegram eye + count inline with time. */
  viewCount?: number;
  alwaysShowViews?: boolean;
  /** Outgoing read receipt ticks (Telegram-style). */
  receiptStatus?: OutgoingReceiptStatus | null;
  darkMode?: boolean;
  textStyle?: object;
  metaIncomingColor: string;
  metaOutgoingColor: string;
  onMentionPress?: (mentionWithAt: string) => void;
  onAgentCommandPress?: (command: string) => void;
  highlightQuery?: string;
  /** When set, bubble shows translation by default with a tap-to-swap toggle. */
  translatedText?: string;
  translationLanguageLabel?: string;
};

function multiEmojiFontSize(count: number): number {
  if (count <= 6) return 32;
  if (count <= 12) return 28;
  return 24;
}

function renderAnimatedEmojiBody(
  normalized: string,
  isOutgoing: boolean,
  onMentionPress?: (mentionWithAt: string) => void,
  onAgentCommandPress?: (command: string) => void,
  highlightQuery?: string
) {
  const tokens = parseTextTokens(normalized);
  return tokens.map((token, idx) => {
    if (token.type === 'emoji') {
      return (
        <AnimatedNotoEmoji
          key={`e-${idx}-${token.emoji}`}
          emoji={token.emoji}
          size={BUBBLE_INLINE_EMOJI_PX}
          inline
          animated
        />
      );
    }
    const style = [
      token.type === 'bold' ? styles.bold : null,
      token.type === 'italic' ? styles.italic : null,
      token.type === 'strike' ? styles.strike : null,
      token.type === 'code' ? styles.mono : null,
      token.type === 'spoiler' ? styles.spoiler : null,
    ];
    return (
      <Text key={`t-${idx}`} style={style}>
        <MentionTextParts
          text={token.text || ''}
          isOutgoing={isOutgoing}
          onMentionPress={onMentionPress}
          onAgentCommandPress={onAgentCommandPress}
          highlightQuery={highlightQuery}
        />
      </Text>
    );
  });
}

/** Telegram-style meta row: views · time · ticks — bottom-right inside bubble. */
function MessageBubbleKitInner({
  text,
  time,
  isOutgoing,
  edited = false,
  showInlineMeta = true,
  viewCount,
  receiptStatus = null,
  darkMode = false,
  textStyle,
  metaIncomingColor,
  metaOutgoingColor,
  onMentionPress,
  onAgentCommandPress,
  highlightQuery,
  translatedText,
  translationLanguageLabel,
}: MessageBubbleKitProps) {
  const originalNormalized = normalizePlainMessageBody(text);
  const translatedNormalized = normalizePlainMessageBody(translatedText);
  const hasTranslation = translatedNormalized.length > 0;
  const [viewOriginal, setViewOriginal] = useState(false);

  useEffect(() => {
    setViewOriginal(false);
  }, [text, translatedText]);

  const showingOriginal = !hasTranslation || viewOriginal;
  const normalized = showingOriginal ? originalNormalized : translatedNormalized;

  const emojiOnly = showingOriginal ? analyzeEmojiOnlyMessage(normalized) : null;
  const allEmojiMulti =
    showingOriginal && !emojiOnly && isAllEmojiMessage(normalized)
      ? countEmojiGraphemes(normalized)
      : 0;
  const hasInlineEmojis =
    !emojiOnly &&
    !allEmojiMulti &&
    segmentDraftWithEmojis(normalized).some((s) => s.kind === 'emoji');
  const richParts =
    emojiOnly || allEmojiMulti || hasInlineEmojis ? null : parseInlineRichText(normalized);
  const metaColor = isOutgoing ? metaOutgoingColor : metaIncomingColor;
  const metaLabel = time;
  const showViews = viewCount != null && viewCount > 0;
  const showTicks = receiptStatus != null;
  const useTranslationFooterRow =
    hasTranslation && showInlineMeta && !emojiOnly && !allEmojiMulti;
  /** Edited label lives in a footer row below the text — never floats over the body. */
  const useEditedFooterRow =
    edited && showInlineMeta && !emojiOnly && !allEmojiMulti && !useTranslationFooterRow;
  /** Views and/or edited get a dedicated footer row. */
  const useMetaFooterRow =
    showInlineMeta &&
    !emojiOnly &&
    !allEmojiMulti &&
    !useTranslationFooterRow &&
    (showViews || useEditedFooterRow);
  /** Emoji-only bodies: time + ticks pinned to the bottom row. */
  const useEmojiFooterMeta =
    showInlineMeta && (Boolean(emojiOnly) || allEmojiMulti > 0);
  const metaReserve =
    emojiOnly || allEmojiMulti || useMetaFooterRow || useTranslationFooterRow ? 0 : showTicks ? 72 : META_RESERVE;

  const metaFooterContent = (
    <>
      {edited ? (
        <>
          <Pencil size={11} color={metaColor} strokeWidth={2.2} style={styles.metaPencil} />
          <Text style={[styles.metaEdited, { color: metaColor }]}>edited</Text>
        </>
      ) : null}
      <Text style={[styles.metaTime, { color: metaColor }]}>{metaLabel}</Text>
      {showViews ? (
        <Text style={[styles.metaViews, { color: metaColor }]}>
          {formatViews(viewCount!)}
        </Text>
      ) : null}
      {showTicks ? (
        <MessageReceiptTicksWrap status={receiptStatus!} darkMode={darkMode} size={13} />
      ) : null}
    </>
  );

  useEffect(() => {
    if (!normalized) return;
    prefetchEmojisFromTexts([normalized], 12);
    void prefetchEmojisLottie(
      segmentDraftWithEmojis(normalized)
        .filter((s) => s.kind === 'emoji')
        .map((s) => s.emoji),
      12
    );
  }, [normalized]);

  if (!showInlineMeta && normalized.length === 0) {
    return null;
  }

  const useFlexBody = emojiOnly || allEmojiMulti > 0 || hasInlineEmojis;

  const bodyNodes =
    normalized.length > 0
      ? emojiOnly
        ? (
            <View style={styles.emojiRow}>
              {splitEmojiGraphemes(normalized).map((ch, i) => (
                <View
                  key={`${ch}-${i}`}
                  style={[
                    styles.emojiCell,
                    {
                      width: emojiOnly.fontSize,
                      height: emojiOnly.fontSize,
                    },
                  ]}
                >
                  <AnimatedNotoEmoji
                    emoji={ch}
                    size={emojiOnly.fontSize}
                    inline
                    animated
                  />
                </View>
              ))}
            </View>
          )
        : allEmojiMulti > 0
          ? (
              <View style={styles.emojiRow}>
                {splitEmojiGraphemes(normalized).map((ch, i) => {
                  const px = multiEmojiFontSize(allEmojiMulti);
                  return (
                    <View key={`${ch}-${i}`} style={[styles.emojiCell, { width: px, height: px }]}>
                      <AnimatedNotoEmoji emoji={ch} size={px} inline animated />
                    </View>
                  );
                })}
              </View>
            )
          : hasInlineEmojis
            ? renderAnimatedEmojiBody(
                normalized,
                isOutgoing,
                onMentionPress,
                onAgentCommandPress,
                highlightQuery
              )
            : richParts!.map((part, idx) => (
                <Text
                  key={`${part.text}-${idx}`}
                  style={[
                    part.bold ? styles.bold : null,
                    part.italic ? styles.italic : null,
                    part.strike ? styles.strike : null,
                    part.mono ? styles.mono : null,
                    part.spoiler ? styles.spoiler : null,
                  ]}
                >
                  <MentionTextParts
                    text={part.text || ''}
                    isOutgoing={isOutgoing}
                    onMentionPress={onMentionPress}
                    onAgentCommandPress={onAgentCommandPress}
                    highlightQuery={highlightQuery}
                  />
                </Text>
              ))
      : null;

  return (
    <View style={styles.wrap}>
      {useFlexBody ? (
        <View
          style={[
            hasInlineEmojis ? styles.inlineBodyRow : null,
            emojiOnly && { paddingRight: 0 },
            hasInlineEmojis && showInlineMeta && { paddingRight: metaReserve, paddingBottom: 2 },
          ]}
        >
          {bodyNodes}
        </View>
      ) : (
        <Text
          style={[
            styles.body,
            textStyle,
            showInlineMeta &&
              !useTranslationFooterRow && { paddingRight: metaReserve },
          ]}
        >
          {bodyNodes}
        </Text>
      )}
      {useTranslationFooterRow ? (
        <>
          <ChatTranslationFooter
            showingOriginal={showingOriginal}
            languageLabel={translationLanguageLabel}
            isOutgoing={isOutgoing}
            metaColor={metaColor}
            dividerColor={metaColor}
            onToggle={() => setViewOriginal((v) => !v)}
          />
          <View style={styles.metaFooterRow} pointerEvents="none">
            {metaFooterContent}
          </View>
        </>
      ) : null}
      {useMetaFooterRow && !useTranslationFooterRow ? (
        <View style={styles.metaFooterRow} pointerEvents="none">
          {metaFooterContent}
        </View>
      ) : null}
      {useEmojiFooterMeta ? (
        <View style={styles.metaFooterRow} pointerEvents="none">
          {metaFooterContent}
        </View>
      ) : null}
      {showInlineMeta && !emojiOnly && !allEmojiMulti && !useTranslationFooterRow && !useMetaFooterRow ? (
        <View style={styles.metaFloatWrap} pointerEvents="none">
          <Text style={[styles.metaTime, { color: metaColor }]}>{metaLabel}</Text>
          {showTicks ? (
            <MessageReceiptTicksWrap status={receiptStatus!} darkMode={darkMode} size={13} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export const MessageBubbleKit = memo(MessageBubbleKitInner);

const META_RESERVE = 52;

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  emojiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 2,
    maxWidth: '100%',
  },
  inlineBodyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    maxWidth: '100%',
    ...(Platform.OS === 'web'
      ? ({ overflowX: 'hidden' } as object)
      : null),
  },
  emojiCell: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  body: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.01,
    flexShrink: 1,
    ...(Platform.OS === 'web'
      ? ({ wordBreak: 'normal', overflowWrap: 'break-word' } as object)
      : null),
  },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) },
  spoiler: {
    backgroundColor: Platform.select({ ios: '#64748b', android: '#475569', default: '#64748b' }),
    color: Platform.select({ ios: '#64748b', android: '#475569', default: '#64748b' }),
    borderRadius: 3,
  },
  metaFloatWrap: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
  metaPencil: {
    opacity: 0.72,
  },
  metaEdited: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    fontStyle: 'italic',
    opacity: 0.72,
  },
  metaViews: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    opacity: 0.72,
  },
  metaTime: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
    opacity: 0.72,
  },
  metaFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    alignSelf: 'stretch',
    gap: 3,
    marginTop: 2,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
});
