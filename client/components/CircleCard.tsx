import { Info } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DiscoverCircle } from '../lib/circleSpacesApi';

type Props = {
  item: DiscoverCircle;
  joining: boolean;
  onOpen: () => void;
  onInfoPress?: () => void;
};

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  return String(Math.round(n));
}

function formatLastActivity(ts: number): string {
  if (!ts) return 'New';
  const d = Date.now() - ts;
  if (d < 60_000) return 'Active now';
  if (d < 3_600_000) return `${Math.max(1, Math.floor(d / 60_000))}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)}d ago`;
  return 'Earlier';
}

export default function CircleCard({ item, joining, onOpen, onInfoPress }: Props) {
  const subtitle = item.rulesText?.trim() || `#${item.slug} · community`;

  const ctaLabel = joining ? 'Joining…' : item.isMember ? 'Open' : 'Join & open';
  const a11yLabel = `${item.title}. ${formatCount(item.memberCount)} members. ${formatLastActivity(
    item.lastActivityAt ?? 0
  )}. ${item.isMember ? 'Open circle' : 'Join and open'}.`;

  return (
    <View style={styles.card}>
      {onInfoPress ? (
        <Pressable
          style={({ pressed }) => [styles.infoFab, pressed && styles.infoFabPressed]}
          onPress={onInfoPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`About ${item.title}`}
        >
          <Info size={18} color="rgba(248,250,252,0.95)" strokeWidth={2.4} />
        </Pressable>
      ) : null}
      <View style={[styles.cover, styles.coverFallback]} />

      <View style={styles.content}>
        <View pointerEvents="none" style={styles.liveChatBackdrop}>
          <View style={styles.liveChatColumn}>
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
          </View>
          <View style={[styles.liveChatColumn, styles.liveChatColumnMirror]}>
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
          </View>
        </View>
        <View style={styles.textBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.meta} numberOfLines={1}>
            {formatCount(item.memberCount)} members · {formatLastActivity(item.lastActivityAt ?? 0)}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, joining && styles.buttonDisabled]}
            onPress={onOpen}
            disabled={joining}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            accessibilityState={{ disabled: joining }}
          >
            {joining ? (
              <View style={styles.buttonInner}>
                <ActivityIndicator size="small" color="#f8fafc" />
                <Text style={styles.buttonText}>{ctaLabel}</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>{ctaLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const cardShadow =
  Platform.OS === 'web'
    ? { boxShadow: '0 2px 12px rgba(15, 23, 42, 0.12)' }
    : Platform.OS === 'android'
      ? { elevation: 5 }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.14,
          shadowRadius: 10,
        };

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    width: '100%',
    alignSelf: 'stretch',
    /** Was 4/4.8 (~tall poster); wider ratio keeps cards readable but much shorter. */
    aspectRatio: 1.85,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.1)',
    backgroundColor: '#0f172a',
    marginBottom: 10,
    ...cardShadow,
  },
  cover: {
    ...StyleSheet.absoluteFillObject,
  },
  coverFallback: {
    backgroundColor: '#0b1220',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 8,
    position: 'relative',
  },
  liveChatBackdrop: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    opacity: 0.32,
  },
  liveChatColumn: {
    gap: 5,
    width: '46%',
  },
  liveChatColumnMirror: {
    transform: [{ scaleX: -1 }],
  },
  chatLine: {
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(241, 245, 249, 0.62)',
  },
  chatLineWide: {
    width: '100%',
  },
  chatLineMid: {
    width: '76%',
  },
  chatLineShort: {
    width: '56%',
  },
  textBlock: { minWidth: 0, flexShrink: 1, paddingRight: 6 },
  title: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  subtitle: {
    color: 'rgba(241, 245, 249, 0.88)',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 14,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    color: 'rgba(203, 213, 225, 0.92)',
    fontWeight: '600',
    fontSize: 10,
    letterSpacing: 0.08,
  },
  button: {
    flexShrink: 0,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    alignItems: 'center',
  },
  buttonPressed: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  buttonDisabled: {
    opacity: 0.75,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 0.15,
  },
  infoFab: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 4,
    width: 36,
    height: 36,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  infoFabPressed: {
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
  },
});
