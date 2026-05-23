import { Film, Image as PhotoIcon, Mic } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
} from 'react-native';

import type { MessageReplyTo } from '../../lib/replyTypes';
import { replyAuthorLabel } from '../../lib/replyPreviewFromMessage';
import { MentionTextParts } from '../MentionTextParts';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const THUMB = 32;
const MAX_REPLY_SNIPPET_CHARS = 56;

function compactSnippet(input: string | undefined): string {
  const t = (input || '').replace(/\s+/g, ' ').trim();
  if (!t) return 'Message';
  return t.length > MAX_REPLY_SNIPPET_CHARS ? `${t.slice(0, MAX_REPLY_SNIPPET_CHARS - 1)}…` : t;
}

type Props = {
  reply: MessageReplyTo;
  currentUserId: string | null;
  onPressOrig: () => void;
  /** Quote strip colors inside incoming vs outgoing bubbles */
  bubbleVariant?: 'incoming' | 'outgoing';
  /** Tighter spacing when followed by voice/media in the same bubble */
  dense?: boolean;
  onMentionPress?: (mentionWithAt: string) => void;
  highlightQuery?: string;
};

function InlineThumb({ uri, messageId }: { uri: string; messageId: string }) {
  const [failed, setFailed] = useState(false);
  const safe = useMemo(
    () => (uri ? sanitizePublicMediaUrl(uri) || uri : ''),
    [uri]
  );

  useEffect(() => {
    setFailed(false);
  }, [messageId, safe]);

  if (!safe || failed) {
    return (
      <View style={[styles.thumb, styles.thumbFallback]}>
        <PhotoIcon color="#64748b" size={18} strokeWidth={2} />
      </View>
    );
  }

  const webProps =
    Platform.OS === 'web' ? ({ crossOrigin: 'anonymous' } as Record<string, string>) : {};

  return (
    <View style={styles.thumb}>
      <Image
        source={{ uri: safe }}
        style={styles.thumbImg as ImageStyle}
        resizeMode="cover"
        onError={() => setFailed(true)}
        accessibilityLabel="Quoted photo"
        {...webProps}
      />
    </View>
  );
}

/**
 * Compact quoted-message row inside a bubble (tap → scroll to original).
 */
export function MessageInlineReply({
  reply,
  currentUserId,
  onPressOrig,
  bubbleVariant = 'incoming',
  dense = false,
  onMentionPress,
  highlightQuery,
}: Props) {
  const { theme, mode } = useShellTheme();
  const who = replyAuthorLabel(reply, currentUserId);
  const isImage = reply.kind === 'image';
  const isVoice = reply.kind === 'voice';
  const isVideo = reply.kind === 'video';
  const outgoing = bubbleVariant === 'outgoing';
  const snippet = compactSnippet(reply.previewText);
  const incomingOnDark = mode === 'dark' && !outgoing;

  return (
    <Pressable
      onPress={onPressOrig}
      accessibilityRole="button"
      accessibilityLabel={`Quoted message from ${who}. Tap to jump to original.`}
      style={({ pressed }) => [
        styles.wrap,
        dense && styles.wrapDense,
        outgoing ? styles.wrapOutgoing : incomingOnDark ? styles.wrapIncomingDark : styles.wrapIncoming,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[styles.accent, { backgroundColor: outgoing ? theme.chatMentionOutgoing : theme.chatReplyAccent }]}
      />
      <View style={[styles.row, dense && styles.rowDense]}>
        {isImage ? (
          reply.previewImageUri ? (
            <InlineThumb uri={reply.previewImageUri} messageId={reply.messageId} />
          ) : (
            <View style={[styles.thumb, styles.thumbFallback]}>
              <PhotoIcon color="#64748b" size={18} strokeWidth={2} />
            </View>
          )
        ) : null}
        {isVoice ? (
          <View style={[styles.thumb, styles.voiceGlyph]}>
            <Mic color="#5E5CE6" size={20} strokeWidth={2} />
          </View>
        ) : null}
        {isVideo ? (
          <View style={[styles.thumb, styles.videoGlyph]}>
            <Film color="#22D3EE" size={20} strokeWidth={2} />
          </View>
        ) : null}
        <View style={styles.textCol}>
          <Text
            style={[styles.who, { color: outgoing ? theme.chatMentionOutgoing : theme.chatReplyAccent }]}
            numberOfLines={1}
          >
            {who}
          </Text>
          <Text
            style={[
              styles.snippet,
              outgoing && styles.snippetOutgoing,
              incomingOnDark && styles.snippetIncomingDark,
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {isVoice ? 'Voice: ' : isVideo ? 'Video: ' : ''}
            <MentionTextParts
              text={snippet}
              isOutgoing={outgoing}
              onMentionPress={onMentionPress}
              highlightQuery={highlightQuery}
              highlightMatchStyle={outgoing ? styles.searchHlOutgoing : styles.searchHlIncoming}
            />
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 6,
    borderRadius: 7,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  wrapDense: {
    marginBottom: 2,
  },
  wrapIncoming: {
    backgroundColor: 'rgba(226, 232, 240, 0.88)',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  wrapOutgoing: {
    backgroundColor: 'rgba(17, 24, 39, 0.38)',
    borderColor: 'rgba(99, 102, 241, 0.42)',
  },
  pressed: {
    opacity: 0.88,
  },
  accent: {
    width: 3,
  },
  accentIncoming: {
    backgroundColor: '#22D3EE',
  },
  accentOutgoing: {
    backgroundColor: '#A5B4FC',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingRight: 9,
    paddingLeft: 7,
    minWidth: 0,
  },
  rowDense: {
    gap: 5,
    paddingVertical: 4,
    paddingRight: 8,
    paddingLeft: 6,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#e2e8f0',
  },
  thumbImg: {
    width: THUMB,
    height: THUMB,
    backgroundColor: '#e2e8f0',
  },
  thumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceGlyph: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(94, 92, 230, 0.25)',
  },
  videoGlyph: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(34, 211, 238, 0.35)',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  who: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5E5CE6',
    letterSpacing: -0.1,
  },
  whoOutgoing: {
    color: '#C7D2FE',
  },
  snippet: {
    fontSize: 13,
    fontWeight: '500',
    color: '#334155',
    lineHeight: 16,
    letterSpacing: -0.15,
  },
  snippetIncomingDark: {
    color: '#E2E8F0',
  },
  snippetOutgoing: {
    color: '#E2E8F0',
  },
  searchHlIncoming: {
    backgroundColor: 'rgba(250, 204, 21, 0.55)',
    color: '#0f172a',
    borderRadius: 3,
    overflow: 'hidden',
  },
  searchHlOutgoing: {
    backgroundColor: 'rgba(253, 224, 71, 0.88)',
    color: '#0f172a',
    borderRadius: 3,
    overflow: 'hidden',
  },
});
