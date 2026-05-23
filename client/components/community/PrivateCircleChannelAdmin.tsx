import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  reorderPrivateCircleChannelsApi,
  updatePrivateCircleChannelApi,
} from '../../lib/community/privateCirclesApi';
import type { PrivateCircleChannel } from '../../lib/community/types';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  userId: string;
  privateCircleId: string;
  channels: PrivateCircleChannel[];
  canAdmin: boolean;
  onUpdated: () => void;
};

export default function PrivateCircleChannelAdmin({
  userId,
  privateCircleId,
  channels,
  canAdmin,
  onUpdated,
}: Props) {
  const { theme } = useShellTheme();
  const [busy, setBusy] = useState(false);

  const move = useCallback(
    async (index: number, dir: -1 | 1) => {
      if (!canAdmin || busy) return;
      const next = index + dir;
      if (next < 0 || next >= channels.length) return;
      const reordered = [...channels];
      const tmp = reordered[index];
      reordered[index] = reordered[next];
      reordered[next] = tmp;
      const order = reordered.map((c, i) => ({ id: c.id, sortOrder: (i + 1) * 10 }));
      setBusy(true);
      try {
        await reorderPrivateCircleChannelsApi(userId, privateCircleId, order);
        onUpdated();
      } finally {
        setBusy(false);
      }
    },
    [canAdmin, busy, channels, userId, privateCircleId, onUpdated]
  );

  const toggleLock = useCallback(
    async (ch: PrivateCircleChannel) => {
      if (!canAdmin || busy) return;
      setBusy(true);
      try {
        await updatePrivateCircleChannelApi(userId, privateCircleId, ch.id, { isLocked: !ch.isLocked });
        onUpdated();
      } finally {
        setBusy(false);
      }
    },
    [canAdmin, busy, userId, privateCircleId, onUpdated]
  );

  if (!canAdmin) {
    return (
      <Text style={[styles.hint, { color: theme.textMuted }]}>
        Channel management is available to admins and owners.
      </Text>
    );
  }

  return (
    <View>
      {busy ? <ActivityIndicator color={theme.accent} style={{ marginBottom: spacing.md }} /> : null}
      {channels.map((ch, index) => (
        <View key={ch.id} style={[styles.row, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>{ch.title}</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              {ch.channelKind} · slow {ch.slowModeSeconds}s · {ch.postingPermission.replace(/_/g, ' ')}
              {ch.isLocked ? ' · locked' : ''}
            </Text>
          </View>
          <Pressable onPress={() => void move(index, -1)} style={styles.miniBtn}>
            <Text style={{ color: theme.accent }}>↑</Text>
          </Pressable>
          <Pressable onPress={() => void move(index, 1)} style={styles.miniBtn}>
            <Text style={{ color: theme.accent }}>↓</Text>
          </Pressable>
          <Pressable onPress={() => void toggleLock(ch)} style={styles.miniBtn}>
            <Text style={{ color: ch.isLocked ? theme.errorText : theme.textSecondary }}>
              {ch.isLocked ? 'Unlock' : 'Lock'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  title: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 11, marginTop: 2 },
  miniBtn: { paddingHorizontal: 8, paddingVertical: 6 },
});
