import { Heart, Sticker, Trash2, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';

type Props = {
  visible: boolean;
  imageUrl: string;
  messageId: string;
  isStarred: boolean;
  isInLibrary: boolean;
  darkMode?: boolean;
  onClose: () => void;
  onAddToLibrary: (url: string) => void | Promise<void>;
  onRemoveFromLibrary: (url: string) => void | Promise<void>;
  onToggleFavorite: (messageId: string) => void;
};

export function StickerQuickActionsModal({
  visible,
  imageUrl,
  messageId,
  isStarred,
  isInLibrary,
  darkMode = false,
  onClose,
  onAddToLibrary,
  onRemoveFromLibrary,
  onToggleFavorite,
}: Props) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const previewUri = useMemo(() => sanitizePublicMediaUrl(imageUrl) || imageUrl, [imageUrl]);

  const palette = useMemo(
    () =>
      darkMode
        ? {
            scrim: 'rgba(0,0,0,0.55)',
            text: '#f1f5f9',
            muted: '#94a3b8',
            border: '#334155',
            addBg: '#334155',
            addText: '#f8fafc',
            dangerText: '#fca5a5',
            dangerBorder: '#7f1d1d',
            ghostBg: 'rgba(30, 41, 59, 0.6)',
            stickerShadow: 'rgba(0,0,0,0.4)',
            closePillBg: 'rgba(255,255,255,0.12)',
            closeIcon: '#f1f5f9',
          }
        : {
            scrim: 'rgba(15,23,42,0.5)',
            text: '#0f172a',
            muted: '#64748b',
            border: '#e2e8f0',
            addBg: '#1e293b',
            addText: '#f8fafc',
            dangerText: '#b91c1b',
            dangerBorder: '#fecaca',
            ghostBg: 'rgba(255,255,255,0.92)',
            stickerShadow: 'rgba(0,0,0,0.2)',
            closePillBg: 'rgba(255,255,255,0.9)',
            closeIcon: '#0f172a',
          },
    [darkMode]
  );

  const run = async (fn: () => void | Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Stickers', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Backdrop and content are siblings so taps on the UI never hit the dismiss layer (fixes flaky web). */}
      <View style={[styles.shell, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          style={[styles.backdropFill, { backgroundColor: palette.scrim }]}
          onPress={onClose}
        />
        <View style={styles.floatingBlock} accessibilityViewIsModal>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={12}
            style={({ pressed }) => [
              styles.closePill,
              { backgroundColor: palette.closePillBg },
              pressed && { opacity: 0.8 },
            ]}
          >
            <X size={20} color={palette.closeIcon} strokeWidth={2.2} />
          </Pressable>
          <View
            style={[
              styles.stickerFloat,
              Platform.select({
                web: { boxShadow: `0 16px 48px ${palette.stickerShadow}` } as const,
                default: {
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.28,
                  shadowRadius: 20,
                  elevation: 12,
                },
              }),
            ]}
          >
            <Image
              source={{ uri: previewUri }}
              style={styles.preview}
              resizeMode="contain"
              accessibilityLabel="Sticker preview"
            />
          </View>
          <Text style={[styles.hint, { color: palette.muted }]}>
            Save to your library, remove if it came from chat, or star this message.
          </Text>
          <View style={styles.actionsRow}>
            {isInLibrary ? (
              <Pressable
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await onRemoveFromLibrary(imageUrl);
                    onClose();
                  })
                }
                style={({ pressed }) => [
                  styles.btnSmall,
                  styles.btnOutline,
                  {
                    borderColor: palette.dangerBorder,
                    backgroundColor: darkMode ? 'rgba(127, 29, 29, 0.2)' : 'rgba(255, 255, 255, 0.95)',
                  },
                  pressed && !busy && { opacity: 0.9 },
                  busy && { opacity: 0.55 },
                ]}
              >
                <Trash2 size={15} color={palette.dangerText} strokeWidth={2} />
                <Text style={[styles.btnSmallLabel, { color: palette.dangerText }]}>Remove sticker</Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await onAddToLibrary(imageUrl);
                    onClose();
                  })
                }
                style={({ pressed }) => [
                  styles.btnSmall,
                  { backgroundColor: palette.addBg },
                  pressed && !busy && { opacity: 0.92 },
                  busy && { opacity: 0.55 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={palette.addText} size="small" />
                ) : (
                  <>
                    <Sticker size={15} color={palette.addText} strokeWidth={2} />
                    <Text style={[styles.btnSmallLabel, { color: palette.addText }]}>Add sticker</Text>
                  </>
                )}
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                onToggleFavorite(messageId);
                onClose();
              }}
              style={({ pressed }) => [
                styles.btnSmall,
                styles.btnOutline,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.ghostBg,
                },
                pressed && { opacity: 0.88 },
              ]}
            >
              <Heart
                size={15}
                color={isStarred ? '#e11d48' : palette.text}
                strokeWidth={2}
                fill={isStarred ? '#e11d48' : 'transparent'}
              />
              <Text style={[styles.btnSmallLabel, { color: palette.text }]}>
                {isStarred ? 'Unfavourite' : 'Favourite'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  backdropFill: {
    ...StyleSheet.absoluteFillObject,
  },
  /** No card — sticker floats on scrim; actions stack below. */
  floatingBlock: {
    width: '100%',
    maxWidth: 300,
    zIndex: 1,
    alignItems: 'center',
  },
  closePill: {
    alignSelf: 'flex-end',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stickerFloat: {
    alignSelf: 'center',
    width: 120,
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    marginBottom: 12,
  },
  preview: { width: '100%', height: '100%' },
  hint: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 12,
    textAlign: 'center',
    paddingHorizontal: 4,
    maxWidth: 280,
  },
  actionsRow: { flexDirection: 'row', gap: 8, width: '100%' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  btnOutline: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnLabel: { fontSize: 14, fontWeight: '600' },
  btnSmall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 34,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  btnSmallLabel: { fontSize: 12, fontWeight: '700' },
});
