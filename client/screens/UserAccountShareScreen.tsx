import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Copy } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';

import { fetchUserPublicProfileApi, type PublicUserProfile } from '../lib/circleSpacesApi';
import { userProfileShareLink } from '../lib/circleShareLink';
import { ensureSession } from '../lib/circleSession';

const C = {
  page: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  surface: '#ffffff',
  inputTint: '#f8fafc',
} as const;

export type UserAccountShareScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

export default function UserAccountShareScreen({ targetUserId, onBack }: UserAccountShareScreenProps) {
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const shareUrl = useMemo(() => userProfileShareLink(targetUserId), [targetUserId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setLoading(true);
        setErr(null);
        const p = await fetchUserPublicProfileApi(s.userId, targetUserId);
        if (!cancelled) {
          setProfile(p);
        }
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : String(e));
          setProfile(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  const onCopyLink = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(shareUrl);
      if (Platform.OS === 'web') {
        Alert.alert('Copied', 'Profile link copied to the clipboard.');
      } else {
        Alert.alert('Copied', 'Profile link copied.');
      }
    } catch {
      Alert.alert('Copy', 'Could not copy to the clipboard.');
    }
  }, [shareUrl]);

  const displayName = profile?.displayName?.trim() || 'Circle member';
  const handle = profile?.circleId?.trim() || '…';
  const initials = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return 'CM';
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }, [displayName]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: C.page }]} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <View style={[styles.header, { backgroundColor: C.page, borderBottomColor: C.border }]}>
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
        >
          <ChevronLeft color={C.text} size={28} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: C.text }]} numberOfLines={1}>
          Share profile
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color="#334155" size="large" />
          </View>
        ) : err ? (
          <Text style={styles.err}>{err}</Text>
        ) : (
          <>
            <Text style={[styles.heroName, { color: C.text }]} numberOfLines={2}>
              {displayName}
            </Text>
            <Text style={[styles.heroHandle, { color: C.muted }]} numberOfLines={1}>
              @{handle}
            </Text>

            <Text style={[styles.section, { color: C.muted }]}>Share pass</Text>
            <View
              nativeID="id.bankcard"
              style={[
                styles.card,
                { backgroundColor: C.surface, borderColor: C.border, ...Platform.select({ web: { boxShadow: '0 1px 3px rgba(0,0,0,0.08)' } }) },
              ]}
            >
              <View style={styles.cardHead}>
                <Text style={[styles.cardBrand, { color: C.muted }]}>CIRCLE PASS</Text>
                <View style={[styles.avatarBadge, { backgroundColor: C.inputTint, borderColor: C.border, borderWidth: 1 }]}>
                  <Text style={[styles.avatarBadgeText, { color: C.text }]}>{initials}</Text>
                </View>
              </View>
              <View style={styles.cardInfoRow}>
                <View style={styles.cardInfoCol}>
                  <Text style={[styles.cardLabel, { color: C.muted }]}>Name</Text>
                  <Text style={[styles.cardValue, { color: C.text }]} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={[styles.cardLabel, styles.cardLabelGap, { color: C.muted }]}>Circle ID</Text>
                  <Text style={[styles.cardValue, { color: C.text }]} numberOfLines={1}>
                    @{handle}
                  </Text>
                </View>
                <View style={[styles.qrWrap, { backgroundColor: C.page, borderColor: C.border, borderWidth: 1 }]}>
                  <QRCode value={shareUrl} size={132} color={C.text} backgroundColor="transparent" />
                </View>
              </View>
              <Text style={[styles.linkText, { color: C.text }]} selectable numberOfLines={2}>
                {shareUrl}
              </Text>
              <Pressable
                onPress={() => void onCopyLink()}
                style={({ pressed }) => [
                  styles.copyRow,
                  {
                    backgroundColor: C.inputTint,
                    borderColor: C.border,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                <Copy size={18} color={C.text} strokeWidth={2.2} />
                <Text style={[styles.copyLabel, { color: C.text }]}>Copy profile link</Text>
              </Pressable>
              <Text style={[styles.qrHint, { color: C.muted }]}>
                Scan to open this profile{profile?.isSelf ? ' (your account)' : ''}
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.page },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  backBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerSpacer: { width: 36 },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 52,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  err: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    color: '#b91c1c',
  },
  heroName: {
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  heroHandle: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 24,
  },
  section: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 18,
    ...Platform.select({
      android: { elevation: 2 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      default: {},
    }),
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  cardBrand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  avatarBadge: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadgeText: {
    fontSize: 15,
    fontWeight: '800',
  },
  cardInfoRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  cardInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  cardLabelGap: {
    marginTop: 12,
  },
  cardValue: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: '800',
  },
  linkText: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  copyRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  qrWrap: {
    width: 146,
    height: 146,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrHint: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});
