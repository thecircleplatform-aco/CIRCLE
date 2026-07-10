import { Image } from 'expo-image';
import { ChevronLeft, ExternalLink, ShieldCheck, Star, Truck, User } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  MART_CREATOR_LISTINGS,
  formatMartPrice,
  type MartListing,
} from '../../lib/circleMartCatalog';
import { fetchMartListingByIdApi } from '../../lib/martListingsApi';
import { ensureSession } from '../../lib/circleSession';

type Props = {
  listingId: string;
  seedListing?: MartListing | null;
  onBack: () => void;
  onOpenSeller?: (userId: string) => void;
  onOpenCircle?: (circleId: string) => void;
};

export default function MartListingDetailScreen({
  listingId,
  seedListing,
  onBack,
  onOpenSeller,
  onOpenCircle,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [loading, setLoading] = useState(!seedListing);
  const [listing, setListing] = useState<MartListing | null>(seedListing ?? null);
  const [imageIndex, setImageIndex] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await ensureSession();
      const row = await fetchMartListingByIdApi(s.userId, listingId);
      setListing(row);
    } catch {
      const mock = MART_CREATOR_LISTINGS.find((l) => l.id === listingId);
      if (mock) setListing(mock);
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const images = useMemo(() => {
    if (!listing) return [];
    const imgs = listing.images?.length ? listing.images : listing.image ? [listing.image] : [];
    return imgs.filter(Boolean);
  }, [listing]);

  const onBuy = useCallback(() => {
    if (!listing) return;
    if (listing.externalLink) {
      void Linking.openURL(listing.externalLink);
      return;
    }
    Alert.alert(
      t('mart.detail.buyTitle'),
      t('mart.detail.buyBody'),
      [{ text: 'OK' }]
    );
  }, [listing, t]);

  const onShare = useCallback(async () => {
    if (!listing) return;
    const url =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/mart/listing/${listing.id}`
        : listing.externalLink || listing.title;
    try {
      await Share.share({ message: `${listing.title}\n${url}`, url });
    } catch {
      /* cancelled */
    }
  }, [listing]);

  if (loading && !listing) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]}>
        <ActivityIndicator style={{ marginTop: 48 }} color={theme.accent} />
      </SafeAreaView>
    );
  }

  if (!listing) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <ChevronLeft size={28} color={theme.text} />
        </Pressable>
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>{t('mart.empty')}</Text>
      </SafeAreaView>
    );
  }

  const hero = images[imageIndex] || listing.image;
  const showCompare = listing.compareAt != null && listing.compareAt > (listing.price ?? 0);
  const savings =
    showCompare && listing.compareAt != null && listing.price != null
      ? Math.round(((listing.compareAt - listing.price) / listing.compareAt) * 100)
      : 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <ChevronLeft size={28} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]} numberOfLines={1}>
          {t('mart.detail.title')}
        </Text>
        <Pressable onPress={() => void onShare()} hitSlop={12}>
          <Text style={{ color: theme.accent, fontWeight: '700' }}>{t('mart.detail.share')}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.gallery, { backgroundColor: theme.surface }]}>
          {hero ? (
            <Image source={{ uri: hero }} style={styles.heroImage} contentFit="cover" />
          ) : (
            <View style={[styles.heroFallback, { backgroundColor: theme.inputBg }]} />
          )}
          {listing.badge ? (
            <View style={[styles.badge, { backgroundColor: theme.accent }]}>
              <Text style={{ color: theme.accentFg, fontWeight: '800', fontSize: 11 }}>{listing.badge}</Text>
            </View>
          ) : null}
        </View>
        {images.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
            {images.map((uri, i) => (
              <Pressable key={`${uri}-${i}`} onPress={() => setImageIndex(i)}>
                <Image
                  source={{ uri }}
                  style={[
                    styles.thumb,
                    { borderColor: i === imageIndex ? theme.accent : theme.border },
                  ]}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.body}>
          <Text style={[styles.productTitle, { color: theme.text }]}>{listing.title}</Text>
          <View style={styles.ratingRow}>
            <Star size={14} color="#fbbf24" fill="#fbbf24" />
            <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>
              {(listing.rating ?? 4.7).toFixed(1)}
            </Text>
            <Text style={{ color: theme.textMuted }}>
              ({listing.reviewCount ?? 24} {t('mart.detail.reviews')})
            </Text>
            <Text style={{ color: theme.textMuted }}> · {listing.viewCount ?? 0} views</Text>
          </View>

          <View style={styles.priceBlock}>
            <Text style={[styles.priceNow, { color: '#f85606' }]}>{formatMartPrice(listing.price)}</Text>
            {showCompare ? (
              <>
                <Text style={[styles.priceWas, { color: theme.textMuted }]}>
                  ${listing.compareAt!.toFixed(2)}
                </Text>
                {savings > 0 ? (
                  <Text style={[styles.savePct, { color: theme.errorText }]}>-{savings}%</Text>
                ) : null}
              </>
            ) : null}
          </View>

          <View style={[styles.deliveryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Truck size={18} color={theme.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.deliveryTitle, { color: theme.text }]}>{t('mart.detail.deliveryTitle')}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 18 }}>
                {listing.deliveryNote || t('mart.detail.deliveryDefault')}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onBuy}
            style={[styles.buyBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.buyBtnText, { color: theme.accentFg }]}>
              {listing.price && listing.price > 0 ? t('mart.detail.buyNow') : t('mart.detail.getIt')}
            </Text>
          </Pressable>

          <View style={[styles.sellerCard, { borderColor: theme.border }]}>
            <User size={18} color={theme.textMuted} />
            <Pressable
              style={{ flex: 1 }}
              onPress={() => onOpenSeller?.(listing.builderUserId)}
              disabled={!onOpenSeller}
            >
              <Text style={{ color: theme.text, fontWeight: '700' }}>
                {listing.builderName || t('mart.detail.seller')}
              </Text>
              {listing.circleTitle ? (
                <Pressable onPress={() => listing.circleId && onOpenCircle?.(listing.circleId)}>
                  <Text style={{ color: theme.accent, fontSize: 12, marginTop: 2 }}>{listing.circleTitle}</Text>
                </Pressable>
              ) : null}
            </Pressable>
            <ShieldCheck size={18} color={theme.securityPositive} />
          </View>

          <Text style={[styles.sectionHead, { color: theme.text }]}>{t('mart.detail.about')}</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>{listing.description}</Text>

          {listing.tags?.length ? (
            <View style={styles.tags}>
              {listing.tags.map((tag) => (
                <View key={tag} style={[styles.tag, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{tag}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {listing.externalLink ? (
            <Pressable
              onPress={() => void Linking.openURL(listing.externalLink!)}
              style={[styles.linkRow, { borderColor: theme.border }]}
            >
              <ExternalLink size={16} color={theme.accent} />
              <Text style={{ color: theme.accent, fontWeight: '600' }}>{t('mart.detail.openExternal')}</Text>
            </Pressable>
          ) : null}

          <Text style={[styles.finePrint, { color: theme.textMuted }]}>{t('mart.detail.finePrint')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { width: 40, alignItems: 'center' },
  topTitle: { flex: 1, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  scroll: { paddingBottom: 40 },
  gallery: { width: '100%', aspectRatio: 1, maxHeight: 420 },
  heroImage: { width: '100%', height: '100%' },
  heroFallback: { width: '100%', height: '100%' },
  badge: { position: 'absolute', left: 12, top: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  thumbs: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  thumb: { width: 56, height: 56, borderRadius: 8, borderWidth: 2 },
  body: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  productTitle: { fontSize: 22, fontWeight: '800', lineHeight: 28, letterSpacing: -0.3 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  priceBlock: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  priceNow: { fontSize: 28, fontWeight: '900' },
  priceWas: { fontSize: 16, textDecorationLine: 'line-through', fontWeight: '600' },
  savePct: { fontSize: 14, fontWeight: '800' },
  deliveryCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-start',
  },
  deliveryTitle: { fontWeight: '700', marginBottom: 4 },
  buyBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buyBtnText: { fontSize: 16, fontWeight: '800' },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionHead: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  description: { fontSize: 15, lineHeight: 22 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  finePrint: { fontSize: 11, lineHeight: 16, marginTop: 8 },
});
