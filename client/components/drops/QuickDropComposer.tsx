import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image as ImageIcon, Images, Smile, Video, X, CircleHelp } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { pickImageFromLibrary, pickMultipleImagesFromLibrary } from '../../lib/imageSend';
import FormattingToolbar, { type FormattingAction } from './FormattingToolbar';
import { appendFormattingToken, parseInlineRichText } from '../../src/shared/composer/richText';
import { pickVideoFromLibrary, uploadPickedVideo, VIDEO_PICK_MAX_DURATION_SEC } from '../../lib/videoSend';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: { text: string; imageUrls?: string[]; videoUrl?: string }) => Promise<void> | void;
};

export default function QuickDropComposer({ visible, onClose, onSubmit }: Props) {
  const { theme } = useShellTheme();
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [hoveredImage, setHoveredImage] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const sheetAnim = useRef(new Animated.Value(20)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const canPost = useMemo(() => text.trim().length > 0 || images.length > 0 || !!videoUrl, [text, images.length, videoUrl]);
  const segments = useMemo(() => parseInlineRichText(text), [text]);

  useEffect(() => {
    if (!visible) return;
    Animated.parallel([
      Animated.timing(sheetAnim, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, opacityAnim, sheetAnim]);

  const pickSingle = async () => {
    const picked = await pickImageFromLibrary();
    if (!picked) return;
    setImages([picked.publicUrl]);
    setVideoUrl(null);
  };

  const pickMulti = async () => {
    const batch = await pickMultipleImagesFromLibrary(8);
    if (!batch.length) return;
    setImages(batch.map((item) => item.publicUrl));
    setVideoUrl(null);
  };

  const pickVideo = async () => {
    const picked = await pickVideoFromLibrary();
    if (!picked.ok) return;
    if (picked.video.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
      Alert.alert('Video length', `Video will be limited to ${VIDEO_PICK_MAX_DURATION_SEC}s.`);
    }
    const up = await uploadPickedVideo(picked.video);
    setVideoUrl(up.publicUrl);
    setImages([]);
  };

  if (!visible) return null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, borderColor: theme.border, opacity: opacityAnim, transform: [{ translateY: sheetAnim }] },
        ]}
      >
        <FormattingToolbar
          compact
          onAction={(action) => {
            setText((prev) => appendFormattingToken(prev, action));
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        />
        {images.length ? (
          <View style={styles.previewRow}>
            {images.slice(0, 4).map((uri, idx) => (
              <Pressable
                key={`${uri}-${idx}`}
                onHoverIn={() => setHoveredImage(idx)}
                onHoverOut={() => setHoveredImage((prev) => (prev === idx ? null : prev))}
                onPress={() => setHoveredImage((prev) => (prev === idx ? null : idx))}
                style={styles.thumbWrap}
              >
                <Image source={{ uri }} style={styles.thumb} />
                {hoveredImage === idx ? (
                  <View style={[styles.thumbOverlay, { backgroundColor: 'rgba(2, 6, 23, 0.52)' }]}>
                    <Pressable
                      style={[styles.thumbAction, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                      onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>Remove</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.thumbAction, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                      onPress={() =>
                        setImages((prev) => {
                          if (idx <= 0 || idx >= prev.length) return prev;
                          const next = [...prev];
                          const [picked] = next.splice(idx, 1);
                          next.unshift(picked);
                          return next;
                        })
                      }
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>Cover</Text>
                    </Pressable>
                  </View>
                ) : null}
              </Pressable>
            ))}
            <Pressable style={[styles.remove, { borderColor: theme.inputBorder }]} onPress={() => setImages([])}>
              <X size={14} color={theme.text} />
            </Pressable>
          </View>
        ) : null}
        {videoUrl ? (
          <View style={[styles.videoTag, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
            <Video size={14} color={theme.text} />
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Video attached</Text>
            <Pressable onPress={() => setVideoUrl(null)}><Text style={{ color: theme.accent, fontWeight: '800' }}>Remove</Text></Pressable>
          </View>
        ) : null}
        <View style={[styles.inputWrap, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
          {Platform.OS !== 'web' ? (
            <Text style={[styles.richText, { color: theme.text }]} pointerEvents="none">
              {segments.length ? (
                segments.map((part, idx) => (
                  <Text
                    key={`${part.text}-${idx}`}
                    style={[
                      part.bold ? styles.bold : null,
                      part.italic ? styles.italic : null,
                      part.strike ? styles.strike : null,
                      part.mono ? styles.mono : null,
                    ]}
                  >
                    {part.text}
                  </Text>
                ))
              ) : (
                <Text style={{ color: theme.placeholder }}>Share your drop...</Text>
              )}
            </Text>
          ) : null}
          <TextInput
            ref={inputRef}
            autoFocus
            multiline
            value={text}
            onChangeText={setText}
            selectionColor={theme.text}
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            importantForAutofill="no"
            style={[styles.input, { color: Platform.OS === 'web' ? theme.text : 'transparent' }]}
            placeholder=""
          />
        </View>
        <View style={styles.helpRow}>
          <Pressable
            style={[styles.helpBtn, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
            onPress={() =>
              Alert.alert(
                'Creator Studio',
                'Wanna create more advanced post?\nDouble click on + icon to go to creator studio.'
              )
            }
          >
            <CircleHelp size={14} color={theme.textMuted} />
          </Pressable>
          <Text style={[styles.helpText, { color: theme.textMuted }]}>
            Wanna create more advance post?
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable style={[styles.iconBtn, { borderColor: theme.inputBorder }]} onPress={() => void pickSingle()}>
            <ImageIcon size={17} color={theme.text} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { borderColor: theme.inputBorder }]} onPress={() => void pickMulti()}>
            <Images size={17} color={theme.text} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { borderColor: theme.inputBorder }]} onPress={() => setText((prev) => `${prev}${prev ? ' ' : ''}😊`)}>
            <Smile size={17} color={theme.text} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { borderColor: theme.inputBorder }]} onPress={() => void pickVideo()}>
            <Video size={17} color={theme.text} />
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable
            disabled={!canPost || posting}
            style={[styles.postBtn, { backgroundColor: theme.accent }, (!canPost || posting) && styles.disabled]}
            onPress={async () => {
              if (!canPost || posting) return;
              const submitText = text.trim();
              const submitImages = images.length ? [...images] : undefined;
              const submitVideo = videoUrl || undefined;
              // Optimistic close: dismiss composer immediately, then submit in background.
              onClose();
              try {
                setPosting(true);
                await onSubmit({ text: submitText, imageUrls: submitImages, videoUrl: submitVideo });
                setText('');
                setImages([]);
                setVideoUrl(null);
              } catch (e) {
                Alert.alert('Post failed', e instanceof Error ? e.message : String(e));
              } finally {
                setPosting(false);
              }
            }}
          >
            <Text style={[styles.postText, { color: theme.accentFg }]}>{posting ? 'Posting...' : 'Post'}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 120 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.45)' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  thumbWrap: { position: 'relative' },
  previewRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  thumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#cbd5e1' },
  thumbOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  thumbAction: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  remove: { width: 30, height: 30, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  videoTag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    minHeight: 36,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inputWrap: { minHeight: 120, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, position: 'relative' },
  richText: { fontSize: 16, lineHeight: 22 },
  input: { ...StyleSheet.absoluteFillObject, padding: 10, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: 'monospace' },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  helpText: { fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  postBtn: { minHeight: 36, borderRadius: 18, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  postText: { fontWeight: '900' },
});
