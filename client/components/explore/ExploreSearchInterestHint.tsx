import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

const FALLBACK_HINTS = [
  'music',
  'tech',
  'art',
  'fitness',
  'gaming',
  'travel',
  'photography',
  'books',
  'film',
  'design',
] as const;

/** One interest label per minute while the field is empty. */
const CYCLE_MS = 60_000;

type Props = {
  interests: string[];
  visible: boolean;
  color: string;
};

export function collectInterestHints(
  interestsLists: (string[] | undefined)[],
  max = 14
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of interestsLists) {
    for (const raw of list || []) {
      const token = String(raw || '').trim();
      if (!token || seen.has(token.toLowerCase())) continue;
      seen.add(token.toLowerCase());
      out.push(token);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export default function ExploreSearchInterestHint({ interests, visible, color }: Props) {
  const pool = useMemo(() => {
    const fromFeed = interests.filter(Boolean);
    if (fromFeed.length >= 3) return fromFeed;
    const merged = [...fromFeed];
    for (const h of FALLBACK_HINTS) {
      if (merged.length >= 10) break;
      if (!merged.some((x) => x.toLowerCase() === h)) merged.push(h);
    }
    return merged;
  }, [interests]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!visible || pool.length < 2) return undefined;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % pool.length);
    }, CYCLE_MS);
    return () => clearInterval(id);
  }, [pool.length, visible]);

  if (!visible || pool.length === 0) return null;

  const hint = pool[index % pool.length] ?? pool[0];

  return (
    <View style={styles.host} pointerEvents="none">
      <Animated.View key={hint} entering={FadeIn.duration(480)} exiting={FadeOut.duration(360)}>
        <Text style={[styles.hint, { color }]} numberOfLines={1}>
          {hint}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 28,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingRight: 4,
  },
  hint: { fontSize: 15, fontWeight: '500', fontStyle: 'italic' },
});
