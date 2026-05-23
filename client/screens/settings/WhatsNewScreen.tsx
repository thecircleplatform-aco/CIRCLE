import { ArrowLeft, ExternalLink } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SETTINGS_SCREEN_SAFE_EDGES } from '../../lib/shellLayout';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { appUiLangToTranslationTarget } from '../../lib/appUiLang';
import { circleBlogPostUrl } from '../../lib/circlePublicLinks';
import { fetchPublicWhatsNew, type PublicWhatsNewItem } from '../../lib/publicWhatsNewApi';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { ShellTheme } from '../../lib/shellTheme';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

function fmtDate(ts: number, locale: string): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export default function WhatsNewScreen({ onBack, theme }: Props) {
  const { t, lang } = useAppUiLocale();
  const dark = theme.mode === 'dark';
  const [items, setItems] = useState<PublicWhatsNewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'refresh') setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const next = await fetchPublicWhatsNew();
      setItems(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const openPost = useCallback((slug: string) => {
    const url = circleBlogPostUrl(slug);
    void Linking.openURL(url).catch(() => {});
  }, []);

  const dateLocale = appUiLangToTranslationTarget(lang);

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(theme.mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={SETTINGS_SCREEN_SAFE_EDGES}>
        <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t('whatsNew.a11y.back')}
          >
            <ArrowLeft size={22} color={theme.icon} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {t('whatsNew.title')}
          </Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load('refresh')}
              tintColor={theme.accent}
            />
          }
        >
          <Text style={[styles.lede, { color: theme.textMuted }]}>{t('whatsNew.lede')}</Text>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : error ? (
            <Text style={[styles.err, { color: theme.errorText }]}>{error}</Text>
          ) : items.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>{t('whatsNew.empty')}</Text>
          ) : (
            items.map((it) => (
              <Pressable
                key={it.slug}
                onPress={() => openPost(it.slug)}
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.borderSubtle,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                <View style={styles.cardTop}>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          it.badge === 'app_update'
                            ? dark
                              ? 'rgba(124,58,237,0.35)'
                              : '#ede9fe'
                            : dark
                              ? 'rgba(14,165,233,0.3)'
                              : '#e0f2fe',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeTxt,
                        {
                          color:
                            it.badge === 'app_update'
                              ? dark
                                ? '#ddd6fe'
                                : '#5b21b6'
                              : dark
                                ? '#7dd3fc'
                                : '#0369a1',
                        },
                      ]}
                    >
                      {it.badge === 'app_update' ? t('whatsNew.badgePinned') : t('whatsNew.badgeRn')}
                    </Text>
                  </View>
                  <Text style={[styles.date, { color: theme.textMuted }]}>
                    {fmtDate(it.publishedAt, dateLocale)}
                  </Text>
                </View>
                <Text style={[styles.postTitle, { color: theme.text }]}>{it.title}</Text>
                {it.excerpt ? (
                  <Text style={[styles.excerpt, { color: theme.textSecondary }]} numberOfLines={4}>
                    {it.excerpt}
                  </Text>
                ) : null}
                <View style={styles.openRow}>
                  <ExternalLink size={16} color={theme.accent} strokeWidth={2.2} />
                  <Text style={[styles.openTxt, { color: theme.accent }]}>{t('whatsNew.readOnWeb')}</Text>
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: -0.2, textAlign: 'center' },
  spacer: { width: 40 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32, gap: 12 },
  lede: { fontSize: 14, fontWeight: '500', lineHeight: 21, marginBottom: 4 },
  center: { paddingVertical: 40, alignItems: 'center' },
  err: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  empty: { fontSize: 15, fontWeight: '500', textAlign: 'center', marginTop: 24 },
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeTxt: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  date: { fontSize: 12, fontWeight: '600' },
  postTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, lineHeight: 22 },
  excerpt: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  openTxt: { fontSize: 14, fontWeight: '700' },
});
