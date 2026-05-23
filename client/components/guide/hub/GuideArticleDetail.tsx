import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import type { GuideArticle } from '../../../lib/guide/guideTypes';
import type { ShellTheme } from '../../../lib/shellTheme';
import GesturePracticeArena from '../onboarding/GesturePracticeArena';
import { TranslationDemo, VoiceAiDemo, SecureDemo } from '../onboarding/OnboardingDemos';
import { GESTURES } from '../../../lib/guide/guideContent';

type Props = {
  article: GuideArticle;
  theme: ShellTheme;
};

export default function GuideArticleDetail({ article, theme }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';

  const interactive =
    article.interactive === 'gestures' ? (
      <GesturePracticeArena active={GESTURES[0]} />
    ) : article.interactive === 'translation' ? (
      <TranslationDemo />
    ) : article.interactive === 'voice' ? (
      <VoiceAiDemo />
    ) : article.interactive === 'secure' ? (
      <SecureDemo />
    ) : null;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Animated.View entering={FadeInDown.duration(280)}>
        <Text style={[styles.title, { color: theme.text }]}>{t(article.titleKey)}</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>{t(article.subtitleKey)}</Text>
      </Animated.View>
      <Animated.View
        entering={FadeInDown.delay(80).duration(300)}
        style={[styles.bodyCard, { backgroundColor: dark ? 'rgba(255,255,255,0.04)' : theme.surface }]}
      >
        <Text style={[styles.body, { color: theme.text }]}>{t(article.bodyKey)}</Text>
      </Animated.View>
      {interactive ? (
        <View style={[styles.demoWrap, { borderColor: theme.borderSubtle }]}>{interactive}</View>
      ) : null}
      <View style={styles.tags}>
        {article.tags.map((tag) => (
          <View key={tag} style={[styles.tag, { backgroundColor: dark ? 'rgba(34,158,217,0.15)' : '#e0f2fe' }]}>
            <Text style={[styles.tagText, { color: theme.accent }]}>{tag}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, lineHeight: 30 },
  sub: { marginTop: 6, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  bodyCard: { marginTop: 16, padding: 16, borderRadius: 12 },
  body: { fontSize: 15, lineHeight: 24, fontWeight: '500' },
  demoWrap: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 160,
    overflow: 'hidden',
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  tagText: { fontSize: 11, fontWeight: '600' },
});
