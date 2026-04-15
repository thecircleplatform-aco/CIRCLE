import React, { useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchPublicHomepageContent,
  trackPublicHomepageEvent,
  type PublicHomepageContent,
} from '../lib/publicHomepageApi';

type Props = {
  onSignIn: () => void;
  onCreateAccount: () => void;
};

export default function PublicHomePage({ onSignIn, onCreateAccount }: Props) {
  const [content, setContent] = useState<PublicHomepageContent | null>(null);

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
        <View style={styles.hero}>
          <Text style={styles.title}>{page?.title || 'Circle'}</Text>
          <Text style={styles.subtitle}>{page?.subtitle || 'Connect faster with your people.'}</Text>
          <Text style={styles.description}>
            {page?.description ||
              'Circle helps you chat, share moments, and jump into real-time conversations from anywhere.'}
          </Text>
          <View style={styles.ctaRow}>
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              onPress={() => {
                void trackPublicHomepageEvent('public_homepage_signin_clicked');
                onSignIn();
              }}
            >
              <Text style={styles.primaryBtnText}>Sign in</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
              onPress={() => {
                void trackPublicHomepageEvent('public_homepage_signup_clicked');
                onCreateAccount();
              }}
            >
              <Text style={styles.secondaryBtnText}>Create account</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Download Circle</Text>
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
              <Text style={styles.linkValue}>{item.url}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Contact us</Text>
          {(page?.contacts || []).map((item) => (
            <Pressable
              key={`${item.type}:${item.value}`}
              style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
              onPress={() => void openUrl(item.url)}
            >
              <Text style={styles.linkLabel}>{item.label}</Text>
              <Text style={styles.linkValue}>{item.value}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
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
  hero: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginTop: 10,
  },
  title: {
    color: '#f8fafc',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#cbd5e1',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  description: {
    color: '#94a3b8',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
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
    borderRadius: 12,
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
    borderRadius: 16,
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
