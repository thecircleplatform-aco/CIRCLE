import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { getProfileCinematicUi } from '../../lib/profileModalTheme';
import {
  deleteCircleReviewApi,
  fetchCircleReviewsApi,
  patchCircleReviewApi,
  submitCircleReviewApi,
  type CircleReview,
  type UserProfileReview,
} from '../../lib/circleSpacesApi';
import { ensureSession } from '../../lib/circleSession';
import { useAuthStore } from '../../hooks/useAuthStore';
import { CinematicStarRating } from '../profile/CinematicStarRating';
import { ProfileReviewRow } from '../profile/ProfileReviewRow';

type Props = {
  circleSlug: string;
  variant?: 'light' | 'cinematic';
};

function toProfileReviewShape(review: CircleReview): UserProfileReview {
  return {
    id: review.id,
    reviewerUserId: review.userId,
    reviewerDisplayName: review.author,
    rating: review.rating,
    body: review.body,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export default function CircleReviewsSection({ circleSlug, variant = 'light' }: Props) {
  const { theme, mode } = useShellTheme();
  const cinematicUi = mode === 'dark' ? getProfileCinematicUi(true) : null;
  const { session } = useAuthStore();
  const { locale } = useAppUiLocale();
  const isUiZh = locale === 'zh';

  const [reviews, setReviews] = useState<CircleReview[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editBody, setEditBody] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const sessionUserId = session?.userId?.trim() || '';
  const myReview = useMemo(
    () => reviews.find((r) => r.userId === sessionUserId) ?? null,
    [reviews, sessionUserId]
  );
  const canPostNew = Boolean(sessionUserId) && !myReview;

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const s = await ensureSession();
      setReviews(await fetchCircleReviewsApi(s.userId, circleSlug, { limit: 80 }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [circleSlug]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const onSubmitReview = async () => {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length < 6) {
      Alert.alert(
        isUiZh ? '评价' : 'Review',
        isUiZh ? '请至少写 6 个字符。' : 'Please write at least 6 characters.'
      );
      return;
    }
    if (myReview) {
      Alert.alert(
        isUiZh ? '评价' : 'Review',
        isUiZh ? '你已发表过评价，请编辑或删除。' : 'You already posted a review. Edit or delete yours below.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const s = await ensureSession();
      const out = await submitCircleReviewApi(s.userId, circleSlug, { rating, body: trimmed });
      const displayName = isUiZh ? '你' : 'You';
      setReviews((prev) => [
        {
          id: out.id,
          userId: s.userId,
          author: displayName,
          rating,
          body: trimmed,
          createdAt: out.createdAt,
          updatedAt: out.updatedAt,
        },
        ...prev,
      ]);
      setBody('');
      setRating(5);
    } catch (e) {
      Alert.alert(isUiZh ? '评价' : 'Review', e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (review: CircleReview) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditBody(review.body);
  };

  const cancelEdit = () => {
    setEditingReviewId(null);
    setEditRating(5);
    setEditBody('');
  };

  const onSaveEdit = async (reviewId: string) => {
    const trimmed = editBody.trim();
    if (!trimmed || trimmed.length < 6) {
      Alert.alert(
        isUiZh ? '评价' : 'Review',
        isUiZh ? '请至少写 6 个字符。' : 'Please write at least 6 characters.'
      );
      return;
    }
    setActionBusyId(reviewId);
    try {
      const s = await ensureSession();
      await patchCircleReviewApi(s.userId, circleSlug, reviewId, { rating: editRating, body: trimmed });
      const now = Date.now();
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId ? { ...r, rating: editRating, body: trimmed, updatedAt: now } : r
        )
      );
      cancelEdit();
    } catch (e) {
      Alert.alert(isUiZh ? '评价' : 'Review', e instanceof Error ? e.message : String(e));
    } finally {
      setActionBusyId(null);
    }
  };

  const onDelete = (review: CircleReview) => {
    Alert.alert(
      isUiZh ? '删除评价？' : 'Delete review?',
      isUiZh ? '此操作无法撤销。' : 'This cannot be undone.',
      [
        { text: isUiZh ? '取消' : 'Cancel', style: 'cancel' },
        {
          text: isUiZh ? '删除' : 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setActionBusyId(review.id);
              try {
                const s = await ensureSession();
                await deleteCircleReviewApi(s.userId, circleSlug, review.id);
                setReviews((prev) => prev.filter((r) => r.id !== review.id));
                if (editingReviewId === review.id) cancelEdit();
              } catch (e) {
                Alert.alert(isUiZh ? '评价' : 'Review', e instanceof Error ? e.message : String(e));
              } finally {
                setActionBusyId(null);
              }
            })();
          },
        },
      ]
    );
  };

  const useCinematic = variant === 'cinematic' && mode === 'dark' && cinematicUi;
  const cardBg = useCinematic ? cinematicUi.dropCardBg : theme.surface;
  const cardBorder = useCinematic ? cinematicUi.dropCardBorder : theme.borderSubtle;
  const text = useCinematic ? cinematicUi.aboutTitle : theme.text;
  const muted = useCinematic ? cinematicUi.aboutBody : theme.textMuted;
  const composeBg = useCinematic ? cinematicUi.sayHiBg : theme.inputBg;
  const composeBorder = useCinematic ? cinematicUi.sayHiBorder : theme.inputBorder;
  const rowVariant = useCinematic ? 'cinematic' : 'light';
  const canSubmit = body.trim().length >= 6 && !submitting;

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.kicker, { color: theme.accent }]}>
          {isUiZh ? '评价' : 'Reviews'}
        </Text>
        {reviews.length > 0 ? (
          <View style={styles.summaryPill}>
            <CinematicStarRating
              value={Math.round(avgRating)}
              variant={rowVariant}
              size={14}
              accentColor={useCinematic ? '#fbbf24' : theme.accent}
              mutedColor={muted}
            />
            <Text style={[styles.summaryText, { color: muted }]}>
              {avgRating.toFixed(1)} · {reviews.length}
            </Text>
          </View>
        ) : null}
      </View>

      {canPostNew ? (
        <View style={[styles.compose, { backgroundColor: composeBg, borderColor: composeBorder }]}>
          <Text style={[styles.composeLabel, { color: muted }]}>
            {isUiZh ? '你的评分' : 'Your rating'}
          </Text>
          <CinematicStarRating
            value={rating}
            onChange={setRating}
            variant={rowVariant}
            size={28}
            accentColor={useCinematic ? '#fbbf24' : theme.accent}
            mutedColor={muted}
          />
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={isUiZh ? '写下你对这个圈子的评价…' : 'Write your review of this circle…'}
            placeholderTextColor={muted}
            multiline
            style={[
              styles.input,
              {
                backgroundColor: useCinematic ? 'rgba(15, 23, 42, 0.65)' : theme.bg,
                borderColor: composeBorder,
                color: text,
              },
            ]}
          />
          <Pressable
            onPress={() => void onSubmitReview()}
            disabled={!canSubmit}
            style={({ pressed }) => [
              styles.submitBtn,
              {
                backgroundColor: canSubmit ? theme.accent : theme.press,
                opacity: pressed && canSubmit ? 0.9 : 1,
              },
            ]}
          >
            <Text style={{ color: theme.accentFg, fontWeight: '800' }}>
              {submitting ? (isUiZh ? '发布中…' : 'Posting…') : isUiZh ? '发布评价' : 'Post review'}
            </Text>
          </Pressable>
          <Text style={[styles.hint, { color: muted }]}>
            {isUiZh ? '每人只能发布一条评价，之后可编辑或删除。' : 'One review per person. You can edit or delete it later.'}
          </Text>
        </View>
      ) : myReview ? (
        <View style={[styles.ownedBanner, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
          <Text style={[styles.ownedBannerText, { color: theme.accent }]}>
            {isUiZh ? '你已发表评价 — 可在下方编辑或删除' : 'You reviewed this circle — edit or delete below'}
          </Text>
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={theme.accent} style={{ marginVertical: 8 }} /> : null}
      {err ? <Text style={{ color: theme.errorText }}>{err}</Text> : null}

      {reviews.length > 0 ? (
        <View style={[styles.listDivider, { borderTopColor: cardBorder }]} />
      ) : null}

      {reviews.map((review) => {
        const isMine = review.userId === sessionUserId;
        return (
          <ProfileReviewRow
            key={review.id}
            review={toProfileReviewShape(review)}
            variant={rowVariant}
            text={text}
            muted={muted}
            accent={useCinematic && cinematicUi ? cinematicUi.tabUnderline : theme.accent}
            border={cardBorder}
            surface={composeBg}
            canEdit={isMine}
            canDelete={isMine}
            isEditing={editingReviewId === review.id}
            editRating={editRating}
            editBody={editBody}
            busy={actionBusyId === review.id}
            isUiZh={isUiZh}
            onStartEdit={() => startEdit(review)}
            onCancelEdit={cancelEdit}
            onChangeEditRating={setEditRating}
            onChangeEditBody={setEditBody}
            onSaveEdit={() => void onSaveEdit(review.id)}
            onDelete={() => onDelete(review)}
          />
        );
      })}

      {!loading && !reviews.length && !err ? (
        <Text style={[styles.empty, { color: muted }]}>
          {isUiZh ? '暂无评价 — 成为第一个分享体验的人。' : 'No reviews yet — be the first to share your experience.'}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  compose: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  composeLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 88,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  submitBtn: {
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  ownedBanner: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  ownedBannerText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  listDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
    paddingTop: 4,
  },
  empty: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
