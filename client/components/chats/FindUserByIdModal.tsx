import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as yup from 'yup';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MessageCircle, X } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { circleUserIdSearchSchema } from '../../lib/findUserByCircleIdSchema';
import {
  lookupUserByCircleIdApi,
  openPrivateChatByCircleIdApi,
  type UserLookupByCircleId,
} from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Authenticated user id (from session). */
  userId: string | null;
  /** After a chat is ensured server-side, open DM with this peer UUID. */
  onOpenedDm: (peerUserId: string) => void;
};

export default function FindUserByIdModal({ visible, onClose, userId, onOpenedDm }: Props) {
  const { theme } = useShellTheme();
  const [userIdInput, setUserIdInput] = useState('');
  const [formatError, setFormatError] = useState<string | null>(null);
  const [result, setResult] = useState<UserLookupByCircleId | null>(null);
  const [searchedEmpty, setSearchedEmpty] = useState(false);
  const [searching, setSearching] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!visible) {
      setUserIdInput('');
      setFormatError(null);
      setResult(null);
      setSearchedEmpty(false);
      setSearching(false);
      setRequestError(null);
      setOpening(false);
    }
  }, [visible]);

  const canSearch = useMemo(
    () => Boolean(userId) && userIdInput.trim().length > 0 && !searching,
    [userId, userIdInput, searching]
  );

  const runSearch = useCallback(async () => {
    if (!userId) {
      setFormatError('You need to be signed in to search.');
      return;
    }
    setFormatError(null);
    setRequestError(null);
    setResult(null);
    setSearchedEmpty(false);
    try {
      await circleUserIdSearchSchema.validate({ circleId: userIdInput });
    } catch (e) {
      if (e instanceof yup.ValidationError) {
        setFormatError(e.errors[0] || 'Invalid User ID');
        return;
      }
      setFormatError('Invalid User ID');
      return;
    }

    setSearching(true);
    try {
      const normalized = userIdInput.trim().toUpperCase();
      const hit = await lookupUserByCircleIdApi(userId, normalized);
      setResult(hit);
      setSearchedEmpty(!hit);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRequestError(msg);
      setSearchedEmpty(false);
    } finally {
      setSearching(false);
    }
  }, [userId, userIdInput]);

  const handleMessage = useCallback(async () => {
    if (!userId || !result) return;
    setRequestError(null);
    try {
      await circleUserIdSearchSchema.validate({ circleId: result.circleId });
    } catch (e) {
      if (e instanceof yup.ValidationError) {
        setFormatError(e.errors[0] || 'Invalid User ID');
        return;
      }
      return;
    }
    setOpening(true);
    try {
      const out = await openPrivateChatByCircleIdApi(userId, result.circleId);
      console.log(`Initiating chat with: ${result.circleId}`);
      onClose();
      onOpenedDm(out.peerUserId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRequestError(msg);
    } finally {
      setOpening(false);
    }
  }, [userId, result, onClose, onOpenedDm]);

  const initials = useMemo(() => {
    if (!result) return '';
    return result.displayName
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }, [result]);

  const inputBorderColor = formatError ? theme.errorBorder : theme.inputBorder;
  const fallbackAvatar = avatarStyleForGender(result?.gender);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.root}>
          <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Find by User ID</Text>
              <Pressable
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: theme.inputBg }]}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={20} color={theme.icon} strokeWidth={2.2} />
              </Pressable>
            </View>

            <Text style={[styles.label, { color: theme.textMuted }]}>Enter User ID</Text>
            <TextInput
              value={userIdInput}
              onChangeText={(t) => {
                setUserIdInput(t);
                setFormatError(null);
                setResult(null);
                setSearchedEmpty(false);
                setRequestError(null);
              }}
              placeholder="e.g. BG443141936"
              placeholderTextColor={theme.placeholder}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.inputBg,
                  borderColor: inputBorderColor,
                },
              ]}
            />
            {formatError ? (
              <Text style={[styles.fieldError, { color: theme.errorText }]}>{formatError}</Text>
            ) : null}

            <Pressable
              onPress={() => void runSearch()}
              disabled={!canSearch}
              style={[
                styles.searchBtn,
                { backgroundColor: theme.accent },
                !canSearch && styles.searchBtnDisabled,
              ]}
            >
              <Text style={[styles.searchBtnText, { color: theme.accentFg }]}>
                {searching ? 'Searching…' : 'Search'}
              </Text>
            </Pressable>

            {requestError ? (
              <View
                style={[
                  styles.errorBanner,
                  { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
                ]}
              >
                <Text style={[styles.errorBannerText, { color: theme.errorText }]}>{requestError}</Text>
              </View>
            ) : null}

            <ScrollView
              style={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {result ? (
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: theme.listRowBg,
                      borderColor: theme.listRowBorder,
                    },
                  ]}
                >
                  <View style={styles.cardRow}>
                    {result.avatarUrl ? (
                      <Image
                        source={{ uri: result.avatarUrl }}
                        style={[styles.avatar, { backgroundColor: theme.skeletonLine }]}
                      />
                    ) : (
                      <View style={[styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
                        <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
                          {fallbackAvatar.glyph || initials || '?'}
                        </Text>
                      </View>
                    )}
                    <View style={styles.cardMeta}>
                      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                        {result.displayName}
                      </Text>
                      <Text style={[styles.idLine, { color: theme.textMuted }]} numberOfLines={1}>
                        {result.circleId}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => void handleMessage()}
                    disabled={opening}
                    style={[
                      styles.messageBtn,
                      { backgroundColor: theme.accent },
                      opening && styles.searchBtnDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Message user"
                  >
                    <MessageCircle size={18} color={theme.accentFg} strokeWidth={2.2} />
                    <Text style={[styles.messageBtnText, { color: theme.accentFg }]}>
                      {opening ? 'Opening…' : 'Message'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {searchedEmpty ? (
                <Text style={[styles.emptyHint, { color: theme.textMuted }]}>
                  No user found with that ID.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.5)' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 22,
    maxHeight: '88%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 13, fontWeight: '600', marginTop: 8, marginBottom: 6 },
  input: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  fieldError: { marginTop: 6, fontSize: 13, fontWeight: '600' },
  searchBtn: {
    marginTop: 12,
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnDisabled: { opacity: 0.45 },
  searchBtnText: { fontSize: 16, fontWeight: '700' },
  errorBanner: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
  },
  errorBannerText: { fontSize: 13, fontWeight: '600' },
  scroll: { marginTop: 16, maxHeight: 320 },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 14,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800' },
  cardMeta: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, fontWeight: '800' },
  idLine: { marginTop: 4, fontSize: 14, fontWeight: '600' },
  messageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    minHeight: 48,
  },
  messageBtnText: { fontSize: 16, fontWeight: '700' },
  emptyHint: { marginTop: 8, fontSize: 14, fontWeight: '500', lineHeight: 20 },
});
