import { ArrowLeft, Search, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCatalogItem } from '../../lib/circleCatalogApi';
import { isMartMiniCircleKind, miniCircleVisual } from '../../lib/martMiniCircleCatalog';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';

type Props = {
  catalogItems: CircleCatalogItem[];
  trendingItems: CircleCatalogItem[];
  recentItems: CircleCatalogItem[];
  onBack: () => void;
  onSelectItem: (item: CircleCatalogItem) => void;
};

const BROAD_TOPICS = [
  'AI',
  'Productivity',
  'Security',
  'Family',
  'Study',
  'Notes',
  'Reminders',
  'Translate',
  'Personal',
] as const;

function publisherName(item: CircleCatalogItem): string {
  return item.publisherDisplayName?.trim() || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName;
}

function itemMatchesQuery(item: CircleCatalogItem, q: string): boolean {
  const tag = miniCircleVisual(item.kind).tag;
  const hay = `${item.title} ${item.description} ${item.slug} ${tag}`.toLowerCase();
  return hay.includes(q);
}

function topicMatchesQuery(topic: string, q: string, items: CircleCatalogItem[]): boolean {
  const t = topic.toLowerCase();
  if (t.includes(q)) return true;
  return items.some((item) => itemMatchesQuery(item, q) && miniCircleVisual(item.kind).tag.toLowerCase().includes(t));
}

export default function MartSearchScreen({
  catalogItems,
  trendingItems,
  recentItems,
  onBack,
  onSelectItem,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [query, setQuery] = useState('');

  const miniCircles = useMemo(
    () => catalogItems.filter((item) => isMartMiniCircleKind(item.kind)),
    [catalogItems]
  );

  const catalogTopics = useMemo(() => {
    const tags = new Set<string>();
    for (const item of miniCircles) {
      tags.add(miniCircleVisual(item.kind).tag);
    }
    for (const topic of BROAD_TOPICS) {
      tags.add(topic);
    }
    return [...tags].sort((a, b) => a.localeCompare(b));
  }, [miniCircles]);

  const trimmed = query.trim();
  const q = trimmed.toLowerCase();

  const topicSuggestions = useMemo(() => {
    if (!q) return catalogTopics.slice(0, 12);
    return catalogTopics.filter((topic) => topicMatchesQuery(topic, q, miniCircles)).slice(0, 8);
  }, [catalogTopics, miniCircles, q]);

  const circleResults = useMemo(() => {
    if (!q) return [];
    return miniCircles
      .filter((item) => itemMatchesQuery(item, q))
      .sort((a, b) => a.title.localeCompare(b.title))
      .slice(0, 24);
  }, [miniCircles, q]);

  const suggestedCircles = useMemo(() => {
    const pool = recentItems.length ? recentItems : trendingItems.length ? trendingItems : miniCircles;
    const seen = new Set<string>();
    return pool.filter((item) => {
      if (!isMartMiniCircleKind(item.kind) || seen.has(item.kind)) return false;
      seen.add(item.kind);
      return true;
    }).slice(0, 8);
  }, [miniCircles, recentItems, trendingItems]);

  const handleTopicPress = (topic: string) => {
    setQuery(topic);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.searchBarRow, { borderBottomColor: theme.border }]}>
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2.4} />
        </Pressable>
        <View
          style={[
            styles.searchInputWrap,
            styles.searchInputWrapWeb,
            { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
          ]}
        >
          <Search size={16} color={theme.accent} strokeWidth={2.2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            autoFocus
            placeholder={t('mart.searchPlaceholder')}
            placeholderTextColor={theme.placeholder}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.searchInput, styles.searchInputWeb, { color: theme.text }]}
            accessibilityLabel={t('mart.searchPlaceholder')}
          />
          {trimmed ? (
            <Pressable
              onPress={() => setQuery('')}
              style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <X size={14} color={theme.textMuted} strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {topicSuggestions.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              {q ? t('mart.search.relatedTopics') : t('mart.search.topics')}
            </Text>
            <View style={styles.topicWrap}>
              {topicSuggestions.map((topic) => (
                <Pressable
                  key={topic}
                  onPress={() => handleTopicPress(topic)}
                  style={({ pressed }) => [
                    styles.topicChip,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={topic}
                >
                  <Text style={[styles.topicChipText, { color: theme.text }]}>{topic}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {q ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('mart.search.results')}</Text>
            {circleResults.length === 0 ? (
              <Text style={[styles.empty, { color: theme.textMuted }]}>{t('mart.emptySearch')}</Text>
            ) : (
              <View style={styles.resultList}>
                {circleResults.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => onSelectItem(item)}
                    style={({ pressed }) => [
                      styles.resultRow,
                      { borderColor: theme.border, opacity: pressed ? 0.92 : 1 },
                    ]}
                  >
                    <MiniCircleRowAvatar kind={item.kind} size={48} borderColor={theme.listAvatarBorder} />
                    <View style={styles.resultBody}>
                      <View style={styles.resultTitleRow}>
                        <Text style={[styles.resultTitle, { color: theme.text }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <ChannelVerifiedBadge
                          size={13}
                          variant={item.verificationVariant || OFFICIAL_PUBLISHER_FALLBACK.verificationVariant}
                          interactive={false}
                        />
                      </View>
                      <Text style={[styles.resultSub, { color: theme.textMuted }]} numberOfLines={1}>
                        {miniCircleVisual(item.kind).tag} · {publisherName(item)}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : suggestedCircles.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('mart.search.suggested')}</Text>
            <View style={styles.resultList}>
              {suggestedCircles.map((item) => (
                <Pressable
                  key={`${item.id}-suggested`}
                  onPress={() => onSelectItem(item)}
                  style={({ pressed }) => [
                    styles.resultRow,
                    { borderColor: theme.border, opacity: pressed ? 0.92 : 1 },
                  ]}
                >
                  <MiniCircleRowAvatar kind={item.kind} size={48} borderColor={theme.listAvatarBorder} />
                  <View style={styles.resultBody}>
                    <View style={styles.resultTitleRow}>
                      <Text style={[styles.resultTitle, { color: theme.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <ChannelVerifiedBadge
                        size={13}
                        variant={item.verificationVariant || OFFICIAL_PUBLISHER_FALLBACK.verificationVariant}
                        interactive={false}
                      />
                    </View>
                    <Text style={[styles.resultSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {miniCircleVisual(item.kind).tag} · {publisherName(item)}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputWrap: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInputWrapWeb: Platform.select({
    web: { outlineStyle: 'none', outlineWidth: 0 },
    default: {},
  }),
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 0,
    minWidth: 0,
  },
  searchInputWeb: Platform.select({
    web: {
      borderWidth: 0,
      outlineWidth: 0,
      outlineColor: 'transparent',
      boxShadow: 'none',
    },
    default: {},
  }),
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 18,
  },
  section: { gap: 10 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  topicWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  topicChip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  topicChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  resultList: { gap: 10 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resultBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  resultTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  resultTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.15,
  },
  resultSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  empty: {
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 8,
  },
});
