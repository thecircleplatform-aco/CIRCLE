import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as yup from 'yup';
import {
  ActivityIndicator,
  Alert,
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
import { LogOut, UserPlus, X } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import {
  USER_GROUP_MEMBER_LIMIT,
  addUserGroupMemberByCircleIdApi,
  fetchUserGroupContextApi,
  leaveUserGroupApi,
  listUserGroupMembersApi,
  lookupUserByCircleIdApi,
  renameUserGroupApi,
  type UserGroupMemberRow,
} from '../../lib/circleSpacesApi';
import { circleUserIdSearchSchema } from '../../lib/findUserByCircleIdSchema';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string | null;
  groupChatId: string;
  /** Reflect header title when parent already loaded context. */
  initialTitle?: string;
  onLeftGroup: () => void;
  onTitleChanged: (title: string) => void;
  onMembersCountChanged: (n: number) => void;
  onOpenUserProfile?: (userId: string) => void;
};

export default function GroupInfoModal({
  visible,
  onClose,
  userId,
  groupChatId,
  initialTitle = 'Group',
  onLeftGroup,
  onTitleChanged,
  onMembersCountChanged,
  onOpenUserProfile,
}: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [members, setMembers] = useState<UserGroupMemberRow[]>([]);
  const [title, setTitle] = useState(initialTitle);
  const [editedTitle, setEditedTitle] = useState('');
  const [creatorUserId, setCreatorUserId] = useState<string | null>(null);
  const [isCreator, setIsCreator] = useState(false);

  const [circleInput, setCircleInput] = useState('');
  const [lookupErr, setLookupErr] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameErr, setRenameErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible && initialTitle) setTitle(initialTitle);
  }, [visible, initialTitle]);

  useEffect(() => {
    if (!visible || !userId || !groupChatId) return;
    let cancelled = false;
    setLoading(true);
    setLoadErr(null);
    setLookupErr(null);
    void (async () => {
      try {
        const [ctx, rows] = await Promise.all([
          fetchUserGroupContextApi(userId, groupChatId),
          listUserGroupMembersApi(userId, groupChatId),
        ]);
        if (cancelled) return;
        setTitle(ctx.title || 'Group');
        setEditedTitle(ctx.title || '');
        setCreatorUserId(ctx.creatorUserId ?? null);
        setIsCreator(Boolean(ctx.isCreator));
        setMembers(rows);
        onMembersCountChanged(ctx.memberCount ?? rows.length);
      } catch (e) {
        if (!cancelled) {
          setLoadErr(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, userId, groupChatId, onMembersCountChanged]);

  const memberCount = members.length;
  const atCapacity = memberCount >= USER_GROUP_MEMBER_LIMIT;

  const reloadMembers = useCallback(async () => {
    if (!userId || !groupChatId) return;
    try {
      const rows = await listUserGroupMembersApi(userId, groupChatId);
      setMembers(rows);
      onMembersCountChanged(rows.length);
    } catch {
      /* keep prior list */
    }
  }, [userId, groupChatId, onMembersCountChanged]);

  const addMember = useCallback(async () => {
    if (!userId || addBusy || atCapacity) return;
    setLookupErr(null);
    const raw = circleInput.trim();
    if (!raw) return;
    try {
      await circleUserIdSearchSchema.validate({ circleId: raw });
    } catch (e) {
      setLookupErr(e instanceof yup.ValidationError ? e.errors[0] || 'Invalid Circle ID' : 'Invalid Circle ID');
      return;
    }
    const normalized = raw.toUpperCase();
    const hit = await lookupUserByCircleIdApi(userId, normalized);
    if (!hit) {
      setLookupErr('User not found');
      return;
    }
    if (members.some((m) => m.circleId && m.circleId.toUpperCase() === normalized)) {
      setLookupErr('Already in group');
      return;
    }
    setAddBusy(true);
    try {
      const out = await addUserGroupMemberByCircleIdApi(userId, groupChatId, normalized);
      setCircleInput('');
      onMembersCountChanged(out.memberCount);
      await reloadMembers();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('too_many_members')) setLookupErr(`This group already has ${USER_GROUP_MEMBER_LIMIT} members.`);
      else setLookupErr(msg);
    } finally {
      setAddBusy(false);
    }
  }, [
    userId,
    addBusy,
    atCapacity,
    circleInput,
    groupChatId,
    members,
    onMembersCountChanged,
    reloadMembers,
  ]);

  const saveRename = useCallback(async () => {
    if (!userId || !isCreator || renameBusy) return;
    const next = editedTitle.trim();
    if (next.length < 1 || next === title) return;
    setRenameErr(null);
    setRenameBusy(true);
    try {
      const { title: ttl } = await renameUserGroupApi(userId, groupChatId, next);
      setTitle(ttl);
      setEditedTitle(ttl);
      onTitleChanged(ttl);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('not_creator')) setRenameErr('Only the person who created the group can rename it.');
      else setRenameErr(msg);
    } finally {
      setRenameBusy(false);
    }
  }, [userId, isCreator, renameBusy, editedTitle, title, groupChatId, onTitleChanged]);

  const confirmLeave = useCallback(() => {
    if (!userId) return;
    Alert.alert('Leave group', `Leave “${title}”?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await leaveUserGroupApi(userId, groupChatId);
              onClose();
              onLeftGroup();
            } catch (e) {
              Alert.alert('Could not leave', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [userId, title, groupChatId, onClose, onLeftGroup]);

  const titleDirty = useMemo(() => editedTitle.trim() !== title.trim(), [editedTitle, title]);
  const canRename = Boolean(isCreator && titleDirty && editedTitle.trim().length >= 1 && !renameBusy);

  const renderMember = useCallback(
    ({ item }: { item: UserGroupMemberRow }) => {
      const isRowCreator = Boolean(creatorUserId && item.userId === creatorUserId);
      const uri = resolveAbsoluteCircleMediaUrl(item.avatarUrl ?? null);
      return (
        <Pressable
          onPress={() => onOpenUserProfile?.(item.userId)}
          disabled={!onOpenUserProfile}
          style={[styles.memberRow, { borderColor: theme.border }]}
        >
          <View style={[styles.avatar, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
            {uri ? (
              <Image source={{ uri }} style={styles.avatarImg} />
            ) : (
              <Text style={[styles.avatarLetter, { color: theme.text }]}>{item.displayName.slice(0, 1).toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.memberName, { color: theme.text }]} numberOfLines={1}>
              {item.displayName}
            </Text>
            {item.circleId ? (
              <Text style={[styles.memberSub, { color: theme.textMuted }]} numberOfLines={1}>
                {item.circleId}
              </Text>
            ) : null}
            {isRowCreator ? (
              <Text style={[styles.creatorBadge, { color: theme.accent }]}>Creator</Text>
            ) : null}
          </View>
        </Pressable>
      );
    },
    [creatorUserId, onOpenUserProfile, theme]
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centerWrap}
      >
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>
              Group info
            </Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={22} color={theme.textSecondary} strokeWidth={2.2} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator style={{ paddingVertical: 24 }} />
          ) : loadErr ? (
            <Text style={[styles.err, { color: theme.errorText }]}>{loadErr}</Text>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: '78%' }}>
              <Text style={[styles.hint, { color: theme.textMuted }]}>
                Up to {USER_GROUP_MEMBER_LIMIT} members · {memberCount} now
              </Text>

              {isCreator ? (
                <>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>Group name</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        borderColor: theme.inputBorder,
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                      },
                    ]}
                    value={editedTitle}
                    onChangeText={setEditedTitle}
                    placeholder="Group name"
                    placeholderTextColor={theme.placeholder}
                  />
                  {renameErr ? <Text style={[styles.err, { color: theme.errorText }]}>{renameErr}</Text> : null}
                  <Pressable
                    onPress={() => void saveRename()}
                    disabled={!canRename}
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      {
                        borderColor: theme.border,
                        opacity: !canRename ? 0.45 : pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    {renameBusy ? (
                      <ActivityIndicator />
                    ) : (
                      <Text style={[styles.secondaryBtnText, { color: theme.text }]}>Save name</Text>
                    )}
                  </Pressable>
                </>
              ) : (
                <Text style={[styles.readTitle, { color: theme.text }]}>{title}</Text>
              )}

              <Text style={[styles.label, { color: theme.textSecondary, marginTop: 16 }]}>Members</Text>
              {members.map((m) => (
                <View key={m.userId}>{renderMember({ item: m })}</View>
              ))}

              <Text style={[styles.label, { color: theme.textSecondary, marginTop: 12 }]}>Add by Circle ID</Text>
              <View style={styles.row}>
                <TextInput
                  style={[
                    styles.input,
                    styles.inputFlex,
                    {
                      borderColor: theme.inputBorder,
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                    },
                  ]}
                  value={circleInput}
                  onChangeText={setCircleInput}
                  placeholder="CI…"
                  placeholderTextColor={theme.placeholder}
                  autoCapitalize="characters"
                  editable={!atCapacity && !addBusy}
                />
                <Pressable
                  onPress={() => void addMember()}
                  disabled={addBusy || atCapacity}
                  style={({ pressed }) => [
                    styles.addBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed ? 0.88 : addBusy || atCapacity ? 0.5 : 1,
                    },
                  ]}
                >
                  {addBusy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <UserPlus size={20} color="#fff" strokeWidth={2.2} />
                  )}
                </Pressable>
              </View>
              {atCapacity ? (
                <Text style={[styles.err, { color: theme.textMuted }]}>
                  This group has reached the maximum size.
                </Text>
              ) : null}
              {lookupErr ? <Text style={[styles.err, { color: theme.errorText }]}>{lookupErr}</Text> : null}

              <Pressable
                onPress={confirmLeave}
                style={({ pressed }) => [
                  styles.leaveBtn,
                  { borderColor: theme.errorBorder, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <LogOut size={18} color={theme.errorText} strokeWidth={2.2} />
                <Text style={[styles.leaveBtnText, { color: theme.errorText }]}>Leave group</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    maxHeight: '90%',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardTitle: { fontSize: 18, fontWeight: '800', flex: 1, paddingRight: 8 },
  hint: { fontSize: 12, fontWeight: '600', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  readTitle: { fontSize: 20, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '600',
  },
  inputFlex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '700' },
  err: { fontSize: 13, fontWeight: '600', marginTop: 8 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarLetter: { fontSize: 17, fontWeight: '800' },
  memberName: { fontSize: 15, fontWeight: '700' },
  memberSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  creatorBadge: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  leaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
  },
  leaveBtnText: { fontSize: 16, fontWeight: '700' },
});
