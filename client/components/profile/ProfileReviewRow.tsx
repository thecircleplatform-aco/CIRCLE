import { Pencil, Trash2 } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  isUserProfileReviewEdited,
  type UserProfileReview,
} from '../../lib/circleSpacesApi';
import { CinematicStarRating } from './CinematicStarRating';

export type ProfileReviewRowProps = {
  review: UserProfileReview;
  variant?: 'light' | 'cinematic';
  text?: string;
  muted?: string;
  accent?: string;
  border?: string;
  surface?: string;
  canEdit: boolean;
  canDelete: boolean;
  isEditing: boolean;
  editRating: number;
  editBody: string;
  busy?: boolean;
  isUiZh?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onChangeEditRating: (rating: number) => void;
  onChangeEditBody: (body: string) => void;
  onSaveEdit: () => void;
  onDelete: () => void;
};

export function ProfileReviewRow({
  review,
  variant = 'light',
  text = '#0f172a',
  muted = '#64748b',
  accent = '#6366f1',
  border = 'rgba(148, 163, 184, 0.35)',
  surface = '#ffffff',
  canEdit,
  canDelete,
  isEditing,
  editRating,
  editBody,
  busy = false,
  isUiZh = false,
  onStartEdit,
  onCancelEdit,
  onChangeEditRating,
  onChangeEditBody,
  onSaveEdit,
  onDelete,
}: ProfileReviewRowProps) {
  const cinematic = variant === 'cinematic';
  const edited = isUserProfileReviewEdited(review);
  const dateLabel = new Date(review.createdAt || 0).toLocaleDateString();

  const authorStyle = cinematic ? styles.modalAuthor : [styles.author, { color: text }];
  const metaStyle = cinematic ? styles.modalMeta : [styles.meta, { color: muted }];
  const bodyStyle = cinematic ? styles.modalBody : [styles.body, { color: text }];
  const rowStyle = cinematic
    ? styles.modalRow
    : [styles.row, { borderColor: border }];

  return (
    <View style={rowStyle}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={authorStyle}>{review.reviewerDisplayName}</Text>
          <View style={styles.metaRow}>
            <CinematicStarRating
              value={review.rating}
              variant={cinematic ? 'cinematic' : 'light'}
              size={14}
              accentColor={cinematic ? '#fbbf24' : accent}
              mutedColor={cinematic ? '#475569' : muted}
            />
            <Text style={metaStyle}>
              {dateLabel}
              {edited ? (isUiZh ? ' · 已编辑' : ' · edited') : ''}
            </Text>
          </View>
        </View>
        {(canEdit || canDelete) && !isEditing ? (
          <View style={styles.actions}>
            {canEdit ? (
              <Pressable
                onPress={onStartEdit}
                disabled={busy}
                style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}
                accessibilityLabel={isUiZh ? '编辑评价' : 'Edit review'}
              >
                <Pencil size={16} color={cinematic ? '#38bdf8' : accent} strokeWidth={2.2} />
              </Pressable>
            ) : null}
            {canDelete ? (
              <Pressable
                onPress={onDelete}
                disabled={busy}
                style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}
                accessibilityLabel={isUiZh ? '删除评价' : 'Delete review'}
              >
                <Trash2 size={16} color={cinematic ? '#f87171' : '#dc2626'} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>
        ) : busy ? (
          <ActivityIndicator size="small" color={cinematic ? '#38bdf8' : accent} />
        ) : null}
      </View>

      {isEditing ? (
        <View style={styles.editBlock}>
          <CinematicStarRating
            value={editRating}
            onChange={onChangeEditRating}
            variant={cinematic ? 'cinematic' : 'light'}
            size={26}
            accentColor={cinematic ? '#fbbf24' : accent}
            mutedColor={cinematic ? '#475569' : muted}
          />
          <TextInput
            value={editBody}
            onChangeText={onChangeEditBody}
            placeholder={isUiZh ? '更新你的评价…' : 'Update your review…'}
            placeholderTextColor={cinematic ? '#64748b' : muted}
            multiline
            style={[
              styles.editInput,
              cinematic
                ? styles.editInputCinematic
                : { borderColor: border, color: text, backgroundColor: surface },
            ]}
          />
          <View style={styles.editActions}>
            <Pressable
              onPress={onCancelEdit}
              disabled={busy}
              style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.75 }]}
            >
              <Text style={[styles.cancelBtnText, { color: muted }]}>{isUiZh ? '取消' : 'Cancel'}</Text>
            </Pressable>
            <Pressable
              onPress={onSaveEdit}
              disabled={busy}
              style={({ pressed }) => [
                styles.saveBtn,
                cinematic && styles.saveBtnCinematic,
                !cinematic && { backgroundColor: accent },
                { opacity: busy ? 0.7 : pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.saveBtnText}>{busy ? (isUiZh ? '保存中…' : 'Saving…') : isUiZh ? '保存' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Text style={bodyStyle}>{review.body}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 6,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modalRow: {
    gap: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  author: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalAuthor: {
    color: '#fde68a',
    fontSize: 13,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    fontWeight: '500',
  },
  modalMeta: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  modalBody: {
    color: '#e2e8f0',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    padding: 6,
    borderRadius: 8,
  },
  editBlock: {
    gap: 8,
    marginTop: 4,
  },
  editInput: {
    minHeight: 72,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  editInputCinematic: {
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    color: '#f0f9ff',
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  saveBtnCinematic: {
    backgroundColor: '#4f46e5',
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
});
