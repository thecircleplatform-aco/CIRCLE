import { Image } from 'expo-image';
import {
  Bell,
  Camera,
  Car,
  ChevronLeft,
  Cloud,
  Coffee,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Laugh,
  Leaf,
  Moon,
  Music,
  PawPrint,
  Pizza,
  Plane,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Sticker,
  Sun,
  ThumbsUp,
  X,
  Zap,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EDDIE_MASCOT_IMAGE } from '../lib/eddieBrand';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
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

export type ChatComposerAccessoryPanelProps = {
  darkMode?: boolean;
  /** When false, Eddie coach cannot reach the server. */
  connected?: boolean;
  activeTab: AccessoryTabId;
  onTabChange: (tab: AccessoryTabId) => void;
  onPickChar: (ch: string) => void;
  onClose: () => void;
  /** Tap a face pack GIF — send as animated sticker (R2). */
  onSendFaceSticker?: (id: FaceStickerId) => void;
  /** Eddie uses the last ~100 messages on the server (not posted to chat). */
  onEddieCoachAsk?: (query: string) => Promise<string>;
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
};

/** Curated emoji — enough for a Telegram-like grid without shipping a full emoji font DB. */
const PICKER_EMOJI = [
  '😀',
  '😃',
  '😄',
  '😁',
  '😅',
  '😂',
  '🤣',
  '🥲',
  '😊',
  '😇',
  '🙂',
  '😉',
  '😌',
  '😍',
  '🥰',
  '😘',
  '😗',
  '😙',
  '😚',
  '😋',
  '😛',
  '😜',
  '🤪',
  '😝',
  '🤑',
  '🤗',
  '🤭',
  '🤫',
  '🤔',
  '🤐',
  '🤨',
  '😐',
  '😑',
  '😶',
  '😏',
  '😒',
  '🙄',
  '😬',
  '🤥',
  '😌',
  '😔',
  '😪',
  '🤤',
  '😴',
  '😷',
  '🤒',
  '🤕',
  '🤢',
  '🤮',
  '🤧',
  '🥵',
  '🥶',
  '🥴',
  '😵',
  '🤯',
  '🤠',
  '🥳',
  '😎',
  '🤓',
  '🧐',
  '😕',
  '😟',
  '🙁',
  '😮',
  '😯',
  '😲',
  '😳',
  '🥺',
  '😦',
  '😧',
  '😨',
  '😰',
  '😥',
  '😢',
  '😭',
  '😱',
  '😖',
  '😣',
  '😞',
  '😓',
  '😩',
  '😫',
  '🥱',
  '😤',
  '😡',
  '😠',
  '🤬',
  '👍',
  '👎',
  '👏',
  '🙌',
  '👐',
  '🤝',
  '🙏',
  '💪',
  '✨',
  '🔥',
  '💯',
  '❤️',
  '🧡',
  '💛',
  '💚',
  '💙',
  '💜',
  '🖤',
  '💔',
  '❣️',
  '💕',
  '💞',
  '💓',
  '💗',
  '💖',
  '💘',
  '💝',
  '🎉',
  '🎊',
  '🎁',
  '🏆',
  '⭐',
  '🌟',
  '✅',
  '❌',
  '⚠️',
  '📌',
  '📎',
  '🎵',
  '🎶',
  '📷',
  '🎬',
  '✈️',
  '🚀',
  '☀️',
  '🌙',
  '⚡',
  '🌈',
  '☕',
  '🍕',
  '🍔',
  '🎂',
  '🐱',
  '🐶',
  '🦊',
  '🐻',
  '🐼',
  '🦁',
  '🐸',
  '🦄',
];

type EmojiIconTile = {
  key: string;
  label: string;
  emoji: string;
  Icon: typeof Smile;
};

const EMOJI_ICON_PACKS: ReadonlyArray<{
  id: string;
  label: string;
  tiles: readonly EmojiIconTile[];
}> = [
  {
    id: 'expressions',
    label: 'Expressions',
    tiles: [
      { key: 'smile', label: 'Smile', emoji: '😀', Icon: Smile },
      { key: 'laugh', label: 'Laugh', emoji: '😂', Icon: Laugh },
      { key: 'love', label: 'Love', emoji: '❤️', Icon: Heart },
      { key: 'approve', label: 'Approve', emoji: '👍', Icon: ThumbsUp },
      { key: 'fire', label: 'Fire', emoji: '🔥', Icon: Flame },
      { key: 'star', label: 'Star', emoji: '⭐', Icon: Star },
      { key: 'spark', label: 'Spark', emoji: '✨', Icon: Sparkles },
      { key: 'wow', label: 'Wow', emoji: '⚡', Icon: Zap },
    ],
  },
  {
    id: 'lifestyle',
    label: 'Lifestyle',
    tiles: [
      { key: 'camera', label: 'Camera', emoji: '📷', Icon: Camera },
      { key: 'film', label: 'Film', emoji: '🎬', Icon: Film },
      { key: 'music', label: 'Music', emoji: '🎵', Icon: Music },
      { key: 'coffee', label: 'Coffee', emoji: '☕', Icon: Coffee },
      { key: 'pizza', label: 'Pizza', emoji: '🍕', Icon: Pizza },
      { key: 'game', label: 'Games', emoji: '🎮', Icon: Gamepad2 },
      { key: 'pet', label: 'Pets', emoji: '🐾', Icon: PawPrint },
      { key: 'safe', label: 'Safe', emoji: '✅', Icon: ShieldCheck },
    ],
  },
  {
    id: 'travel',
    label: 'Travel',
    tiles: [
      { key: 'sun', label: 'Sun', emoji: '☀️', Icon: Sun },
      { key: 'moon', label: 'Moon', emoji: '🌙', Icon: Moon },
      { key: 'cloud', label: 'Cloud', emoji: '☁️', Icon: Cloud },
      { key: 'leaf', label: 'Leaf', emoji: '🍃', Icon: Leaf },
      { key: 'car', label: 'Car', emoji: '🚗', Icon: Car },
      { key: 'plane', label: 'Plane', emoji: '✈️', Icon: Plane },
      { key: 'bell', label: 'Bell', emoji: '🔔', Icon: Bell },
      { key: 'pin', label: 'Pin', emoji: '📌', Icon: Sticker },
    ],
  },
];

const EMOJI_GRID_COLS = 5;
/** Fixed height so ScrollView cannot expand unbounded (esp. web). */
const PANEL_H_COLLAPSED = 340;
const BOTTOM_NAV_H = 54;
/** Eddie tab: input + send (replaces bottom tab bar). */
const EDDIE_FOOTER_H = 52;
const SEARCH_ROW_H = 48;
const HEADER_H = 78;
/** Eddie tab: back + title only (no pack strip). */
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
}: ChatComposerAccessoryPanelProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const searchInputRef = useRef<TextInput>(null);
  const eddieInputRef = useRef<TextInput>(null);
  const eddieCoachInflightRef = useRef(false);
  const [query, setQuery] = useState('');
  const [eddieQuestion, setEddieQuestion] = useState('');
  const [eddieAnswer, setEddieAnswer] = useState('');
  const [eddieBusy, setEddieBusy] = useState(false);
  const [eddieErr, setEddieErr] = useState<string | null>(null);
  const [stickerPack, setStickerPack] = useState<string>('recent');
  const [emojiIconPack, setEmojiIconPack] = useState<string>(EMOJI_ICON_PACKS[0]?.id ?? 'expressions');
  const [panelExpanded, setPanelExpanded] = useState(false);
  useEffect(() => {
    if (activeTab === 'eddie') {
      setPanelExpanded(true);
    }
  }, [activeTab]);

  const expandedPanelH = useMemo(() => {
    const h = Math.floor(windowHeight * 0.84);
    return Math.max(PANEL_H_COLLAPSED, Math.min(h, windowHeight - 74));
  }, [windowHeight]);
  const panelH = panelExpanded ? expandedPanelH : PANEL_H_COLLAPSED;

  const palette = useMemo(
    () => ({
      bg: darkMode ? '#1c1c1e' : '#f1f5f9',
      surface: darkMode ? '#2c2c2e' : '#ffffff',
      border: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(148, 163, 184, 0.35)',
      text: darkMode ? '#f1f5f9' : '#0f172a',
      muted: darkMode ? '#94a3b8' : '#64748b',
      tabInactive: darkMode ? '#64748b' : '#64748b',
      searchBg: darkMode ? '#2c2c2e' : '#e2e8f0',
      pillBg: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)',
    }),
    [darkMode]
  );

  const filteredEmojiTiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const chosenPack = EMOJI_ICON_PACKS.find((p) => p.id === emojiIconPack) ?? EMOJI_ICON_PACKS[0];
    const base = chosenPack ? chosenPack.tiles : [];
    if (!q) return base;
    return base.filter(
      (t) => t.label.toLowerCase().includes(q) || t.emoji.includes(q) || t.key.toLowerCase().includes(q)
    );
  }, [emojiIconPack, query]);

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

  const emojiCellMetrics = useMemo(() => {
    const gap = 6;
    const sidePad = 28;
    const usable = Math.max(260, windowWidth - sidePad);
    const cellW = Math.floor((usable - gap * (EMOJI_GRID_COLS - 1)) / EMOJI_GRID_COLS);
    return { gap, cellW: Math.max(42, cellW) };
  }, [windowWidth]);

  const faceStickerCellMetrics = useMemo(() => {
    const gap = 8;
    const cols = 4;
    const sidePad = 28;
    const usable = Math.max(260, windowWidth - sidePad);
    const cellW = Math.floor((usable - gap * (cols - 1)) / cols);
    return { gap, cellW: Math.max(56, cellW) };
  }, [windowWidth]);

  const headerChrome = activeTab === 'eddie' ? EDDIE_HEADER_H : HEADER_H;
  const searchChrome = activeTab === 'emoji' || activeTab === 'stickers' ? SEARCH_ROW_H : 8;
  const footerChrome = activeTab === 'eddie' ? EDDIE_FOOTER_H : BOTTOM_NAV_H;
  const scrollAreaH = panelH - headerChrome - searchChrome - footerChrome - 10;

  const renderEmojiCells = (data: readonly EmojiIconTile[], size: 'md' | 'lg', keyPrefix: string) => {
    const { gap, cellW } = emojiCellMetrics;
    const iconSize = size === 'lg' ? Math.min(28, Math.round(cellW * 0.4)) : Math.min(24, Math.round(cellW * 0.34));
    return (
      <View style={[styles.emojiGrid, { gap }]}>
        {data.map((tile, i) => (
          <Pressable
            key={`${keyPrefix}-${i}-${tile.key}`}
            onPress={() => onPickChar(tile.emoji)}
            style={({ pressed }) => [
              styles.emojiCell,
              { width: cellW, height: cellW },
              pressed && { opacity: 0.65 },
            ]}
          >
            <tile.Icon size={iconSize} color={palette.text} strokeWidth={2.1} />
            <Text style={[styles.emojiCellLabel, { color: palette.muted }]} numberOfLines={1}>
              {tile.label}
            </Text>
          </Pressable>
        ))}
      </View>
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

  const runEddieCoach = useCallback(async () => {
    const q = eddieQuestion.trim();
    if (!q || !onEddieCoachAsk) return;
    if (!connected) {
      setEddieErr('Connect to Circle to ask Eddie.');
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
        { key: 'eddie' as const, tab: 'eddie' as const, label: 'Eddie', Icon: null },
        { key: 'stickers' as const, tab: 'stickers' as const, label: 'Stickers', Icon: Sticker },
        { key: 'search' as const, tab: null, label: 'Search', Icon: Search },
        { key: 'done' as const, tab: null, label: 'Done', Icon: X },
      ] as const,
    []
  );

  const packChip = useCallback(
    (label: string, selected: boolean, onPress: () => void, isAdd?: boolean, chipKey?: string) => (
      <Pressable
        key={chipKey ?? label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.packChip,
          {
            borderColor: selected ? palette.text : palette.border,
            backgroundColor: selected ? palette.pillBg : palette.surface,
          },
          pressed && { opacity: 0.78 },
        ]}
      >
        {isAdd ? <Plus size={14} color={palette.muted} strokeWidth={2.4} style={{ marginRight: 4 }} /> : null}
        <Text
          style={[styles.packChipLabel, { color: selected ? palette.text : palette.muted }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    ),
    [palette]
  );

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: palette.bg, borderColor: palette.border, height: panelH, maxHeight: panelH },
      ]}
    >
      <Pressable
        onPress={() => setPanelExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={panelExpanded ? 'Collapse panel' : 'Expand panel'}
        style={styles.dragRail}
      >
        <View style={[styles.dragRailHandle, { backgroundColor: palette.border }]} />
      </Pressable>
      <View
        style={[
          styles.headerBlock,
          activeTab === 'eddie' && styles.headerBlockEddie,
          { borderBottomColor: palette.border },
        ]}
      >
        {activeTab === 'eddie' ? (
          <View style={styles.eddieHeaderRow}>
            <Text style={[styles.headerTitleEddieCenter, { color: palette.text }]}>Eddie</Text>
            <Pressable
              onPress={() => onTabChange('emoji')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back to emoji"
              style={({ pressed }) => [styles.eddieBackBtnAbs, pressed && { opacity: 0.65 }]}
            >
              <ChevronLeft size={26} color={palette.text} strokeWidth={2.2} />
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              {activeTab === 'emoji' ? 'Emoji' : 'Stickers'}
            </Text>
            {activeTab === 'emoji' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.packStrip}
                keyboardShouldPersistTaps="handled"
              >
                {EMOJI_ICON_PACKS.map((pack) =>
                  packChip(
                    pack.label,
                    emojiIconPack === pack.id,
                    () => setEmojiIconPack(pack.id),
                    false,
                    `emoji-pack-${pack.id}`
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
              </ScrollView>
            ) : null}
            {activeTab === 'stickers' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.packStrip}
                keyboardShouldPersistTaps="handled"
              >
                {packChip(
                  'Favourites',
                  stickerPack === 'recent',
                  () => setStickerPack('recent'),
                  false,
                  'pack-recent'
                )}
                {packChip('Face', stickerPack === 'face', () => setStickerPack('face'), false, 'pack-face')}
                {packChip(
                  'Circle pack',
                  stickerPack === 'circle',
                  () => setStickerPack('circle'),
                  false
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
              </ScrollView>
            ) : null}
          </>
        )}
      </View>

      {activeTab === 'emoji' || activeTab === 'stickers' ? (
        <View style={[styles.searchRow, { backgroundColor: palette.searchBg }]}>
          <Search size={18} color={palette.muted} strokeWidth={2} />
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
            <Pressable onPress={onClearSearch} hitSlop={8}>
              <Text style={[styles.clearTxt, { color: palette.muted }]}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.searchRowSpacer} />
      )}

      <ScrollView
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        style={[styles.scrollFlex, { height: scrollAreaH, maxHeight: scrollAreaH }]}
        contentContainerStyle={styles.scrollContent}
        onScroll={(e) => {
          if (panelExpanded) return;
          if (e.nativeEvent.contentOffset.y > 18) {
            setPanelExpanded(true);
          }
        }}
        scrollEventThrottle={16}
      >
        {activeTab === 'emoji' ? (
          <>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>Icon packs</Text>
            {renderEmojiCells(filteredEmojiTiles, 'md', 'emoji')}
          </>
        ) : null}

        {activeTab === 'stickers' ? (
          <>
            {stickerPack === 'face' ? (
              <>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>Face</Text>
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Default pack — tap a sticker to send, or type the same emoji alone in the composer.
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
                      onPress={() => onSendFaceSticker?.(def.id)}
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
                      />
                    </Pressable>
                  ))}
                </View>
              </>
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
                            source={{ uri: safe }}
                            style={styles.stickerFaceImg}
                            contentFit="contain"
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </>
            ) : stickerPack === 'circle' ? (
              <>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>Circle pack</Text>
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Built-in pack. Add more from the strip above when the store ships.
                </Text>
                {renderEmojiCells(EMOJI_ICON_PACKS[0]?.tiles ?? [], 'lg', 'pack')}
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
        ) : null}

        {activeTab === 'eddie' ? (
          <>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>Quick prompts</Text>
            <View style={styles.eddieChipRow}>
              {(
                [
                  'What should I say next?',
                  'Give me 2 short reply options',
                  'Summarize what we were discussing',
                ] as const
              ).map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => {
                    setEddieQuestion(preset);
                    setEddieErr(null);
                  }}
                  style={({ pressed }) => [
                    styles.eddieChip,
                    { borderColor: palette.border, backgroundColor: palette.surface },
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <Text style={[styles.eddieChipText, { color: palette.text }]} numberOfLines={2}>
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>
            {eddieErr ? (
              <Text style={[styles.eddieErr, { color: '#b91c1c' }]}>{eddieErr}</Text>
            ) : null}
            {eddieAnswer.trim().length > 0 ? (
              <>
                <Text style={[styles.sectionLabel, { color: palette.muted, marginTop: 12 }]}>Eddie</Text>
                <ScrollView
                  nestedScrollEnabled
                  style={[
                    styles.eddieAnswerScroll,
                    { borderColor: palette.border, backgroundColor: palette.surface },
                  ]}
                  keyboardShouldPersistTaps="handled"
                >
                  <Text style={[styles.eddieAnswerText, { color: palette.text }]} selectable>
                    {eddieAnswer}
                  </Text>
                </ScrollView>
                <View style={styles.eddieAnswerActions}>
                  <Pressable
                    onPress={() => {
                      const t = eddieAnswer.trim();
                      if (!t) return;
                      onPickChar(t.endsWith(' ') ? t : `${t} `);
                    }}
                    style={({ pressed }) => [
                      styles.eddieInsertBtn,
                      { borderColor: palette.border, backgroundColor: palette.pillBg },
                      pressed && { opacity: 0.78 },
                    ]}
                  >
                    <Text style={[styles.eddieInsertBtnText, { color: palette.text }]}>Insert into message</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear Eddie reply"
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
            ) : null}
          </>
        ) : null}
      </ScrollView>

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
                  ? 'Message Eddie… (Enter to send)'
                  : 'Eddie coach is not available here.'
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
            accessibilityLabel="Send to Eddie"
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
      ) : (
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
                    accessibilityLabel="Eddie"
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
      )}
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
  packStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 12,
  },
  packChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  packChipLabel: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 160,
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
  emojiCell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 6,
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
  eddieChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
    marginLeft: 2,
  },
  eddieChip: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 280,
  },
  eddieChipText: {
    fontSize: 11,
    fontWeight: '700',
    maxWidth: 200,
  },
  eddieFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
    minHeight: EDDIE_FOOTER_H,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  eddieFooterInputWrap: {
    flex: 1,
    minWidth: 0,
    maxWidth: '76%',
  },
  eddieFooterInput: {
    width: '100%',
    minHeight: 36,
    maxHeight: 40,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 9 : 7,
    fontSize: 14,
    fontWeight: '500',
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0369a1',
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
    fontWeight: '600',
    marginBottom: 8,
  },
  eddieAnswerScroll: {
    maxHeight: 220,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  eddieAnswerText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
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
