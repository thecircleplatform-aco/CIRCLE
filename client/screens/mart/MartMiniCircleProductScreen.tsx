import { Image } from 'expo-image';
import {
  ChevronLeft,
  MessageCircle,
  RefreshCw,
  Send,
  Shield,
  Star,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import MartProductGallerySlide from '../../components/mart/MartProductGallerySlide';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';

import { useShellTheme } from '../../contexts/ShellThemeContext';

import {
  fetchCatalogItemContextApi,
  fetchMyCircleInstallsApi,
  installCircleCatalogApi,
  postCatalogCommentApi,
  postCatalogReviewApi,
  resolveCatalogItemId,
  uninstallCircleCatalogApi,
  updateCircleCatalogInstallApi,
  type CatalogComment,
  type CatalogReview,
  type CircleCatalogItem,
  type CircleCatalogKind,
  type CircleInstall,
} from '../../lib/circleCatalogApi';

import { miniCircleCoverImageSource } from '../../lib/martMiniCircleAssets';
import {
  formatCatalogUpdatedAt,
  isTrendingCatalogItem,
  miniCircleGallerySlides,
} from '../../lib/martMiniCircleGallery';
import {
  isMartMiniCircleKind,
  isOpenableMiniCircle,
  miniCircleVisual,
} from '../../lib/martMiniCircleCatalog';
import { aiAssistantTargetFromMiniKind, isMartRivennCanvasKind } from '../../lib/miniCircleRoutes';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';

import { ensureSession, prepareChatApiSession, withChatApiAuthRetry } from '../../lib/circleSession';

import { shellScrollPaddingBottom } from '../../lib/shellLayout';

type Props = {
  seedItem: CircleCatalogItem;
  trendingItems: CircleCatalogItem[];
  suggestedItems: CircleCatalogItem[];
  onBack: () => void;
  onSelectProduct: (item: CircleCatalogItem) => void;
  onOpenMiniCircle?: (kind: CircleCatalogKind) => void;
  onOpenAiAssistantChat?: (targetId: string) => void;
  onOpenPublisherProfile?: (userId: string) => void;
};

function installCountForItem(item: CircleCatalogItem): number {
  return Math.max(0, Number(item.installCount ?? 0));
}

function formatUsesCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return `${count}`;
}

function publisherName(item: CircleCatalogItem): string {
  return item.publisherDisplayName?.trim() || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName;
}

export default function MartMiniCircleProductScreen({
  seedItem,
  trendingItems,
  suggestedItems,
  onBack,
  onSelectProduct,
  onOpenMiniCircle,
  onOpenAiAssistantChat,
  onOpenPublisherProfile,
}: Props) {
  const { theme } = useShellTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [product, setProduct] = useState<CircleCatalogItem>(seedItem);
  const [productCatalogId, setProductCatalogId] = useState<string | null>(null);
  const [productReviews, setProductReviews] = useState<CatalogReview[]>([]);
  const [productComments, setProductComments] = useState<CatalogComment[]>([]);
  const [productDetailLoading, setProductDetailLoading] = useState(false);
  const [productActionBusy, setProductActionBusy] = useState(false);
  const [installs, setInstalls] = useState<CircleInstall[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentPosting, setCommentPosting] = useState(false);
  const [reviewRatingDraft, setReviewRatingDraft] = useState(0);
  const [reviewBodyDraft, setReviewBodyDraft] = useState('');
  const [reviewPosting, setReviewPosting] = useState(false);

  const refreshInstalls = useCallback(async () => {
    try {
      const s = await ensureSession();
      const mine = await fetchMyCircleInstallsApi(s.userId);
      setInstalls(mine);
    } catch {
      // Keep current installs on failure.
    }
  }, []);

  useEffect(() => {
    setProduct(seedItem);
    setProductCatalogId(null);
    setProductReviews([]);
    setProductComments([]);
    setCommentDraft('');
    setReviewRatingDraft(0);
    setReviewBodyDraft('');
    setProductDetailLoading(true);
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        const [mine, catalogId] = await Promise.all([
          fetchMyCircleInstallsApi(s.userId).catch(() => [] as CircleInstall[]),
          resolveCatalogItemId(s.userId, seedItem.id, seedItem.kind).then(
            (resolved) => resolved ?? seedItem.id
          ),
        ]);
        if (cancelled) return;
        setInstalls(mine);
        if (!catalogId || catalogId.startsWith('local-')) {
          setProductDetailLoading(false);
          return;
        }
        setProductCatalogId(catalogId);
        const ctx = await fetchCatalogItemContextApi(s.userId, catalogId);
        if (cancelled) return;
        setProduct((prev) => (prev.kind === seedItem.kind ? { ...prev, ...ctx.item } : prev));
        setProductReviews(ctx.reviews);
        setProductComments(ctx.comments);
        if (ctx.myReview) {
          setReviewRatingDraft(ctx.myReview.rating);
          setReviewBodyDraft(ctx.myReview.body);
        }
      } catch {
        // Keep seed stats; detail shows empty reviews/comments.
      } finally {
        if (!cancelled) setProductDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [seedItem]);

  const refreshProductContext = useCallback(async () => {
    if (!productCatalogId) return;
    try {
      const s = await ensureSession();
      const ctx = await fetchCatalogItemContextApi(s.userId, productCatalogId);
      setProduct((prev) => ({ ...prev, ...ctx.item }));
      setProductReviews(ctx.reviews);
      setProductComments(ctx.comments);
    } catch {
      // Keep current data on refresh failure.
    }
  }, [productCatalogId]);

  const runInstall = useCallback(async (item: CircleCatalogItem) => {
    const s = await prepareChatApiSession();
    let catalogId = item.id;
    const resolved = await resolveCatalogItemId(s.userId, item.id, item.kind);
    if (!resolved) {
      Alert.alert(
        'Install failed',
        'This mini circle is not on the server catalog yet. Restart the API or try again in a moment.'
      );
      return;
    }
    catalogId = resolved;
    await withChatApiAuthRetry(() => installCircleCatalogApi(s.userId, catalogId));
    await refreshInstalls();
  }, [refreshInstalls]);

  const openProductMiniCircle = useCallback(
    (item: CircleCatalogItem) => {
      const aiTarget = aiAssistantTargetFromMiniKind(item.kind, { mart: true });
      if (isMartRivennCanvasKind(item.kind)) onOpenMiniCircle?.(item.kind);
      else if (aiTarget && onOpenAiAssistantChat) onOpenAiAssistantChat(aiTarget);
      else if (isOpenableMiniCircle(item.kind)) onOpenMiniCircle?.(item.kind);
    },
    [onOpenAiAssistantChat, onOpenMiniCircle]
  );

  const handleGetCircle = useCallback(
    async (item: CircleCatalogItem) => {
      setProductActionBusy(true);
      try {
        await runInstall(item);
        await refreshProductContext();
      } catch (e) {
        Alert.alert('Install failed', e instanceof Error ? e.message : String(e));
      } finally {
        setProductActionBusy(false);
      }
    },
    [runInstall, refreshProductContext]
  );

  const handleDeleteMiniCircle = useCallback(
    (item: CircleCatalogItem) => {
      const catalogId = productCatalogId ?? item.id;
      Alert.alert(
        'Delete mini circle',
        `Remove ${item.title} from your circles? Your install will be deleted.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setProductActionBusy(true);
                try {
                  const s = await prepareChatApiSession();
                  await withChatApiAuthRetry(() => uninstallCircleCatalogApi(s.userId, catalogId));
                  await refreshInstalls();
                  await refreshProductContext();
                } catch (e) {
                  Alert.alert('Delete failed', e instanceof Error ? e.message : String(e));
                } finally {
                  setProductActionBusy(false);
                }
              })();
            },
          },
        ]
      );
    },
    [productCatalogId, refreshInstalls, refreshProductContext]
  );

  const handleUpdateMiniCircle = useCallback(
    async (item: CircleCatalogItem) => {
      const catalogId = productCatalogId ?? item.id;
      setProductActionBusy(true);
      try {
        const s = await prepareChatApiSession();
        await withChatApiAuthRetry(() => updateCircleCatalogInstallApi(s.userId, catalogId));
        await refreshInstalls();
        await refreshProductContext();
      } catch (e) {
        Alert.alert('Update failed', e instanceof Error ? e.message : String(e));
      } finally {
        setProductActionBusy(false);
      }
    },
    [productCatalogId, refreshInstalls, refreshProductContext]
  );

  const submitReview = useCallback(async () => {
    if (!productCatalogId || reviewRatingDraft < 1) return;
    setReviewPosting(true);
    try {
      const s = await prepareChatApiSession();
      await withChatApiAuthRetry(() =>
        postCatalogReviewApi(s.userId, productCatalogId, {
          rating: reviewRatingDraft,
          body: reviewBodyDraft.trim(),
        })
      );
      await refreshProductContext();
    } catch (e) {
      Alert.alert('Review failed', e instanceof Error ? e.message : String(e));
    } finally {
      setReviewPosting(false);
    }
  }, [productCatalogId, reviewRatingDraft, reviewBodyDraft, refreshProductContext]);

  const submitComment = useCallback(async () => {
    const body = commentDraft.trim();
    if (!productCatalogId || !body) return;
    setCommentPosting(true);
    try {
      const s = await prepareChatApiSession();
      await withChatApiAuthRetry(() => postCatalogCommentApi(s.userId, productCatalogId, body));
      setCommentDraft('');
      await refreshProductContext();
    } catch (e) {
      Alert.alert('Comment failed', e instanceof Error ? e.message : String(e));
    } finally {
      setCommentPosting(false);
    }
  }, [productCatalogId, commentDraft, refreshProductContext]);

  const productInstall = useMemo(
    () => installs.find((i) => i.kind === product.kind) ?? null,
    [installs, product.kind]
  );
  const productInstalled = productInstall != null || Boolean(product.installed);
  const productUpdateAvailable =
    productInstall != null &&
    Number(product.updatedAt ?? 0) > Number(productInstall.installedAt ?? 0);
  const suggestedForProduct = useMemo(
    () =>
      suggestedItems
        .filter((c) => isMartMiniCircleKind(c.kind) && c.kind !== product.kind)
        .slice(0, 8),
    [suggestedItems, product.kind]
  );
  const productTrending = isTrendingCatalogItem(product, trendingItems);
  const productGallery = useMemo(() => miniCircleGallerySlides(product), [product]);
  const productAccent = miniCircleVisual(product.kind).accent;
  const productInfoRows: Array<{ label: string; value: string }> = [
    { label: 'Updated', value: formatCatalogUpdatedAt(product.updatedAt) },
    { label: 'Category', value: miniCircleVisual(product.kind).tag },
    { label: 'Offered by', value: publisherName(product) },
    { label: 'Contains ads', value: 'No' },
    { label: 'In-app purchases', value: 'Free' },
    { label: 'Downloads', value: `${formatUsesCount(installCountForItem(product))} circles` },
  ];

  const publisherUserId = product.publisherUserId?.trim() || null;
  const canOpenPublisher = Boolean(publisherUserId && onOpenPublisherProfile);
  const openPublisher = () => {
    if (publisherUserId && onOpenPublisherProfile) onOpenPublisherProfile(publisherUserId);
  };

  return (
    <View style={[styles.productPage, { backgroundColor: theme.bg }]}>
      <StatusBar style="light" translucent />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.productScroll,
          { paddingBottom: shellScrollPaddingBottom(Platform.OS) + 24 },
        ]}
      >
        <View style={styles.productHeroWrap}>
          <Image
            source={miniCircleCoverImageSource(product)}
            style={styles.productHeroImage}
            contentFit="cover"
          />
          <View style={styles.productHeroScrim} />
          <View style={[styles.productAppBarOverlay, { paddingTop: insets.top }]}>
            <Pressable
              onPress={onBack}
              hitSlop={12}
              style={({ pressed }) => [styles.productAppBarBtn, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <ChevronLeft color="#fff" size={26} strokeWidth={2.4} />
            </Pressable>
            <Text style={styles.productAppBarTitleOverlay} numberOfLines={1}>
              {product.title}
            </Text>
            <View style={styles.productAppBarBtn} />
          </View>
          <View style={styles.productHeroBadges}>
            {productTrending ? (
              <View style={[styles.productBadge, styles.productBadgeTrending]}>
                <TrendingUp size={12} color="#fff" strokeWidth={2.5} />
                <Text style={styles.productBadgeText}>Trending now</Text>
              </View>
            ) : null}
            <View style={[styles.productBadge, { backgroundColor: 'rgba(15,23,42,0.72)' }]}>
              <Shield size={12} color="#fff" strokeWidth={2.3} />
              <Text style={styles.productBadgeText}>Verified publisher</Text>
            </View>
            <View style={[styles.productBadge, { backgroundColor: 'rgba(15,23,42,0.72)' }]}>
              <Zap size={12} color="#fff" strokeWidth={2.3} />
              <Text style={styles.productBadgeText}>Free</Text>
            </View>
          </View>
        </View>

        <View style={styles.productHeaderRow}>
          <MiniCircleRowAvatar kind={product.kind} size={64} borderColor={theme.listAvatarBorder} />
          <View style={styles.productHeaderBody}>
            <Text style={[styles.productTitle, { color: theme.text }]} numberOfLines={2}>
              {product.title}
            </Text>
            <Pressable
              style={({ pressed }) => [styles.productCreatorRow, pressed && canOpenPublisher && { opacity: 0.7 }]}
              onPress={openPublisher}
              disabled={!canOpenPublisher}
              accessibilityRole={canOpenPublisher ? 'button' : undefined}
              accessibilityLabel={canOpenPublisher ? `View ${publisherName(product)} profile` : undefined}
            >
              <Text
                style={[styles.productCreatorName, { color: canOpenPublisher ? theme.accent : theme.textMuted }]}
                numberOfLines={1}
              >
                {publisherName(product)}
              </Text>
              <ChannelVerifiedBadge
                size={14}
                variant={product.verificationVariant || OFFICIAL_PUBLISHER_FALLBACK.verificationVariant}
                interactive={false}
              />
            </Pressable>
            <Text style={[styles.productSubtitle, { color: theme.textMuted }]} numberOfLines={1}>
              {miniCircleVisual(product.kind).tag} · Mini-circle
              {(product.reviewCount ?? 0) > 0 && product.avgRating != null
                ? ` · ${product.avgRating.toFixed(1)} ★`
                : ''}
            </Text>
          </View>
        </View>

        {!productInstalled ? (
          <View style={styles.productCtaRow}>
            <Pressable
              disabled={productActionBusy}
              onPress={() => void handleGetCircle(product)}
              style={({ pressed }) => [
                styles.productPrimaryCta,
                {
                  backgroundColor: theme.accent,
                  opacity: productActionBusy ? 0.6 : pressed ? 0.92 : 1,
                },
              ]}
            >
              <Text style={styles.productPrimaryCtaText}>
                {productActionBusy ? 'Getting…' : 'Get circle'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.productCtaRow}>
              <Pressable
                disabled={productActionBusy}
                onPress={() => handleDeleteMiniCircle(product)}
                style={({ pressed }) => [
                  styles.productSecondaryCta,
                  {
                    borderColor: theme.border,
                    opacity: productActionBusy ? 0.6 : pressed ? 0.9 : 1,
                  },
                ]}
              >
                <Trash2 size={15} color={theme.text} />
                <Text style={[styles.productSecondaryCtaText, { color: theme.text }]}>
                  Delete mini circle
                </Text>
              </Pressable>
              <Pressable
                disabled={productActionBusy}
                onPress={() => openProductMiniCircle(product)}
                style={({ pressed }) => [
                  styles.productPrimaryCta,
                  {
                    backgroundColor: theme.accent,
                    opacity: productActionBusy ? 0.6 : pressed ? 0.92 : 1,
                  },
                ]}
              >
                <Text style={styles.productPrimaryCtaText}>Open</Text>
              </Pressable>
            </View>
            {productUpdateAvailable ? (
              <Pressable
                disabled={productActionBusy}
                onPress={() => void handleUpdateMiniCircle(product)}
                style={({ pressed }) => [
                  styles.productUpdateCta,
                  {
                    borderColor: theme.accent,
                    opacity: productActionBusy ? 0.6 : pressed ? 0.9 : 1,
                  },
                ]}
              >
                <RefreshCw size={15} color={theme.accent} />
                <Text style={[styles.productSecondaryCtaText, { color: theme.accent }]}>
                  {productActionBusy ? 'Updating…' : 'Update'}
                </Text>
              </Pressable>
            ) : null}
          </>
        )}

        <View style={[styles.productMetaStrip, { borderColor: theme.borderSubtle }]}>
          <View style={styles.productMetaCol}>
            {(product.reviewCount ?? 0) > 0 && product.avgRating != null ? (
              <>
                <View style={styles.productMetaValueRow}>
                  <Star size={13} color={productAccent} fill={productAccent} />
                  <Text style={[styles.productMetaValue, { color: theme.text }]}>
                    {product.avgRating.toFixed(1)}
                  </Text>
                </View>
                <Text style={[styles.productMetaLabel, { color: theme.textMuted }]}>
                  {product.reviewCount} reviews
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.productMetaValue, { color: theme.textMuted }]}>—</Text>
                <Text style={[styles.productMetaLabel, { color: theme.textMuted }]}>No ratings</Text>
              </>
            )}
          </View>
          <View style={[styles.productMetaDivider, { backgroundColor: theme.borderSubtle }]} />
          <View style={styles.productMetaCol}>
            <Text style={[styles.productMetaValue, { color: theme.text }]}>
              {formatUsesCount(installCountForItem(product))}
            </Text>
            <Text style={[styles.productMetaLabel, { color: theme.textMuted }]}>Downloads</Text>
          </View>
          <View style={[styles.productMetaDivider, { backgroundColor: theme.borderSubtle }]} />
          <View style={styles.productMetaCol}>
            <Text style={[styles.productMetaValue, { color: theme.text }]}>
              {product.commentCount ?? productComments.length}
            </Text>
            <Text style={[styles.productMetaLabel, { color: theme.textMuted }]}>Comments</Text>
          </View>
        </View>

        <View style={[styles.productInfoCard, { borderColor: theme.borderSubtle }]}>
          {productInfoRows.map((row) => (
            <View key={row.label} style={[styles.productInfoRow, { borderBottomColor: theme.borderSubtle }]}>
              <Text style={[styles.productInfoLabel, { color: theme.textMuted }]}>{row.label}</Text>
              <Text style={[styles.productInfoValue, { color: theme.text }]} numberOfLines={2}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.productSectionHead}>
          <Text style={[styles.productSectionTitle, { color: theme.text }]}>Gallery</Text>
          <Text style={[styles.productSectionHint, { color: theme.textMuted }]}>
            {productGallery.length} previews
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.productMediaRail}
          decelerationRate="fast"
          snapToInterval={Math.round(width * 0.42) + 12}
        >
          {productGallery.map((slide) => (
            <MartProductGallerySlide key={slide.id} slide={slide} width={width} />
          ))}
        </ScrollView>

        <View style={styles.productSectionHead}>
          <Text style={[styles.productSectionTitle, { color: theme.text }]}>About this mini-circle</Text>
        </View>
        <View style={[styles.productAboutCard, { borderColor: theme.borderSubtle }]}>
          <Text style={[styles.productAboutBody, { color: theme.text }]}>
            {product.description || 'No description provided yet.'}
          </Text>
          {productUpdateAvailable ? (
            <View style={[styles.productWhatsNew, { backgroundColor: theme.surface }]}>
              <Text style={[styles.productWhatsNewTitle, { color: theme.text }]}>What's new</Text>
              <Text style={[styles.productWhatsNewBody, { color: theme.textMuted }]}>
                A newer version is available. Tap Update to sync the latest mini-circle build.
              </Text>
            </View>
          ) : null}
          <View style={styles.productChipRow}>
            <View style={[styles.productChip, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
              <Text style={[styles.productChipText, { color: theme.text }]}>
                {miniCircleVisual(product.kind).tag}
              </Text>
            </View>
            <View style={[styles.productChip, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
              <Text style={[styles.productChipText, { color: theme.text }]}>Mini-circle</Text>
            </View>
            {productTrending ? (
              <View style={[styles.productChip, styles.productChipTrending]}>
                <Text style={[styles.productChipText, { color: '#fff' }]}>Trending</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.productSectionHead}>
          <Text style={[styles.productSectionTitle, { color: theme.text }]}>Ratings and reviews</Text>
          {(product.reviewCount ?? 0) > 0 ? (
            <Text style={[styles.productSectionHint, { color: theme.textMuted }]}>
              {product.reviewCount} total
            </Text>
          ) : null}
        </View>
        {productCatalogId ? (
          <View style={[styles.productComposerCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            <Text style={[styles.productComposerLabel, { color: theme.text }]}>Rate this mini-circle</Text>
            <View style={styles.productStarRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable
                  key={star}
                  hitSlop={6}
                  onPress={() => setReviewRatingDraft(star)}
                  accessibilityRole="button"
                  accessibilityLabel={`Rate ${star} star${star > 1 ? 's' : ''}`}
                >
                  <Star
                    size={26}
                    color={star <= reviewRatingDraft ? theme.accent : theme.textMuted}
                    fill={star <= reviewRatingDraft ? theme.accent : 'transparent'}
                  />
                </Pressable>
              ))}
            </View>
            {reviewRatingDraft > 0 ? (
              <>
                <TextInput
                  value={reviewBodyDraft}
                  onChangeText={setReviewBodyDraft}
                  placeholder="Describe your experience (optional)"
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.productComposerInput, { color: theme.text, backgroundColor: theme.bg }]}
                />
                <Pressable
                  disabled={reviewPosting}
                  onPress={() => void submitReview()}
                  style={({ pressed }) => [
                    styles.productComposerSubmit,
                    {
                      backgroundColor: theme.accent,
                      opacity: reviewPosting ? 0.6 : pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <Text style={styles.productPrimaryCtaText}>
                    {reviewPosting ? 'Posting…' : 'Post review'}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : null}
        {productDetailLoading ? (
          <Text style={[styles.productEmptyText, { color: theme.textMuted }]}>Loading reviews…</Text>
        ) : productReviews.length === 0 ? (
          <View style={[styles.productEmptyCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.productEmptyText, { color: theme.textMuted }]}>
              No reviews yet. Be the first to rate this mini-circle.
            </Text>
          </View>
        ) : (
          <View style={styles.productReviewList}>
            {productReviews.map((review) => (
              <View
                key={review.id}
                style={[styles.productReviewCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
              >
                <View style={styles.productReviewHead}>
                  <Text style={[styles.productReviewAuthor, { color: theme.text }]}>{review.author}</Text>
                  <View style={styles.productReviewRatingRow}>
                    <Star size={12} color={theme.accent} fill={theme.accent} />
                    <Text style={[styles.productReviewRating, { color: theme.text }]}>{review.rating}</Text>
                  </View>
                </View>
                {review.body ? (
                  <Text style={[styles.productReviewBody, { color: theme.textMuted }]}>{review.body}</Text>
                ) : null}
              </View>
            ))}
          </View>
        )}

        <View style={styles.productSectionHead}>
          <Text style={[styles.productSectionTitle, { color: theme.text }]}>Comments</Text>
          {(product.commentCount ?? productComments.length) > 0 ? (
            <Text style={[styles.productSectionHint, { color: theme.textMuted }]}>
              {product.commentCount ?? productComments.length}
            </Text>
          ) : null}
        </View>
        {productCatalogId ? (
          <View style={[styles.productCommentComposer, { backgroundColor: theme.surface }]}>
            <TextInput
              value={commentDraft}
              onChangeText={setCommentDraft}
              placeholder="Write a comment…"
              placeholderTextColor={theme.textMuted}
              style={[styles.productCommentInput, { color: theme.text }]}
            />
            <Pressable
              disabled={commentPosting || !commentDraft.trim()}
              onPress={() => void submitComment()}
              hitSlop={8}
              style={({ pressed }) => [
                styles.productCommentSend,
                {
                  backgroundColor: theme.accent,
                  opacity: commentPosting || !commentDraft.trim() ? 0.5 : pressed ? 0.9 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Post comment"
            >
              <Send size={16} color="#fff" />
            </Pressable>
          </View>
        ) : null}
        {productDetailLoading ? (
          <Text style={[styles.productEmptyText, { color: theme.textMuted }]}>Loading comments…</Text>
        ) : productComments.length === 0 ? (
          <View style={[styles.productEmptyCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.productEmptyText, { color: theme.textMuted }]}>
              No comments yet. Share your experience after installing.
            </Text>
          </View>
        ) : (
          <View style={styles.productReviewList}>
            {productComments.map((comment) => (
              <View
                key={comment.id}
                style={[styles.productCommentCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
              >
                <View style={styles.productCommentHead}>
                  <MessageCircle size={14} color={theme.textMuted} />
                  <Text style={[styles.productReviewAuthor, { color: theme.text }]}>{comment.author}</Text>
                </View>
                <Text style={[styles.productReviewBody, { color: theme.textMuted }]}>{comment.body}</Text>
              </View>
            ))}
          </View>
        )}

        {suggestedForProduct.length > 0 ? (
          <>
            <Text style={[styles.productSectionTitle, { color: theme.text }]}>You might also like</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.productSuggestedRail}
            >
              {suggestedForProduct.map((sug) => (
                <Pressable
                  key={`${sug.id}-suggested`}
                  onPress={() => onSelectProduct(sug)}
                  style={({ pressed }) => [
                    styles.productSuggestedCard,
                    { backgroundColor: theme.surface, opacity: pressed ? 0.92 : 1 },
                  ]}
                >
                  <MiniCircleRowAvatar kind={sug.kind} size={52} borderColor={theme.listAvatarBorder} />
                  <Text style={[styles.productSuggestedTitle, { color: theme.text }]} numberOfLines={2}>
                    {sug.title}
                  </Text>
                  {(sug.reviewCount ?? 0) > 0 && sug.avgRating != null ? (
                    <View style={styles.productReviewRatingRow}>
                      <Star size={11} color={theme.accent} fill={theme.accent} />
                      <Text style={[styles.productSuggestedMeta, { color: theme.textMuted }]}>
                        {sug.avgRating.toFixed(1)}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.productSuggestedMeta, { color: theme.textMuted }]}>
                      {formatUsesCount(installCountForItem(sug))} installs
                    </Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  productPage: {
    flex: 1,
  },
  productAppBarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  productAppBarBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productAppBarTitleOverlay: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
    paddingHorizontal: 8,
    color: '#fff',
  },
  productScroll: {
    paddingHorizontal: 16,
    paddingTop: 0,
    gap: 16,
  },
  productHeroWrap: {
    marginHorizontal: -16,
    marginTop: 0,
    height: 196,
    overflow: 'hidden',
    marginBottom: 2,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  productHeroImage: {
    width: '100%',
    height: '100%',
  },
  productHeroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.34)',
  },
  productHeroBadges: {
    position: 'absolute',
    left: 16,
    bottom: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  productBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  productBadgeTrending: {
    backgroundColor: '#1d4ed8',
  },
  productBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  productHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  productHeaderBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  productTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.25,
    lineHeight: 26,
  },
  productCreatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  productCreatorName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  productSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  productCtaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  productPrimaryCta: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productPrimaryCtaText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  productMetaStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  productMetaCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  productMetaDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  productMetaValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  productMetaValue: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  productMetaLabel: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
  productInfoCard: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  productInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  productInfoLabel: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  productInfoValue: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1.2,
    textAlign: 'right',
  },
  productSectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  productSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  productSectionHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  productMediaRail: {
    gap: 12,
    paddingRight: 8,
  },
  productAboutCard: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  productAboutBody: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
  },
  productWhatsNew: {
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  productWhatsNewTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  productWhatsNewBody: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '400',
  },
  productChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  productChip: {
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  productChipTrending: {
    backgroundColor: '#1d4ed8',
    borderColor: '#1d4ed8',
  },
  productChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  productReviewList: {
    gap: 10,
  },
  productReviewCard: {
    borderRadius: 8,
    padding: 14,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  productCommentCard: {
    borderRadius: 8,
    padding: 14,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  productReviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  productCommentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  productReviewAuthor: {
    fontSize: 14,
    fontWeight: '800',
  },
  productReviewRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  productReviewRating: {
    fontSize: 13,
    fontWeight: '800',
  },
  productReviewBody: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  productEmptyCard: {
    borderRadius: 14,
    padding: 14,
  },
  productEmptyText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  productSecondaryCta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 11,
  },
  productSecondaryCtaText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  productUpdateCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingVertical: 11,
    marginTop: 10,
  },
  productComposerCard: {
    borderRadius: 8,
    padding: 14,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  productComposerLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  productStarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  productComposerInput: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  productComposerSubmit: {
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
  },
  productCommentComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 999,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  productCommentInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 6,
  },
  productCommentSend: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productSuggestedRail: {
    gap: 12,
    paddingRight: 16,
  },
  productSuggestedCard: {
    width: 120,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  productSuggestedTitle: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 17,
  },
  productSuggestedMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
});
