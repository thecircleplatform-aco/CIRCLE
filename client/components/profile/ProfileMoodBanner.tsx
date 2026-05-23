import { Smile } from 'lucide-react-native';
import React, { useId } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { youHomeCardElevation, youHomeCardSurface } from '../../lib/youHomeNeumorphic';

type Props = {
  onPress?: () => void;
  title?: string;
  subtitle?: string;
};

export default function ProfileMoodBanner({
  onPress,
  title = "You're in a good mood!",
  subtitle = 'Keep sharing, keep connecting.',
}: Props) {
  const { theme } = useShellTheme();
  const gradId = `moodRing-${useId().replace(/:/g, '')}`;
  const outer = 52;
  const cx = outer / 2;

  const body = (
    <View
      style={[
        styles.card,
        youHomeCardSurface(theme),
        ...youHomeCardElevation(theme),
      ]}
    >
      <View style={styles.iconWrap}>
        <Svg width={outer} height={outer}>
          <Defs>
            <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#38bdf8" />
              <Stop offset="55%" stopColor="#818cf8" />
              <Stop offset="100%" stopColor="#c084fc" />
            </LinearGradient>
          </Defs>
          <Circle cx={cx} cy={cx} r={24} fill={`url(#${gradId})`} />
        </Svg>
        <View style={[styles.iconInner, { backgroundColor: theme.mode === 'dark' ? '#0f172a' : theme.bg }]}>
          <Smile size={24} color="#38bdf8" strokeWidth={2.2} />
        </View>
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
    </View>
  );

  if (!onPress) return body;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.92 }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 20,
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconInner: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: 800,
    letterSpacing: -0.25,
  },
  sub: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
});
