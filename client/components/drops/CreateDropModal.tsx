import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type CircleTarget = { circleId: string; title: string };

type Props = {
  visible: boolean;
  circles: CircleTarget[];
  onClose: () => void;
  onSubmit: (payload: {
    text: string;
    imageUrl?: string;
    videoUrl?: string;
    circleId?: string | null;
    visibility: 'circle' | 'public';
  }) => Promise<void> | void;
};

export default function CreateDropModal({ visible, circles, onClose, onSubmit }: Props) {
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [targetCircleId, setTargetCircleId] = useState<string | null>(circles[0]?.circleId || null);
  const [visibility, setVisibility] = useState<'circle' | 'public'>('circle');
  const canPost = useMemo(() => text.trim().length > 0 || videoUrl.trim().length > 0, [text, videoUrl]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <Text style={styles.title}>What&apos;s your drop today?</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={600}
            placeholder="Share an insight, meme, question, or update..."
            placeholderTextColor="#64748b"
            style={styles.input}
          />
          <TextInput
            value={imageUrl}
            onChangeText={setImageUrl}
            placeholder="Image URL (optional, e.g. R2 public URL)"
            placeholderTextColor="#64748b"
            style={styles.urlInput}
            autoCapitalize="none"
          />
          <TextInput
            value={videoUrl}
            onChangeText={setVideoUrl}
            placeholder="Video URL (optional — Cloudflare R2 public or signed URL, MP4)"
            placeholderTextColor="#64748b"
            style={styles.urlInput}
            autoCapitalize="none"
          />

          <Text style={styles.label}>Post in</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {circles.map((c) => {
              const active = c.circleId === targetCircleId;
              return (
                <Pressable
                  key={c.circleId}
                  style={[styles.pill, active && styles.pillActive]}
                  onPress={() => {
                    setTargetCircleId(c.circleId);
                    setVisibility('circle');
                  }}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{c.title}</Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[styles.pill, visibility === 'public' && styles.pillActive]}
              onPress={() => setVisibility('public')}
            >
              <Text style={[styles.pillText, visibility === 'public' && styles.pillTextActive]}>
                Public Profile
              </Text>
            </Pressable>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.postBtn, !canPost && styles.postBtnDisabled]}
              disabled={!canPost}
              onPress={async () => {
                await onSubmit({
                  text: text.trim(),
                  imageUrl: imageUrl.trim() || undefined,
                  videoUrl: videoUrl.trim() || undefined,
                  circleId: visibility === 'circle' ? targetCircleId : null,
                  visibility,
                });
                setText('');
                setImageUrl('');
                setVideoUrl('');
                onClose();
              }}
            >
              <Text style={styles.postText}>Drop</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.55)' },
  sheet: {
    backgroundColor: '#020617',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.34)',
    padding: 14,
    gap: 10,
  },
  title: { color: '#f8fafc', fontSize: 18, fontWeight: '900' },
  input: {
    minHeight: 100,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.4)',
    padding: 10,
    color: '#e2e8f0',
    textAlignVertical: 'top',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
  },
  urlInput: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 9,
    color: '#e2e8f0',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
  },
  label: { color: '#94a3b8', fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  pills: { gap: 8 },
  pill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.4)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
  },
  pillActive: { borderColor: '#6366f1', backgroundColor: 'rgba(79, 70, 229, 0.3)' },
  pillText: { color: '#cbd5e1', fontWeight: '700', fontSize: 12 },
  pillTextActive: { color: '#eef2ff' },
  actions: { marginTop: 4, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  cancelText: { color: '#cbd5e1', fontWeight: '700' },
  postBtn: {
    borderRadius: 999,
    backgroundColor: '#6366f1',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  postBtnDisabled: { opacity: 0.45 },
  postText: { color: '#eef2ff', fontWeight: '900' },
});
