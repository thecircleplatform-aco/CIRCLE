import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  checkPublicCircleHandle,
  listAvailableHandleSuggestions,
  normalizePublicCircleSlug,
} from '../../lib/circleStudioPublicWizard';

type Props = {
  draft: string;
  circleName: string;
  userId: string;
  darkMode?: boolean;
  onPick: (slug: string) => void;
};

type Status = 'idle' | 'checking' | 'available' | 'unavailable';

export function CircleStudioWizardHandlePanel({
  draft,
  circleName,
  userId,
  darkMode = false,
  onPick,
}: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [reason, setReason] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const slug = normalizePublicCircleSlug(draft);
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const chipBg = darkMode ? '#2c2c2e' : '#ffffff';
  const chipBorder = darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)';
  const chipText = darkMode ? '#e2e8f0' : '#0f172a';

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        if (!slug || slug.length < 3) {
          if (!cancelled) {
            setStatus('idle');
            setReason(null);
            const initial = await listAvailableHandleSuggestions(userId, circleName);
            setSuggestions(initial);
          }
          return;
        }

        if (!cancelled) {
          setStatus('checking');
          setReason(null);
        }

        const check = await checkPublicCircleHandle(userId, slug);
        if (cancelled) return;

        if (check.ok) {
          setStatus('available');
          setReason(null);
          setSuggestions([]);
          return;
        }

        setStatus('unavailable');
        setReason(check.reason ?? 'That handle is not available.');
        const alts = await listAvailableHandleSuggestions(userId, slug || circleName);
        setSuggestions(alts.filter((s) => s !== slug));
      })();
    }, 380);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [circleName, slug, userId, draft]);

  const showSuggestions = suggestions.length > 0;
  const suggestionsTitle =
    status === 'unavailable'
      ? 'Try one of these instead'
      : 'Suggested handles';

  return (
    <View style={styles.wrap}>
      {status === 'checking' ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color="#2481CC" />
          <Text style={[styles.statusText, { color: muted }]}>Checking availability…</Text>
        </View>
      ) : null}
      {status === 'available' ? (
        <Text style={[styles.statusOk, { color: '#22c55e' }]}>@{slug}.circle is available</Text>
      ) : null}
      {status === 'unavailable' && reason ? (
        <Text style={[styles.statusBad, { color: '#ef4444' }]}>{reason}</Text>
      ) : null}

      {showSuggestions ? (
        <View style={styles.suggestBlock}>
          <Text style={[styles.suggestTitle, { color: muted }]}>{suggestionsTitle}</Text>
          <View style={styles.chips}>
            {suggestions.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={`Use handle @${item}.circle`}
                onPress={() => onPick(item)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: chipBg, borderColor: chipBorder, opacity: pressed ? 0.82 : 1 },
                ]}
              >
                <Text style={[styles.chipText, { color: chipText }]}>@{item}.circle</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    gap: 8,
    alignSelf: 'stretch',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusOk: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 2,
  },
  statusBad: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    paddingHorizontal: 2,
  },
  suggestBlock: {
    gap: 6,
    alignSelf: 'stretch',
  },
  suggestTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
    paddingHorizontal: 2,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
