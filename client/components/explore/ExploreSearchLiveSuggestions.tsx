import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { DiscoverCircle, DiscoverableDmUser } from '../../lib/circleSpacesApi';

type Props = {
  query: string;
  segment: 'people' | 'circles';
  circles: DiscoverCircle[];
  users: DiscoverableDmUser[];
  visible: boolean;
  onPick: (text: string) => void;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  borderColor: string;
  surfaceColor: string;
};

function tokenize(text: string): string[] {
  return text
    .split(/[\s,•|/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

function buildSuggestions(
  query: string,
  segment: 'people' | 'circles',
  circles: DiscoverCircle[],
  users: DiscoverableDmUser[]
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    const label = raw.trim();
    if (label.length < 1) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    if (!key.includes(q) && !q.split(/\s+/).every((t) => key.includes(t))) return;
    seen.add(key);
    out.push(label);
  };

  if (segment === 'circles') {
    for (const c of circles) {
      push(c.title);
      push(c.slug.replace(/-/g, ' '));
      for (const bit of tokenize(c.rulesText || '')) push(bit);
      if (out.length >= 10) break;
    }
  } else {
    for (const u of users) {
      push(u.displayName);
      for (const interest of u.interests || []) push(interest);
      if (out.length >= 10) break;
    }
  }

  return out.slice(0, 8);
}

export default function ExploreSearchLiveSuggestions({
  query,
  segment,
  circles,
  users,
  visible,
  onPick,
  textColor,
  mutedColor,
  accentColor,
  borderColor,
  surfaceColor,
}: Props) {
  const suggestions = useMemo(
    () => buildSuggestions(query, segment, circles, users),
    [circles, query, segment, users]
  );

  if (!visible || query.trim().length < 1 || suggestions.length === 0) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(120)}
      style={[styles.host, { backgroundColor: surfaceColor, borderColor }]}
    >
      {suggestions.map((label) => (
        <Pressable
          key={label}
          onPress={() => onPick(label)}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.82 }]}
        >
          <Text style={[styles.label, { color: textColor }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[styles.go, { color: accentColor }]}>↵</Text>
        </Pressable>
      ))}
      <Text style={[styles.hint, { color: mutedColor }]}>
        {segment === 'circles' ? 'Circles matching your search' : 'People & interests'}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  label: { flex: 1, fontSize: 14, fontWeight: '600' },
  go: { fontSize: 15, fontWeight: '800' },
  hint: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 12,
    paddingBottom: 6,
    paddingTop: 2,
  },
});
