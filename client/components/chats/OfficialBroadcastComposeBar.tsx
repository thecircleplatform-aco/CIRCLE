import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, Plus, Send, Video, X } from 'lucide-react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiString } from '../../lib/appUiStrings';
import type { PickedVideo } from '../../lib/videoSend';
import { VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime } from '../../lib/videoSend';

const MAX_IMAGES = 5;
const THUMB_SIZE = 64;

export type OfficialBroadcastStagedImage = {
  uri: string;
  width: number;
  height: number;
};

export type OfficialBroadcastComposePayload = {
  text: string;
  images: OfficialBroadcastStagedImage[];
  video: PickedVideo | null;
};

type Props = {
  connected: boolean;
  darkMode: boolean;
  onSend: (payload: OfficialBroadcastComposePayload) => Promise<void>;
};

function assetIsVideo(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true;
  const m = (asset.mimeType || '').toLowerCase();
  return m.startsWith('video/');
}

function pickedVideoFromAsset(asset: ImagePicker.ImagePickerAsset): PickedVideo {
  const mimeType =
    typeof asset.mimeType === 'string' && asset.mimeType.length > 0
      ? asset.mimeType.split(';')[0].trim()
      : 'video/mp4';
  return {
    uri: asset.uri,
    width: asset.width ?? 1280,
    height: asset.height ?? 720,
    durationMs:
      typeof asset.duration === 'number' && Number.isFinite(asset.duration)
        ? Math.max(0, Math.round(asset.duration))
        : 0,
    mimeType,
    ext: videoExtFromMime(mimeType),
  };
}

export function OfficialBroadcastComposeBar({ connected, darkMode, onSend }: Props) {
  const { theme } = useShellTheme();
  const { lang } = useAppUiLocale();
  const isZh = lang === 'zh';
  const inputRef = useRef<TextInput>(null);
  const [text, setText] = useState('');
  const [images, setImages] = useState<OfficialBroadcastStagedImage[]>([]);
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [sending, setSending] = useState(false);

  const canSend = useMemo(
    () => connected && !sending && (text.trim().length > 0 || images.length > 0 || !!video),
    [connected, sending, text, images.length, video]
  );

  const pickMedia = async (allowMultiple: boolean) => {
    if (!connected || sending) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: allowMultiple,
      selectionLimit: allowMultiple ? MAX_IMAGES - images.length : 1,
      quality: 0.92,
      videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
    });
    if (result.canceled || !result.assets?.length) return;

    const assets = result.assets;
    const firstVideoIdx = assets.findIndex(assetIsVideo);
    if (firstVideoIdx >= 0) {
      const picked = pickedVideoFromAsset(assets[firstVideoIdx]!);
      if (picked.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert(
          isZh ? '视频长度' : 'Video length',
          isZh
            ? `视频最长 ${VIDEO_PICK_MAX_DURATION_SEC} 秒。`
            : `Video will be limited to ${VIDEO_PICK_MAX_DURATION_SEC}s.`
        );
      }
      setVideo(picked);
      setImages([]);
      return;
    }

    const next = assets
      .filter((a) => !assetIsVideo(a))
      .map((a) => ({
        uri: a.uri,
        width: a.width ?? 1080,
        height: a.height ?? 1080,
      }));
    if (!next.length) return;
    setVideo(null);
    setImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES));
  };

  const clearMedia = () => {
    setImages([]);
    setVideo(null);
  };

  const trySend = async () => {
    if (!canSend) return;
    const payload: OfficialBroadcastComposePayload = {
      text: text.trim(),
      images: [...images],
      video,
    };
    try {
      setSending(true);
      await onSend(payload);
      setText('');
      setImages([]);
      setVideo(null);
    } catch (e) {
      if (e instanceof Error && e.message === 'no_targets') return;
      Alert.alert(isZh ? '发送失败' : 'Send failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const addMediaLabel = uiString(lang, 'drops.compose.addMedia');

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: darkMode ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)',
          borderColor: darkMode ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      {video ? (
        <View style={[styles.mediaStrip, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
          <View style={styles.videoRow}>
            <Video size={16} color={theme.textMuted} />
            <Text style={[styles.videoLabel, { color: theme.text }]} numberOfLines={1}>
              {isZh ? '已附加视频' : 'Video attached'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isZh ? '移除视频' : 'Remove video'}
              onPress={() => setVideo(null)}
              hitSlop={8}
            >
              <X size={16} color={theme.textMuted} />
            </Pressable>
          </View>
        </View>
      ) : images.length ? (
        <View style={[styles.mediaStrip, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
          <View style={styles.thumbRow}>
            {images.length < MAX_IMAGES ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isZh ? '添加更多' : 'Add more'}
                onPress={() => void pickMedia(true)}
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
                  onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  style={[styles.thumbRemove, { backgroundColor: theme.surface }]}
                >
                  <X size={12} color={theme.text} />
                </Pressable>
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isZh ? '清除全部媒体' : 'Clear all media'}
              onPress={clearMedia}
              style={[styles.clearAllBtn, { borderColor: theme.border }]}
            >
              <X size={14} color={theme.textMuted} />
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addMediaLabel}
          disabled={!connected || sending}
          onPress={() => void pickMedia(false)}
          style={[
            styles.mediaStrip,
            styles.mediaEmpty,
            { borderColor: theme.border, backgroundColor: theme.inputBg },
            (!connected || sending) && styles.disabled,
          ]}
        >
          <ImagePlus size={22} color={theme.textMuted} strokeWidth={2} />
          <Text style={[styles.mediaEmptyText, { color: theme.textMuted }]}>{addMediaLabel}</Text>
        </Pressable>
      )}

      <View style={styles.inputRow}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          editable={connected && !sending}
          multiline
          placeholder={isZh ? '输入公告文字…' : 'Write your announcement…'}
          placeholderTextColor={theme.placeholder}
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.inputBg,
              borderColor: theme.border,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isZh ? '发送广播' : 'Send broadcast'}
          disabled={!canSend}
          onPress={() => void trySend()}
          style={({ pressed }) => [
            styles.sendBtn,
            { backgroundColor: canSend ? theme.accent : theme.border },
            pressed && canSend && styles.sendPressed,
          ]}
        >
          {sending ? (
            <ActivityIndicator color={theme.accentFg} size="small" />
          ) : (
            <Send color={canSend ? theme.accentFg : theme.textMuted} size={18} strokeWidth={2.2} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 6 : 8,
    gap: 8,
  },
  mediaStrip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    minHeight: 72,
    padding: 8,
    justifyContent: 'center',
  },
  mediaEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 84,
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 16,
    lineHeight: 20,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendPressed: {
    opacity: 0.88,
  },
  disabled: {
    opacity: 0.55,
  },
});
