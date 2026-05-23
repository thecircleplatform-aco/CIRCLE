import { Sparkles, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import type { FeatureHint } from '../../../lib/guide/featureHints';
import type { ShellTheme } from '../../../lib/shellTheme';

type Props = {
  hint: FeatureHint;
  theme: ShellTheme;
  onDismiss: () => void;
  onLearnMore?: () => void;
};

export default function FeatureHintBanner({ hint, theme, onDismiss, onLearnMore }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';

  return (
    <Animated.View
      entering={FadeInUp.duration(280)}
      exiting={FadeOutUp.duration(200)}
      style={[
        styles.wrap,
        {
          backgroundColor: dark ? 'rgba(34, 158, 217, 0.18)' : '#e0f2fe',
          borderColor: dark ? 'rgba(34, 158, 217, 0.35)' : '#bae6fd',
        },
      ]}
    >
      <Sparkles size={18} color={theme.accent} strokeWidth={2} />
      <View style={styles.body}>
        <Text style={[styles.title, { color: theme.text }]}>{t(hint.titleKey)}</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>
          {t(hint.bodyKey)}
        </Text>
        {onLearnMore ? (
          <Pressable onPress={onLearnMore} hitSlop={8}>
            <Text style={[styles.link, { color: theme.accent }]}>{t('guide.hint.learnMore')}</Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable onPress={onDismiss} hitSlop={10} accessibilityLabel={t('guide.hint.dismiss')}>
        <X size={18} color={theme.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '700' },
  sub: { marginTop: 2, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  link: { marginTop: 6, fontSize: 12, fontWeight: '700' },
});
