import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image as RNImage,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronLeft, ChevronRight, Heart, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import type { DropReply } from '../lib/dropsApi';
import { fetchDropReplies, replyDropApi } from '../lib/dropsApi';
import { composeDropReplyBody } from '../lib/dropReplyCompose';
import { ComposerBar } from '../components/chat/ComposerBar';
import type { ChatComposerRef } from '../components/ChatComposer';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { compressAndUploadPickedImage, pickImageAsset } from '../lib/imageSend';
import type { ReplyTarget } from '../lib/replyTypes';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

function timeAgoShort(ts: number) {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 45_000) return 'Just now';
  const m = Math.floor(diff / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function initials(name: string) {
  return (name || 'C').trim().slice(0, 1).toUpperCase();
}

/** Remote avatars: RN `Image` on web avoids expo-image canvas glitches; native keeps expo-image + recyclingKey. */
function CircularAvatar(props: {
  uri: string | null | undefined;
  displayName: string;
  size: number;
  borderColor: string;
  fallbackBg: string;
  fallbackText: string;
}) {
  const { uri, displayName, size, borderColor, fallbackBg, fallbackText } = props;
  const safeUri = sanitizePublicMediaUrl(uri ?? undefined)?.trim();
  const [failed, setFailed] = useState(!safeUri);
  useEffect(() => {
    setFailed(!safeUri);
  }, [safeUri]);
  const r = size / 2;

  const shellStyle = [
    styles.avatarShell,
    { width: size, height: size, borderRadius: r, borderColor },
  ];
  const letterSize = Math.max(12, Math.round(size * 0.42));

  if (failed || !safeUri) {
    return (
      <View style={shellStyle}>
        <View style={[styles.avatarFallbackInner, { backgroundColor: fallbackBg }]}>
          <Text style={[styles.avatarLetter, { color: fallbackText, fontSize: letterSize }]}>
            {initials(displayName)}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={shellStyle}>
      {Platform.OS === 'web' ? (
        <RNImage
          source={{ uri: safeUri }}
          style={{ width: size, height: size }}
          resizeMode="cover"
          onLoad={() => setFailed(false)}
          onError={() => setFailed(true)}
          {...({ crossOrigin: 'anonymous' } as object)}
        />
      ) : (
        <Image
          source={{ uri: safeUri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          recyclingKey={safeUri}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

type Props = {
  postId: string;
  targetUsername: string;
  userId: string;
  viewerAvatarUrl: string | null;
  viewerDisplayName: string;
  onClose: () => void;
  onReplied: () => void;
};

export default function RepliesScreen({
  postId,
  targetUsername,
  userId,
  viewerAvatarUrl: _viewerAvatarUrl,
  viewerDisplayName: _viewerDisplayName,
  onClose,
  onReplied,
}: Props) {
  const insets = useSafeAreaInsets();
  const { mode, theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<DropReply[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pickedReplyImageUrl, setPickedReplyImageUrl] = useState<string | null>(null);
  const [attachingImage, setAttachingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<DropReply | null>(null);
  const [collapsedThreads, setCollapsedThreads] = useState<Record<string, boolean>>({});
  const composerRef = useRef<ChatComposerRef>(null);

  const load = useCallback(async () => {
    if (!postId || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchDropReplies(userId, postId);
      setItems(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [postId, userId]);

  useEffect(() => {
    setDraft('');
    setReplyTo(null);
    void load();
  }, [load]);

  const inputPlaceholder = useMemo(
    () =>
      replyTo
        ? `Reply to ${replyTo.authorName}…`
        : `Reply to ${targetUsername || 'this drop'}…`,
    [replyTo, targetUsername]
  );

  const replyTarget = useMemo((): ReplyTarget | null => {
    if (!replyTo) return null;
    const img = replyTo.imageUrl?.trim();
    return {
      messageId: replyTo.id,
      senderName: replyTo.authorName,
      kind: img ? 'image' : 'text',
      previewText: (replyTo.body || '').trim() || (img ? 'Photo' : ''),
      previewImageUri: img || undefined,
    };
  }, [replyTo]);

  const threadedRows = useMemo(() => {
    type ThreadRow = {
      item: DropReply;
      depth: 0 | 1;
      parentId: string | null;
      childCount: number;
      hidden: boolean;
    };
    const authorLastMessage = new Map<string, string>();
    const withParent = items.map((item) => {
      const m = /^@([^\s]+)\s+/u.exec(item.body || '');
      let parentId: string | null = null;
      if (m?.[1]) {
        const target = m[1].replace(/_/g, ' ').trim().toLowerCase();
        parentId = authorLastMessage.get(target) || null;
      }
      authorLastMessage.set(item.authorName.trim().toLowerCase(), item.id);
      return { item, parentId };
    });
    const childCountMap = withParent.reduce<Record<string, number>>((acc, row) => {
      if (row.parentId) acc[row.parentId] = (acc[row.parentId] || 0) + 1;
      return acc;
    }, {});
    return withParent.map<ThreadRow>((row) => ({
      item: row.item,
      depth: row.parentId ? 1 : 0,
      parentId: row.parentId,
      childCount: childCountMap[row.item.id] || 0,
      hidden: row.parentId ? Boolean(collapsedThreads[row.parentId]) : false,
    }));
  }, [items, collapsedThreads]);

  const send = async () => {
    const bodyRaw = draft.trim();
    if ((!bodyRaw && !pickedReplyImageUrl) || !userId || sending) return;
    const body = replyTo ? composeDropReplyBody(replyTo, bodyRaw || '[image]') : bodyRaw || '[image]';
    setSending(true);
    try {
      await replyDropApi(userId, postId, body, pickedReplyImageUrl);
      setDraft('');
      setPickedReplyImageUrl(null);
      setReplyTo(null);
      onReplied();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const pickReplyImage = useCallback(async () => {
    if (attachingImage || sending) return;
    setAttachingImage(true);
    try {
      const picked = await pickImageAsset('library');
      if (!picked) return;
      const uploaded = await compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
      setPickedReplyImageUrl(uploaded.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAttachingImage(false);
    }
  }, [attachingImage, sending]);

  return (
    <View style={[styles.root, { backgroundColor: theme.surface, paddingTop: insets.top }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
        <Pressable onPress={onClose} style={styles.backHit} hitSlop={12}>
          <ChevronLeft size={26} color={theme.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]}>{t('replies.screenTitle')}</Text>
        <View style={styles.backHit} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {loading ? (
          <View style={styles.centerPad}>
            <AppListStateBlock kind="busy" caption={t('replies.loading')} />
          </View>
        ) : error ? (
          <View style={[styles.errorBanner, { borderColor: theme.errorBorder, backgroundColor: theme.errorBg }]}>
            <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
          </View>
        ) : (
          <FlatList
            data={threadedRows.filter((r) => !r.hidden)}
            keyExtractor={(r) => r.item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <AppListStateBlock
                kind="empty"
                layout="compact"
                title={t('replies.empty.title')}
                subtitle={t('replies.empty.hint')}
              />
            }
            renderItem={({ item: row }) => (
              <View
                style={[
                  styles.row,
                  row.depth === 1 ? styles.rowChild : null,
                  { borderBottomColor: theme.borderSubtle },
                ]}
              >
                <View style={styles.avatarWrap}>
                  <CircularAvatar
                    uri={row.item.authorAvatarUrl}
                    displayName={row.item.authorName}
                    size={38}
                    borderColor={theme.listAvatarBorder}
                    fallbackBg={theme.avatarFallbackBg}
                    fallbackText={theme.avatarFallbackText}
                  />
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.userLine}>
                    <Text style={[styles.userName, { color: theme.text }]}>{row.item.authorName}</Text>
                    <Text style={[styles.time, { color: theme.textMuted }]}> · {timeAgoShort(row.item.createdAt)}</Text>
                  </Text>
                  <Text style={[styles.commentBody, { color: theme.textSecondary }]}>{row.item.body}</Text>
                  {row.item.imageUrl ? (
                    <Image source={{ uri: row.item.imageUrl }} style={styles.replyInlineImage} contentFit="cover" />
                  ) : null}
                  {row.childCount > 0 ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        setCollapsedThreads((prev) => ({
                          ...prev,
                          [row.item.id]: !prev[row.item.id],
                        }))
                      }
                      style={styles.threadToggle}
                    >
                      {collapsedThreads[row.item.id] ? (
                        <ChevronRight size={14} color={theme.textMuted} strokeWidth={2.4} />
                      ) : (
                        <ChevronDown size={14} color={theme.textMuted} strokeWidth={2.4} />
                      )}
                      <Text style={[styles.threadToggleText, { color: theme.textMuted }]}>
                        {collapsedThreads[row.item.id] ? `Show ${row.childCount} repl${row.childCount > 1 ? 'ies' : 'y'}` : 'Hide replies'}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setReplyTo(row.item);
                      requestAnimationFrame(() => composerRef.current?.focusInput());
                    }}
                  >
                    <Text style={[styles.replyLink, { color: theme.accent }]}>Reply</Text>
                  </Pressable>
                </View>
                <View style={styles.likeCol}>
                  <Heart size={16} color={theme.textMuted} strokeWidth={2} />
                </View>
              </View>
            )}
          />
        )}

        <View style={[styles.footerChrome, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          {pickedReplyImageUrl ? (
            <View style={[styles.replyImageRow, replyTo ? styles.replyImageRowTightTop : null]}>
              <View style={[styles.replyImageCard, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
                <Image source={{ uri: pickedReplyImageUrl }} style={styles.replyImagePreview} contentFit="cover" />
                <Pressable
                  onPress={() => setPickedReplyImageUrl(null)}
                  style={[styles.replyImageRemove, { backgroundColor: theme.surface }]}
                  accessibilityRole="button"
                  accessibilityLabel="Remove attached image"
                >
                  <X size={14} color={theme.text} strokeWidth={2.6} />
                </Pressable>
              </View>
            </View>
          ) : null}
          <View style={{ paddingBottom: Math.max(insets.bottom, 6) }}>
            <ComposerBar
              ref={composerRef}
              value={draft}
              onChangeText={setDraft}
              onSend={() => void send()}
              connected={!sending}
              darkMode={mode === 'dark'}
              replyTarget={replyTarget}
              onClearReply={() => setReplyTo(null)}
              onOpenMediaPicker={() => void pickReplyImage()}
              maxLength={240}
              voiceCaptureEnabled={false}
              mediaReadyToSend={Boolean(pickedReplyImageUrl)}
              inputPlaceholder={inputPlaceholder}
              mentionSessionUserId={null}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backHit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  centerPad: { paddingVertical: 32 },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontWeight: '600', fontSize: 14, lineHeight: 20 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 12 },
  listContentGrow: { flexGrow: 1 },
  footerChrome: {
    borderTopWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: { elevation: 10 },
      default: {},
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowChild: {
    marginLeft: 28,
  },
  avatarWrap: { marginRight: 11, paddingTop: 2 },
  avatarShell: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarFallbackInner: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontWeight: '800' },
  rowBody: { flex: 1, minWidth: 0 },
  userLine: { flexWrap: 'wrap' },
  userName: { fontWeight: '700', fontSize: 14 },
  time: { fontWeight: '500', fontSize: 13 },
  commentBody: { fontSize: 15, marginTop: 5, lineHeight: 22 },
  replyLink: { marginTop: 6, fontSize: 13, fontWeight: '700' },
  threadToggle: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  threadToggleText: { fontSize: 12, fontWeight: '600' },
  replyInlineImage: {
    marginTop: 8,
    width: 132,
    height: 132,
    borderRadius: 10,
  },
  likeCol: { alignItems: 'center', paddingLeft: 6, width: 28 },
  replyImageRow: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 2,
    alignSelf: 'flex-start',
  },
  replyImageRowTightTop: {
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  replyImageCard: {
    width: 92,
    height: 92,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  replyImagePreview: {
    width: '100%',
    height: '100%',
  },
  replyImageRemove: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
