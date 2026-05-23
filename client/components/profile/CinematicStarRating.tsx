import { Star } from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

export type CinematicStarRatingProps = {
  value: number;
  onChange?: (rating: number) => void;
  variant?: 'light' | 'cinematic';
  max?: number;
  size?: number;
  accentColor?: string;
  mutedColor?: string;
};

export function CinematicStarRating({
  value,
  onChange,
  variant = 'light',
  max = 5,
  size = 28,
  accentColor,
  mutedColor,
}: CinematicStarRatingProps) {
  const cinematic = variant === 'cinematic';
  const activeColor = accentColor ?? (cinematic ? '#fbbf24' : '#6366f1');
  const idleColor = mutedColor ?? (cinematic ? 'rgba(51, 65, 85, 0.95)' : '#94a3b8');
  const interactive = typeof onChange === 'function';
  const stars = Array.from({ length: max }, (_, i) => i + 1);

  return (
    <View style={[styles.row, interactive && styles.rowInteractive]}>
      {stars.map((star) => {
        const filled = star <= Math.max(0, Math.min(max, Math.floor(value || 0)));
        const color = filled ? activeColor : idleColor;
        const icon = (
          <View
            style={[
              styles.starWrap,
              filled && cinematic && styles.starWrapGlowCinematic,
              filled && !cinematic && styles.starWrapGlowLight,
            ]}
          >
            <Star
              size={size}
              color={color}
              fill={filled ? color : 'transparent'}
              strokeWidth={filled ? 1.8 : 2}
            />
          </View>
        );

        if (!interactive) {
          return (
            <View key={`star-display-${star}`} style={styles.starHit}>
              {icon}
            </View>
          );
        }

        return (
          <Pressable
            key={`star-${star}`}
            onPress={() => onChange(star)}
            style={({ pressed }) => [styles.starHit, pressed && styles.starHitPressed]}
            accessibilityRole="button"
            accessibilityLabel={`${star} of ${max} stars`}
          >
            {icon}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  rowInteractive: {
    gap: 6,
    marginTop: 4,
    marginBottom: 4,
  },
  starHit: {
    padding: 4,
    borderRadius: 10,
  },
  starHitPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.94 }],
  },
  starWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  starWrapGlowCinematic: {
    ...Platform.select({
      web: {
        filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.55))',
      } as object,
      default: {
        shadowColor: '#fbbf24',
        shadowOpacity: 0.45,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 },
        elevation: 4,
      },
    }),
  },
  starWrapGlowLight: {
    ...Platform.select({
      web: {
        filter: 'drop-shadow(0 0 4px rgba(99, 102, 241, 0.35))',
      } as object,
      default: {
        shadowColor: '#6366f1',
        shadowOpacity: 0.25,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 0 },
        elevation: 2,
      },
    }),
  },
});
