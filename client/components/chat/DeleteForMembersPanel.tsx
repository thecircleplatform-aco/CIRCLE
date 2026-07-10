import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Check } from 'lucide-react-native';

import { listChatMembersApi, listUserGroupMembersApi } from '@/lib/circleSpacesApi';
import type { ChatMode } from '@/lib/chatRoute';

export type DeleteMemberRow = {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
};

type Props = {
  active: boolean;
  userId: string | null;
  chatId: string | null;
  chatMode: ChatMode | string;
  excludeUserId?: string | null;
  darkMode?: boolean;
  onConfirm: (userIds: string[]) => void;
};

export const DeleteForMembersPanel = memo(function DeleteForMembersPanel({
  active,
  userId,
  chatId,
  chatMode,
  excludeUserId,
  darkMode = false,
  onConfirm,
}: Props) {
  const [rows, setRows] = useState<DeleteMemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!active) {
      setPicked(new Set());
      setErr(null);
      return;
    }
    const uid = userId?.trim();
    const cid = chatId?.trim();
    if (!uid || !cid) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const members =
          chatMode === 'group'
            ? await listUserGroupMembersApi(uid, cid)
            : await listChatMembersApi(uid, cid);
        if (cancelled) return;
        setRows(
          members
            .map((m) => ({
              userId: m.userId.trim(),
              displayName: m.displayName.trim() || 'Member',
              avatarUrl: m.avatarUrl ?? null,
            }))
            .filter((m) => m.userId && m.userId !== excludeUserId?.trim())
        );
        setErr(null);
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : String(e));
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, userId, chatId, chatMode, excludeUserId]);

  const pickedCount = picked.size;

  const toggle = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [rows]
  );

  return (
    <View style={styles.wrap}>
      <Text style={[styles.sub, darkMode && styles.subDark]}>
        Selected members will no longer see this message. Everyone else still can.
      </Text>
      {loading ? (
        <ActivityIndicator style={styles.spinner} color="#2563eb" />
      ) : err ? (
        <Text style={styles.err}>{err}</Text>
      ) : (
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
          {sortedRows.map((row) => {
            const on = picked.has(row.userId);
            return (
              <Pressable
                key={row.userId}
                onPress={() => toggle(row.userId)}
                style={({ pressed }) => [
                  styles.row,
                  darkMode && styles.rowDark,
                  pressed && styles.rowPressed,
                  on && (darkMode ? styles.rowOnDark : styles.rowOn),
                ]}
              >
                <View style={[styles.check, on && styles.checkOn]}>
                  {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                </View>
                <Text style={[styles.name, darkMode && styles.nameDark]} numberOfLines={1}>
                  {row.displayName}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <Pressable
        disabled={pickedCount === 0}
        onPress={() => onConfirm([...picked])}
        style={[styles.confirmBtn, pickedCount === 0 && styles.confirmDisabled]}
      >
        <Text style={styles.confirmText}>
          Delete for {pickedCount || '…'} member{pickedCount === 1 ? '' : 's'}
        </Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    paddingBottom: 8,
  },
  sub: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748b',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  subDark: {
    color: '#94a3b8',
  },
  spinner: { paddingVertical: 20 },
  err: { color: '#b91c1c', paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  list: { maxHeight: 220 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.35)',
  },
  rowDark: {
    borderTopColor: 'rgba(71, 85, 105, 0.55)',
  },
  rowPressed: { backgroundColor: 'rgba(59, 130, 246, 0.08)' },
  rowOn: { backgroundColor: 'rgba(59, 130, 246, 0.06)' },
  rowOnDark: { backgroundColor: 'rgba(59, 130, 246, 0.12)' },
  check: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  name: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },
  nameDark: {
    color: '#e2e8f0',
  },
  confirmBtn: {
    marginHorizontal: 12,
    marginTop: 8,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#dc2626',
  },
  confirmDisabled: { opacity: 0.45 },
  confirmText: { fontSize: 14, fontWeight: '700', color: '#fff' },
});
