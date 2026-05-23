import { ChevronRight, Ghost, Shield } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { GhostGuidePayload } from '../../lib/agentMessagePayload';
import { resolveGhostGuideForLang } from '../../lib/agentMessagePayload';
import { ghostUiLabels } from '../../lib/ghostModerationUi';
import { GhostCircleGuideModal } from './GhostCircleGuideModal';

type Props = {
  plainText: string;
  guide: GhostGuidePayload;
  time?: string;
  darkMode?: boolean;
  lang?: string | null;
};

export function GhostGuideMessageCard({ plainText, guide, time, darkMode = false, lang }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const float = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const localizedGuide = resolveGhostGuideForLang(guide, lang);
  const fallbacks = ghostUiLabels(localizedGuide.lang || lang);
  const badgeLabel = localizedGuide.badgeLabel || fallbacks.badge;
  const ctaLabel = localizedGuide.ctaLabel || fallbacks.cta;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(float, { toValue: 1, duration: 2400, useNativeDriver: true }),
          Animated.timing(float, { toValue: 0, duration: 2400, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: false }),
          Animated.timing(pulse, { toValue: 0, duration: 1400, useNativeDriver: false }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [float, pulse]);

  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const borderColor = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: darkMode
      ? ['rgba(248, 113, 113, 0.55)', 'rgba(252, 165, 165, 0.95)']
      : ['rgba(220, 38, 38, 0.45)', 'rgba(239, 68, 68, 0.95)'],
  });

  const uiPack = ghostUiLabels(lang);
  const headline = uiPack.replyLead || plainText.split('\n').find((l) => l.trim()) || plainText;

  return (
    <>
      <Animated.View
        style={[
          styles.outer,
          {
            transform: [{ translateY }],
            borderColor: Platform.OS === 'web' ? undefined : borderColor,
          },
        ]}
      >
        <Pressable
          onPress={() => setModalOpen(true)}
          style={({ pressed }) => [
            styles.card,
            darkMode ? styles.cardDark : styles.cardLight,
            pressed && styles.cardPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={ctaLabel}
        >
          <View style={[styles.accentBar, darkMode && styles.accentBarDark]} />
          <View style={styles.cardBody}>
            <View style={styles.topRow}>
              <View style={[styles.iconWrap, darkMode && styles.iconWrapDark]}>
                <Ghost size={20} color={darkMode ? '#fecaca' : '#991b1b'} strokeWidth={2.5} />
              </View>
              <View style={styles.headText}>
                <Text style={[styles.kicker, darkMode && styles.kickerDark]}>{badgeLabel}</Text>
                <Text style={[styles.title, darkMode && styles.titleDark]} numberOfLines={3}>
                  {headline}
                </Text>
              </View>
              {time ? <Text style={[styles.time, darkMode && styles.timeDark]}>{time}</Text> : null}
            </View>
            <View style={[styles.ctaRow, darkMode ? styles.ctaRowDark : styles.ctaRowLight]}>
              <Shield size={16} color={darkMode ? '#fca5a5' : '#b91c1c'} strokeWidth={2.3} />
              <Text style={[styles.ctaText, darkMode && styles.ctaTextDark]}>{ctaLabel}</Text>
              <ChevronRight size={18} color={darkMode ? '#fca5a5' : '#b91c1c'} strokeWidth={2.5} />
            </View>
          </View>
        </Pressable>
      </Animated.View>
      <GhostCircleGuideModal
        visible={modalOpen}
        guide={localizedGuide}
        darkMode={darkMode}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    marginVertical: 8,
    borderRadius: 16,
    borderWidth: 2,
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 14px 36px rgba(127, 29, 29, 0.38), 0 0 0 1px rgba(239, 68, 68, 0.15)',
        }
      : {
          shadowColor: '#7f1d1d',
          shadowOffset: { width: 0, height: 8 },
          shadowRadius: 18,
          elevation: 12,
        }),
  },
  card: {
    borderRadius: 14,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  cardLight: {
    backgroundColor: '#fff1f2',
  },
  cardDark: {
    backgroundColor: '#3f0a0a',
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  accentBar: {
    width: 6,
    backgroundColor: '#dc2626',
  },
  accentBarDark: {
    backgroundColor: '#f87171',
  },
  cardBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(254, 202, 202, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
  },
  iconWrapDark: {
    backgroundColor: 'rgba(127, 29, 29, 0.9)',
    borderColor: 'rgba(252, 165, 165, 0.4)',
  },
  headText: {
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#991b1b',
    marginBottom: 4,
  },
  kickerDark: {
    color: '#fecaca',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
    color: '#7f1d1d',
  },
  titleDark: {
    color: '#fee2e2',
  },
  time: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
    marginTop: 2,
  },
  timeDark: {
    color: '#94a3b8',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  ctaRowLight: {
    backgroundColor: 'rgba(254, 226, 226, 0.9)',
    borderColor: 'rgba(220, 38, 38, 0.35)',
  },
  ctaRowDark: {
    backgroundColor: 'rgba(127, 29, 29, 0.65)',
    borderColor: 'rgba(248, 113, 113, 0.4)',
  },
  ctaText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#b91c1c',
    lineHeight: 18,
  },
  ctaTextDark: {
    color: '#fecaca',
  },
});
