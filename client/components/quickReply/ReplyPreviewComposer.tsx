import { Film, Image as PhotoIcon, Mic, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type ViewStyle,
} from 'react-native';

import type { ReplyTarget } from '../../lib/replyTypes';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';

export type ReplyPreviewComposerProps = {
  target: ReplyTarget | null;
  onClear: () => void;
};

const THUMB = 52;
/** Max height for quoted text in composer (~8 lines); scroll if longer. */
const PREVIEW_TEXT_MAX_H = 168;

const stripShadowWeb: ViewStyle = {
  boxShadow:
    '0px 2px 10px rgba(15, 23, 42, 0.07), 0px 0px 0px 1px rgba(15, 23, 42, 0.05) inset',
};

const stripShadowNative: ViewStyle = {
  shadowColor: '#0f172a',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};

function ReplyImageThumb({ uri, messageId }: { uri: string | undefined; messageId: string }) {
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
      <View style={[styles.thumbShell, styles.thumbPlaceholder]} accessibilityLabel="Photo">
        <PhotoIcon color="#64748b" size={22} strokeWidth={2} />
      </View>
    );
  }

  const imgStyle: ImageStyle = styles.thumbImage;
  const webProps =
    Platform.OS === 'web' ? ({ crossOrigin: 'anonymous' } as Record<string, string>) : {};

  return (
    <View style={styles.thumbShell}>
      <Image
        source={{ uri: safe }}
        style={imgStyle}
        resizeMode="cover"
        onError={() => setFailed(true)}
        accessibilityLabel="Reply photo preview"
        {...webProps}
      />
    </View>
  );
}

function VoiceGlyphTile() {
  return (
    <View style={[styles.thumbShell, styles.voiceTile]} accessibilityLabel="Voice message">
      <Mic color="#5E5CE6" size={24} strokeWidth={2} />
    </View>
  );
}

function VideoGlyphTile() {
  return (
    <View style={[styles.thumbShell, styles.videoTile]} accessibilityLabel="Video message">
      <Film color="#22D3EE" size={24} strokeWidth={2} />
    </View>
  );
}

function IconGlyph({ children }: { children: React.ReactNode }) {
  return <View style={styles.glyph}>{children}</View>;
}

/**
 * Reply strip above the composer: thumbnail / voice glyph, title, and snippet.
 */
export function ReplyPreviewComposer({ target, onClear }: ReplyPreviewComposerProps) {
  if (!target) return null;

  const title = `Replying to ${target.senderName}`;
  const isImageKind = target.kind === 'image' || target.kind === 'image_pending';
  const isVoice = target.kind === 'voice';
  const isVideo = target.kind === 'video' || target.kind === 'video_pending';
  const isText = target.kind === 'text';
  const stripExtra =
    Platform.OS === 'web' ? stripShadowWeb : stripShadowNative;

  return (
    <View style={[styles.strip, stripExtra]} accessibilityRole="summary">
      <View style={styles.accent} />
      <View style={styles.main}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>

        <View style={styles.previewRow}>
          {isImageKind ? (
            <ReplyImageThumb uri={target.previewImageUri} messageId={target.messageId} />
          ) : null}
          {isVoice ? <VoiceGlyphTile /> : null}
          {isVideo ? <VideoGlyphTile /> : null}

          <View
            style={[
              styles.previewCol,
              !isImageKind && !isVoice && !isVideo ? styles.previewColFull : null,
            ]}
          >
            {isText ? (
              <ScrollView
                style={styles.previewTextScroll}
                contentContainerStyle={styles.previewTextScrollContent}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                <Text style={styles.previewText}>{target.previewText}</Text>
              </ScrollView>
            ) : null}

            {isImageKind ? (
              <Text style={styles.captionMuted} numberOfLines={1}>
                {target.previewText}
              </Text>
            ) : null}

            {isVoice ? (
              <View style={styles.voiceLines}>
                <Text style={styles.voicePrimary} numberOfLines={1}>
                  {target.previewText}
                  {target.voiceDurationLabel ? (
                    <Text style={styles.voiceDot}> · </Text>
                  ) : null}
                  {target.voiceDurationLabel ? (
                    <Text style={styles.voiceTime}>{target.voiceDurationLabel}</Text>
                  ) : null}
                </Text>
              </View>
            ) : null}

            {isVideo ? (
              <View style={styles.voiceLines}>
                <Text style={styles.voicePrimary} numberOfLines={1}>
                  {target.previewText}
                  {target.videoDurationLabel ? (
                    <Text style={styles.voiceDot}> · </Text>
                  ) : null}
                  {target.videoDurationLabel ? (
                    <Text style={styles.voiceTime}>{target.videoDurationLabel}</Text>
                  ) : null}
                </Text>
              </View>
            ) : null}

            {!isText && !isImageKind && !isVoice && !isVideo ? (
              <ScrollView
                style={styles.previewTextScroll}
                contentContainerStyle={styles.previewTextScrollContent}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                <Text style={styles.previewText}>{target.previewText}</Text>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel reply"
        onPress={onClear}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={({ pressed }) => [styles.close, pressed && styles.pressed]}
      >
        <IconGlyph>
          <X color="#475569" size={20} strokeWidth={2.2} />
        </IconGlyph>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 10,
    marginHorizontal: 0,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.09)',
    gap: 12,
  },
  accent: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
    backgroundColor: '#5E5CE6',
  },
  main: {
    flex: 1,
    minWidth: 0,
    gap: 6,
    justifyContent: 'center',
  },
  title: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  previewCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'flex-start',
  },
  previewColFull: {
    flex: 1,
  },
  thumbShell: {
    width: THUMB,
    height: THUMB,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#e2e8f0',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.08)',
  },
  thumbImage: {
    width: THUMB,
    height: THUMB,
    backgroundColor: '#e2e8f0',
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderColor: 'rgba(94, 92, 230, 0.25)',
  },
  videoTile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderColor: 'rgba(34, 211, 238, 0.35)',
  },
  previewTextScroll: {
    minWidth: 0,
    maxHeight: PREVIEW_TEXT_MAX_H,
  },
  previewTextScrollContent: {
    paddingRight: 2,
    paddingBottom: 2,
  },
  previewText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0f172a',
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  captionMuted: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
    letterSpacing: -0.1,
  },
  voiceLines: {
    minWidth: 0,
  },
  voicePrimary: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    letterSpacing: -0.1,
  },
  voiceDot: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94a3b8',
  },
  voiceTime: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    fontVariant: ['tabular-nums'],
  },
  close: {
    alignSelf: 'flex-start',
    marginTop: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  pressed: {
    opacity: 0.55,
  },
  glyph: {
    pointerEvents: 'none',
  },
});
