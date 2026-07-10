import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ImagePlus, Plus, Video, X } from 'lucide-react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiString } from '../../lib/appUiStrings';
import type { PickedVideo } from '../../lib/videoSend';

const THUMB_SIZE = 64;

export type OfficialBroadcastStagedImage = {
  uri: string;
  width: number;
  height: number;
};

type Props = {
  connected: boolean;
  images: OfficialBroadcastStagedImage[];
  video: PickedVideo | null;
  maxImages?: number;
  onPickMedia: (allowMultiple: boolean) => void;
  onRemoveImage: (index: number) => void;
  onClearVideo: () => void;
  onClearAll: () => void;
};

export function OfficialBroadcastMediaStrip({
  connected,
  images,
  video,
  maxImages = 5,
  onPickMedia,
  onRemoveImage,
  onClearVideo,
  onClearAll,
}: Props) {
  const { theme } = useShellTheme();
  const { lang } = useAppUiLocale();
  const isZh = lang === 'zh';
  const addMediaLabel = uiString(lang, 'drops.compose.addMedia');

  if (video) {
    return (
      <View style={[styles.wrap, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
        <View style={styles.videoRow}>
          <Video size={16} color={theme.textMuted} />
          <Text style={[styles.videoLabel, { color: theme.text }]} numberOfLines={1}>
            {isZh ? '已附加视频' : 'Video attached'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isZh ? '移除视频' : 'Remove video'}
            onPress={onClearVideo}
            hitSlop={8}
          >
            <X size={16} color={theme.textMuted} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (images.length) {
    return (
      <View style={[styles.wrap, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
        <View style={styles.thumbRow}>
          {images.length < maxImages ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isZh ? '添加更多' : 'Add more'}
              disabled={!connected}
              onPress={() => onPickMedia(true)}
              style={[styles.addMoreBtn, { borderColor: theme.border }]}
            >
              <Plus size={18} color={theme.textMuted} />
              <Text style={[styles.addMoreLabel, { color: theme.textMuted }]}>
                {isZh ? '添加' : 'Add'}
              </Text>
            </Pressable>
          ) : null}
          {images.map((img, idx) => (
            <View key={`${img.uri}-${idx}`} style={styles.thumbWrap}>
              <Image source={{ uri: img.uri }} style={styles.thumb} resizeMode="cover" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isZh ? '移除照片' : 'Remove photo'}
                onPress={() => onRemoveImage(idx)}
                style={[styles.thumbRemove, { backgroundColor: theme.surface }]}
              >
                <X size={12} color={theme.text} />
              </Pressable>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isZh ? '清除全部媒体' : 'Clear all media'}
            onPress={onClearAll}
            style={[styles.clearAllBtn, { borderColor: theme.border }]}
          >
            <X size={14} color={theme.textMuted} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={addMediaLabel}
      disabled={!connected}
      onPress={() => onPickMedia(false)}
      style={[
        styles.wrap,
        styles.mediaEmpty,
        { borderColor: theme.border, backgroundColor: theme.inputBg },
        !connected && styles.disabled,
      ]}
    >
      <ImagePlus size={20} color={theme.textMuted} strokeWidth={2} />
      <Text style={[styles.mediaEmptyText, { color: theme.textMuted }]}>{addMediaLabel}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 8,
    marginBottom: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    minHeight: 68,
    padding: 8,
    justifyContent: 'center',
  },
  mediaEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 56,
  },
  mediaEmptyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  thumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  addMoreBtn: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  addMoreLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  thumbWrap: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    overflow: 'hidden',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  thumbRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearAllBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  videoLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
});
