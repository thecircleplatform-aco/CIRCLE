import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, Music, Search } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import type { Asset } from 'expo-media-library';
import type { PickedVideo } from '@/lib/videoSend';
import { VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime } from '@/lib/videoSend';

import { ChatMediaSelectionTray, MediaClipSelectOverlay } from './ChatMediaSelectionTray';
import {
  cacheDeviceMediaFiles,
  loadCachedDeviceMedia,
  loadNativeShellRecentMedia,
  webPickFromImagePickerAsset,
} from './deviceMediaRecentCache';
import {
  MediaFilterBar,
  nativeAssetMatchesFilter,
  webPickMatchesFilter,
  type MediaFilter,
} from './MediaFilterBar';
import { MediaAttachBottomNav, type MediaAttachTab } from './MediaAttachBottomNav';
import type { MediaClipRef, WebMediaPick } from './mediaClipTypes';
import { useMediaClipSelection } from './useMediaClipSelection';

const PAGE_SIZE = 72;

type EmbeddedGalleryItem =
  | { kind: 'native'; asset: Asset }
  | { kind: 'web'; pick: WebMediaPick };

type FullscreenCell = { kind: 'camera' } | EmbeddedGalleryItem;

export type ChatMediaKeyboardViewProps = {
  active: boolean;
  embedded?: boolean;
  darkMode?: boolean;
  bottomInset?: number;
  fullscreen?: boolean;
  onPickImage: (uri: string, width: number, height: number) => void;
  onPickVideo: (picked: PickedVideo) => void;
  /** Batch send — preferred in embedded multi-select mode. */
  onSendBatch?: (items: MediaClipRef[]) => void | Promise<void>;
  /** Called after a legacy single pick (non-embedded). */
  onAfterPick?: () => void;
  onPickLocation?: () => void | Promise<void>;
  onPickDocument?: () => void | Promise<void>;
};

let MediaLibrary: typeof import('expo-media-library') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  MediaLibrary = require('expo-media-library');
}

function nativeAssetLabel(asset: Asset): string {
  if (asset.filename) return asset.filename;
  if (asset.mediaType === 'video') return 'Video';
  if (asset.mediaType === 'audio') return 'Audio';
  return 'Photo';
}

function mediaTypesForFilter(
  ML: NonNullable<typeof MediaLibrary>,
  filter: MediaFilter
): Asset['mediaType'][] {
  if (filter === 'photos') return [ML.MediaType.photo];
  if (filter === 'videos') return [ML.MediaType.video];
  if (filter === 'audio') return [ML.MediaType.audio];
  return [ML.MediaType.photo, ML.MediaType.video, ML.MediaType.audio];
}

export function ChatMediaKeyboardView({
  active,
  embedded = false,
  darkMode = false,
  bottomInset = 0,
  fullscreen = false,
  onPickImage,
  onPickVideo,
  onSendBatch,
  onAfterPick,
  onPickLocation,
  onPickDocument,
}: ChatMediaKeyboardViewProps) {
  const { width: winW } = useWindowDimensions();
  const tileGap = embedded ? 2 : 3;
  const numCols = embedded && fullscreen ? 4 : 3;
  const tile = useMemo(() => {
    if (embedded) {
      const usable = winW;
      return Math.max(72, Math.floor((usable - tileGap * (numCols - 1)) / numCols));
    }
    const sidePad = 24;
    const camReserve = 120;
    const usable = Math.min(winW, 520) - sidePad - camReserve;
    return Math.max(52, Math.floor((usable - tileGap * (numCols - 1)) / numCols));
  }, [embedded, numCols, tileGap, winW]);

  const [libAssets, setLibAssets] = useState<Asset[]>([]);
  const [libLoading, setLibLoading] = useState(false);
  const [libLoadingMore, setLibLoadingMore] = useState(false);
  const [libErr, setLibErr] = useState<string | null>(null);
  const [hasNextPage, setHasNextPage] = useState(false);
  const endCursorRef = useRef<string | undefined>(undefined);
  const [webPicks, setWebPicks] = useState<WebMediaPick[]>([]);
  const [webLoading, setWebLoading] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [searchRaw, setSearchRaw] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchSending, setBatchSending] = useState(false);
  const [attachTab, setAttachTab] = useState<MediaAttachTab>('gallery');
  const [camReady, setCamReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const camRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const {
    selected,
    selectedCount,
    isSelected,
    toggleNative,
    toggleWeb,
    addWeb,
    addCamera,
    remove,
    clear,
  } = useMediaClipSelection();
  const multiSelectMode = embedded && Boolean(onSendBatch);

  const palette = darkMode
    ? { panel: 'transparent', text: '#f1f5f9', muted: '#94a3b8', border: 'rgba(255,255,255,0.08)', input: '#1e293b' }
    : { panel: 'transparent', text: '#0f172a', muted: '#64748b', border: 'rgba(148, 163, 184, 0.35)', input: '#f8fafc' };

  const cameraBlockH = tile * 2 + tileGap;

  useEffect(() => {
    const t = setTimeout(() => setSearchQuery(searchRaw.trim().toLowerCase()), 200);
    return () => clearTimeout(t);
  }, [searchRaw]);

  const loadNativePage = useCallback(async (reset: boolean, filter: MediaFilter) => {
    const ML = MediaLibrary;
    if (!ML) return;
    if (reset) {
      setLibLoading(true);
      setLibErr(null);
      endCursorRef.current = undefined;
    } else {
      setLibLoadingMore(true);
    }
    try {
      const { status } = reset ? await ML.requestPermissionsAsync() : { status: 'granted' as const };
      if (status !== 'granted') {
        setLibErr('Photo library access is needed to show recent items.');
        if (reset) setLibAssets([]);
        return;
      }
      const page = await ML.getAssetsAsync({
        first: PAGE_SIZE,
        after: reset ? undefined : endCursorRef.current,
        mediaType: mediaTypesForFilter(ML, filter),
        sortBy: ML.SortBy.creationTime,
      });
      endCursorRef.current = page.endCursor;
      setHasNextPage(page.hasNextPage);
      setLibAssets((prev) => (reset ? page.assets : [...prev, ...page.assets]));
    } catch (e) {
      if (reset) {
        setLibErr(e instanceof Error ? e.message : String(e));
        setLibAssets([]);
      }
    } finally {
      if (reset) setLibLoading(false);
      else setLibLoadingMore(false);
    }
  }, []);

  const loadWebRecent = useCallback(async () => {
    if (Platform.OS !== 'web') return;
    setWebLoading(true);
    try {
      const [nativeShell, cached] = await Promise.all([
        loadNativeShellRecentMedia(),
        loadCachedDeviceMedia(),
      ]);
      const seen = new Set<string>();
      const merged: WebMediaPick[] = [];
      for (const item of [...nativeShell, ...cached]) {
        if (seen.has(item.key)) continue;
        seen.add(item.key);
        merged.push(item);
      }
      setWebPicks(merged);
    } finally {
      setWebLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) {
      setLibErr(null);
      setCamReady(false);
      setSearchRaw('');
      setSearchQuery('');
      setMediaFilter('all');
      setAttachTab('gallery');
      clear();
      return;
    }
    if (Platform.OS === 'web') {
      void loadWebRecent();
    }
  }, [active, clear, loadWebRecent]);

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    void loadNativePage(true, mediaFilter);
  }, [active, loadNativePage, mediaFilter]);

  useEffect(() => {
    if (!active) return;
    if (camPerm?.granted) return;
    void requestCamPerm();
  }, [active, camPerm?.granted, requestCamPerm]);

  const afterPick = useCallback(() => {
    onAfterPick?.();
  }, [onAfterPick]);

  const resolveNativeAssetInstant = useCallback(
    async (asset: Asset) => {
      if (!MediaLibrary) return;
      try {
        const full = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: true });
        const uri = full.localUri || full.uri;
        if (asset.mediaType === 'audio') {
          Alert.alert('Audio', 'Audio files cannot be sent in chat yet. Photos and videos only.');
          return;
        }
        if (asset.mediaType === 'video') {
          const lower = (full.filename || '').toLowerCase();
          const mimeType =
            lower.endsWith('.mov') || lower.endsWith('.qt') ? 'video/quicktime' : 'video/mp4';
          const rawDurationMs = Math.max(0, Math.round((full.duration || 0) * 1000));
          const durationMs = Math.min(rawDurationMs, VIDEO_PICK_MAX_DURATION_SEC * 1000);
          if (rawDurationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
            Alert.alert('Video limited', `Only the first ${VIDEO_PICK_MAX_DURATION_SEC} seconds will be sent.`);
          }
          onPickVideo({
            uri,
            width: full.width,
            height: full.height,
            durationMs,
            mimeType,
            ext: videoExtFromMime(mimeType),
          });
          afterPick();
          return;
        }
        onPickImage(uri, full.width, full.height);
        afterPick();
      } catch (e) {
        Alert.alert('Could not open media', e instanceof Error ? e.message : String(e));
      }
    },
    [afterPick, onPickImage, onPickVideo]
  );

  const onNativeThumbPress = useCallback(
    (asset: Asset) => {
      const label = nativeAssetLabel(asset);
      if (asset.mediaType === 'audio' && !multiSelectMode) {
        Alert.alert('Audio', 'Audio files cannot be sent in chat yet. Photos and videos only.');
        return;
      }
      if (multiSelectMode) {
        if (asset.mediaType === 'audio') {
          Alert.alert('Audio', 'Audio files cannot be sent in chat yet.');
          return;
        }
        toggleNative(asset, label);
        return;
      }
      void resolveNativeAssetInstant(asset);
    },
    [multiSelectMode, resolveNativeAssetInstant, toggleNative]
  );

  const onWebThumbPress = useCallback(
    (pick: WebMediaPick) => {
      if (pick.isAudio) {
        Alert.alert('Audio', 'Audio files cannot be sent in chat yet. Photos and videos only.');
        return;
      }
      if (multiSelectMode) {
        toggleWeb(pick);
        return;
      }
      if (pick.isVideo) {
        onPickVideo({
          uri: pick.uri,
          width: 1280,
          height: 720,
          durationMs: 0,
          mimeType: 'video/mp4',
          ext: 'mp4',
        });
        afterPick();
        return;
      }
      Image.getSize(
        pick.uri,
        (w, h) => {
          onPickImage(pick.uri, w, h);
          afterPick();
        },
        () => {
          onPickImage(pick.uri, 1600, 1200);
          afterPick();
        }
      );
    },
    [afterPick, multiSelectMode, onPickImage, onPickVideo, toggleWeb]
  );

  const takePhotoFromCamera = useCallback(async () => {
    if (!camRef.current || !camReady) return;
    setCapturing(true);
    try {
      const shot = await camRef.current.takePictureAsync({
        quality: 0.88,
        skipProcessing: Platform.OS === 'android',
      });
      if (!shot?.uri) return;
      if (multiSelectMode) {
        addCamera(shot.uri, shot.width ?? 1600, shot.height ?? 1200);
        return;
      }
      onPickImage(shot.uri, shot.width ?? 1600, shot.height ?? 1200);
      afterPick();
    } catch (e) {
      Alert.alert('Camera', e instanceof Error ? e.message : String(e));
    } finally {
      setCapturing(false);
    }
  }, [afterPick, camReady, multiSelectMode, onPickImage, addCamera]);

  const mergeWebPicks = useCallback((next: WebMediaPick[]) => {
    if (!next.length) return;
    setWebPicks((prev) => {
      const seen = new Set(prev.map((p) => p.key));
      const merged = [...prev];
      for (const p of next) {
        if (!seen.has(p.key)) merged.unshift(p);
      }
      return merged;
    });
    if (multiSelectMode) {
      for (const p of next) {
        if (!p.isAudio) addWeb(p);
      }
    }
  }, [addWeb, multiSelectMode]);

  const openWebFilePicker = useCallback(() => {
    if (Platform.OS !== 'web') return;
    void (async () => {
      try {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (perm.granted) {
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.All,
            allowsMultipleSelection: true,
            quality: 0.92,
          });
          if (!result.canceled && result.assets?.length) {
            const next = result.assets.map((a, i) => webPickFromImagePickerAsset(a, i));
            mergeWebPicks(next);
            return;
          }
        }
      } catch {
        /* fallback */
      }
      if (typeof document === 'undefined') return;
      const input = document.createElement('input');
      input.type = 'file';
      input.accept =
        mediaFilter === 'photos'
          ? 'image/*'
          : mediaFilter === 'videos'
            ? 'video/*'
            : mediaFilter === 'audio'
              ? 'audio/*'
              : 'image/*,video/*,audio/*';
      input.multiple = true;
      input.onchange = () => {
        const files = input.files;
        if (!files?.length) return;
        void (async () => {
          const fileArr = Array.from(files);
          const cached = await cacheDeviceMediaFiles(fileArr);
          mergeWebPicks(cached);
        })();
        input.value = '';
      };
      input.click();
    })();
  }, [mediaFilter, mergeWebPicks]);

  const openNativeLibraryPicker = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo library access to pick items.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      allowsMultipleSelection: multiSelectMode,
      allowsEditing: false,
      videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
      quality: 0.92,
    });
    if (result.canceled || !result.assets.length) return;
    if (multiSelectMode) {
      const next: WebMediaPick[] = result.assets.map((a, i) => webPickFromImagePickerAsset(a, i));
      mergeWebPicks(next);
      return;
    }
    const a = result.assets[0]!;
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
    afterPick();
  }, [afterPick, mergeWebPicks, multiSelectMode, onPickImage, onPickVideo]);

  const filteredNative = useMemo(() => {
    let rows = libAssets.filter((a) => nativeAssetMatchesFilter(a.mediaType, mediaFilter));
    if (searchQuery) {
      rows = rows.filter((a) => nativeAssetLabel(a).toLowerCase().includes(searchQuery));
    }
    return rows;
  }, [libAssets, mediaFilter, searchQuery]);

  const filteredWeb = useMemo(() => {
    let rows = webPicks.filter((p) => webPickMatchesFilter(p, mediaFilter));
    if (searchQuery) {
      rows = rows.filter((p) => p.name.toLowerCase().includes(searchQuery));
    }
    return rows;
  }, [mediaFilter, searchQuery, webPicks]);

  const galleryItems = useMemo((): EmbeddedGalleryItem[] => {
    if (Platform.OS === 'web') {
      return filteredWeb.map((pick) => ({ kind: 'web', pick }));
    }
    return filteredNative.map((asset) => ({ kind: 'native', asset }));
  }, [filteredNative, filteredWeb]);

  const embeddedHeaderSlots = galleryItems.slice(0, 4);
  const embeddedGridRest = galleryItems.slice(4);

  const fullscreenCells = useMemo((): FullscreenCell[] => {
    if (!fullscreen) return [];
    return [{ kind: 'camera' }, ...galleryItems];
  }, [fullscreen, galleryItems]);

  const fullscreenListHeader = (
    <View style={{ paddingBottom: 6 }}>
      {searchBar}
      <MediaFilterBar value={mediaFilter} onChange={setMediaFilter} darkMode={darkMode} />
    </View>
  );

  const onSendSelection = useCallback(async () => {
    if (!onSendBatch || selectedCount === 0 || batchSending) return;
    setBatchSending(true);
    try {
      await onSendBatch([...selected]);
      clear();
    } finally {
      setBatchSending(false);
    }
  }, [batchSending, clear, onSendBatch, selected, selectedCount]);

  const searchBar = (
    <View style={[styles.searchRow, { borderColor: palette.border, backgroundColor: palette.input }]}>
      <Search size={14} color={palette.muted} strokeWidth={2.2} />
      <TextInput
        value={searchRaw}
        onChangeText={setSearchRaw}
        placeholder="Search photos and videos"
        placeholderTextColor={palette.muted}
        style={[styles.searchInput, { color: palette.text }]}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
    </View>
  );

  const listHeader = (
    <View style={{ paddingBottom: embedded ? 6 : 10 }}>
      {embedded ? searchBar : null}
      {embedded ? (
        <MediaFilterBar value={mediaFilter} onChange={setMediaFilter} darkMode={darkMode} />
      ) : null}
      <Text style={[styles.sectionLabel, { color: palette.text }]}>Device</Text>
      {Platform.OS === 'web' ? (
        <Pressable
          onPress={openWebFilePicker}
          style={[styles.ctaRow, { borderColor: palette.border, backgroundColor: palette.panel }]}
        >
          <ImageIcon size={16} color={palette.text} strokeWidth={2.2} />
          <Text style={[styles.ctaText, { color: palette.text, fontSize: embedded ? 12 : 14 }]}>
            Browse device…
          </Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => void openNativeLibraryPicker()}
          style={[styles.ctaRow, { borderColor: palette.border, backgroundColor: palette.panel }]}
        >
          <ImageIcon size={16} color={palette.text} strokeWidth={2.2} />
          <Text style={[styles.ctaText, { color: palette.text, fontSize: embedded ? 12 : 14 }]}>
            Open full library…
          </Text>
        </Pressable>
      )}
    </View>
  );

  const renderNativeItem = useCallback(
    ({ item }: { item: Asset }) => {
      const isVid = item.mediaType === 'video';
      const isAud = item.mediaType === 'audio';
      const isItemSelected = isSelected(item.id);
      return (
        <Pressable
          onPress={() => onNativeThumbPress(item)}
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
          {isAud ? (
            <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
              <Music size={22} color={palette.muted} strokeWidth={2.2} />
            </View>
          ) : (
            <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          )}
          {isVid ? (
            <View style={styles.videoBadge}>
              <Text style={styles.videoBadgeText}>
                {item.duration > 0 ? `${Math.round(item.duration)}s` : '▶'}
              </Text>
            </View>
          ) : null}
          {multiSelectMode ? <MediaClipSelectOverlay selected={isItemSelected} showRing /> : null}
        </Pressable>
      );
    },
    [darkMode, isSelected, multiSelectMode, onNativeThumbPress, palette.muted, tile]
  );

  const camW = embedded ? tile : 112;
  const camH = embedded ? tile : 148;

  const renderCameraBlock = (tall = true) => (
    <View
      style={[
        styles.thumbCell,
        {
          width: tile,
          height: tall ? cameraBlockH : tile,
          marginBottom: tileGap,
          marginRight: tall ? 0 : tileGap,
        },
      ]}
    >
      {camPerm?.granted ? (
        <>
          <CameraView
            ref={camRef}
            style={StyleSheet.absoluteFillObject}
            facing="front"
            mode="picture"
            onCameraReady={() => setCamReady(true)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take photo with front camera"
            disabled={!camReady || capturing}
            onPress={() => void takePhotoFromCamera()}
            style={({ pressed }) => [
              StyleSheet.absoluteFillObject,
              pressed && camReady && !capturing && { opacity: 0.9 },
            ]}
          >
            <View style={styles.cameraIconCorner}>
              {capturing ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Camera size={18} color="#fff" strokeWidth={2.2} />
              )}
            </View>
          </Pressable>
        </>
      ) : (
        <View
          style={[
            styles.cameraPlaceholderInner,
            { backgroundColor: darkMode ? '#1e293b' : '#cbd5e1' },
          ]}
        >
          <Pressable
            onPress={() => void requestCamPerm()}
            style={styles.cameraPermTap}
            accessibilityRole="button"
            accessibilityLabel="Enable camera"
          >
            <Camera size={20} color={palette.muted} strokeWidth={2.2} />
          </Pressable>
        </View>
      )}
    </View>
  );

  const renderEmbeddedThumb = useCallback(
    (item: EmbeddedGalleryItem | undefined, key: string) => {
      if (!item) {
        return (
          <View
            key={key}
            style={{
              width: tile,
              height: tile,
              marginRight: tileGap,
              marginBottom: tileGap,
            }}
          />
        );
      }
      if (item.kind === 'native') {
        const asset = item.asset;
        const isVid = asset.mediaType === 'video';
        const isAud = asset.mediaType === 'audio';
        const isItemSelected = isSelected(asset.id);
        return (
          <Pressable
            key={key}
            onPress={() => onNativeThumbPress(asset)}
            style={({ pressed }) => [
              styles.thumbCell,
              {
                width: tile,
                height: tile,
                marginRight: tileGap,
                marginBottom: tileGap,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            {isAud ? (
              <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
                <Music size={22} color={palette.muted} strokeWidth={2.2} />
              </View>
            ) : (
              <Image source={{ uri: asset.uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
            )}
            {isVid ? (
              <View style={styles.videoBadge}>
                <Text style={styles.videoBadgeText}>
                  {asset.duration > 0 ? `${Math.round(asset.duration)}s` : '▶'}
                </Text>
              </View>
            ) : null}
            {multiSelectMode ? <MediaClipSelectOverlay selected={isItemSelected} showRing /> : null}
          </Pressable>
        );
      }
      const pick = item.pick;
      const isItemSelected = isSelected(pick.key);
      const thumb = pick.thumbUri || pick.uri;
      return (
        <Pressable
          key={key}
          onPress={() => onWebThumbPress(pick)}
          style={[
            styles.thumbCell,
            {
              width: tile,
              height: tile,
              marginRight: tileGap,
              marginBottom: tileGap,
            },
          ]}
        >
          {pick.isAudio ? (
            <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
              <Music size={22} color={palette.muted} strokeWidth={2.2} />
            </View>
          ) : pick.isVideo && !pick.thumbUri ? (
            <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
              <Text style={[styles.videoPlaceholderText, { color: palette.muted }]}>▶</Text>
            </View>
          ) : (
            <Image source={{ uri: thumb }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          )}
          {pick.isVideo ? (
            <View style={styles.videoBadge}>
              <Text style={styles.videoBadgeText}>▶</Text>
            </View>
          ) : null}
          {multiSelectMode ? <MediaClipSelectOverlay selected={isItemSelected} showRing /> : null}
        </Pressable>
      );
    },
    [darkMode, isSelected, multiSelectMode, onNativeThumbPress, onWebThumbPress, palette.muted, tile, tileGap]
  );

  const embeddedGalleryHeader = (
    <View style={styles.embeddedHeaderRow}>
      <View style={styles.embeddedHeaderLeft}>
        <View style={styles.embeddedThumbRow}>
          {renderEmbeddedThumb(embeddedHeaderSlots[0], 'slot-0')}
          {renderEmbeddedThumb(embeddedHeaderSlots[1], 'slot-1')}
        </View>
        <View style={styles.embeddedThumbRow}>
          {renderEmbeddedThumb(embeddedHeaderSlots[2], 'slot-2')}
          {renderEmbeddedThumb(embeddedHeaderSlots[3], 'slot-3')}
        </View>
      </View>
      {renderCameraBlock(true)}
    </View>
  );

  const renderFullscreenItem = useCallback(
    ({ item, index }: { item: FullscreenCell; index: number }) => {
      if (item.kind === 'camera') {
        return renderCameraBlock(false);
      }
      const key = item.kind === 'native' ? item.asset.id : item.pick.key;
      return renderEmbeddedThumb(item, `fs-${key}-${index}`);
    },
    [renderEmbeddedThumb]
  );

  const renderEmbeddedGridItem = useCallback(
    ({ item, index }: { item: EmbeddedGalleryItem; index: number }) => {
      const key = item.kind === 'native' ? item.asset.id : item.pick.key;
      return renderEmbeddedThumb(item, `grid-${key}-${index}`);
    },
    [renderEmbeddedThumb]
  );

  const attachPlaceholder = (title: string, body: string, action?: { label: string; onPress: () => void }) => (
    <View style={styles.attachPlaceholder}>
      <Text style={[styles.attachPlaceholderTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.attachPlaceholderBody, { color: palette.muted }]}>{body}</Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.attachPlaceholderBtn,
            { borderColor: palette.border },
            pressed && { opacity: 0.82 },
          ]}
        >
          <Text style={[styles.attachPlaceholderBtnText, { color: palette.text }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (embedded) {
    return (
      <View style={styles.rootEmbeddedTelegram}>
        {multiSelectMode ? (
          <ChatMediaSelectionTray
            items={selected}
            darkMode={darkMode}
            onRemove={remove}
            onSend={() => void onSendSelection()}
            sending={batchSending}
          />
        ) : null}

        <View style={styles.embeddedBody}>
          {attachTab === 'gallery' ? (
            <FlatList
              key={fullscreen ? 'gallery-full' : 'gallery-compact'}
              data={fullscreen ? fullscreenCells : embeddedGridRest}
              keyExtractor={(item, index) => {
                if ('kind' in item && item.kind === 'camera') return 'camera';
                const row = item as EmbeddedGalleryItem;
                return row.kind === 'native' ? row.asset.id : `${row.pick.key}-${index}`;
              }}
              numColumns={numCols}
              ListHeaderComponent={fullscreen ? fullscreenListHeader : embeddedGalleryHeader}
              renderItem={fullscreen ? renderFullscreenItem : renderEmbeddedGridItem}
              columnWrapperStyle={numCols > 1 ? styles.telegramRow : undefined}
              contentContainerStyle={styles.telegramGridContent}
              style={styles.embeddedGalleryList}
              onEndReached={() => {
                if (Platform.OS !== 'web' && !libLoadingMore && hasNextPage && !libLoading) {
                  void loadNativePage(false, mediaFilter);
                }
              }}
              onEndReachedThreshold={0.4}
              ListFooterComponent={
                Platform.OS !== 'web' && libLoadingMore ? (
                  <ActivityIndicator style={{ marginVertical: 12 }} color={palette.muted} />
                ) : null
              }
              ListEmptyComponent={
                !fullscreen && galleryItems.length === 0
                  ? Platform.OS === 'web'
                    ? webLoading
                      ? <ActivityIndicator style={{ marginTop: 24 }} color={palette.muted} />
                      : (
                          <Text style={[styles.emptyHint, { color: palette.muted }]}>
                            No recent media. Use File to browse your device.
                          </Text>
                        )
                    : libLoading
                      ? <ActivityIndicator style={{ marginTop: 24 }} color={palette.muted} />
                      : (
                          <Text style={[styles.emptyHint, { color: palette.muted }]}>
                            {libErr || 'No recent photos or videos.'}
                          </Text>
                        )
                  : fullscreen && galleryItems.length === 0
                    ? Platform.OS === 'web'
                      ? webLoading
                        ? <ActivityIndicator style={{ marginTop: 24 }} color={palette.muted} />
                        : (
                            <Text style={[styles.emptyHint, { color: palette.muted }]}>
                              No recent media. Use File to browse your device.
                            </Text>
                          )
                      : libLoading
                        ? <ActivityIndicator style={{ marginTop: 24 }} color={palette.muted} />
                        : (
                            <Text style={[styles.emptyHint, { color: palette.muted }]}>
                              {libErr || 'No recent photos or videos.'}
                            </Text>
                          )
                    : null
              }
            />
          ) : null}

          {attachTab === 'file'
            ? attachPlaceholder('Send a file', 'Photos, videos, and documents from your device.', {
                label: 'Choose file',
                onPress: () => {
                  if (onPickDocument) {
                    void onPickDocument();
                    return;
                  }
                  if (Platform.OS === 'web') openWebFilePicker();
                  else void openNativeLibraryPicker();
                },
              })
            : null}

          {attachTab === 'location'
            ? attachPlaceholder('Share location', 'Send your current location to this chat.', {
                label: 'Share location',
                onPress: () => {
                  if (onPickLocation) void onPickLocation();
                },
              })
            : null}

          {attachTab === 'checklist'
            ? attachPlaceholder('Checklist', 'Checklist messages are coming soon.')
            : null}
        </View>

        <MediaAttachBottomNav
          value={attachTab}
          onChange={setAttachTab}
          darkMode={darkMode}
          bottomInset={bottomInset}
        />
      </View>
    );
  }

  const emptySearchHint =
    searchQuery && hasNextPage ? (
      <Text style={[styles.emptyHint, { color: palette.muted }]}>
        No matches in loaded items. Scroll for more or clear search.
      </Text>
    ) : null;

  return (
    <View style={[styles.root, embedded && styles.rootEmbedded]}>
      {multiSelectMode ? (
        <ChatMediaSelectionTray
          items={selected}
          darkMode={darkMode}
          onRemove={remove}
          onSend={() => void onSendSelection()}
          sending={batchSending}
        />
      ) : null}

      {camPerm?.granted ? (
        <View
          style={[
            styles.cameraCorner,
            embedded && styles.cameraCornerEmbedded,
            multiSelectMode && embedded && styles.cameraCornerEmbeddedWithTray,
            { borderColor: palette.border, width: camW, height: camH },
          ]}
        >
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
              embedded && styles.shutterEmbedded,
              (!camReady || capturing) && { opacity: 0.45 },
              pressed && camReady && !capturing && { opacity: 0.85 },
            ]}
          >
            {capturing ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Camera size={embedded ? 18 : 22} color="#fff" strokeWidth={2.2} />
            )}
          </Pressable>
        </View>
      ) : (
        <View
          style={[
            styles.cameraCorner,
            styles.cameraPlaceholder,
            embedded && styles.cameraCornerEmbedded,
            multiSelectMode && embedded && styles.cameraCornerEmbeddedWithTray,
            { borderColor: palette.border, width: camW, height: camH },
          ]}
        >
          <Text style={[styles.cameraPhText, { color: palette.muted }]}>Camera</Text>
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
          data={filteredWeb}
          keyExtractor={(i) => i.key}
          numColumns={numCols}
          ListHeaderComponent={listHeader}
          columnWrapperStyle={numCols > 1 ? { marginBottom: 0 } : undefined}
          contentContainerStyle={{
            paddingBottom: 8,
            paddingRight: camW + 8,
            paddingHorizontal: embedded ? 4 : 0,
          }}
          ListEmptyComponent={
            webLoading ? (
              <ActivityIndicator style={{ marginTop: 16 }} color={palette.muted} />
            ) : (
              emptySearchHint || (
                <Text style={[styles.emptyHint, { color: palette.muted }]}>
                  {filteredWeb.length === 0 && webPicks.length === 0
                    ? 'No recent media found. Browse once or save files in Pictures, Videos, Music, Downloads, or Desktop.'
                    : multiSelectMode
                      ? 'No items match this filter.'
                      : 'No items match this filter.'}
                </Text>
              )
            )
          }
          renderItem={({ item }) => {
            const isItemSelected = isSelected(item.key);
            const thumb = item.thumbUri || item.uri;
            return (
              <Pressable
                onPress={() => onWebThumbPress(item)}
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
                {item.isAudio ? (
                  <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
                    <Music size={22} color={palette.muted} strokeWidth={2.2} />
                  </View>
                ) : item.isVideo && !item.thumbUri ? (
                  <View style={[styles.audioTile, { backgroundColor: darkMode ? '#1e293b' : '#e2e8f0' }]}>
                    <Text style={[styles.videoPlaceholderText, { color: palette.muted }]}>▶</Text>
                  </View>
                ) : (
                  <Image source={{ uri: thumb }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                )}
                {item.isVideo ? (
                  <View style={styles.videoBadge}>
                    <Text style={styles.videoBadgeText}>▶</Text>
                  </View>
                ) : null}
                {multiSelectMode ? <MediaClipSelectOverlay selected={isItemSelected} showRing /> : null}
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={filteredNative}
          keyExtractor={(i) => i.id}
          numColumns={numCols}
          ListHeaderComponent={listHeader}
          columnWrapperStyle={numCols > 1 ? { marginBottom: 0 } : undefined}
          contentContainerStyle={{
            paddingBottom: 8,
            paddingRight: camW + 8,
            paddingHorizontal: embedded ? 4 : 0,
          }}
          onEndReached={() => {
            if (!libLoadingMore && hasNextPage && !libLoading) void loadNativePage(false, mediaFilter);
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            libLoadingMore ? (
              <ActivityIndicator style={{ marginVertical: 12 }} color={palette.muted} />
            ) : null
          }
          ListEmptyComponent={
            libLoading ? (
              <ActivityIndicator style={{ marginTop: 16 }} color={palette.muted} />
            ) : (
              emptySearchHint || (
                <Text style={[styles.emptyHint, { color: palette.muted }]}>
                  {libErr || 'No recent photos or videos.'}
                </Text>
              )
            )
          }
          renderItem={renderNativeItem}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 200,
    position: 'relative',
  },
  rootEmbedded: {
    minHeight: 0,
  },
  rootEmbeddedTelegram: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'transparent',
  },
  embeddedBody: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'transparent',
  },
  embeddedGalleryList: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  embeddedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  embeddedHeaderLeft: {
    flex: 1,
  },
  embeddedThumbRow: {
    flexDirection: 'row',
  },
  telegramRow: {
    marginBottom: 0,
  },
  telegramGridContent: {
    paddingBottom: 4,
  },
  cameraIconCorner: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(15,23,42,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  cameraPlaceholderInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraPermTap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  attachPlaceholderTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  attachPlaceholderBody: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 18,
  },
  attachPlaceholderBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  attachPlaceholderBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    marginBottom: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 6,
    marginTop: 2,
  },
  audioTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraCorner: {
    position: 'absolute',
    top: 0,
    right: 4,
    borderRadius: 8,
    overflow: 'hidden',
    zIndex: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cameraCornerEmbedded: {
    top: 2,
    right: 2,
  },
  cameraCornerEmbeddedWithTray: {
    top: 52,
  },
  cameraPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  cameraPhText: {
    fontSize: 10,
    fontWeight: '700',
  },
  enableCamBtn: {
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  enableCamBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  shutter: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  shutterEmbedded: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  thumbCell: {
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  videoBadge: {
    position: 'absolute',
    bottom: 3,
    right: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  videoBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  videoPlaceholderText: {
    fontSize: 22,
    fontWeight: '900',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  ctaText: {
    flex: 1,
    fontWeight: '700',
  },
  emptyHint: {
    textAlign: 'center',
    marginTop: 20,
    paddingHorizontal: 12,
    fontSize: 12,
    fontWeight: '600',
  },
});
