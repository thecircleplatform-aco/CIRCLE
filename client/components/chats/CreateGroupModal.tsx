import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as yup from 'yup';
import {
  ActivityIndicator,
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
import { UserPlus, X } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { circleUserIdSearchSchema } from '../../lib/findUserByCircleIdSchema';
import {
  USER_GROUP_MEMBER_LIMIT,
  createUserGroupApi,
  lookupUserByCircleIdApi,
} from '../../lib/circleSpacesApi';

type Invited = { circleId: string; displayName: string };

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string | null;
  /** Opens the new group chat (pass full `group:chatId` for App routing). */
  onCreated: (groupChatIdPrefixed: string) => void;
  /** Recent DM peers that have a Circle ID (chips to add without typing). */
  dmPickCandidates?: { circleId: string; displayName: string }[];
};

export default function CreateGroupModal({ visible, onClose, userId, onCreated, dmPickCandidates = [] }: Props) {
  const { theme } = useShellTheme();
  const [title, setTitle] = useState('');
  const [circleInput, setCircleInput] = useState('');
  const [invited, setInvited] = useState<Invited[]>([]);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupErr, setLookupErr] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setTitle('');
      setCircleInput('');
      setInvited([]);
      setLookupBusy(false);
      setLookupErr(null);
      setCreateBusy(false);
      setCreateErr(null);
    }
  }, [visible]);

  /** Can’t invite more peers (creator + invites ≤ group limit); you may still tap Create when full. */
  const inviteCapReached = invited.length >= USER_GROUP_MEMBER_LIMIT - 1;

  const canCreate = useMemo(
    () => Boolean(userId && title.trim().length >= 1 && invited.length >= 1 && !createBusy),
    [userId, title, invited.length, createBusy]
  );

  const addInvite = useCallback(async () => {
    if (!userId || inviteCapReached) return;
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
    if (invited.some((i) => i.circleId === normalized)) {
      setLookupErr('Already added');
      return;
    }
    setLookupBusy(true);
    try {
      const hit = await lookupUserByCircleIdApi(userId, normalized);
      if (!hit) {
        setLookupErr('User not found');
        return;
      }
      setInvited((prev) => [...prev, { circleId: normalized, displayName: hit.displayName || 'Member' }]);
      setCircleInput('');
    } catch (err) {
      setLookupErr(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setLookupBusy(false);
    }
  }, [userId, circleInput, invited, inviteCapReached]);

  const pickFromDm = useCallback(
    (circleId: string, displayName: string) => {
      if (inviteCapReached) return;
      const normalized = circleId.trim().toUpperCase();
      if (!normalized || invited.some((i) => i.circleId === normalized)) return;
      setInvited((prev) => [...prev, { circleId: normalized, displayName: displayName.trim() || 'Member' }]);
    },
    [inviteCapReached, invited]
  );

  const removeInvite = useCallback((circleId: string) => {
    setInvited((prev) => prev.filter((i) => i.circleId !== circleId));
  }, []);

  const submit = useCallback(async () => {
    if (!userId || !canCreate) return;
    setCreateErr(null);
    setCreateBusy(true);
    try {
      const out = await createUserGroupApi(userId, {
        title: title.trim(),
        memberCircleIds: invited.map((i) => i.circleId),
      });
      onClose();
      onCreated(`group:${out.chatId}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('need_peer')) setCreateErr('Add at least one member by Circle ID.');
      else if (msg.includes('too_many_members'))
        setCreateErr(`A group can have at most ${USER_GROUP_MEMBER_LIMIT} people (including you).`);
      else setCreateErr(msg);
    } finally {
      setCreateBusy(false);
    }
  }, [userId, canCreate, title, invited, onClose, onCreated]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centerWrap}
      >
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>New group</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={22} color={theme.textSecondary} strokeWidth={2.2} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.capHint, { color: theme.textMuted }]}>
              You plus up to {USER_GROUP_MEMBER_LIMIT - 1} invitees ({USER_GROUP_MEMBER_LIMIT} total).
            </Text>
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
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Weekend crew"
              placeholderTextColor={theme.placeholder}
            />

            <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
              Invite by Circle ID (add one or more)
            </Text>
            {dmPickCandidates.length > 0 ? (
              <View style={styles.dmPickBlock}>
                <Text style={[styles.dmPickLabel, { color: theme.textSecondary }]}>From recent chats</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dmPickScroll}>
                  {dmPickCandidates.map((c) => {
                    const id = c.circleId.trim().toUpperCase();
                    const on = invited.some((i) => i.circleId === id);
                    return (
                      <Pressable
                        key={id}
                        onPress={() => (on ? removeInvite(id) : pickFromDm(c.circleId, c.displayName))}
                        disabled={!on && inviteCapReached}
                        style={[
                          styles.dmPickChip,
                          {
                            borderColor: on ? theme.accent : theme.border,
                            backgroundColor: on ? theme.accent : theme.inputBg,
                            opacity: !on && inviteCapReached ? 0.45 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.dmPickChipText, { color: on ? theme.accentFg : theme.text }]}
                          numberOfLines={1}
                        >
                          {c.displayName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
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
                editable={!inviteCapReached}
              />
              <Pressable
                onPress={() => void addInvite()}
                disabled={lookupBusy || inviteCapReached}
                style={({ pressed }) => [
                  styles.addBtn,
                  {
                    backgroundColor: theme.accent,
                    opacity: pressed ? 0.88 : lookupBusy || inviteCapReached ? 0.5 : 1,
                  },
                ]}
              >
                {lookupBusy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <UserPlus size={20} color="#fff" strokeWidth={2.2} />
                )}
              </Pressable>
            </View>
            {lookupErr ? <Text style={[styles.err, { color: theme.errorText }]}>{lookupErr}</Text> : null}

            {invited.length > 0 ? (
              <View style={styles.chips}>
                {invited.map((i) => (
                  <Pressable
                    key={i.circleId}
                    onPress={() => removeInvite(i.circleId)}
                    style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.inputBg }]}
                  >
                    <Text style={[styles.chipText, { color: theme.text }]} numberOfLines={1}>
                      {i.displayName}
                    </Text>
                    <Text style={[styles.chipSub, { color: theme.textMuted }]}>{i.circleId}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {inviteCapReached ? (
              <Text style={[styles.err, { color: theme.textMuted }]}>Maximum invitees reached for one group.</Text>
            ) : null}

            {createErr ? <Text style={[styles.err, { color: theme.errorText, marginTop: 8 }]}>{createErr}</Text> : null}
          </ScrollView>

          <Pressable
            onPress={() => void submit()}
            disabled={!canCreate}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: theme.accent,
                opacity: !canCreate ? 0.45 : pressed ? 0.9 : 1,
              },
            ]}
          >
            {createBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Create group</Text>
            )}
          </Pressable>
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
    maxHeight: '88%',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  capHint: { fontSize: 12, fontWeight: '600', marginBottom: 10 },
  dmPickBlock: { marginBottom: 10 },
  dmPickLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  dmPickScroll: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  dmPickChip: {
    maxWidth: 160,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  dmPickChipText: { fontSize: 14, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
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
  chips: { marginTop: 10, gap: 8 },
  chip: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  chipText: { fontSize: 15, fontWeight: '700' },
  chipSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  err: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  primaryBtn: {
    marginTop: 16,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
