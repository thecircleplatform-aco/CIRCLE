import React, { useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchPublicHomepageContent,
  trackPublicHomepageEvent,
  type PublicHomepageContent,
} from '../lib/publicHomepageApi';
import CircleLogo from '../components/CircleLogo';
import { BRANDED_HEADER_LOGO_SIZE } from '../components/shell/brandedHeaderTokens';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';

type Props = {
  onSignIn: () => void;
  onCreateAccount: () => void;
};

export default function PublicHomePage({ onSignIn, onCreateAccount }: Props) {
  const { t } = useAppUiLocale();
  const [content, setContent] = useState<PublicHomepageContent | null>(null);
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 960;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const next = await fetchPublicHomepageContent();
      if (alive) setContent(next);
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function openUrl(url: string) {
    if (!url || url === '#') return;
    if (Platform.OS === 'web' && url.startsWith('/')) {
      window.history.pushState({}, '', url);
      if (url === '/login') onSignIn();
      if (url === '/signup' || url === '/register') onCreateAccount();
      return;
    }
    await Linking.openURL(url);
  }

  const page = content;
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <CircleLogo size={BRANDED_HEADER_LOGO_SIZE} strokeWidth={3.5} />
              <Text style={styles.brandText}>{page?.title || 'Circle'}</Text>
            </View>
            <View style={styles.topActions}>
              <Pressable
                style={({ pressed }) => [styles.topLinkBtn, pressed && styles.btnPressed]}
                onPress={() => {
                  void trackPublicHomepageEvent('public_homepage_signin_clicked');
                  onSignIn();
                }}
              >
                <Text style={styles.topLinkText}>{t('public.signIn')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.topPrimaryBtn, pressed && styles.btnPressed]}
                onPress={() => {
                  void trackPublicHomepageEvent('public_homepage_signup_clicked');
                  onCreateAccount();
                }}
              >
                <Text style={styles.topPrimaryText}>{t('public.createAccount')}</Text>
              </Pressable>
            </View>
          </View>

          <View style={[styles.main, desktop && styles.mainDesktop]}>
            <View style={[styles.hero, desktop && styles.heroDesktop]}>
              <Text style={styles.kicker}>{t('public.kicker')}</Text>
              <Text style={styles.title}>{page?.subtitle || t('public.subtitle')}</Text>
              <Text style={styles.description}>
                {page?.description ||
                  t('public.description')}
              </Text>

              <View style={styles.pills}>
                <Pill label={t('public.pill.fastChat')} />
                <Pill label={t('public.pill.voiceRooms')} />
                <Pill label={t('public.pill.drops')} />
                <Pill label={t('public.pill.webMobile')} />
              </View>

              <View style={styles.ctaRow}>
                <Pressable
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
                  onPress={() => {
                    void trackPublicHomepageEvent('public_homepage_signup_clicked');
                    onCreateAccount();
                  }}
                >
                  <Text style={styles.primaryBtnText}>{t('public.getStarted')}</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
                  onPress={() => {
                    void trackPublicHomepageEvent('public_homepage_signin_clicked');
                    onSignIn();
                  }}
                >
                  <Text style={styles.secondaryBtnText}>{t('public.alreadyHave')}</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.side, desktop && styles.sideDesktop]}>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t('public.download')}</Text>
                {(page?.downloads || []).map((item) => (
                  <Pressable
                    key={`${item.label}:${item.url}`}
                    style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
                    onPress={() => {
                      void trackPublicHomepageEvent('public_homepage_download_clicked');
                      void openUrl(item.url);
                    }}
                  >
                    <Text style={styles.linkLabel}>{item.label}</Text>
                    <Text style={styles.linkValue} numberOfLines={1}>
                      {item.url}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t('public.contact')}</Text>
                {(page?.contacts || []).map((item) => (
                  <Pressable
                    key={`${item.type}:${item.value}`}
                    style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
                    onPress={() => void openUrl(item.url)}
                  >
                    <Text style={styles.linkLabel}>{item.label}</Text>
                    <Text style={styles.linkValue} numberOfLines={1}>
                      {item.value}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#020617',
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 18,
  },
  container: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingTop: 10,
    gap: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { color: '#e2e8f0', fontWeight: '800', fontSize: 16, letterSpacing: -0.2 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topLinkBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
  },
  topLinkText: { color: '#e2e8f0', fontWeight: '700', fontSize: 13 },
  topPrimaryBtn: { backgroundColor: '#4f46e5', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  topPrimaryText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  main: { gap: 14 },
  mainDesktop: { flexDirection: 'row', alignItems: 'stretch' },
  hero: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 20,
    overflow: 'hidden',
  },
  heroDesktop: { flex: 3, padding: 26 },
  side: { gap: 14 },
  sideDesktop: { flex: 2 },
  kicker: {
    color: 'rgba(148, 163, 184, 0.9)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    color: '#f8fafc',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: 10,
  },
  subtitle: {
    color: '#cbd5e1',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  description: {
    color: '#94a3b8',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  pill: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.22)',
    backgroundColor: 'rgba(2, 6, 23, 0.4)',
  },
  pillText: { color: '#cbd5e1', fontWeight: '700', fontSize: 12 },
  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 18,
  },
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 140,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  secondaryBtn: {
    backgroundColor: 'rgba(30, 41, 59, 1)',
    borderColor: 'rgba(148, 163, 184, 0.4)',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: 'rgba(10, 16, 32, 0.7)',
    borderColor: 'rgba(148, 163, 184, 0.22)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
  },
  sectionTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
  linkRow: {
    paddingVertical: 10,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
    borderBottomWidth: 1,
  },
  linkRowPressed: {
    opacity: 0.9,
  },
  linkLabel: {
    color: '#cbd5e1',
    fontWeight: '700',
    fontSize: 13,
  },
  linkValue: {
    color: '#93c5fd',
    fontSize: 13,
    marginTop: 4,
  },
  btnPressed: {
    opacity: 0.92,
  },
});
