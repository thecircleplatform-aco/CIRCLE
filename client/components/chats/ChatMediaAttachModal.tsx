import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';

import type { Asset } from 'expo-media-library';
import type { PickedVideo } from '../../lib/videoSend';
import { VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime } from '../../lib/videoSend';

type WebPick = { key: string; uri: string; isVideo: boolean; name: string };

type Props = {
  visible: boolean;
  onClose: () => void;
  darkMode?: boolean;
  onPickImage: (uri: string, width: number, height: number) => void;
  onPickVideo: (picked: PickedVideo) => void;
};

let MediaLibrary: typeof import('expo-media-library') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  MediaLibrary = require('expo-media-library');
}

export function ChatMediaAttachModal({
  visible,
  onClose,
  darkMode = false,
  onPickImage,
  onPickVideo,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const tileGap = 4;
  const numCols = 3;
  const tile = useMemo(
    () => Math.floor((Math.min(winW, 520) - 24 - tileGap * (numCols - 1)) / numCols),
    [winW]
  );

  const [libAssets, setLibAssets] = useState<Asset[]>([]);
  const [libLoading, setLibLoading] = useState(false);
  const [libErr, setLibErr] = useState<string | null>(null);
  const [webPicks, setWebPicks] = useState<WebPick[]>([]);
  const [camReady, setCamReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const camRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const palette = darkMode
    ? { bg: '#0f172a', panel: '#1e293b', text: '#f1f5f9', muted: '#94a3b8', border: '#334155' }
    : { bg: '#f8fafc', panel: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0' };

  useEffect(() => {
    if (!visible) {
      setLibErr(null);
      setCamReady(false);
      return;
    }
    if (Platform.OS === 'web') {
      setLibAssets([]);
      return;
    }
    const ML = MediaLibrary;
    if (!ML) return;
    let cancelled = false;
    setLibLoading(true);
    setLibErr(null);
    void (async () => {
      try {
        const { status } = await ML.requestPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          setLibErr('Photo library access is needed to show recent items.');
          setLibAssets([]);
          return;
        }
        const page = await ML.getAssetsAsync({
          first: 45,
          mediaType: [ML.MediaType.photo, ML.MediaType.video],
          sortBy: ML.SortBy.creationTime,
        });
        if (cancelled) return;
        setLibAssets(page.assets);
      } catch (e) {
        if (!cancelled) {
          setLibErr(e instanceof Error ? e.message : String(e));
          setLibAssets([]);
        }
      } finally {
        if (!cancelled) setLibLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    return () => {
      // Keep object URLs alive after modal close so sending can finish.
      // They are revoked when replacing picks in `setWebPicks`.
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    if (camPerm?.granted) return;
    void requestCamPerm();
  }, [visible, camPerm?.granted, requestCamPerm]);

  const resolveNativeAsset = useCallback(
    async (asset: Asset) => {
      if (!MediaLibrary) return;
      try {
        const full = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: true });
        const uri = full.localUri || full.uri;
        if (asset.mediaType === 'video') {
          const lower = (full.filename || '').toLowerCase();
          const mimeType =
            lower.endsWith('.mov') || lower.endsWith('.qt') ? 'video/quicktime' : 'video/mp4';
          const rawDurationMs = Math.max(0, Math.round((full.duration || 0) * 1000));
          const durationMs = Math.min(rawDurationMs, VIDEO_PICK_MAX_DURATION_SEC * 1000);
          if (rawDurationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
            Alert.alert('Video limited', `Only the first ${VIDEO_PICK_MAX_DURATION_SEC} seconds will be sent.`);
          }
          const picked: PickedVideo = {
            uri,
            width: full.width,
            height: full.height,
            durationMs,
            mimeType,
            ext: videoExtFromMime(mimeType),
          };
          onPickVideo(picked);
          onClose();
          return;
        }
        onPickImage(uri, full.width, full.height);
        onClose();
      } catch (e) {
        Alert.alert('Could not open media', e instanceof Error ? e.message : String(e));
      }
    },
    [onClose, onPickImage, onPickVideo]
  );

  const takePhotoFromCamera = useCallback(async () => {
    if (!camRef.current || !camReady) return;
    setCapturing(true);
    try {
      const shot = await camRef.current.takePictureAsync({
        quality: 0.88,
        skipProcessing: Platform.OS === 'android',
      });
      if (shot?.uri) {
        onPickImage(shot.uri, shot.width ?? 1600, shot.height ?? 1200);
        onClose();
      }
    } catch (e) {
      Alert.alert('Camera', e instanceof Error ? e.message : String(e));
    } finally {
      setCapturing(false);
    }
  }, [camReady, onClose, onPickImage]);

  const openWebFilePicker = useCallback(() => {
    if (Platform.OS !== 'web') return;
    const setNextPicks = (next: WebPick[]) => {
      if (!next.length) return;
      setWebPicks((prev) => {
        for (const p of prev) {
          try {
            URL.revokeObjectURL(p.uri);
          } catch {
            /* ignore */
          }
        }
        return next;
      });
    };
    void (async () => {
      // Prefer expo-image-picker on web (more reliable across browsers/builds).
      try {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (perm.granted) {
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.All,
            allowsMultipleSelection: true,
            quality: 0.92,
          });
          if (!result.canceled && result.assets?.length) {
            const next = result.assets.map((a, i) => {
              const isVideo =
                a.type === 'video' ||
                (typeof a.mimeType === 'string' && a.mimeType.toLowerCase().startsWith('video/'));
              return {
                key: `${a.fileName || (isVideo ? 'video' : 'image')}-${i}-${Date.now()}`,
                uri: a.uri,
                isVideo,
                name: a.fileName || (isVideo ? 'Video' : 'Photo'),
              } satisfies WebPick;
            });
            setNextPicks(next);
            return;
          }
        }
      } catch {
        /* fallback to manual input */
      }
      if (typeof document === 'undefined') return;
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*,video/*';
      input.multiple = true;
      input.onchange = () => {
        const files = input.files;
        if (!files?.length) return;
        const next: WebPick[] = [];
        for (let i = 0; i < files.length; i += 1) {
          const f = files[i];
          const isVideo = (f.type || '').startsWith('video/');
          next.push({
            key: `${f.name}-${i}-${Date.now()}`,
            uri: URL.createObjectURL(f),
            isVideo,
            name: f.name || (isVideo ? 'Video' : 'Photo'),
          });
        }
        setNextPicks(next);
        input.value = '';
      };
      input.click();
    })();
  }, []);

  const sendWebPick = useCallback(
    (p: WebPick) => {
      if (p.isVideo) {
        const picked: PickedVideo = {
          uri: p.uri,
          width: 1280,
          height: 720,
          durationMs: 0,
          mimeType: 'video/mp4',
          ext: 'mp4',
        };
        onPickVideo(picked);
        onClose();
        return;
      }
      Image.getSize(
        p.uri,
        (w: number, h: number) => {
          onPickImage(p.uri, w, h);
          onClose();
        },
        () => {
          onPickImage(p.uri, 1600, 1200);
          onClose();
        }
      );
    },
    [onClose, onPickImage, onPickVideo]
  );

  const openNativeLibraryPicker = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo library access to pick items.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      allowsMultipleSelection: false,
      allowsEditing: Platform.OS === 'ios',
      videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
      quality: 0.92,
    });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    const isVideo = a.type === 'video' || (a.mimeType || '').startsWith('video/');
    if (isVideo) {
      const mimeType =
        typeof a.mimeType === 'string' && a.mimeType.length > 0
          ? a.mimeType.split(';')[0].trim()
          : 'video/mp4';
      const rawDurationMs =
        typeof a.duration === 'number' && Number.isFinite(a.duration)
          ? Math.max(0, Math.round(a.duration))
          : 0;
      const durationMs = Math.min(rawDurationMs, VIDEO_PICK_MAX_DURATION_SEC * 1000);
      if (rawDurationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert('Video limited', `Only the first ${VIDEO_PICK_MAX_DURATION_SEC} seconds will be sent.`);
      }
      onPickVideo({
        uri: a.uri,
        width: a.width ?? 1280,
        height: a.height ?? 720,
        durationMs,
        mimeType,
        ext: videoExtFromMime(mimeType),
      });
    } else {
      onPickImage(a.uri, a.width ?? 1600, a.height ?? 1200);
    }
    onClose();
  }, [onClose, onPickImage, onPickVideo]);

  const renderNativeItem = useCallback(
    ({ item }: { item: Asset }) => {
      const isVid = item.mediaType === 'video';
      return (
        <Pressable
          onPress={() => void resolveNativeAsset(item)}
          style={({ pressed }) => [
            styles.thumbCell,
            {
              width: tile,
              height: tile,
              marginBottom: tileGap,
              marginRight: tileGap,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          {isVid ? (
            <View style={styles.videoBadge}>
              <Text style={styles.videoBadgeText}>
                {item.duration > 0 ? `${Math.round(item.duration)}s` : '▶'}
              </Text>
            </View>
          ) : null}
        </Pressable>
      );
    },
    [resolveNativeAsset, tile]
  );

  const listHeader = useMemo(
    () => (
      <View style={{ paddingBottom: 10 }}>
        {Platform.OS === 'web' ? (
          <Pressable
            onPress={openWebFilePicker}
            style={[styles.ctaRow, { borderColor: palette.border, backgroundColor: palette.panel }]}
          >
            <ImageIcon size={18} color={palette.text} strokeWidth={2.2} />
            <Text style={[styles.ctaText, { color: palette.text }]}>Add photos & videos from this device</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void openNativeLibraryPicker()}
            style={[styles.ctaRow, { borderColor: palette.border, backgroundColor: palette.panel }]}
          >
            <ImageIcon size={18} color={palette.text} strokeWidth={2.2} />
            <Text style={[styles.ctaText, { color: palette.text }]}>Open full photo library…</Text>
          </Pressable>
        )}
      </View>
    ),
    [openNativeLibraryPicker, openWebFilePicker, palette.border, palette.panel, palette.text]
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingTop: insets.top }]}>
        <View style={[styles.sheet, { backgroundColor: palette.bg, borderColor: palette.border }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.text }]}>Send media</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              hitSlop={12}
              style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.65 : 1 }]}
            >
              <X size={22} color={palette.text} strokeWidth={2.2} />
            </Pressable>
          </View>
          <Text style={[styles.sub, { color: palette.muted }]}>
            Pick from recent items or use the live preview to snap a photo.
          </Text>

          <View style={styles.body}>
            {camPerm?.granted ? (
              <View style={[styles.cameraCorner, { borderColor: palette.border }]}>
                <CameraView
                  ref={camRef}
                  style={StyleSheet.absoluteFillObject}
                  facing="front"
                  mode="picture"
                  onCameraReady={() => setCamReady(true)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take photo with camera"
                  disabled={!camReady || capturing}
                  onPress={() => void takePhotoFromCamera()}
                  style={({ pressed }) => [
                    styles.shutter,
                    (!camReady || capturing) && { opacity: 0.45 },
                    pressed && camReady && !capturing && { opacity: 0.85 },
                  ]}
                >
                  {capturing ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Camera size={22} color="#fff" strokeWidth={2.2} />
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={[styles.cameraCorner, styles.cameraPlaceholder, { borderColor: palette.border }]}>
                <Text style={[styles.cameraPhText, { color: palette.muted }]}>Camera off</Text>
                <Pressable
                  onPress={() => void requestCamPerm()}
                  style={[styles.enableCamBtn, { borderColor: palette.border }]}
                >
                  <Text style={[styles.enableCamBtnText, { color: palette.text }]}>Enable</Text>
                </Pressable>
              </View>
            )}

            {Platform.OS === 'web' ? (
              <FlatList
                data={webPicks}
                keyExtractor={(i) => i.key}
                numColumns={numCols}
                ListHeaderComponent={listHeader}
                columnWrapperStyle={numCols > 1 ? { marginBottom: 0 } : undefined}
                contentContainerStyle={{
                  paddingBottom: insets.bottom + 12,
                  paddingRight: 120,
                }}
                ListEmptyComponent={
                  <Text style={[styles.emptyHint, { color: palette.muted }]}>
                    Add files to preview them here, then tap one to send.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => sendWebPick(item)}
                    style={[
                      styles.thumbCell,
                      {
                        width: tile,
                        height: tile,
                        marginBottom: tileGap,
                        marginRight: tileGap,
                      },
                    ]}
                  >
                    <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                    {item.isVideo ? (
                      <View style={styles.videoBadge}>
                        <Text style={styles.videoBadgeText}>▶</Text>
                      </View>
                    ) : null}
                  </Pressable>
                )}
              />
            ) : (
              <FlatList
                data={libAssets}
                keyExtractor={(i) => i.id}
                numColumns={numCols}
                ListHeaderComponent={listHeader}
                columnWrapperStyle={numCols > 1 ? { marginBottom: 0 } : undefined}
                contentContainerStyle={{
                  paddingBottom: insets.bottom + 12,
                  paddingRight: 120,
                }}
                ListEmptyComponent={
                  libLoading ? (
                    <ActivityIndicator style={{ marginTop: 24 }} color={palette.muted} />
                  ) : (
                    <Text style={[styles.emptyHint, { color: palette.muted }]}>
                      {libErr || 'No recent photos or videos.'}
                    </Text>
                  )
                }
                renderItem={renderNativeItem}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  sub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 6,
    marginBottom: 8,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    flex: 1,
    minHeight: 280,
  },
  cameraCorner: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 112,
    height: 148,
    borderRadius: 8,
    overflow: 'hidden',
    zIndex: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cameraPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  cameraPhText: {
    fontSize: 11,
    fontWeight: '700',
  },
  enableCamBtn: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  enableCamBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  shutter: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  thumbCell: {
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  videoBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  videoBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ctaText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyHint: {
    textAlign: 'center',
    marginTop: 28,
    paddingHorizontal: 16,
    fontSize: 13,
    fontWeight: '600',
  },
});
