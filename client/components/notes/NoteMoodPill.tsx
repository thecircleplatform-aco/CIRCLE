import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { getNoteMoodPresetByActivity } from '../../lib/notesApi';
import { getNoteMoodLucideIcon } from '../../lib/notesMoodIcons';
import { radius, spacing } from '../../src/shared/theme/tokens';
import { notesPalette } from './notesTheme';

type Props = {
  activity?: string;
  label?: string;
  emoji?: string;
  darkMode?: boolean;
};

export default function NoteMoodPill({ activity, label, emoji, darkMode = false }: Props) {
  const { theme } = useShellTheme();
  const c = notesPalette(theme, darkMode);
  const preset = getNoteMoodPresetByActivity(activity);
  const displayLabel = activity || label;
  if (!displayLabel) return null;

  const MoodIcon = preset ? getNoteMoodLucideIcon(preset.iconKey) : null;
  const displayEmoji = emoji || preset?.emoji;

  return (
    <View style={[styles.pill, { backgroundColor: c.moodChip, borderColor: c.border }]}>
      {MoodIcon ? <MoodIcon size={14} color={c.accent} strokeWidth={2.2} /> : null}
      <Text style={[styles.label, { color: c.accent }]} numberOfLines={1}>
        {displayLabel}
      </Text>
      {displayEmoji ? <Text style={styles.emojiAccent}>{displayEmoji}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  label: { fontSize: 12, fontWeight: '700' },
  emojiAccent: { fontSize: 11, opacity: 0.85 },
});
