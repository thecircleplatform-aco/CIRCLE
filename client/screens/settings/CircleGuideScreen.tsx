import { ArrowLeft, BookOpen, ChevronRight, Hand, PlayCircle, Sparkles } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SETTINGS_SCREEN_SAFE_EDGES } from '../../lib/shellLayout';
import Animated, { FadeInDown } from 'react-native-reanimated';

import GuideArticleDetail from '../../components/guide/hub/GuideArticleDetail';
import GuideSearchBar from '../../components/guide/hub/GuideSearchBar';
import CircleIntroductionExperience from '../../components/guide/onboarding/CircleIntroductionExperience';
import GesturePracticeArena from '../../components/guide/onboarding/GesturePracticeArena';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import {
  GESTURES,
  GUIDE_ARTICLES,
  GUIDE_CATEGORIES,
  GUIDE_RELEASE_NOTES,
  articlesForCategory,
  searchGuideArticles,
} from '../../lib/guide/guideContent';
import { resetIntroForReplay } from '../../lib/guide/guideStorage';
import type { GuideArticle, GuideCategoryId } from '../../lib/guide/guideTypes';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { ShellTheme } from '../../lib/shellTheme';
import { spacing } from '../../src/shared/theme/tokens';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

type ViewMode = 'hub' | 'article' | 'category' | 'releases' | 'gestures';

export default function CircleGuideScreen({ onBack, theme }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ViewMode>('hub');
  const [selectedArticle, setSelectedArticle] = useState<GuideArticle | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<GuideCategoryId | null>(null);
  const [introReplay, setIntroReplay] = useState(false);

  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    const articles = searchGuideArticles(query);
    const q = query.toLowerCase();
    const matched = articles.filter((a) => {
      const title = t(a.titleKey).toLowerCase();
      const sub = t(a.subtitleKey).toLowerCase();
      const body = t(a.bodyKey).toLowerCase();
      return title.includes(q) || sub.includes(q) || body.includes(q) || a.tags.some((tag) => tag.includes(q));
    });
    return matched.length ? matched : articles;
  }, [query, t]);

  const openArticle = useCallback((article: GuideArticle) => {
    setSelectedArticle(article);
    setMode('article');
  }, []);

  const headerTitle =
    mode === 'article' && selectedArticle
      ? t(selectedArticle.titleKey)
      : mode === 'category' && selectedCategory
        ? t(GUIDE_CATEGORIES.find((c) => c.id === selectedCategory)?.titleKey ?? 'guide.title')
        : mode === 'releases'
          ? t('guide.whatsNew')
          : mode === 'gestures'
            ? t('guide.gesturesSection')
            : t('guide.title');

  const goBackInternal = useCallback(() => {
    if (mode === 'hub') {
      onBack();
      return;
    }
    setMode('hub');
    setSelectedArticle(null);
    setSelectedCategory(null);
  }, [mode, onBack]);

  if (introReplay) {
    return (
      <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setIntroReplay(false)}>
        <CircleIntroductionExperience
          onComplete={async () => {
            setIntroReplay(false);
          }}
          onSkipAll={async () => {
            setIntroReplay(false);
          }}
        />
      </Modal>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(theme.mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={SETTINGS_SCREEN_SAFE_EDGES}>
        <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
          <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={goBackInternal}>
            <ArrowLeft size={22} color={theme.icon} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.topTitle, { color: theme.text }]} numberOfLines={1}>
            {headerTitle}
          </Text>
          <View style={styles.iconBtn} />
        </View>

        {mode === 'article' && selectedArticle ? (
          <GuideArticleDetail article={selectedArticle} theme={theme} />
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {mode === 'hub' ? (
              <>
                <Text style={[styles.heroTitle, { color: theme.text }]}>{t('guide.heroTitle')}</Text>
                <Text style={[styles.heroSub, { color: theme.textMuted }]}>{t('guide.heroSub')}</Text>

                <GuideSearchBar
                  theme={theme}
                  value={query}
                  onChange={setQuery}
                  placeholder={t('guide.searchPlaceholder')}
                />

                {searchResults ? (
                  <View style={styles.section}>
                    <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('guide.searchResults')}</Text>
                    {searchResults.length === 0 ? (
                      <Text style={{ color: theme.textMuted }}>{t('guide.searchEmpty')}</Text>
                    ) : (
                      searchResults.map((a) => (
                        <ArticleRow key={a.id} article={a} theme={theme} t={t} onPress={() => openArticle(a)} />
                      ))
                    )}
                  </View>
                ) : (
                  <>
                    <QuickActions
                      theme={theme}
                      t={t}
                      onReplay={async () => {
                        await resetIntroForReplay();
                        setIntroReplay(true);
                      }}
                      onGestures={() => setMode('gestures')}
                      onReleases={() => setMode('releases')}
                    />

                    <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('guide.categories')}</Text>
                    <View style={styles.catGrid}>
                      {GUIDE_CATEGORIES.map((cat, i) => (
                        <Animated.View key={cat.id} entering={FadeInDown.delay(i * 40).duration(280)} style={styles.catCell}>
                          <Pressable
                            style={({ pressed }) => [
                              styles.catCard,
                              { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
                              pressed && { opacity: 0.9 },
                            ]}
                            onPress={() => {
                              setSelectedCategory(cat.id);
                              setMode('category');
                            }}
                          >
                            <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                            <Text style={[styles.catTitle, { color: theme.text }]} numberOfLines={2}>
                              {t(cat.titleKey)}
                            </Text>
                            <Text style={[styles.catSub, { color: theme.textMuted }]} numberOfLines={2}>
                              {t(cat.subtitleKey)}
                            </Text>
                          </Pressable>
                        </Animated.View>
                      ))}
                    </View>

                    <Text style={[styles.sectionLabel, { color: theme.accent, marginTop: spacing.lg }]}>
                      {t('guide.featured')}
                    </Text>
                    {GUIDE_ARTICLES.filter((a) => a.isNew)
                      .slice(0, 3)
                      .map((a) => (
                        <ArticleRow key={a.id} article={a} theme={theme} t={t} onPress={() => openArticle(a)} />
                      ))}
                  </>
                )}
              </>
            ) : null}

            {mode === 'category' && selectedCategory ? (
              <View style={styles.section}>
                {articlesForCategory(selectedCategory).map((a) => (
                  <ArticleRow key={a.id} article={a} theme={theme} t={t} onPress={() => openArticle(a)} />
                ))}
              </View>
            ) : null}

            {mode === 'releases' ? (
              <View style={styles.section}>
                {GUIDE_RELEASE_NOTES.map((note) => (
                  <View
                    key={note.id}
                    style={[styles.releaseCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
                  >
                    <View style={styles.releaseHead}>
                      <Text style={[styles.releaseVer, { color: theme.accent }]}>v{note.version}</Text>
                      <Text style={[styles.releaseDate, { color: theme.textMuted }]}>{note.date}</Text>
                    </View>
                    <Text style={[styles.releaseTitle, { color: theme.text }]}>{t(note.titleKey)}</Text>
                    <Text style={[styles.releaseSummary, { color: theme.textMuted }]}>{t(note.summaryKey)}</Text>
                    {note.highlightKeys.map((hk) => (
                      <Text key={hk} style={[styles.releaseBullet, { color: theme.text }]}>
                        · {t(hk)}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            ) : null}

            {mode === 'gestures' ? (
              <GestureHandlerRootView
                style={[styles.demoFull, { backgroundColor: dark ? '#0f172a' : '#1e293b', borderRadius: 12, padding: 8 }]}
              >
                <GesturePracticeArena active={GESTURES[0]} />
              </GestureHandlerRootView>
            ) : null}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}

function QuickActions({
  theme,
  t,
  onReplay,
  onGestures,
  onReleases,
}: {
  theme: ShellTheme;
  t: (k: string) => string;
  onReplay: () => void;
  onGestures: () => void;
  onReleases: () => void;
}) {
  const items = [
    { icon: PlayCircle, label: t('guide.replayIntro'), onPress: onReplay, color: '#229ED9' },
    { icon: Hand, label: t('guide.gesturesSection'), onPress: onGestures, color: '#7c3aed' },
    { icon: Sparkles, label: t('guide.whatsNew'), onPress: onReleases, color: '#ea580c' },
  ];
  return (
    <View style={styles.quickRow}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          style={({ pressed }) => [
            styles.quickCard,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
            pressed && { opacity: 0.9 },
          ]}
          onPress={item.onPress}
        >
          <item.icon size={22} color={item.color} strokeWidth={2} />
          <Text style={[styles.quickLabel, { color: theme.text }]} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ArticleRow({
  article,
  theme,
  t,
  onPress,
}: {
  article: GuideArticle;
  theme: ShellTheme;
  t: (k: string) => string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.articleRow,
        { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        pressed && { opacity: 0.92 },
      ]}
      onPress={onPress}
    >
      <View style={[styles.articleIcon, { backgroundColor: theme.mode === 'dark' ? 'rgba(34,158,217,0.2)' : '#e0f2fe' }]}>
        <BookOpen size={18} color={theme.accent} />
      </View>
      <View style={styles.articleBody}>
        <Text style={[styles.articleTitle, { color: theme.text }]} numberOfLines={1}>
          {t(article.titleKey)}
          {article.isNew ? ' ✦' : ''}
        </Text>
        <Text style={[styles.articleSub, { color: theme.textMuted }]} numberOfLines={2}>
          {t(article.subtitleKey)}
        </Text>
      </View>
      <ChevronRight size={18} color={theme.profileChevron} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 48 },
  heroTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  heroSub: { marginTop: 6, marginBottom: 16, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  section: { marginTop: 8 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 2,
  },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  quickCard: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
    minHeight: 88,
  },
  quickLabel: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catCell: { width: '47%' },
  catCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 100,
  },
  catDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 8 },
  catTitle: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  catSub: { marginTop: 4, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  articleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  articleIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  articleBody: { flex: 1, minWidth: 0 },
  articleTitle: { fontSize: 15, fontWeight: '600' },
  articleSub: { marginTop: 2, fontSize: 12, lineHeight: 16 },
  releaseCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  releaseHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  releaseVer: { fontSize: 13, fontWeight: '800' },
  releaseDate: { fontSize: 12, fontWeight: '500' },
  releaseTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  releaseSummary: { fontSize: 13, lineHeight: 19, marginBottom: 8 },
  releaseBullet: { fontSize: 13, lineHeight: 20, fontWeight: '500' },
  demoFull: { marginTop: 8, overflow: 'hidden' },
});
