import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, LayoutGrid, Pencil, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { clamp, runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  appendStickerFileToPack,
  createCustomStickerPack,
  deleteCustomStickerPack,
  deleteStickerFromPack,
  loadCustomStickerPacks,
  markStickerSharedPending,
  publishStickerToChatStrip,
  resolveStickerUri,
  type CustomStickerPack,
} from '../../lib/customStickerPacksStorage';

type SectionId = 'manage' | 'build';

type Props = {
  visible: boolean;
  onClose: () => void;
  darkMode?: boolean;
  onPacksChanged?: () => void;
  /** Pre-selected asset from the sticker panel (photo or short video). */
  bootstrap?: { uri: string; kind: 'image' | 'video' } | null;
};

const PREVIEW_BOX = 280;
const ZOOM_MIN = 1;
const ZOOM_MAX = 2.5;

function computeSquareCrop(
  iw: number,
  ih: number,
  zoom: number,
  focusX: number,
  focusY: number
): { originX: number; originY: number; side: number; scale: number; iw: number; ih: number } {
  const short = Math.min(iw, ih);
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  const side = Math.max(64, Math.min(short, short / z));
  const maxOx = Math.max(0, iw - side);
  const maxOy = Math.max(0, ih - side);
  const originX = maxOx * focusX;
  const originY = maxOy * focusY;
  const scale = PREVIEW_BOX / side;
  return { originX, originY, side, scale, iw, ih };
}

/** Clamps crop so `manipulateAsync` never receives out-of-range rects (fixes web/native edge cases). */
function safeSquareCropForExport(
  iw: number,
  ih: number,
  zoom: number,
  focusX: number,
  focusY: number
): { originX: number; originY: number; side: number } {
  const { originX: ox0, originY: oy0, side: side0 } = computeSquareCrop(iw, ih, zoom, focusX, focusY);
  const maxDim = Math.min(iw, ih);
  let side = Math.max(64, Math.min(maxDim, side0));
  let originX = Math.min(Math.max(0, ox0), Math.max(0, iw - side));
  let originY = Math.min(Math.max(0, oy0), Math.max(0, ih - side));
  side = Math.min(side, iw - originX, ih - originY);
  side = Math.max(64, Math.min(side, maxDim));
  originX = Math.min(originX, Math.max(0, iw - side));
  originY = Math.min(originY, Math.max(0, ih - side));
  return { originX, originY, side };
}

export function StickerWorkshopModal({
  visible,
  onClose,
  darkMode = false,
  onPacksChanged,
  bootstrap = null,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const palette = useMemo(
    () =>
      darkMode
        ? { bg: '#0f172a', panel: '#1e293b', text: '#f1f5f9', muted: '#94a3b8', border: '#334155', danger: '#f87171' }
        : { bg: '#f8fafc', panel: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', danger: '#b91c1c' },
    [darkMode]
  );

  const [section, setSection] = useState<SectionId>('manage');
  const [packs, setPacks] = useState<CustomStickerPack[]>([]);
  const [loading, setLoading] = useState(false);
  const [newPackName, setNewPackName] = useState('');
  const [buildPackId, setBuildPackId] = useState<string | null>(null);
  const [pickUri, setPickUri] = useState<string | null>(null);
  const [pickIw, setPickIw] = useState(0);
  const [pickIh, setPickIh] = useState(0);
  /** Mirrors `zoomSv` for the stepper label (updated on gestures end + nudges). */
  const [zoomLabel, setZoomLabel] = useState(1.2);
  const [saving, setSaving] = useState(false);
  const [stickerName, setStickerName] = useState('');
  /** Off = saved to your workshop only until you publish (see Manage). */
  const [showInChatPicker, setShowInChatPicker] = useState(false);

  const iwSv = useSharedValue(0);
  const ihSv = useSharedValue(0);
  const zoomSv = useSharedValue(1.2);
  const focusXSv = useSharedValue(0.5);
  const focusYSv = useSharedValue(0.5);
  const pinchZoomStart = useSharedValue(1.2);
  const panFocusX0 = useSharedValue(0.5);
  const panFocusY0 = useSharedValue(0.5);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await loadCustomStickerPacks();
      setPacks(rows);
      setBuildPackId((prev) => {
        if (prev && rows.some((p) => p.id === prev)) return prev;
        return rows[0]?.id ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    void refresh();
  }, [visible, refresh]);

  useEffect(() => {
    if (!visible || !bootstrap?.uri) return;
    if (bootstrap.kind === 'video') {
      Alert.alert(
        'Short video',
        'Video clips open in the builder — crop a square frame from your clip when video export is ready. For now, pick a still image in Build.'
      );
      setSection('build');
      return;
    }
    const uri = bootstrap.uri;
    setPickUri(uri);
    setStickerName('');
    setShowInChatPicker(false);
    setSection('build');
    void (async () => {
      await new Promise<void>((resolve) => {
        Image.getSize(
          uri,
          (w, h) => {
            setPickIw(w);
            setPickIh(h);
            resolve();
          },
          () => {
            setPickIw(512);
            setPickIh(512);
            resolve();
          }
        );
      });
    })();
  }, [visible, bootstrap]);

  useEffect(() => {
    iwSv.value = pickIw;
    ihSv.value = pickIh;
  }, [pickIw, pickIh, iwSv, ihSv]);

  useEffect(() => {
    if (!pickUri || pickIw <= 0 || pickIh <= 0) return;
    zoomSv.value = 1.2;
    focusXSv.value = 0.5;
    focusYSv.value = 0.5;
    setZoomLabel(1.2);
  }, [pickUri, pickIw, pickIh, zoomSv, focusXSv, focusYSv]);

  const syncZoomLabel = useCallback((z: number) => {
    setZoomLabel(Math.round(z * 10) / 10);
  }, []);

  const onPickImage = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo library access to build stickers from images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.92,
    });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    const uri = a.uri;
    const iw = a.width ?? 0;
    const ih = a.height ?? 0;
    setPickUri(uri);
    if (iw > 0 && ih > 0) {
      setPickIw(iw);
      setPickIh(ih);
    } else {
      await new Promise<void>((resolve) => {
        Image.getSize(
          uri,
          (w, h) => {
            setPickIw(w);
            setPickIh(h);
            resolve();
          },
          () => {
            setPickIw(512);
            setPickIh(512);
            resolve();
          }
        );
      });
    }
    setStickerName('');
    setShowInChatPicker(false);
  }, []);

  const onCreatePack = useCallback(async () => {
    const name = newPackName.trim() || 'My pack';
    setNewPackName('');
    const p = await createCustomStickerPack(name);
    await refresh();
    setBuildPackId(p.id);
    onPacksChanged?.();
    setSection('manage');
  }, [newPackName, refresh, onPacksChanged]);

  const onDeletePack = useCallback(
    (packId: string, label: string) => {
      Alert.alert('Delete pack', `Remove “${label}” and all its stickers?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCustomStickerPack(packId);
            await refresh();
            onPacksChanged?.();
          },
        },
      ]);
    },
    [refresh, onPacksChanged]
  );

  const onDeleteSticker = useCallback(
    (packId: string, stickerId: string) => {
      Alert.alert('Remove sticker', 'Delete this sticker from the pack?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteStickerFromPack(packId, stickerId);
            await refresh();
            onPacksChanged?.();
          },
        },
      ]);
    },
    [refresh, onPacksChanged]
  );

  const onSaveSticker = useCallback(async () => {
    if (!pickUri) {
      Alert.alert('Choose an image', 'Pick a photo first.');
      return;
    }
    if (!buildPackId) {
      Alert.alert('Pick a pack', 'Create a pack under Manage, then select it as the target pack.');
      return;
    }
    if (pickIw <= 0 || pickIh <= 0) {
      Alert.alert('Image not ready', 'Wait a moment for the image size to load, then try again.');
      return;
    }
    const z = zoomSv.value;
    const fx = focusXSv.value;
    const fy = focusYSv.value;
    setSaving(true);
    try {
      const { originX, originY, side } = safeSquareCropForExport(pickIw, pickIh, z, fx, fy);
      if (!Number.isFinite(side) || side < 64) {
        throw new Error('Invalid crop — try zooming out slightly.');
      }
      const cropped = await ImageManipulator.manipulateAsync(
        pickUri,
        [
          {
            crop: {
              originX: Math.round(originX),
              originY: Math.round(originY),
              width: Math.round(side),
              height: Math.round(side),
            },
          },
          { resize: { width: 512, height: 512 } },
        ],
        { compress: 0.88, format: ImageManipulator.SaveFormat.JPEG }
      );
      const displayName = stickerName.trim().slice(0, 48) || 'Sticker';
      const sharing = showInChatPicker ? ('in_strip' as const) : ('vault' as const);
      await appendStickerFileToPack(buildPackId, cropped.uri, cropped.width, cropped.height, {
        displayName,
        sharing,
      });
      setPickUri(null);
      setPickIw(0);
      setPickIh(0);
      setStickerName('');
      setShowInChatPicker(false);
      await refresh();
      onPacksChanged?.();
      Alert.alert(
        'Saved',
        sharing === 'in_strip'
          ? `"${displayName}" is in your chat sticker picker.`
          : `"${displayName}" is saved as a draft. Open Manage packs → Add to chat picker when you want it in Stickers, or Share when circle sharing is available.`
      );
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [
    pickUri,
    buildPackId,
    pickIw,
    pickIh,
    zoomSv,
    focusXSv,
    focusYSv,
    stickerName,
    showInChatPicker,
    refresh,
    onPacksChanged,
  ]);

  const onPublishToChat = useCallback(
    async (packId: string, stickerId: string) => {
      try {
        await publishStickerToChatStrip(packId, stickerId);
        await refresh();
        onPacksChanged?.();
      } catch (e) {
        Alert.alert('Could not update', e instanceof Error ? e.message : String(e));
      }
    },
    [refresh, onPacksChanged]
  );

  const onShareSticker = useCallback(
    async (packId: string, stickerId: string) => {
      try {
        await markStickerSharedPending(packId, stickerId);
        await refresh();
        onPacksChanged?.();
        Alert.alert(
          'Sharing',
          'Circle-wide sticker sharing is not live yet. For now, people receive the image when you send it in chat. When sharing ships, others will be able to add this sticker to their library from your pack.'
        );
      } catch (e) {
        Alert.alert('Could not update', e instanceof Error ? e.message : String(e));
      }
    },
    [refresh, onPacksChanged]
  );

  const bumpZoom = (delta: number) => {
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((zoomSv.value + delta) * 10) / 10));
    zoomSv.value = next;
    setZoomLabel(next);
  };

  const bumpFocus = (axis: 'x' | 'y', delta: number) => {
    if (axis === 'x') {
      focusXSv.value = Math.min(1, Math.max(0, Math.round((focusXSv.value + delta) * 20) / 20));
    } else {
      focusYSv.value = Math.min(1, Math.max(0, Math.round((focusYSv.value + delta) * 20) / 20));
    }
  };

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onBegin(() => {
          pinchZoomStart.value = zoomSv.value;
        })
        .onUpdate((e) => {
          zoomSv.value = clamp(pinchZoomStart.value * e.scale, ZOOM_MIN, ZOOM_MAX);
        })
        .onEnd(() => {
          runOnJS(syncZoomLabel)(zoomSv.value);
        }),
    [pinchZoomStart, zoomSv, syncZoomLabel]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onBegin(() => {
          panFocusX0.value = focusXSv.value;
          panFocusY0.value = focusYSv.value;
        })
        .onUpdate((e) => {
          const iw = iwSv.value;
          const ih = ihSv.value;
          if (iw <= 0 || ih <= 0) return;
          const short = Math.min(iw, ih);
          const z = clamp(zoomSv.value, ZOOM_MIN, ZOOM_MAX);
          const side = Math.max(64, Math.min(short, short / z));
          const scale = PREVIEW_BOX / side;
          const maxOx = Math.max(0, iw - side);
          const maxOy = Math.max(0, ih - side);
          const ox0 = maxOx * panFocusX0.value;
          const oy0 = maxOy * panFocusY0.value;
          const ox = clamp(ox0 - e.translationX / scale, 0, maxOx);
          const oy = clamp(oy0 - e.translationY / scale, 0, maxOy);
          focusXSv.value = maxOx > 0 ? ox / maxOx : 0.5;
          focusYSv.value = maxOy > 0 ? oy / maxOy : 0.5;
        }),
    [iwSv, ihSv, zoomSv, focusXSv, focusYSv, panFocusX0, panFocusY0]
  );

  const canvasGesture = useMemo(
    () => Gesture.Simultaneous(pinchGesture, panGesture),
    [pinchGesture, panGesture]
  );

  const cropImageStyle = useAnimatedStyle(() => {
    'worklet';
    const iw = iwSv.value;
    const ih = ihSv.value;
    if (iw <= 0 || ih <= 0) {
      return { width: 0, height: 0, left: 0, top: 0, position: 'absolute' as const };
    }
    const short = Math.min(iw, ih);
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomSv.value));
    const side = Math.max(64, Math.min(short, short / z));
    const maxOx = Math.max(0, iw - side);
    const maxOy = Math.max(0, ih - side);
    const originX = maxOx * focusXSv.value;
    const originY = maxOy * focusYSv.value;
    const scale = PREVIEW_BOX / side;
    return {
      position: 'absolute' as const,
      width: iw * scale,
      height: ih * scale,
      left: -originX * scale,
      top: -originY * scale,
    };
  });

  const maxBodyW = Math.min(winW - 24, 520);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top + 8 }]}>
        <View style={[styles.topBar, { borderBottomColor: palette.border, maxWidth: maxBodyW, alignSelf: 'center' }]}>
          <Text style={[styles.title, { color: palette.text }]}>Sticker workshop</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.65 }]}
          >
            <X size={26} color={palette.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={[styles.segmentRow, { maxWidth: maxBodyW, alignSelf: 'center' }]}>
          <Pressable
            onPress={() => setSection('manage')}
            style={({ pressed }) => [
              styles.segment,
              { borderColor: palette.border, backgroundColor: section === 'manage' ? palette.panel : 'transparent' },
              pressed && { opacity: 0.8 },
            ]}
          >
            <LayoutGrid size={18} color={section === 'manage' ? palette.text : palette.muted} strokeWidth={2.2} />
            <Text style={[styles.segmentLabel, { color: section === 'manage' ? palette.text : palette.muted }]}>
              Manage packs
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSection('build')}
            style={({ pressed }) => [
              styles.segment,
              { borderColor: palette.border, backgroundColor: section === 'build' ? palette.panel : 'transparent' },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Pencil size={18} color={section === 'build' ? palette.text : palette.muted} strokeWidth={2.2} />
            <Text style={[styles.segmentLabel, { color: section === 'build' ? palette.text : palette.muted }]}>
              Build stickers
            </Text>
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollPad, { paddingBottom: insets.bottom + 24, maxWidth: maxBodyW, alignSelf: 'center', width: '100%' }]}
        >
          {loading ? <ActivityIndicator color={palette.muted} style={{ marginTop: 24 }} /> : null}

          {section === 'manage' ? (
            <View style={{ marginTop: 8 }}>
              <Text style={[styles.hint, { color: palette.muted }]}>
                Draft stickers stay in the workshop until you add them to the chat picker or share (see each sticker
                below).
              </Text>
              <View style={[styles.newPackRow, { borderColor: palette.border }]}>
                <TextInput
                  value={newPackName}
                  onChangeText={setNewPackName}
                  placeholder="New pack name"
                  placeholderTextColor={palette.muted}
                  style={[styles.newPackInput, { color: palette.text, borderColor: palette.border }]}
                />
                <Pressable
                  onPress={() => void onCreatePack()}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: '#3390EC' },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Create pack</Text>
                </Pressable>
              </View>

              {packs.length === 0 && !loading ? (
                <Text style={[styles.empty, { color: palette.muted }]}>No custom packs yet.</Text>
              ) : null}

              {packs.map((pack) => (
                <View key={pack.id} style={[styles.packCard, { borderColor: palette.border, backgroundColor: palette.panel }]}>
                  <View style={styles.packCardHead}>
                    <Text style={[styles.packName, { color: palette.text }]} numberOfLines={1}>
                      {pack.name}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete pack ${pack.name}`}
                      onPress={() => onDeletePack(pack.id, pack.name)}
                      hitSlop={10}
                      style={({ pressed }) => [pressed && { opacity: 0.65 }]}
                    >
                      <Trash2 size={20} color={palette.danger} strokeWidth={2.1} />
                    </Pressable>
                  </View>
                  <Text style={[styles.packMeta, { color: palette.muted }]}>
                    {pack.stickers.length} sticker{pack.stickers.length === 1 ? '' : 's'}
                  </Text>
                  <View style={styles.stickerList}>
                    {pack.stickers.map((s) => (
                      <View
                        key={s.id}
                        style={[styles.stickerRow, { borderColor: palette.border, backgroundColor: palette.bg }]}
                      >
                        <Image
                          source={{ uri: resolveStickerUri(s) }}
                          style={[styles.stickerRowThumb, { borderColor: palette.border }]}
                          resizeMode="cover"
                        />
                        <View style={styles.stickerRowBody}>
                          <Text style={[styles.stickerRowName, { color: palette.text }]} numberOfLines={2}>
                            {s.displayName}
                          </Text>
                          <Text style={[styles.stickerRowStatus, { color: palette.muted }]}>
                            {s.sharing === 'vault'
                              ? 'Draft · only you here'
                              : s.sharing === 'shared_pending'
                                ? 'Sharing queued (coming soon)'
                                : 'In chat sticker picker'}
                          </Text>
                          <View style={styles.stickerRowActions}>
                            {s.sharing === 'vault' ? (
                              <Pressable
                                onPress={() => void onPublishToChat(pack.id, s.id)}
                                style={({ pressed }) => [
                                  styles.linkishBtn,
                                  { borderColor: palette.border },
                                  pressed && { opacity: 0.78 },
                                ]}
                              >
                                <Text style={[styles.linkishBtnTxt, { color: '#3390EC' }]}>Add to chat picker</Text>
                              </Pressable>
                            ) : null}
                            {s.sharing === 'in_strip' ? (
                              <Pressable
                                onPress={() => void onShareSticker(pack.id, s.id)}
                                style={({ pressed }) => [
                                  styles.linkishBtn,
                                  { borderColor: palette.border },
                                  pressed && { opacity: 0.78 },
                                ]}
                              >
                                <Text style={[styles.linkishBtnTxt, { color: palette.text }]}>Share with others…</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                        <Pressable
                          style={({ pressed }) => [styles.stickerRowTrash, pressed && { opacity: 0.65 }]}
                          onPress={() => onDeleteSticker(pack.id, s.id)}
                          accessibilityLabel="Delete sticker"
                        >
                          <Trash2 size={20} color={palette.danger} strokeWidth={2.1} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={{ marginTop: 8 }}>
              <Text style={[styles.hint, { color: palette.muted }]}>
                Choose a pack, name your sticker, then pick an image and frame it. Drafts stay private until you add them
                to the chat picker from Manage.
              </Text>

              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Target pack</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.packPickRow}>
                {packs.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => setBuildPackId(p.id)}
                    style={({ pressed }) => [
                      styles.packPickChip,
                      {
                        borderColor: buildPackId === p.id ? palette.text : palette.border,
                        backgroundColor: buildPackId === p.id ? palette.bg : palette.panel,
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text style={[styles.packPickChipTxt, { color: palette.text }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              {packs.length === 0 ? (
                <Text style={[styles.empty, { color: palette.muted }]}>Create a pack in Manage first.</Text>
              ) : null}

              {packs.length > 0 ? (
                <>
                  <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 14 }]}>Sticker name</Text>
                  <TextInput
                    value={stickerName}
                    onChangeText={setStickerName}
                    placeholder="e.g. Happy bot"
                    placeholderTextColor={palette.muted}
                    maxLength={48}
                    style={[styles.nameInput, { color: palette.text, borderColor: palette.border }]}
                  />
                  <View style={[styles.toggleRow, { borderColor: palette.border }]}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={[styles.toggleTitle, { color: palette.text }]}>Show in chat sticker picker</Text>
                      <Text style={[styles.toggleSub, { color: palette.muted }]}>
                        Off saves a draft (only you in the workshop) until you tap Add to chat picker in Manage.
                      </Text>
                    </View>
                    <Switch
                      value={showInChatPicker}
                      onValueChange={setShowInChatPicker}
                      trackColor={{ false: palette.border, true: '#93c5fd' }}
                      thumbColor={showInChatPicker ? '#3390EC' : '#f1f5f9'}
                    />
                  </View>
                </>
              ) : null}

              <Pressable
                onPress={() => void onPickImage()}
                style={({ pressed }) => [
                  styles.outlineBtn,
                  { borderColor: palette.border, marginTop: 14 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <ImagePlus size={20} color={palette.text} strokeWidth={2.1} />
                <Text style={[styles.outlineBtnTxt, { color: palette.text }]}>Choose image</Text>
              </Pressable>

              {pickUri && pickIw > 0 && pickIh > 0 ? (
                <>
                  <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 18 }]}>Canvas</Text>
                  <Text style={[styles.canvasHint, { color: palette.muted }]}>
                    Pinch to zoom · drag to move · or nudge with buttons below
                  </Text>
                  <View style={[styles.canvasOuter, { borderColor: palette.border, backgroundColor: palette.panel }]}>
                    <GestureHandlerRootView style={styles.canvasGestureRoot}>
                      <GestureDetector gesture={canvasGesture}>
                        <View
                          style={styles.canvasClip}
                          accessibilityLabel="Sticker crop canvas. Pinch to zoom and drag to reposition."
                        >
                          <Animated.Image source={{ uri: pickUri }} style={cropImageStyle} resizeMode="stretch" />
                        </View>
                      </GestureDetector>
                    </GestureHandlerRootView>
                  </View>

                  <Text style={[styles.adjustLabel, { color: palette.text }]}>Zoom</Text>
                  <View style={styles.stepRow}>
                    <Pressable onPress={() => bumpZoom(-0.1)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>−</Text>
                    </Pressable>
                    <Text style={[styles.stepVal, { color: palette.muted }]}>{zoomLabel.toFixed(1)}×</Text>
                    <Pressable onPress={() => bumpZoom(0.1)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>+</Text>
                    </Pressable>
                  </View>

                  <Text style={[styles.adjustLabel, { color: palette.text }]}>Position</Text>
                  <View style={styles.stepRow}>
                    <Text style={[styles.miniLab, { color: palette.muted }]}>↔</Text>
                    <Pressable onPress={() => bumpFocus('x', -0.05)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>←</Text>
                    </Pressable>
                    <Pressable onPress={() => bumpFocus('x', 0.05)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>→</Text>
                    </Pressable>
                    <Text style={[styles.miniLab, { color: palette.muted, marginLeft: 12 }]}>↕</Text>
                    <Pressable onPress={() => bumpFocus('y', -0.05)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>↑</Text>
                    </Pressable>
                    <Pressable onPress={() => bumpFocus('y', 0.05)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnTxt}>↓</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    disabled={saving}
                    onPress={() => void onSaveSticker()}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      { marginTop: 18, backgroundColor: '#3390EC', opacity: saving ? 0.45 : 1 },
                      pressed && !saving && { opacity: 0.85 },
                    ]}
                  >
                    {saving ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Save sticker to pack</Text>
                    )}
                  </Pressable>
                </>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    width: '100%',
  },
  title: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 6 },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    width: '100%',
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  segmentLabel: { fontSize: 14, fontWeight: '600' },
  scrollPad: { paddingHorizontal: 16, paddingTop: 16 },
  hint: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  newPackRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 16 },
  newPackInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 16,
  },
  primaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 110,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  outlineBtnTxt: { fontSize: 16, fontWeight: '600' },
  empty: { marginTop: 20, fontSize: 15, textAlign: 'center' },
  packCard: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 12 },
  packCardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  packName: { fontSize: 17, fontWeight: '700', flex: 1 },
  packMeta: { fontSize: 13, marginTop: 4, marginBottom: 10 },
  stickerList: { gap: 10, marginTop: 4 },
  stickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  stickerRowThumb: { width: 56, height: 56, borderRadius: 10, borderWidth: 1 },
  stickerRowBody: { flex: 1, minWidth: 0 },
  stickerRowName: { fontSize: 16, fontWeight: '600' },
  stickerRowStatus: { fontSize: 12, marginTop: 4 },
  stickerRowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  linkishBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  linkishBtnTxt: { fontSize: 13, fontWeight: '600' },
  stickerRowTrash: { padding: 6 },
  nameInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontSize: 16,
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 4,
  },
  toggleTitle: { fontSize: 15, fontWeight: '600' },
  toggleSub: { fontSize: 12, lineHeight: 16, marginTop: 4 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 },
  packPickRow: { gap: 8, paddingVertical: 4 },
  packPickChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1 },
  packPickChipTxt: { fontSize: 14, fontWeight: '600', maxWidth: 160 },
  canvasOuter: {
    alignSelf: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  canvasGestureRoot: { alignSelf: 'center' },
  canvasClip: {
    width: PREVIEW_BOX,
    height: PREVIEW_BOX,
    overflow: 'hidden',
    borderRadius: 8,
  },
  canvasHint: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  adjustLabel: { marginTop: 14, marginBottom: 8, fontSize: 15, fontWeight: '600' },
  stepRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  stepBtn: {
    minWidth: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(51,144,236,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnTxt: { fontSize: 22, fontWeight: '700', color: '#3390EC' },
  stepVal: { minWidth: 56, textAlign: 'center', fontSize: 15, fontWeight: '600' },
  miniLab: { fontSize: 14, fontWeight: '700' },
});
