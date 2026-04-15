import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import {
  Bell,
  Bookmark,
  Camera,
  ChevronLeft,
  Film,
  Flag,
  Pin,
  Search,
  ShieldAlert,
  Smile,
  Sparkles,
  Sticker,
  X,
} from 'lucide-react-native';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CHAT_EMOJI_CATALOG, filterChatEmojis } from '../lib/chatEmojiCatalog';

export type ChatToolsSheetHandle = {
  present: () => void;
  dismiss: () => void;
};

type TabId = 'emoji' | 'voicerooms' | 'stickers';

type Props = {
  onSelectTool?: (id: string) => void;
  /** Inserts at end of composer when user picks an emoji */
  onAppendComposerText?: (text: string) => void;
};

const COLS = 8;

/** Compact icon sizes (WhatsApp-like density on phone + web). */
const ICON_HEADER = 18;
const ICON_TAB_SMILE = 17;
const ICON_TAB_STICKER = 15;
const ICON_TILE = 20;
const ICON_TILE_PRI = 21;
const ICON_CREATE = 19;
const ICON_STRIP = 18;

type StripPanelId = 'notifications' | 'flags' | 'saved' | 'pinned' | 'safety';
type AttachToolId = 'gallery' | 'photo' | 'video';

type MainAside =
  | null
  | { kind: 'strip'; id: StripPanelId }
  | { kind: 'attach'; id: AttachToolId };

type GhostAlertLevel = 'high' | 'medium' | 'watch';

type GhostAlert = {
  id: string;
  title: string;
  detail: string;
  level: GhostAlertLevel;
};

const STRIP_DETAIL: Record<StripPanelId, { title: string; body: string }> = {
  notifications: {
    title: 'Notifications',
    body: 'Chat and @mention alerts will show here. Push and in-app settings will arrive in a future update.',
  },
  flags: {
    title: 'Flags',
    body: 'Reported messages and moderation flags will appear here when Circle adds moderation tools.',
  },
  saved: {
    title: 'Saved',
    body: 'Bookmark important messages to find them quickly — coming in a future update.',
  },
  pinned: {
    title: 'Pinned',
    body: 'Pin chats or key posts to the top of your list — coming in a future update.',
  },
  safety: {
    title: 'Safety',
    body: 'Account safety, blocked users, and sensitive-content controls will live here.',
  },
};

const ATTACH_DETAIL: Record<AttachToolId, { title: string; body: string; cta: string }> = {
  gallery: {
    title: 'Photos',
    body: 'Pick one or more images from your library to send in this chat.',
    cta: 'Open photo library',
  },
  photo: {
    title: 'Camera',
    body: 'Take a new photo with your camera and send it in this chat.',
    cta: 'Take photo',
  },
  video: {
    title: 'Video',
    body: 'Choose a video from your library to send in this chat.',
    cta: 'Choose video',
  },
};

const GHOST_SECURITY_DETAIL: Record<'flags' | 'safety', { title: string; body: string }> = {
  flags: {
    title: 'Ghost AI - Flags and reports',
    body: 'Ghost helps people report suspicious behavior quickly and warns others before risky interactions spread.',
  },
  safety: {
    title: 'Ghost AI - Safety and moderation',
    body: 'Ghost reviews trust signals and highlights account or room patterns that may indicate scams, harassment, or impersonation.',
  },
};

const GHOST_SAMPLE_ALERTS: GhostAlert[] = [
  {
    id: 'ghost-alert-1',
    title: 'New impersonation cluster nearby',
    detail: 'Ghost detected repeated profile-copy attempts in your active circles. Double-check account badges before replying.',
    level: 'high',
  },
  {
    id: 'ghost-alert-2',
    title: 'Suspicious link wave',
    detail: 'Several users recently shared links with low trust scores. Open external links carefully.',
    level: 'medium',
  },
  {
    id: 'ghost-alert-3',
    title: 'Room temperature rising',
    detail: 'Conversation sentiment crossed a conflict threshold. Ghost recommends slowing down and reporting abusive messages.',
    level: 'watch',
  },
];

export const ChatToolsSheet = forwardRef<ChatToolsSheetHandle, Props>(
  function ChatToolsSheet({ onSelectTool, onAppendComposerText }, ref) {
    const sheetRef = useRef<BottomSheetModal>(null);
    const [webOpen, setWebOpen] = useState(false);
    const [tab, setTab] = useState<TabId>('stickers');
    const [emojiQuery, setEmojiQuery] = useState('');
    const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
    const [mainAside, setMainAside] = useState<MainAside>(null);

    const snapPoints = useMemo(() => ['62%', '80%'], []);

    const clearAside = useCallback(() => setMainAside(null), []);

    const dismiss = useCallback(() => {
      setMainAside(null);
      if (Platform.OS === 'web') setWebOpen(false);
      else sheetRef.current?.dismiss();
    }, []);

    const present = useCallback(() => {
      setMainAside(null);
      setTab('stickers');
      setEmojiQuery('');
      if (Platform.OS === 'web') setWebOpen(true);
      else sheetRef.current?.present();
    }, []);

    useImperativeHandle(ref, () => ({ present, dismiss }), [present, dismiss]);

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop
          {...props}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
          opacity={0.45}
        />
      ),
      []
    );

    const pushRecent = useCallback((e: string) => {
      setRecentEmojis((prev) => {
        const next = [e, ...prev.filter((x) => x !== e)];
        return next.slice(0, 24);
      });
    }, []);

    const onPickEmoji = useCallback(
      (e: string) => {
        onAppendComposerText?.(e);
        pushRecent(e);
      },
      [onAppendComposerText, pushRecent]
    );

    const onPrimaryTool = useCallback(
      (id: string) => {
        onSelectTool?.(id);
        dismiss();
      },
      [dismiss, onSelectTool]
    );

    const emojiSearchRef = useRef<TextInput>(null);

    useEffect(() => {
      if (tab !== 'emoji') return;
      const id = requestAnimationFrame(() => {
        emojiSearchRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }, [tab]);

    const filteredEmojis = useMemo(
      () => filterChatEmojis(CHAT_EMOJI_CATALOG, emojiQuery),
      [emojiQuery]
    );

    const emojiRows = useMemo(() => {
      const rows: string[][] = [];
      for (let i = 0; i < filteredEmojis.length; i += COLS) {
        rows.push(filteredEmojis.slice(i, i + COLS));
      }
      return rows;
    }, [filteredEmojis]);

    const renderEmojiGrid = () => {
      if (filteredEmojis.length === 0) {
        return (
          <View style={styles.emojiEmptyWrap}>
            <Text style={styles.emojiEmptyText}>
              {`No emojis match "${emojiQuery.trim()}". Try another word (for example: dog, pizza, plane).`}
            </Text>
          </View>
        );
      }
      return (
        <View style={styles.emojiGrid}>
          {emojiRows.map((row, ri) => (
            <View key={`r-${ri}`} style={styles.emojiRow}>
              {row.map((ch, ci) => (
                <Pressable
                  key={`${ri}-${ci}-${ch}`}
                  onPress={() => onPickEmoji(ch)}
                  style={({ pressed }) => [styles.emojiCell, pressed && styles.emojiCellPressed]}
                >
                  <Text style={styles.emojiGlyph} allowFontScaling={false}>
                    {ch}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      );
    };

    const tabButton = (id: TabId, label: string, icon: 'smile' | 'voicerooms' | 'sticker') => {
      const active = tab === id;
      return (
        <Pressable
          onPress={() => {
            setMainAside(null);
            setTab(id);
          }}
          style={[styles.tabPill, active && styles.tabPillActive]}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected: active }}
        >
          {icon === 'smile' ? (
            <Smile color={active ? '#5E5CE6' : '#64748b'} size={ICON_TAB_SMILE} strokeWidth={2} />
          ) : null}
          {icon === 'voicerooms' ? (
            <Text
              style={[styles.tabVoiceRoomsText, active && styles.tabVoiceRoomsTextActive]}
              numberOfLines={1}
            >
              Voice rooms
            </Text>
          ) : null}
          {icon === 'sticker' ? (
            <View style={[styles.stickerTabIcon, active && styles.stickerTabIconActive]}>
              <Sticker color={active ? '#5E5CE6' : '#64748b'} size={ICON_TAB_STICKER} strokeWidth={2} />
            </View>
          ) : null}
        </Pressable>
      );
    };

    const header = (
      <>
        <View style={styles.dragBar} />
        <View style={styles.topBar}>
          <Pressable
            accessibilityLabel="Search emoji"
            onPress={() => {
              setMainAside(null);
              setTab('emoji');
              requestAnimationFrame(() => emojiSearchRef.current?.focus());
            }}
            style={[styles.iconBtn, tab === 'emoji' && styles.iconBtnActive]}
          >
            <Search color={tab === 'emoji' ? '#5E5CE6' : '#475569'} size={ICON_HEADER} strokeWidth={2} />
          </Pressable>
          <View style={styles.tabRail}>
            {tabButton('emoji', 'Emoji', 'smile')}
            {tabButton('voicerooms', 'Voice rooms', 'voicerooms')}
            {tabButton('stickers', 'Stickers', 'sticker')}
          </View>
          <Pressable
            accessibilityLabel="Close"
            onPress={dismiss}
            style={styles.iconBtn}
          >
            <X color="#475569" size={ICON_HEADER} strokeWidth={2} />
          </Pressable>
        </View>
        {tab === 'emoji' ? (
          <View style={styles.searchRow}>
            <TextInput
              ref={emojiSearchRef}
              value={emojiQuery}
              onChangeText={setEmojiQuery}
              placeholder="Search emoji"
              placeholderTextColor="#94a3b8"
              style={[styles.searchInput, styles.searchInputActive]}
              returnKeyType="search"
            />
          </View>
        ) : null}
      </>
    );

    const voiceRoomsPanel = (
      <View style={styles.gifPanel}>
        <Text style={styles.voiceRoomsTitle}>Voice rooms</Text>
        <Text style={styles.gifHint}>
          Join or host voice rooms here in a future Circle update. For now, use chat as usual.
        </Text>
      </View>
    );

    const stickersPanel = (
      <View style={styles.stickerPanel}>
        <View style={styles.stickerGrid}>
          <Pressable
            onPress={() => setMainAside({ kind: 'attach', id: 'gallery' })}
            style={({ pressed }) => [styles.stickerTile, styles.stickerTileCreate, pressed && styles.tilePressed]}
            accessibilityLabel="Send from gallery"
          >
            <View style={styles.createCircle}>
              <Sparkles color="#ffffff" size={ICON_CREATE} strokeWidth={2} />
            </View>
            <Text style={styles.createLabel}>Photos</Text>
          </Pressable>
          <Pressable
            onPress={() => setMainAside({ kind: 'attach', id: 'photo' })}
            style={({ pressed }) => [styles.stickerTile, pressed && styles.tilePressed]}
            accessibilityLabel="Camera"
          >
            <View style={[styles.stickerGlyph, styles.stickerGlyphCamera]}>
              <Camera color="#5E5CE6" size={ICON_TILE_PRI} strokeWidth={2} />
            </View>
            <Text style={styles.stickerTileCap}>Camera</Text>
          </Pressable>
          <Pressable
            onPress={() => setMainAside({ kind: 'attach', id: 'video' })}
            style={({ pressed }) => [styles.stickerTile, pressed && styles.tilePressed]}
            accessibilityLabel="Video"
          >
            <View style={[styles.stickerGlyph, styles.stickerGlyphMuted]}>
              <Film color="#64748b" size={ICON_TILE} strokeWidth={2} />
            </View>
            <Text style={styles.stickerTileCap}>Video</Text>
          </Pressable>
        </View>
      </View>
    );

    const stripActive = (id: StripPanelId) =>
      mainAside?.kind === 'strip' && mainAside.id === id;

    const bottomStrip = (
      <View style={styles.packStrip}>
        <Pressable
          style={[styles.packIcon, stripActive('notifications') && styles.packIconActive]}
          onPress={() => setMainAside({ kind: 'strip', id: 'notifications' })}
          accessibilityLabel="Notifications"
        >
          <Bell color={stripActive('notifications') ? '#5E5CE6' : '#64748b'} size={ICON_STRIP} strokeWidth={2} />
        </Pressable>
        <Pressable
          style={[styles.packIcon, stripActive('flags') && styles.packIconActive]}
          onPress={() => setMainAside({ kind: 'strip', id: 'flags' })}
          accessibilityLabel="Flags and reports"
        >
          <Flag color={stripActive('flags') ? '#5E5CE6' : '#64748b'} size={ICON_STRIP} strokeWidth={2} />
        </Pressable>
        <Pressable
          style={[styles.packIcon, stripActive('saved') && styles.packIconActive]}
          onPress={() => setMainAside({ kind: 'strip', id: 'saved' })}
          accessibilityLabel="Saved messages"
        >
          <Bookmark color={stripActive('saved') ? '#5E5CE6' : '#64748b'} size={ICON_STRIP} strokeWidth={2} />
        </Pressable>
        <Pressable
          style={[styles.packIcon, stripActive('pinned') && styles.packIconActive]}
          onPress={() => setMainAside({ kind: 'strip', id: 'pinned' })}
          accessibilityLabel="Pinned"
        >
          <Pin color={stripActive('pinned') ? '#5E5CE6' : '#64748b'} size={ICON_STRIP} strokeWidth={2} />
        </Pressable>
        <Pressable
          style={[styles.packIcon, stripActive('safety') && styles.packIconActive]}
          onPress={() => setMainAside({ kind: 'strip', id: 'safety' })}
          accessibilityLabel="Safety and moderation"
        >
          <ShieldAlert color={stripActive('safety') ? '#5E5CE6' : '#64748b'} size={ICON_STRIP} strokeWidth={2} />
        </Pressable>
      </View>
    );

    const recentStrip =
      recentEmojis.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.recentStrip}>
          {recentEmojis.map((e, i) => (
            <Pressable key={`${e}-${i}`} style={styles.recentChip} onPress={() => onPickEmoji(e)}>
              <Text style={styles.recentGlyph} allowFontScaling={false}>
                {e}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null;

    const emojiPanelWeb = (
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {renderEmojiGrid()}
      </ScrollView>
    );

    const emojiPanelNative = (
      <BottomSheetScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {renderEmojiGrid()}
      </BottomSheetScrollView>
    );

    const voiceRoomsScrollWeb = (
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {voiceRoomsPanel}
      </ScrollView>
    );
    const voiceRoomsScrollNative = (
      <BottomSheetScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {voiceRoomsPanel}
      </BottomSheetScrollView>
    );
    const stickersScrollWeb = (
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {stickersPanel}
      </ScrollView>
    );
    const stickersScrollNative = (
      <BottomSheetScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {stickersPanel}
      </BottomSheetScrollView>
    );

    const mainAsidePanel =
      mainAside != null ? (
        <View style={styles.asideInner}>
          <Pressable
            onPress={clearAside}
            style={({ pressed }) => [styles.asideBack, pressed && styles.asideBackPressed]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ChevronLeft color="#0f172a" size={22} strokeWidth={2} />
            <Text style={styles.asideBackLabel}>Back</Text>
          </Pressable>
          {mainAside.kind === 'strip' ? (
            mainAside.id === 'flags' || mainAside.id === 'safety' ? (
              <>
                <View style={styles.ghostBadgeRow}>
                  <View style={styles.ghostBadge}>
                    <Text style={styles.ghostBadgeText}>Ghost AI Security</Text>
                  </View>
                </View>
                <Text style={styles.asideTitle}>{GHOST_SECURITY_DETAIL[mainAside.id].title}</Text>
                <Text style={styles.asideBody}>{GHOST_SECURITY_DETAIL[mainAside.id].body}</Text>

                <View style={styles.ghostSelfCard}>
                  <Text style={styles.ghostCardTitle}>Your Ghost self-check</Text>
                  <Text style={styles.ghostCardBody}>
                    Ghost scans recent behavior and account signals so people can see their own safety posture before posting or messaging.
                  </Text>
                  <View style={styles.ghostPillRow}>
                    <View style={[styles.ghostPill, styles.ghostPillWatch]}>
                      <Text style={styles.ghostPillText}>Status: Watch mode</Text>
                    </View>
                    <Text style={styles.ghostHint}>
                      Keep profile details up to date and avoid sending unknown links.
                    </Text>
                  </View>
                </View>

                <Text style={styles.ghostSectionTitle}>Ghost warning alerts in your circles</Text>
                <View style={styles.ghostAlertsWrap}>
                  {GHOST_SAMPLE_ALERTS.map((alert) => (
                    <View key={alert.id} style={styles.ghostAlertCard}>
                      <View
                        style={[
                          styles.ghostSeverityDot,
                          alert.level === 'high'
                            ? styles.ghostSeverityHigh
                            : alert.level === 'medium'
                              ? styles.ghostSeverityMedium
                              : styles.ghostSeverityWatch,
                        ]}
                      />
                      <View style={styles.ghostAlertBody}>
                        <Text style={styles.ghostAlertTitle}>{alert.title}</Text>
                        <Text style={styles.ghostAlertDetail}>{alert.detail}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={styles.asideTitle}>{STRIP_DETAIL[mainAside.id].title}</Text>
                <Text style={styles.asideBody}>{STRIP_DETAIL[mainAside.id].body}</Text>
              </>
            )
          ) : (
            <>
              <Text style={styles.asideTitle}>{ATTACH_DETAIL[mainAside.id].title}</Text>
              <Text style={styles.asideBody}>{ATTACH_DETAIL[mainAside.id].body}</Text>
              <Pressable
                style={({ pressed }) => [styles.asideCta, pressed && styles.asideCtaPressed]}
                onPress={() => onPrimaryTool(mainAside.id)}
                accessibilityRole="button"
                accessibilityLabel={ATTACH_DETAIL[mainAside.id].cta}
              >
                <Text style={styles.asideCtaText}>{ATTACH_DETAIL[mainAside.id].cta}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null;

    const asideScrollWeb =
      mainAsidePanel != null ? (
        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainScrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {mainAsidePanel}
        </ScrollView>
      ) : null;

    const asideScrollNative =
      mainAsidePanel != null ? (
        <BottomSheetScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainScrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {mainAsidePanel}
        </BottomSheetScrollView>
      ) : null;

    const bodyInner = (
      <View style={styles.column}>
        {header}
        {recentStrip}
        <View style={styles.mainArea}>
          {mainAside != null
            ? Platform.OS === 'web'
              ? asideScrollWeb
              : asideScrollNative
            : tab === 'emoji'
              ? Platform.OS === 'web'
                ? emojiPanelWeb
                : emojiPanelNative
              : null}
          {mainAside == null && tab === 'voicerooms'
            ? Platform.OS === 'web'
              ? voiceRoomsScrollWeb
              : voiceRoomsScrollNative
            : null}
          {mainAside == null && tab === 'stickers'
            ? Platform.OS === 'web'
              ? stickersScrollWeb
              : stickersScrollNative
            : null}
        </View>
        {bottomStrip}
      </View>
    );

    return (
      <>
        {Platform.OS !== 'web' ? (
          <BottomSheetModal
            ref={sheetRef}
            snapPoints={snapPoints}
            enablePanDownToClose
            backdropComponent={renderBackdrop}
            handleIndicatorStyle={styles.handle}
            backgroundStyle={styles.sheetBg}
            android_keyboardInputMode="adjustResize"
            onDismiss={() => setMainAside(null)}
          >
            <BottomSheetView style={styles.sheetInner}>{bodyInner}</BottomSheetView>
          </BottomSheetModal>
        ) : null}

        {Platform.OS === 'web' ? (
          <Modal
            visible={webOpen}
            transparent
            animationType="slide"
            onRequestClose={dismiss}
            presentationStyle="overFullScreen"
          >
            <Pressable style={styles.webOverlay} onPress={dismiss}>
              <Pressable style={styles.webCard} onPress={(e) => e.stopPropagation()}>
                {bodyInner}
              </Pressable>
            </Pressable>
          </Modal>
        ) : null}
      </>
    );
  }
);

const styles = StyleSheet.create({
  handle: {
    backgroundColor: '#cbd5e1',
    width: 40,
  },
  sheetBg: {
    backgroundColor: '#f6f7f8',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  sheetInner: {
    flex: 1,
    paddingHorizontal: 0,
  },
  column: {
    flex: 1,
    minHeight: 220,
  },
  dragBar: {
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d1d5db',
    marginTop: 6,
    marginBottom: 4,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 6,
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  iconBtnActive: {
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(94, 92, 230, 0.35)',
  },
  tabRail: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#e8eaed',
    borderRadius: 999,
    padding: 2,
    gap: 2,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 999,
  },
  tabPillActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  tabVoiceRoomsText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    textAlign: 'center',
    letterSpacing: -0.35,
    paddingHorizontal: 2,
  },
  tabVoiceRoomsTextActive: {
    color: '#5E5CE6',
  },
  stickerTabIcon: {
    padding: 2,
  },
  stickerTabIconActive: {},
  mainArea: {
    flex: 1,
    minHeight: 0,
  },
  searchRow: {
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  searchInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  searchInputActive: {
    borderColor: 'rgba(94, 92, 230, 0.45)',
    backgroundColor: '#f8fafc',
  },
  recentStrip: {
    maxHeight: 40,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  recentChip: {
    width: 38,
    height: 38,
    marginRight: 5,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
  },
  recentGlyph: {
    fontSize: 22,
  },
  mainScroll: {
    flex: 1,
    minHeight: 96,
  },
  mainScrollContent: {
    paddingHorizontal: 8,
    paddingBottom: 10,
    width: '100%',
    alignSelf: 'stretch',
  },
  emojiEmptyWrap: {
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  emojiEmptyText: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
  },
  emojiGrid: {
    paddingTop: 4,
    alignSelf: 'stretch',
    width: '100%',
  },
  emojiRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'flex-start',
  },
  emojiCell: {
    width: `${100 / COLS}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiCellPressed: {
    backgroundColor: 'rgba(94, 92, 230, 0.08)',
    borderRadius: 10,
  },
  emojiGlyph: {
    fontSize: 24,
    lineHeight: 30,
  },
  gifPanel: {
    paddingVertical: 8,
  },
  voiceRoomsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 10,
  },
  gifHint: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  stickerPanel: {
    paddingTop: 4,
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-start',
  },
  stickerTile: {
    width: '23%',
    alignItems: 'center',
    marginBottom: 6,
  },
  stickerTileCreate: {
    minWidth: 56,
  },
  tilePressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  createCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#5E5CE6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  createLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5E5CE6',
  },
  stickerGlyph: {
    width: 56,
    height: 56,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stickerGlyphMuted: {
    backgroundColor: '#f1f5f9',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  stickerGlyphCamera: {
    backgroundColor: '#e2e8f0',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  stickerTileCap: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  packStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#eef0f2',
  },
  packIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  packIconActive: {
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(94, 92, 230, 0.28)',
  },
  asideInner: {
    paddingTop: 4,
    paddingBottom: 12,
    minHeight: 120,
  },
  asideBack: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 8,
    gap: 2,
  },
  asideBackPressed: {
    opacity: 0.72,
  },
  asideBackLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  asideTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  asideBody: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 21,
    marginBottom: 4,
  },
  asideCta: {
    marginTop: 16,
    backgroundColor: '#5E5CE6',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  asideCtaPressed: {
    opacity: 0.9,
  },
  asideCtaText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
  ghostBadgeRow: {
    marginBottom: 10,
  },
  ghostBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ghostBadgeText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '700',
  },
  ghostSelfCard: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#dbe2ea',
    padding: 12,
  },
  ghostCardTitle: {
    fontSize: 15,
    color: '#0f172a',
    fontWeight: '700',
    marginBottom: 6,
  },
  ghostCardBody: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
  },
  ghostPillRow: {
    marginTop: 10,
    gap: 8,
  },
  ghostPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ghostPillWatch: {
    backgroundColor: '#fff7ed',
  },
  ghostPillText: {
    fontSize: 12,
    color: '#9a3412',
    fontWeight: '700',
  },
  ghostHint: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 18,
  },
  ghostSectionTitle: {
    marginTop: 14,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  ghostAlertsWrap: {
    gap: 8,
  },
  ghostAlertCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#dbe2ea',
    padding: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  ghostSeverityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
  ghostSeverityHigh: {
    backgroundColor: '#ef4444',
  },
  ghostSeverityMedium: {
    backgroundColor: '#f59e0b',
  },
  ghostSeverityWatch: {
    backgroundColor: '#3b82f6',
  },
  ghostAlertBody: {
    flex: 1,
  },
  ghostAlertTitle: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '700',
    marginBottom: 2,
  },
  ghostAlertDetail: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  webOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
    zIndex: 99999,
    elevation: 99999,
  },
  webCard: {
    backgroundColor: '#f6f7f8',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '82%',
    minHeight: 340,
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
  },
});
