import * as Clipboard from 'expo-clipboard';
import { ChevronLeft, Copy } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Alert,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';

import { BlurChrome } from '../components/ui/BlurChrome';
import { fetchUserPublicProfileApi, type PublicUserProfile } from '../lib/circleSpacesApi';
import { userProfileShareLink } from '../lib/circleShareLink';
import { ensureSession } from '../lib/circleSession';

export type UserAccountShareScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

export default function UserAccountShareScreen({
  targetUserId,
  darkMode = false,
  onBack,
}: UserAccountShareScreenProps) {
  const bg = '#060714';
  const text = '#f5f7ff';
  const muted = '#b8c1e8';
  const border = 'rgba(146, 164, 255, 0.45)';
  const surface = 'rgba(20, 24, 52, 0.86)';
  const accent = '#45f2ff';

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const shareUrl = useMemo(() => userProfileShareLink(targetUserId), [targetUserId]);

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoop.start();
    return () => {
      pulseLoop.stop();
    };
  }, [pulseAnim]);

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
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <View pointerEvents="none" style={styles.bgLayer}>
        <View style={styles.neonBandTop} />
        <View style={styles.neonBandBottom} />
        <Animated.View
          style={[
            styles.neonBandCenter,
            {
              opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.85] }),
              transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1.02] }) }],
            },
          ]}
        />
      </View>
      <BlurChrome
        intensity={48}
        tint="dark"
        style={[styles.header, { borderBottomColor: 'rgba(121, 92, 255, 0.6)' }]}
      >
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
        >
          <ChevronLeft color={text} size={28} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: text }]} numberOfLines={1}>
          Share profile
        </Text>
        <View style={styles.headerSpacer} />
      </BlurChrome>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={accent} size="large" />
          </View>
        ) : err ? (
          <Text style={[styles.err, { color: darkMode ? '#fecaca' : '#b91c1c' }]}>{err}</Text>
        ) : (
          <>
            <Text style={[styles.heroName, { color: text }]} numberOfLines={2}>
              {displayName}
            </Text>
            <Text style={[styles.heroHandle, { color: muted }]} numberOfLines={1}>
              @{handle}
            </Text>

            <Text style={[styles.section, { color: muted }]}>Share pass</Text>
            <BlurChrome
              intensity={60}
              tint="dark"
              style={[
                styles.card,
                {
                  backgroundColor: surface,
                  borderColor: border,
                  transform: [
                    { translateY: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
                    { scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) },
                  ],
                },
              ]}
            >
              <View style={styles.cardSheenTop} />
              <View style={styles.cardSheenBottom} />
              <View style={styles.cardHead}>
                <Text style={[styles.cardBrand, { color: '#cfd8ff' }]}>CIRCLE PASS</Text>
                <View style={[styles.avatarBadge, { backgroundColor: 'rgba(122, 92, 255, 0.35)' }]}>
                  <Text style={[styles.avatarBadgeText, { color: text }]}>{initials}</Text>
                </View>
              </View>
              <View style={styles.cardInfoRow}>
                <View style={styles.cardInfoCol}>
                  <Text style={[styles.cardLabel, { color: muted }]}>Name</Text>
                  <Text style={[styles.cardValue, { color: text }]} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={[styles.cardLabel, styles.cardLabelGap, { color: muted }]}>Circle ID</Text>
                  <Text style={[styles.cardValue, { color: text }]} numberOfLines={1}>
                    @{handle}
                  </Text>
                </View>
                <View style={[styles.qrWrap, { backgroundColor: '#f8fbff' }]}>
                  <QRCode value={shareUrl} size={132} color="#171a34" backgroundColor="transparent" />
                </View>
              </View>
              <Text style={[styles.linkText, { color: text }]} selectable numberOfLines={2}>
                {shareUrl}
              </Text>
              <Pressable
                onPress={() => void onCopyLink()}
                style={({ pressed }) => [
                  styles.copyRow,
                  {
                    backgroundColor: 'rgba(38, 48, 98, 0.78)',
                    borderColor: border,
                    opacity: pressed ? 0.84 : 1,
                  },
                ]}
              >
                <Copy size={18} color={text} strokeWidth={2.2} />
                <Text style={[styles.copyLabel, { color: text }]}>Copy profile link</Text>
              </Pressable>
              <Text style={[styles.qrHint, { color: muted }]}>
                Scan to open this profile{profile?.isSelf ? ' (your account)' : ''}
              </Text>
            </BlurChrome>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, position: 'relative' },
  bgLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  neonBandTop: {
    position: 'absolute',
    top: -10,
    left: -30,
    right: -30,
    height: 200,
    backgroundColor: 'rgba(132, 0, 255, 0.24)',
    transform: [{ rotate: '-4deg' }],
  },
  neonBandCenter: {
    position: 'absolute',
    top: 190,
    left: -20,
    right: -20,
    height: 220,
    backgroundColor: 'rgba(161, 86, 255, 0.2)',
    transform: [{ rotate: '3deg' }],
  },
  neonBandBottom: {
    position: 'absolute',
    bottom: -40,
    left: -20,
    right: -20,
    height: 260,
    backgroundColor: 'rgba(69, 242, 255, 0.16)',
    transform: [{ rotate: '-3deg' }],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    backgroundColor: 'rgba(11, 14, 35, 0.62)',
  },
  backBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.4,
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
    letterSpacing: 0.8,
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(20, 24, 52, 0.55)',
    shadowColor: '#a156ff',
    shadowOpacity: 0.26,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  cardSheenTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 72,
    backgroundColor: 'rgba(209, 180, 255, 0.1)',
  },
  cardSheenBottom: {
    position: 'absolute',
    bottom: -10,
    left: 0,
    right: 0,
    height: 88,
    backgroundColor: 'rgba(69, 242, 255, 0.08)',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  cardBrand: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  avatarBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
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
    letterSpacing: 0.5,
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
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  qrWrap: {
    width: 146,
    height: 146,
    borderRadius: 18,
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
