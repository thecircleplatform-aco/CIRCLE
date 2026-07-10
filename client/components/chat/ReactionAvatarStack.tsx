import { Image } from 'expo-image';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type User = {
  userId: string;
  userName: string;
  avatarUrl?: string | null;
};

type Props = {
  users: User[];
  size?: number;
  max?: number;
  borderColor?: string;
};

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const hues = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#3b82f6', '#8b5cf6'];
  return hues[Math.abs(h) % hues.length];
}

/** Overlapping circular avatars for a reaction pill (Telegram-style). */
function ReactionAvatarStackInner({
  users,
  size = 14,
  max = 3,
  borderColor = 'rgba(15, 23, 42, 0.35)',
}: Props) {
  if (!users.length) return null;
  const visible = users.slice(0, max);

  return (
    <View style={styles.stack}>
      {visible.map((u, index) => {
        const initial = (u.userName || '?').trim().charAt(0).toUpperCase() || '?';
        return (
          <View
            key={u.userId}
            style={[
              styles.avatarRing,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                marginLeft: index === 0 ? 0 : -(size * 0.35),
                zIndex: visible.length - index,
                borderColor,
              },
            ]}
          >
            {u.avatarUrl ? (
              <Image
                source={{ uri: u.avatarUrl }}
                style={{ width: size - 2, height: size - 2, borderRadius: (size - 2) / 2 }}
              />
            ) : (
              <View
                style={[
                  styles.fallback,
                  {
                    width: size - 2,
                    height: size - 2,
                    borderRadius: (size - 2) / 2,
                    backgroundColor: hashColor(u.userId || u.userName),
                  },
                ]}
              >
                <Text style={[styles.initial, { fontSize: Math.max(7, size * 0.42) }]}>{initial}</Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

export const ReactionAvatarStack = memo(ReactionAvatarStackInner);

const styles = StyleSheet.create({
  stack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarRing: {
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: '#f8fafc',
    fontWeight: '800',
  },
});
