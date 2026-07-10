import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  ChevronLeft,
  Film,
  ImagePlus,
  Plus,
  Search,
  Send,
  Smile,
  Sparkles,
  Sticker,
  X,
} from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EDDIE_MASCOT_IMAGE } from '../lib/eddieBrand';
import { BUNDLED_STICKER_PACKS, BUNDLED_STICKER_PACK_BY_ID } from '../lib/bundledStickerPacks';
import { CHAT_EMOJI_CATALOG, filterChatEmojis } from '../lib/chatEmojiCatalog';
import { CHAT_EMOJI_PACKS } from '../lib/chatEmojiPacks';
import {
  buildCategorizedEmojiList,
  buildSearchEmojiRows,
  emojisFromListItem,
  packHeaderIndexMap,
  type EmojiListRowItem,
} from '../lib/chatEmojiListLayout';
import { prefetchNotoEmojiGifs } from '../lib/notoEmoji';
import { prefetchEmojisLottie } from '../lib/emojiCacheManager';
import { AnimatedNotoEmoji } from './chat/AnimatedNotoEmoji';
import { CustomKeyboardCommandsPanel } from './chat/CustomKeyboardCommandsPanel';
import { PickerEmojiCell } from './chat/PickerEmojiCell';
import {
  isCommandsKeyboardMode,
  type CustomKeyboardCustomization,
} from '@/src/chat-kit/keyboard/customKeyboardConfig';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewToken,
} from 'react-native';
import type { CustomStickerPack } from '../lib/customStickerPacksStorage';
import { resolveStickerUri } from '../lib/customStickerPacksStorage';
import { FACE_STICKER_DEFS, type FaceStickerId } from '../lib/faceStickers';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

export type FavouriteStickerTile = {
  messageId: string;
  uri: string;
  width: number;
  height: number;
  mimeType: string;
  sticker: boolean;
};

export type AccessoryTabId = 'emoji' | 'eddie' | 'stickers';

export type SubKeyboardView = 'home' | 'media' | 'emoji' | 'gifs' | 'stickers' | 'eddie';

export type ChatComposerAccessoryPanelProps = {
  darkMode?: boolean;
  /** When false, Rivenn coach cannot reach the server. */
  connected?: boolean;
  activeTab: AccessoryTabId;
  onTabChange: (tab: AccessoryTabId) => void;
  onPickChar: (ch: string) => void;
  onClose: () => void;
  /** Tap a face pack GIF — send as animated sticker (R2). */
  onSendFaceSticker?: (id: FaceStickerId) => void;
  /** Rivenn uses the last ~100 messages on the server (not posted to chat). */
  onEddieCoachAsk?: (
    query: string,
    opts?: { mode?: 'private' | 'global'; priorTurns?: { role: 'user' | 'assistant'; text: string }[] }
  ) => Promise<string>;
  /** User-created packs (local). */
  customStickerPacks?: CustomStickerPack[];
  /** Open full-screen sticker workshop (create packs, build from images). */
  onOpenStickerWorkshop?: () => void;
  /** Send a sticker from a custom pack (already saved locally). */
  onSendCustomSticker?: (packId: string, stickerId: string, localUri: string, width: number, height: number) => void;
  /** Image stickers starred from chat (same order as `starredIds`). */
  favouriteStickerTiles?: FavouriteStickerTile[];
  /** Resend a starred sticker using its public media URL. */
  onSendFavouriteSticker?: (tile: FavouriteStickerTile) => void;
  /** Tap a bundled Noto sticker — send emoji as a message immediately. */
  onSendEmojiSticker?: (emoji: string) => void;
  /** Open full-screen Rivenn coach (embedded tab). */
  onExpandRivenn?: () => void;
  /** Preload a picked asset in the sticker workshop (photo or short video). */
  onBootstrapStickerWorkshop?: (uri: string, kind: 'image' | 'video') => void;
  /** Sub-keyboard embed: fixed height, no bottom tab bar, back navigates to home. */
  embedded?: boolean;
  /** Body height when embedded inside ChatSubKeyboardPanel (excludes bottom category nav). */
  embeddedBodyHeight?: number;
  onBack?: () => void;
  /** Circle Studio: first keyboard tab shows slash commands instead of emoji. */
  accessoryEmojiMode?: 'emoji' | 'studio_commands';
  /** Preferred: per-screen keyboard customization (mini circles, Studio, etc.). */
  keyboardCustomization?: import('@/src/chat-kit/keyboard/customKeyboardConfig').CustomKeyboardCustomization | null;
  onPickStudioCommand?: (command: string) => void;
};

const EMOJI_MIN_CELL_PX = 38;
const EMOJI_GLYPH_PX = 28;
const EMOJI_SECTION_HEADER_H = 26;
/** Rows, not cells — keep low so the keyboard paints immediately. */
const EMOJI_INITIAL_RENDER = 12;
const EMOJI_RENDER_BATCH = 10;
/** All visible emojis animate — GIFs served from device disk cache. */
const EMOJI_LIVE_CAP = 200;

type EmojiGridCellProps = {
  emoji: string;
  cellW: number;
  live: boolean;
  onPick: (ch: string) => void;
};

const EmojiGridCell = memo(function EmojiGridCell({ emoji, cellW, live, onPick }: EmojiGridCellProps) {
  return (
    <PickerEmojiCell
      emoji={emoji}
      size={EMOJI_GLYPH_PX}
      cellW={cellW}
      live={live}
      onPick={onPick}
    />
  );
});
/** Fixed height so ScrollView cannot expand unbounded (esp. web). */
const PANEL_H_COLLAPSED = 340;
const BOTTOM_NAV_H = 54;
/** Rivenn tab: input + send (replaces bottom tab bar). */
const EDDIE_FOOTER_H = 52;
const SEARCH_ROW_H = 40;
const HEADER_H = 78;
/** Embedded sticker tab: create row only (no bundled packs). */
const EMBEDDED_STICKER_CREATE_H = 48;
/** Embedded: pack strip + search toggle only — no title row. */
const EMBEDDED_PACK_STRIP_H = 36;
/** Rivenn tab: back + title only (no pack strip). */
const EDDIE_HEADER_H = 52;

function customPackKey(packId: string): string {
  return `c:${packId}`;
}

export function ChatComposerAccessoryPanel({
  darkMode = false,
  connected = true,
  activeTab,
  onTabChange,
  onPickChar,
  onClose,
  onSendFaceSticker,
  onEddieCoachAsk,
  customStickerPacks = [],
  onOpenStickerWorkshop,
  onSendCustomSticker,
  favouriteStickerTiles = [],
  onSendFavouriteSticker,
  onSendEmojiSticker,
  onExpandRivenn,
  onBootstrapStickerWorkshop,
  embedded = false,
  embeddedBodyHeight,
  onBack,
  accessoryEmojiMode = 'emoji',
  keyboardCustomization = null,
  onPickStudioCommand,
}: ChatComposerAccessoryPanelProps) {
  const commandsKeyboardMode =
    isCommandsKeyboardMode(keyboardCustomization) || accessoryEmojiMode === 'studio_commands';
  const keyboardCommands = keyboardCustomization?.commands ?? [];
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const searchInputRef = useRef<TextInput>(null);
  const emojiListRef = useRef<FlatList<EmojiListRowItem>>(null);
  const eddieInputRef = useRef<TextInput>(null);
  const eddieCoachInflightRef = useRef(false);
  const [query, setQuery] = useState('');
  const [eddieQuestion, setEddieQuestion] = useState('');
  const [eddieAnswer, setEddieAnswer] = useState('');
  const [eddieBusy, setEddieBusy] = useState(false);
  const [eddieErr, setEddieErr] = useState<string | null>(null);
  const [stickerPack, setStickerPack] = useState<string>('face');
  const [emojiPackId, setEmojiPackId] = useState<string>(CHAT_EMOJI_PACKS[0]?.id ?? 'smileys');
  const [panelExpanded, setPanelExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const liveEmojiRef = useRef(new Set<string>());
  const [liveEmojiTick, setLiveEmojiTick] = useState(0);
  useEffect(() => {
    if (activeTab === 'eddie') {
      setPanelExpanded(true);
    }
  }, [activeTab]);

  useEffect(() => {
    setSearchOpen(false);
    setQuery('');
  }, [activeTab]);

  const expandedPanelH = useMemo(() => {
    const h = Math.floor(windowHeight * 0.84);
    return Math.max(PANEL_H_COLLAPSED, Math.min(h, windowHeight - 74));
  }, [windowHeight]);
  const panelH = embedded
    ? (embeddedBodyHeight ?? PANEL_H_COLLAPSED)
    : panelExpanded
      ? expandedPanelH
      : PANEL_H_COLLAPSED;

  const palette = useMemo(
    () => {
      const surface = darkMode ? '#2c2c2e' : '#ffffff';
      return {
        bg: embedded ? surface : darkMode ? '#1c1c1e' : '#f1f5f9',
        surface,
      border: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(148, 163, 184, 0.35)',
      text: darkMode ? '#f1f5f9' : '#0f172a',
      muted: darkMode ? '#94a3b8' : '#64748b',
      tabInactive: darkMode ? '#64748b' : '#64748b',
      searchBg: darkMode ? '#2c2c2e' : '#e2e8f0',
      pillBg: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)',
      pillTrack: darkMode ? '#3a3a3c' : '#f1f5f9',
      };
    },
    [darkMode, embedded]
  );

  const emojiCellMetrics = useMemo(() => {
    const gap = 2;
    const hPad = embedded ? 6 : 8;
    const usable = Math.max(280, windowWidth) - hPad * 2;
    const cols = Math.max(7, Math.floor((usable + gap) / (EMOJI_MIN_CELL_PX + gap)));
    const cellW = Math.floor((usable - gap * (cols - 1)) / cols);
    return { gap, cellW, hPad, cols, rowWidth: usable };
  }, [windowWidth, embedded]);

  const searchEmojiGlyphs = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as string[];
    return filterChatEmojis(CHAT_EMOJI_CATALOG, q);
  }, [query]);

  const emojiListData = useMemo((): EmojiListRowItem[] => {
    const { cols } = emojiCellMetrics;
    if (query.trim()) return buildSearchEmojiRows(searchEmojiGlyphs, cols);
    return buildCategorizedEmojiList(cols);
  }, [emojiCellMetrics, query, searchEmojiGlyphs]);

  const emojiPackHeaderIndex = useMemo(
    () => packHeaderIndexMap(emojiListData),
    [emojiListData]
  );

  const setLiveEmojis = useCallback((emojis: readonly string[]) => {
    const next = new Set(emojis.slice(0, EMOJI_LIVE_CAP));
    const prev = liveEmojiRef.current;
    let changed = prev.size !== next.size;
    if (!changed) {
      for (const ch of next) {
        if (!prev.has(ch)) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    liveEmojiRef.current = next;
    setLiveEmojiTick((n) => n + 1);
  }, []);
  const setLiveEmojisRef = useRef(setLiveEmojis);
  setLiveEmojisRef.current = setLiveEmojis;

  useEffect(() => {
    if (activeTab !== 'emoji') {
      liveEmojiRef.current.clear();
      setLiveEmojiTick((n) => n + 1);
      return;
    }
    const seed: string[] = [];
    for (const item of emojiListData.slice(0, 4)) {
      seed.push(...emojisFromListItem(item));
      if (seed.length >= EMOJI_LIVE_CAP) break;
    }
    if (seed.length > 0) {
      setLiveEmojis(seed);
      prefetchNotoEmojiGifs(seed, seed.length);
      void prefetchEmojisLottie(seed, seed.length);
    }
  }, [activeTab, emojiListData, setLiveEmojis]);

  const emojiViewabilityConfig = useRef({
    itemVisiblePercentThreshold: 10,
    minimumViewTime: 0,
  }).current;
  const onEmojiViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken<EmojiListRowItem>[] }) => {
      if (!query.trim()) {
        for (const token of viewableItems) {
          const item = token.item;
          if (item?.kind === 'header' && item.packId !== 'search') {
            setEmojiPackId(item.packId);
            break;
          }
        }
      }
      const visible = viewableItems.flatMap((v) => [...emojisFromListItem(v.item)]);
      if (visible.length > 0) {
        setLiveEmojisRef.current(visible);
        prefetchNotoEmojiGifs(visible, EMOJI_LIVE_CAP);
        void prefetchEmojisLottie(visible, EMOJI_LIVE_CAP);
      }
    }
  ).current;

  const scrollToEmojiPack = useCallback(
    (packId: string) => {
      setEmojiPackId(packId);
      const index = emojiPackHeaderIndex.get(packId);
      if (index == null) return;
      emojiListRef.current?.scrollToIndex({ index, animated: true, viewOffset: 4 });
    },
    [emojiPackHeaderIndex]
  );

  const activeBundledPack = useMemo(
    () => BUNDLED_STICKER_PACK_BY_ID[stickerPack] ?? null,
    [stickerPack]
  );

  const filteredBundledStickers = useMemo(() => {
    if (!activeBundledPack) return [];
    const q = query.trim().toLowerCase();
    if (!q) return activeBundledPack.stickers;
    return activeBundledPack.stickers.filter((s) => s.emoji.includes(q) || s.id.includes(q));
  }, [activeBundledPack, query]);

  const filteredFaceStickers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FACE_STICKER_DEFS;
    return FACE_STICKER_DEFS.filter(
      (d) => d.id.toLowerCase().includes(q) || d.emoji.includes(q)
    );
  }, [query]);

  const filteredFavouriteTiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return favouriteStickerTiles;
    return favouriteStickerTiles.filter((t) => t.messageId.toLowerCase().includes(q));
  }, [favouriteStickerTiles, query]);

  const userStickerTiles = useMemo(() => {
    const rows: { packId: string; sticker: import('../lib/customStickerPacksStorage').CustomStickerItem }[] =
      [];
    for (const pack of customStickerPacks) {
      for (const s of pack.stickers) {
        if (s.sharing !== 'vault') rows.push({ packId: pack.id, sticker: s });
      }
    }
    return rows;
  }, [customStickerPacks]);

  const faceStickerCellMetrics = useMemo(() => {
    const gap = 6;
    const cols = 5;
    const sidePad = 20;
    const usable = Math.max(260, windowWidth - sidePad);
    const raw = Math.floor((usable - gap * (cols - 1)) / cols);
    const cellW = Math.min(52, Math.max(44, raw));
    return { gap, cellW };
  }, [windowWidth]);

  const headerChrome = embedded
    ? activeTab === 'eddie'
      ? EDDIE_HEADER_H
      : activeTab === 'emoji'
        ? commandsKeyboardMode
          ? 0
          : EMBEDDED_PACK_STRIP_H + SEARCH_ROW_H
        : activeTab === 'stickers'
          ? EMBEDDED_STICKER_CREATE_H
          : EMBEDDED_PACK_STRIP_H
    : activeTab === 'eddie'
      ? EDDIE_HEADER_H
      : activeTab === 'emoji'
        ? HEADER_H + SEARCH_ROW_H
        : HEADER_H;
  const showSearchRow = embedded
    ? activeTab === 'emoji' && !commandsKeyboardMode
    : activeTab === 'emoji' || activeTab === 'stickers';
  const searchInHeader = activeTab === 'emoji' && !commandsKeyboardMode;
  const searchChrome = showSearchRow && !searchInHeader ? SEARCH_ROW_H : embedded ? 0 : activeTab === 'stickers' ? SEARCH_ROW_H : 8;
  const footerChrome =
    activeTab === 'eddie' ? EDDIE_FOOTER_H : embedded ? 0 : BOTTOM_NAV_H;
  const scrollAreaH = panelH - headerChrome - searchChrome - footerChrome - 10;

  const renderEmojiListItem = useCallback(
    ({ item }: { item: EmojiListRowItem }) => {
      const { gap, cellW, hPad, cols } = emojiCellMetrics;
      if (item.kind === 'header') {
    return (
          <Text
            style={[
              styles.emojiSectionHeader,
              { color: palette.muted, paddingHorizontal: hPad },
            ]}
          >
            {item.label}
          </Text>
        );
      }
      return (
        <View
          style={[
            styles.emojiGridRowFull,
            {
              gap,
              marginBottom: gap,
              paddingHorizontal: hPad,
              width: '100%',
            },
          ]}
        >
          {item.emojis.map((ch, i) => (
            <EmojiGridCell
              key={`${item.id}-${i}-${ch}`}
              emoji={ch}
              cellW={cellW}
              live={liveEmojiRef.current.has(ch)}
              onPick={onPickChar}
            />
          ))}
        </View>
      );
    },
    [emojiCellMetrics, liveEmojiTick, onPickChar, palette.muted]
  );

  const emojiRowHeight = emojiCellMetrics.cellW + emojiCellMetrics.gap;
  const getEmojiItemLayout = useCallback(
    (_data: ArrayLike<EmojiListRowItem> | null | undefined, index: number) => {
      let offset = 0;
      for (let i = 0; i < index; i++) {
        const row = emojiListData[i];
        offset += row?.kind === 'header' ? EMOJI_SECTION_HEADER_H : emojiRowHeight;
      }
      const current = emojiListData[index];
      const length = current?.kind === 'header' ? EMOJI_SECTION_HEADER_H : emojiRowHeight;
      return { length, offset, index };
    },
    [emojiListData, emojiRowHeight]
  );

  const emojiListEmpty = useMemo(
    () => (
      <Text style={[styles.hint, { color: palette.muted, marginTop: 8 }]}>
        No emojis match your search. Try another word (dog, pizza, heart…).
      </Text>
    ),
    [palette.muted]
  );

  const renderBundledStickerGrid = () => {
    const { gap, cellW } = faceStickerCellMetrics;
    if (!activeBundledPack) return null;
    return (
      <>
        <Text style={[styles.sectionLabel, { color: palette.muted }]}>{activeBundledPack.label}</Text>
        <Text style={[styles.hint, { color: palette.muted }]}>
          Tap to send as an emoji message.
        </Text>
        {filteredBundledStickers.length === 0 ? (
          <Text style={[styles.hint, { color: palette.muted }]}>No stickers match your search.</Text>
        ) : (
          <View style={[styles.stickerFaceGrid, { gap }]}>
            {filteredBundledStickers.map((st) => (
          <Pressable
                key={st.id}
                onPress={() => onSendEmojiSticker?.(st.emoji)}
            style={({ pressed }) => [
                  styles.stickerFaceCell,
                  {
                    width: cellW,
                    height: cellW,
                    borderColor: palette.border,
                    backgroundColor: palette.surface,
                  },
                  pressed && { opacity: 0.82 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Send ${st.emoji} sticker`}
              >
                <AnimatedNotoEmoji emoji={st.emoji} size={30} compact animated />
          </Pressable>
        ))}
      </View>
        )}
      </>
    );
  };

  const onClearSearch = useCallback(() => setQuery(''), []);

  const onAddStickerPack = useCallback(() => {
    if (onOpenStickerWorkshop) {
      onOpenStickerWorkshop();
      return;
    }
    Alert.alert(
      'Sticker packs',
      'Browse and install sticker packs from the Circle store will be available in a future update.',
      [{ text: 'OK' }]
    );
  }, [onOpenStickerWorkshop]);

  const onPickStickerPhoto = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo library access to build stickers from images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.92,
    });
    if (result.canceled || !result.assets[0]) {
      return;
    }
    const uri = result.assets[0].uri;
    if (onBootstrapStickerWorkshop) {
      onBootstrapStickerWorkshop(uri, 'image');
      return;
    }
    onOpenStickerWorkshop?.();
  }, [onBootstrapStickerWorkshop, onOpenStickerWorkshop]);

  const onPickStickerVideo = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Videos', 'Allow photo library access to build stickers from short clips.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: 3,
      quality: 1,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const dur = asset.duration ?? 0;
    if (dur > 3.05) {
      Alert.alert('Too long', 'Choose a clip up to 3 seconds.');
      return;
    }
    if (onBootstrapStickerWorkshop) {
      onBootstrapStickerWorkshop(asset.uri, 'video');
      return;
    }
    onOpenStickerWorkshop?.();
  }, [onBootstrapStickerWorkshop, onOpenStickerWorkshop]);

  const runEddieCoach = useCallback(async () => {
    const q = eddieQuestion.trim();
    if (!q || !onEddieCoachAsk) return;
    if (!connected) {
      setEddieErr('Connect to Circle to ask Rivenn.');
      return;
    }
    if (eddieCoachInflightRef.current) return;
    eddieCoachInflightRef.current = true;
    setEddieBusy(true);
    setEddieErr(null);
    try {
      const text = await onEddieCoachAsk(q);
      setEddieAnswer(text.trim());
    } catch (e) {
      setEddieErr(e instanceof Error ? e.message : String(e));
    } finally {
      eddieCoachInflightRef.current = false;
      setEddieBusy(false);
    }
  }, [connected, eddieQuestion, onEddieCoachAsk]);

  const bottomNavItems = useMemo(
    () =>
      [
        { key: 'emoji' as const, tab: 'emoji' as const, label: 'Emoji', Icon: Smile },
        { key: 'eddie' as const, tab: 'eddie' as const, label: 'Rivenn', Icon: null },
        { key: 'stickers' as const, tab: 'stickers' as const, label: 'Stickers', Icon: Sticker },
        { key: 'search' as const, tab: null, label: 'Search', Icon: Search },
        { key: 'done' as const, tab: null, label: 'Done', Icon: X },
      ] as const,
    []
  );

  const headerBackBtn = embedded && onBack ? (
    <Pressable
      onPress={onBack}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Back"
      style={({ pressed }) => [styles.embeddedBackBtn, pressed && { opacity: 0.65 }]}
    >
      <ChevronLeft size={24} color={palette.text} strokeWidth={2.2} />
    </Pressable>
  ) : null;

  const packChip = useCallback(
    (
      label: string,
      selected: boolean,
      onPress: () => void,
      isAdd?: boolean,
      chipKey?: string,
      iconEmoji?: string
    ) => (
      <Pressable
        key={chipKey ?? label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.packChip,
          embedded && styles.packChipEmbedded,
          embedded && activeTab === 'emoji' && styles.packChipCapsule,
          iconEmoji || embedded ? styles.packChipIconOnly : null,
          embedded && iconEmoji && styles.packChipIconOnlyEmbedded,
          embedded && iconEmoji && activeTab === 'emoji' && styles.packChipFlex,
          {
            borderColor: selected ? palette.text : 'transparent',
            backgroundColor: selected
              ? embedded && activeTab === 'emoji'
                ? palette.surface
                : palette.pillBg
              : embedded && activeTab === 'emoji'
                ? 'transparent'
                : palette.surface,
          },
          pressed && { opacity: 0.78 },
        ]}
        accessibilityLabel={label}
      >
        {isAdd ? <Plus size={embedded ? 12 : 14} color={palette.muted} strokeWidth={2.4} style={{ marginRight: 4 }} /> : null}
        {iconEmoji ? (
          <AnimatedNotoEmoji emoji={iconEmoji} size={embedded ? 16 : 18} compact animated />
        ) : (
        <Text
            style={[styles.packChipLabel, embedded && styles.packChipLabelEmbedded, { color: selected ? palette.text : palette.muted }]}
          numberOfLines={1}
        >
          {label}
        </Text>
        )}
      </Pressable>
    ),
    [embedded, palette, activeTab]
  );

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: palette.bg, borderColor: palette.border, height: panelH, maxHeight: panelH, overflow: 'hidden' },
        Platform.OS === 'web' ? ({ overflowX: 'hidden' } as object) : null,
      ]}
    >
      {!embedded ? (
      <Pressable
        onPress={() => setPanelExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={panelExpanded ? 'Collapse panel' : 'Expand panel'}
        style={styles.dragRail}
      >
        <View style={[styles.dragRailHandle, { backgroundColor: palette.border }]} />
      </Pressable>
      ) : null}
      {!(embedded && commandsKeyboardMode && activeTab === 'emoji') ? (
      <View
        style={[
          embedded ? styles.headerBlockEmbedded : styles.headerBlock,
          activeTab === 'eddie' && styles.headerBlockEddie,
          { borderBottomColor: embedded ? 'transparent' : palette.border },
        ]}
      >
        {activeTab === 'eddie' ? (
          <View style={styles.eddieHeaderRow}>
            {embedded && onBack ? (
              <View style={styles.embeddedTitleRow}>
                {headerBackBtn}
                <Text style={[styles.headerTitleEmbedded, { color: palette.text }]}>Rivenn</Text>
              </View>
            ) : embedded ? (
              <Text style={[styles.headerTitleEddieCenter, { color: palette.text }]}>Rivenn</Text>
            ) : (
              <>
                <Text style={[styles.headerTitleEddieCenter, { color: palette.text }]}>Rivenn</Text>
            <Pressable
              onPress={() => onTabChange('emoji')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back to emoji"
              style={({ pressed }) => [styles.eddieBackBtnAbs, pressed && { opacity: 0.65 }]}
            >
              <ChevronLeft size={26} color={palette.text} strokeWidth={2.2} />
            </Pressable>
              </>
            )}
          </View>
        ) : embedded ? (
          <>
            {activeTab === 'emoji' && showSearchRow ? (
              <View style={[styles.searchRow, styles.searchRowEmbeddedTop, { backgroundColor: palette.searchBg }]}>
                <Search size={16} color={palette.muted} strokeWidth={2} />
                <TextInput
                  ref={searchInputRef}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search emoji…"
                  placeholderTextColor={palette.muted}
                  style={[styles.searchInput, { color: palette.text }]}
                  editable
                />
                {query.length > 0 ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Text style={[styles.clearTxt, { color: palette.muted }]}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={styles.embeddedPackHeader}>
              {activeTab === 'emoji' && !commandsKeyboardMode ? (
                <View style={[styles.packStripCapsule, { backgroundColor: palette.pillTrack }]}>
                  <View style={[styles.packStripEmbedded, styles.packStripWrap, { flex: 1 }]}>
                    {CHAT_EMOJI_PACKS.map((pack) =>
                      packChip(
                        pack.label,
                        emojiPackId === pack.id,
                        () => scrollToEmojiPack(pack.id),
                        false,
                        `emoji-pack-${pack.id}`,
                        pack.icon
                      )
                    )}
                  </View>
                </View>
              ) : activeTab === 'stickers' ? (
                <View style={[styles.stickerCreateRow, { backgroundColor: palette.pillTrack }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create sticker from photo"
                    onPress={() => void onPickStickerPhoto()}
                    style={({ pressed }) => [
                      styles.stickerCreateCapsule,
                      { backgroundColor: palette.surface },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <ImagePlus size={16} color={palette.text} strokeWidth={2.2} />
                    <Text style={[styles.stickerCreateLabel, { color: palette.text }]}>Photo</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create sticker from short video"
                    onPress={() => void onPickStickerVideo()}
                    style={({ pressed }) => [
                      styles.stickerCreateCapsule,
                      { backgroundColor: palette.surface },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <Film size={16} color={palette.text} strokeWidth={2.2} />
                    <Text style={[styles.stickerCreateLabel, { color: palette.text }]}>1–3s video</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </>
        ) : (
          <>
            {activeTab === 'emoji' && showSearchRow ? (
              <View style={[styles.searchRow, { backgroundColor: palette.searchBg, marginHorizontal: 0, marginTop: 0 }]}>
                <Search size={18} color={palette.muted} strokeWidth={2} />
                <TextInput
                  ref={searchInputRef}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search emoji…"
                  placeholderTextColor={palette.muted}
                  style={[styles.searchInput, { color: palette.text }]}
                  editable
                />
                {query.length > 0 ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Text style={[styles.clearTxt, { color: palette.muted }]}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              {activeTab === 'emoji' ? 'Emoji' : 'Stickers'}
            </Text>
            {activeTab === 'emoji' ? (
              <View style={[styles.packStrip, styles.packStripWrap]}>
                {CHAT_EMOJI_PACKS.map((pack) =>
                  packChip(
                    pack.label,
                    emojiPackId === pack.id,
                    () => scrollToEmojiPack(pack.id),
                    false,
                    `emoji-pack-${pack.id}`,
                    pack.icon
                  )
                )}
              </View>
            ) : null}
            {activeTab === 'stickers' ? (
              <View style={[styles.packStrip, styles.packStripWrap]}>
                {packChip('Favourites', stickerPack === 'recent', () => setStickerPack('recent'), false, 'pack-recent')}
                {packChip('Face', stickerPack === 'face', () => setStickerPack('face'), false, 'pack-face')}
                {BUNDLED_STICKER_PACKS.map((p) =>
                  packChip(
                    p.label,
                    stickerPack === p.id,
                    () => setStickerPack(p.id),
                  false,
                    `bundled-pack-${p.id}`,
                    p.coverEmoji
                  )
                )}
                {customStickerPacks.map((p) =>
                  packChip(
                    p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name,
                    stickerPack === customPackKey(p.id),
                    () => setStickerPack(customPackKey(p.id)),
                    false,
                    `custom-pack-${p.id}`
                  )
                )}
                {packChip(
                  '+ Add pack',
                  false,
                  () => {
                    onAddStickerPack();
                  },
                  true
                )}
              </View>
            ) : null}
          </>
        )}
      </View>
      ) : null}

      {showSearchRow && !searchInHeader ? (
        <View style={[styles.searchRow, embedded && styles.searchRowEmbedded, { backgroundColor: palette.searchBg }]}>
          {!embedded ? <Search size={18} color={palette.muted} strokeWidth={2} /> : null}
          <TextInput
            ref={searchInputRef}
            value={query}
            onChangeText={setQuery}
            placeholder={activeTab === 'stickers' ? 'Search stickers…' : 'Search emoji…'}
            placeholderTextColor={palette.muted}
            style={[styles.searchInput, { color: palette.text }]}
            editable
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => {
                setQuery('');
                if (embedded) setSearchOpen(false);
              }}
              hitSlop={8}
            >
              <Text style={[styles.clearTxt, { color: palette.muted }]}>Clear</Text>
            </Pressable>
          ) : embedded ? (
            <Pressable onPress={() => setSearchOpen(false)} hitSlop={8}>
              <X size={16} color={palette.muted} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
      ) : commandsKeyboardMode && activeTab === 'emoji' ? null : (
        <View style={styles.searchRowSpacer} />
      )}

      {activeTab === 'emoji' && commandsKeyboardMode && keyboardCommands.length > 0 ? (
        <CustomKeyboardCommandsPanel
          darkMode={darkMode}
          bodyHeight={scrollAreaH}
          commands={keyboardCommands}
          onPickCommand={(command) => onPickStudioCommand?.(command)}
        />
      ) : activeTab === 'emoji' ? (
        <FlatList
          ref={emojiListRef}
          data={emojiListData}
          key={`emoji-list-${query.trim()}-${emojiCellMetrics.cols}`}
          renderItem={renderEmojiListItem}
          extraData={liveEmojiTick}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={emojiListEmpty}
          contentContainerStyle={[styles.scrollContent, styles.emojiListContent, { paddingHorizontal: 0 }]}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          style={[styles.scrollFlex, { height: scrollAreaH, maxHeight: scrollAreaH }]}
          horizontal={false}
          nestedScrollEnabled={false}
          initialNumToRender={EMOJI_INITIAL_RENDER}
          maxToRenderPerBatch={EMOJI_RENDER_BATCH}
          windowSize={11}
          updateCellsBatchingPeriod={32}
          removeClippedSubviews={Platform.OS === 'android'}
          getItemLayout={getEmojiItemLayout}
          onViewableItemsChanged={onEmojiViewableItemsChanged}
          viewabilityConfig={emojiViewabilityConfig}
          onScrollToIndexFailed={(info) => {
            emojiListRef.current?.scrollToOffset({
              offset: Math.max(0, info.averageItemLength * info.index),
              animated: true,
            });
          }}
          onScroll={(e) => {
            if (embedded || panelExpanded) return;
            if (e.nativeEvent.contentOffset.y > 18) {
              setPanelExpanded(true);
            }
          }}
          scrollEventThrottle={16}
        />
      ) : (
      <ScrollView
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        style={[styles.scrollFlex, { height: scrollAreaH, maxHeight: scrollAreaH }]}
        contentContainerStyle={styles.scrollContent}
        onScroll={(e) => {
          if (embedded || panelExpanded) return;
          if (e.nativeEvent.contentOffset.y > 18) {
            setPanelExpanded(true);
          }
        }}
        scrollEventThrottle={16}
      >
        {activeTab === 'stickers' ? (
          embedded ? (
            <>
              {userStickerTiles.length === 0 ? (
                <Text style={[styles.hint, { color: palette.muted, marginTop: 12, textAlign: 'center' }]}>
                  No stickers yet. Turn a photo or a 1–3 second clip into a sticker using the buttons above.
                </Text>
              ) : (
                <View
                  style={[
                    styles.stickerFaceGrid,
                    { gap: faceStickerCellMetrics.gap, marginTop: 8 },
                  ]}
                >
                  {userStickerTiles.map(({ packId, sticker: s }) => (
                    <Pressable
                      key={`${packId}-${s.id}`}
                      onPress={() => {
                        const uri = resolveStickerUri(s);
                        onSendCustomSticker?.(packId, s.id, uri, s.width, s.height);
                      }}
                      style={({ pressed }) => [
                        styles.stickerFaceCell,
                        {
                          width: faceStickerCellMetrics.cellW,
                          height: faceStickerCellMetrics.cellW,
                          borderColor: palette.border,
                          backgroundColor: palette.surface,
                        },
                        pressed && { opacity: 0.82 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Send sticker ${s.displayName}`}
                    >
                      <Image
                        pointerEvents="none"
                        source={{ uri: resolveStickerUri(s) }}
                        style={styles.stickerFaceImg}
                        contentFit="contain"
                      />
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          ) : (
          <>
            {stickerPack === 'face' ? (
              <>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>Face</Text>
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Tap to send as an animated sticker.
                </Text>
                <View
                  style={[
                    styles.stickerFaceGrid,
                    { gap: faceStickerCellMetrics.gap },
                  ]}
                >
                  {filteredFaceStickers.map((def) => (
                    <Pressable
                      key={def.id}
                      onPress={() => {
                        if (onSendFaceSticker) onSendFaceSticker(def.id);
                        else onSendEmojiSticker?.(def.emoji);
                      }}
                      style={({ pressed }) => [
                        styles.stickerFaceCell,
                        {
                          width: faceStickerCellMetrics.cellW,
                          height: faceStickerCellMetrics.cellW,
                          borderColor: palette.border,
                          backgroundColor: palette.surface,
                        },
                        pressed && { opacity: 0.82 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Send ${def.emoji} sticker`}
                    >
                      <Image
                        pointerEvents="none"
                        source={def.source}
                        style={styles.stickerFaceImg}
                        contentFit="contain"
                        autoplay
                      />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : activeBundledPack ? (
              renderBundledStickerGrid()
            ) : stickerPack === 'recent' ? (
              <>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>Favourite stickers</Text>
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Stickers you starred from chat (Add to favourites). Larger tiles — custom packs stay in the strip
                  above.
                </Text>
                {filteredFavouriteTiles.length === 0 ? (
                  <Text style={[styles.hint, { color: palette.muted, marginTop: 4 }]}>
                    No favourites yet. Long-press a sticker in chat, then choose Add to favourites.
                  </Text>
                ) : (
                  <View
                    style={[
                      styles.stickerFaceGrid,
                      { gap: faceStickerCellMetrics.gap },
                    ]}
                  >
                    {filteredFavouriteTiles.map((t) => {
                      const safe = sanitizePublicMediaUrl(t.uri) || t.uri;
                      return (
                        <Pressable
                          key={t.messageId}
                          onPress={() => {
                            if (onSendFavouriteSticker) onSendFavouriteSticker(t);
                          }}
                          disabled={!onSendFavouriteSticker}
                          style={({ pressed }) => [
                            styles.stickerFaceCell,
                            {
                              width: faceStickerCellMetrics.cellW,
                              height: faceStickerCellMetrics.cellW,
                              borderColor: palette.border,
                              backgroundColor: palette.surface,
                            },
                            pressed && onSendFavouriteSticker && { opacity: 0.82 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Send favourite sticker"
                        >
                          <Image
                            pointerEvents="none"
                            source={
                              /\.gif($|[?#])/i.test(safe)
                                ? { uri: safe, isAnimated: true }
                                : { uri: safe }
                            }
                            style={styles.stickerFaceImg}
                            contentFit="contain"
                            autoplay={/\.gif($|[?#])/i.test(safe)}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </>
            ) : (
              (() => {
                const key = stickerPack.startsWith('c:') ? stickerPack.slice(2) : '';
                const cp = customStickerPacks.find((p) => p.id === key);
                if (!cp) {
                  return (
                    <>
                      <Text style={[styles.sectionLabel, { color: palette.muted }]}>Custom pack</Text>
                      <Text style={[styles.hint, { color: palette.muted }]}>
                        This pack is no longer available. Choose another pack above.
                      </Text>
                    </>
                  );
                }
                return (
                  <>
                    <Text style={[styles.sectionLabel, { color: palette.muted }]}>{cp.name}</Text>
                    <Text style={[styles.hint, { color: palette.muted }]}>
                      Stickers you published to the picker — tap to send. Drafts stay in the workshop until you add
                      them there.
                    </Text>
                    {cp.stickers.filter((s) => s.sharing !== 'vault').length === 0 ? (
                      <Text style={[styles.hint, { color: palette.muted }]}>
                        No stickers in this pack are in the chat picker yet. Open + Add pack → Manage → Add to chat
                        picker on a draft.
                      </Text>
                    ) : (
                      <View
                        style={[
                          styles.stickerFaceGrid,
                          { gap: faceStickerCellMetrics.gap },
                        ]}
                      >
                        {cp.stickers
                          .filter((s) => s.sharing !== 'vault')
                          .map((s) => (
                          <Pressable
                            key={s.id}
                            onPress={() => {
                              const uri = resolveStickerUri(s);
                              onSendCustomSticker?.(cp.id, s.id, uri, s.width, s.height);
                            }}
                            style={({ pressed }) => [
                              styles.stickerFaceCell,
                              {
                                width: faceStickerCellMetrics.cellW,
                                height: faceStickerCellMetrics.cellW,
                                borderColor: palette.border,
                                backgroundColor: palette.surface,
                              },
                              pressed && { opacity: 0.82 },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`Send sticker ${s.displayName}`}
                          >
                            <Image
                              pointerEvents="none"
                              source={{ uri: resolveStickerUri(s) }}
                              style={styles.stickerFaceImg}
                              contentFit="contain"
                            />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </>
                );
              })()
            )}
          </>
          )
        ) : null}

        {activeTab === 'eddie' ? (
          <View style={styles.eddiePanel}>
            <View
              style={[
                styles.eddieHero,
                {
                  backgroundColor: darkMode ? 'rgba(14, 165, 233, 0.14)' : '#eef8ff',
                  borderColor: darkMode ? 'rgba(125, 211, 252, 0.22)' : 'rgba(34, 158, 217, 0.22)',
                },
              ]}
            >
              <View style={styles.eddieHeroIconWrap}>
                <Image source={EDDIE_MASCOT_IMAGE} style={styles.eddieHeroIcon} contentFit="contain" />
              </View>
              <View style={styles.eddieHeroCopy}>
                <View style={styles.eddieHeroTitleRow}>
                  <Text style={[styles.eddieHeroTitle, { color: palette.text }]}>Rivenn</Text>
                  <View style={[styles.eddieStatusPill, { backgroundColor: connected ? '#dcfce7' : '#fee2e2' }]}>
                    <Text style={[styles.eddieStatusText, { color: connected ? '#15803d' : '#b91c1c' }]}>
                      {connected ? 'Online' : 'Offline'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.eddieHeroSub, { color: palette.muted }]}>
                  Talk with Rivenn about this chat — summaries, tone, and reply ideas (not posted to the thread).
                </Text>
                {onExpandRivenn ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open full-screen Rivenn coach"
                    onPress={onExpandRivenn}
                    style={({ pressed }) => [
                      styles.eddieExpandBtn,
                      { borderColor: palette.border, backgroundColor: palette.surface },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <Text style={[styles.eddieExpandBtnText, { color: '#0284c7' }]}>Open full screen</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.eddieSectionHead}>
              <Sparkles size={14} color={darkMode ? '#7dd3fc' : '#0284c7'} strokeWidth={2.2} />
              <Text style={[styles.sectionLabel, styles.eddieSectionLabel, { color: palette.muted }]}>
                Smart prompts
              </Text>
            </View>
            <View style={styles.eddieChipRow}>
              {(
                [
                  { title: 'What should I say next?', detail: 'A natural reply for this conversation.' },
                  { title: 'Give me 2 short reply options', detail: 'Quick choices with different tones.' },
                  { title: 'Summarize our discussion', detail: 'Turn the thread into a clean recap.' },
                ] as const
              ).map((preset) => (
                <Pressable
                  key={preset.title}
                  onPress={() => {
                    setEddieQuestion(preset.title);
                    setEddieErr(null);
                  }}
                  style={({ pressed }) => [
                    styles.eddieChip,
                    {
                      borderColor: palette.border,
                      backgroundColor: darkMode ? 'rgba(255,255,255,0.04)' : '#ffffff',
                    },
                    pressed && { opacity: 0.78, transform: [{ scale: 0.99 }] },
                  ]}
                >
                  <Text style={[styles.eddieChipText, { color: palette.text }]} numberOfLines={1}>
                    {preset.title}
                  </Text>
                  <Text style={[styles.eddieChipSubText, { color: palette.muted }]} numberOfLines={2}>
                    {preset.detail}
                  </Text>
                </Pressable>
              ))}
            </View>
            {eddieErr ? (
              <View style={styles.eddieErrCard}>
              <Text style={[styles.eddieErr, { color: '#b91c1c' }]}>{eddieErr}</Text>
              </View>
            ) : null}
            {eddieAnswer.trim().length > 0 ? (
              <>
                <View style={[styles.eddieAnswerCard, { borderColor: palette.border, backgroundColor: palette.surface }]}>
                  <View style={styles.eddieAnswerHead}>
                    <Text style={[styles.eddieAnswerTitle, { color: palette.text }]}>Rivenn response</Text>
                    <Text style={[styles.eddieAnswerHint, { color: palette.muted }]}>Review before inserting</Text>
                  </View>
                <ScrollView
                  nestedScrollEnabled
                    style={styles.eddieAnswerScroll}
                  keyboardShouldPersistTaps="handled"
                >
                  <Text style={[styles.eddieAnswerText, { color: palette.text }]} selectable>
                    {eddieAnswer}
                  </Text>
                </ScrollView>
                </View>
                <View style={styles.eddieAnswerActions}>
                  <Pressable
                    onPress={() => {
                      const t = eddieAnswer.trim();
                      if (!t) return;
                      onPickChar(t.endsWith(' ') ? t : `${t} `);
                    }}
                    style={({ pressed }) => [
                      styles.eddieInsertBtn,
                      { borderColor: '#0284c7', backgroundColor: darkMode ? '#075985' : '#e0f2fe' },
                      pressed && { opacity: 0.78 },
                    ]}
                  >
                    <Text style={[styles.eddieInsertBtnText, { color: darkMode ? '#e0f2fe' : '#075985' }]}>
                      Insert into message
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear Rivenn reply"
                    onPress={() => setEddieAnswer('')}
                    style={({ pressed }) => [
                      styles.eddieClearBtn,
                      { borderColor: palette.border },
                      pressed && { opacity: 0.78 },
                    ]}
                  >
                    <Text style={[styles.eddieClearBtnText, { color: palette.muted }]}>Clear</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <View style={[styles.eddieEmptyCard, { borderColor: palette.border }]}>
                <Text style={[styles.eddieEmptyTitle, { color: palette.text }]}>Ask Rivenn anything about this chat</Text>
                <Text style={[styles.eddieEmptyText, { color: palette.muted }]}>
                  Use a prompt above or type your own question below. Rivenn will use recent messages for context.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      )}

      {activeTab === 'eddie' ? (
        <View style={[styles.eddieFooter, { borderTopColor: palette.border, backgroundColor: palette.surface }]}>
          <View style={styles.eddieFooterInputWrap}>
            <TextInput
              ref={eddieInputRef}
              value={eddieQuestion}
              onChangeText={(t) => {
                setEddieQuestion(t);
                setEddieErr(null);
              }}
              placeholder={
                onEddieCoachAsk
                  ? 'Message Rivenn… (Enter to send)'
                  : 'Rivenn coach is not available here.'
              }
              placeholderTextColor={palette.muted}
              editable={Boolean(onEddieCoachAsk) && connected && !eddieBusy}
              multiline={false}
              maxLength={1200}
              returnKeyType="send"
              blurOnSubmit={false}
              onSubmitEditing={() => void runEddieCoach()}
              onKeyPress={
                Platform.OS === 'web'
                  ? (e) => {
                      if (e.nativeEvent.key !== 'Enter') return;
                      const ne = e.nativeEvent as { shiftKey?: boolean };
                      if (ne.shiftKey) return;
                      void runEddieCoach();
                    }
                  : undefined
              }
              style={[
                styles.eddieFooterInput,
                {
                  color: palette.text,
                  borderColor: palette.border,
                  backgroundColor: palette.searchBg,
                },
              ]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send to Rivenn"
            onPress={() => void runEddieCoach()}
            disabled={!onEddieCoachAsk || !connected || eddieBusy || !eddieQuestion.trim()}
            style={({ pressed }) => [
              styles.eddieSendBtn,
              (!onEddieCoachAsk || !connected || !eddieQuestion.trim()) && styles.eddieSendBtnDisabled,
              pressed && onEddieCoachAsk && connected && eddieQuestion.trim() && styles.eddieSendBtnPressed,
            ]}
          >
            {eddieBusy ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Send color="#ffffff" size={20} strokeWidth={2.2} />
            )}
          </Pressable>
        </View>
      ) : !embedded ? (
        <View style={[styles.bottomNav, { borderTopColor: palette.border, backgroundColor: palette.surface }]}>
          {bottomNavItems.map((item) => {
            const active = item.tab != null && activeTab === item.tab;
            const Icon = item.Icon;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  if (item.key === 'search') {
                    onTabChange('emoji');
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                    return;
                  }
                  if (item.key === 'done') {
                    onClose();
                    return;
                  }
                  if (item.tab) onTabChange(item.tab);
                }}
                style={({ pressed }) => [
                  styles.bottomNavCell,
                  active && { backgroundColor: palette.pillBg },
                  pressed && { opacity: 0.75 },
                ]}
              >
                {item.key === 'eddie' ? (
                  <Image
                    source={EDDIE_MASCOT_IMAGE}
                    style={styles.eddieNavMascot}
                    contentFit="contain"
                    accessibilityLabel="Rivenn"
                  />
                ) : Icon ? (
                  <Icon size={17} color={active ? palette.text : palette.muted} strokeWidth={2.2} />
                ) : null}
                <Text
                  style={[styles.bottomNavLabel, { color: active ? palette.text : palette.tabInactive }]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /** Sits between the composer pill and the OS keyboard (Telegram-style). */
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  dragRail: {
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragRailHandle: {
    width: 42,
    height: 4,
    borderRadius: 999,
  },
  headerBlock: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: HEADER_H,
    justifyContent: 'center',
  },
  headerBlockEmbedded: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 4,
    minHeight: EMBEDDED_PACK_STRIP_H,
    justifyContent: 'center',
  },
  embeddedPackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
  },
  embeddedSearchToggle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerBlockEddie: {
    minHeight: EDDIE_HEADER_H,
    paddingTop: 6,
    paddingBottom: 6,
    justifyContent: 'center',
  },
  eddieHeaderRow: {
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  headerTitleEddieCenter: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
    paddingHorizontal: 44,
  },
  eddieBackBtnAbs: {
    position: 'absolute',
    left: -6,
    top: 0,
    bottom: 0,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 8,
  },
  embeddedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    marginBottom: 8,
    gap: 4,
  },
  embeddedBackBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleEmbedded: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  packStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  packStripWrap: {
    flexWrap: 'wrap',
    overflow: 'hidden',
  },
  packStripNoScroll: {
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  packStripEmbedded: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 0,
  },
  packStripCapsule: {
    flex: 1,
    borderRadius: 999,
    padding: 3,
    overflow: 'hidden',
  },
  stickerCreateRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    padding: 3,
  },
  stickerCreateCapsule: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  stickerCreateLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  packChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  packChipIconOnly: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    minWidth: 36,
    justifyContent: 'center',
  },
  packChipEmbedded: {
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 8,
  },
  packChipCapsule: {
    borderRadius: 999,
    borderWidth: 0,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  packChipIconOnlyEmbedded: {
    minWidth: 28,
    paddingHorizontal: 2,
    paddingVertical: 3,
  },
  packChipFlex: {
    flex: 1,
    minWidth: 0,
    maxWidth: 36,
  },
  packChipLabel: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 160,
  },
  packChipLabelEmbedded: {
    fontSize: 11,
  },
  searchRowSpacer: {
    height: 8,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
    marginTop: 6,
    marginBottom: 4,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: SEARCH_ROW_H - 8,
  },
  searchRowEmbedded: {
    marginHorizontal: 8,
    marginTop: 2,
    marginBottom: 2,
    paddingVertical: 6,
  },
  searchRowEmbeddedTop: {
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 2,
    paddingVertical: 6,
    minHeight: SEARCH_ROW_H - 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
    minHeight: 22,
  },
  clearTxt: {
    fontSize: 13,
    fontWeight: '600',
  },
  scrollFlex: {
    flexGrow: 0,
    flexShrink: 1,
    overflow: 'hidden',
    width: '100%',
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: BOTTOM_NAV_H,
    paddingBottom: 2,
  },
  bottomNavCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 3,
    borderRadius: 7,
    marginHorizontal: 1,
  },
  eddieNavMascot: {
    width: 17,
    height: 17,
  },
  bottomNavLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  emojiListContent: {
    ...(Platform.OS === 'web' ? ({ overflowX: 'hidden', maxWidth: '100%' } as object) : null),
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginLeft: 4,
  },
  hint: {
    fontSize: 11,
    fontWeight: '500',
    marginLeft: 4,
    marginBottom: 8,
    lineHeight: 15,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  emojiGridRowFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  emojiSectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 4,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  emojiCell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  emojiCellPressed: {
    backgroundColor: 'rgba(94, 92, 230, 0.1)',
  },
  emojiCellLabel: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  stickerFaceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  stickerFaceCell: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stickerFaceImg: {
    width: '90%',
    height: '90%',
  },
  eddiePanel: {
    gap: 10,
    paddingHorizontal: 2,
    paddingBottom: 8,
  },
  eddieHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 2,
  },
  eddieHeroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(14, 165, 233, 0.22)',
  },
  eddieHeroIcon: {
    width: 38,
    height: 38,
  },
  eddieHeroCopy: {
    flex: 1,
    minWidth: 0,
  },
  eddieHeroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  eddieHeroTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  eddieHeroSub: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  eddieExpandBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  eddieExpandBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  eddieStatusPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  eddieStatusText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  eddieSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    marginLeft: 2,
  },
  eddieSectionLabel: {
    marginBottom: 0,
    marginLeft: 0,
  },
  eddieChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 2,
  },
  eddieChip: {
    flexGrow: 1,
    flexBasis: 190,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 66,
    maxWidth: 320,
  },
  eddieChipText: {
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 4,
  },
  eddieChipSubText: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
  eddieFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    minHeight: EDDIE_FOOTER_H,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  eddieFooterInputWrap: {
    flex: 1,
    minWidth: 0,
  },
  eddieFooterInput: {
    width: '100%',
    minHeight: 40,
    maxHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
    fontWeight: '600',
  },
  eddieAnswerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  eddieClearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eddieClearBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  eddieSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },
  eddieSendBtnDisabled: {
    backgroundColor: '#94a3b8',
    opacity: 0.85,
  },
  eddieSendBtnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  eddieErr: {
    fontSize: 12,
    fontWeight: '800',
  },
  eddieErrCard: {
    borderRadius: 12,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  eddieAnswerCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    marginBottom: 10,
  },
  eddieAnswerHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  eddieAnswerTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  eddieAnswerHint: {
    fontSize: 11,
    fontWeight: '700',
  },
  eddieAnswerScroll: {
    maxHeight: 180,
  },
  eddieAnswerText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
  },
  eddieEmptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.06)',
  },
  eddieEmptyTitle: {
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 4,
  },
  eddieEmptyText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  eddieInsertBtn: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  eddieInsertBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
