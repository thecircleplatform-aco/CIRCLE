import { ChevronDown } from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  visible: boolean;
  newCount: number;
  bottom: number;
  onPress: () => void;
  darkMode?: boolean;
};

export function ChatScrollToLatestFab({ visible, newCount, bottom, onPress, darkMode = false }: Props) {
  if (!visible) return null;
  const badge = newCount > 0 ? (newCount > 99 ? '99+' : String(newCount)) : null;
  const a11y =
    newCount > 0
      ? `${newCount} new message${newCount === 1 ? '' : 's'}. Scroll to latest.`
      : 'Scroll to newest messages';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        styles.fab,
        darkMode && styles.fabDark,
        { bottom },
        pressed && styles.fabPressed,
      ]}
    >
      <ChevronDown size={20} color={darkMode ? '#f8fafc' : '#0f172a'} strokeWidth={2.3} />
      {badge ? (
        <View style={[styles.badge, darkMode && styles.badgeDark]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.12)',
    zIndex: 9,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 18px rgba(15, 23, 42, 0.16)' }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.18,
          shadowRadius: 8,
          elevation: 6,
        }),
  },
  fabDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.96)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  fabPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#0ea5e9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  badgeDark: {
    borderColor: '#1e293b',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 12,
  },
});
