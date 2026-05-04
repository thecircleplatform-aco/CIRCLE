import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
} from 'react-native';
import { CircleHelp, Image as ImageIcon, Plus, Video, X } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { pickImageFromLibrary, pickMultipleImagesFromLibrary } from '../../lib/imageSend';
import { VIDEO_PICK_MAX_DURATION_SEC, pickVideoFromLibrary, uploadPickedVideo } from '../../lib/videoSend';
import DropPreview from './DropPreview';
import FormattingToolbar, { type FormattingAction } from './FormattingToolbar';
import ImageCanvasEditor, { type ImageCanvasEdits } from './ImageCanvasEditor';
import { applyFormattingAction } from '../../src/shared/composer/richText';

type Props = {
  visible: boolean;
  onBack: () => void;
  onSubmit: (payload: {
    title?: string;
    text: string;
    imageUrls?: string[];
    videoUrl?: string;
    postType?: 'text' | 'image' | 'carousel' | 'video' | 'link';
    payload?: Record<string, unknown>;
  }) => Promise<void> | void;
};

const MAX_ADVANCED_IMAGES = 5;

export default function AdvancedDropEditor({ visible, onBack, onSubmit }: Props) {
  const { theme } = useShellTheme();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [editingImage, setEditingImage] = useState<string | null>(null);
  const [hoveredImage, setHoveredImage] = useState<string | null>(null);
  const [imageEdits, setImageEdits] = useState<Record<string, ImageCanvasEdits>>({});
  const [posting, setPosting] = useState(false);
  const [bodySelection, setBodySelection] = useState({ start: 0, end: 0 });
  const bodySelectionRef = useRef({ start: 0, end: 0 });

  const canPost = useMemo(() => body.trim().length > 0 || images.length > 0 || !!videoUrl, [body, images.length, videoUrl]);

  if (!visible) return null;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.bg }]}>
        <Pressable onPress={onBack}><Text style={[styles.back, { color: theme.text }]}>Back</Text></Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Create Advanced Drop</Text>
        <Pressable
          onPress={async () => {
            if (!canPost || posting) return;
            setPosting(true);
            try {
              const postType = videoUrl
                ? 'video'
                : images.length > 1
                  ? 'carousel'
                  : images.length === 1
                    ? 'image'
                    : 'text';
              await onSubmit({
                title: title.trim() || undefined,
                text: body.trim(),
                imageUrls: images.length ? images : undefined,
                videoUrl: videoUrl || undefined,
                postType,
                payload: {
                  title: title.trim() || undefined,
                  blocks: body.split(/\r?\n/),
                  imageEdits,
                  advanced: true,
                },
              });
            } finally {
              setPosting(false);
            }
          }}
          style={[styles.postBtn, { backgroundColor: theme.accent }, (!canPost || posting) && styles.disabled]}
        >
          <Text style={[styles.postText, { color: theme.accentFg }]}>{posting ? 'Posting...' : 'Post'}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Title (optional)"
          placeholderTextColor={theme.placeholder}
          style={[styles.titleInput, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg, color: theme.text }]}
        />
        <FormattingToolbar
          variant="icons"
          onAction={(action: FormattingAction) =>
            setBody((prev) => {
              const next = applyFormattingAction(prev, action, bodySelectionRef.current);
              if (Platform.OS !== 'web' && next.selection) {
                requestAnimationFrame(() => setBodySelection(next.selection!));
              }
              bodySelectionRef.current = next.selection ?? bodySelectionRef.current;
              return next.text;
            })
          }
        />
        <View style={styles.mediaRow}>
          <Pressable
            style={[styles.mediaBtn, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
            onPress={async () => {
              const picked = await pickImageFromLibrary();
              if (!picked) return;
              setImages((prev) => [...prev, picked.publicUrl].slice(0, MAX_ADVANCED_IMAGES));
              setVideoUrl(null);
            }}
          >
            <ImageIcon size={16} color={theme.text} />
            <Text style={{ color: theme.text, fontWeight: '700' }}>Image block</Text>
          </Pressable>
          <Pressable
            style={[styles.mediaBtn, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
            onPress={async () => {
              const list = await pickMultipleImagesFromLibrary(8);
              if (!list.length) return;
              setImages(list.map((v) => v.publicUrl).slice(0, MAX_ADVANCED_IMAGES));
              setVideoUrl(null);
            }}
          >
            <ImageIcon size={16} color={theme.text} />
            <Text style={{ color: theme.text, fontWeight: '700' }}>Multi image</Text>
          </Pressable>
          <Pressable
            style={[styles.mediaBtn, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
            onPress={async () => {
              const picked = await pickVideoFromLibrary();
              if (!picked.ok) return;
              if (picked.video.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
                Alert.alert('Video', `Max ${VIDEO_PICK_MAX_DURATION_SEC}s`);
                return;
              }
              const up = await uploadPickedVideo(picked.video);
              setVideoUrl(up.publicUrl);
              setImages([]);
            }}
          >
            <Video size={16} color={theme.text} />
            <Text style={{ color: theme.text, fontWeight: '700' }}>Video block</Text>
          </Pressable>
        </View>
        {images.length ? (
          <View style={styles.editRow}>
            {images.map((uri) => (
              <Pressable
                key={uri}
                style={[styles.imageChip, { borderColor: theme.inputBorder, backgroundColor: theme.surface2 }]}
                onHoverIn={() => setHoveredImage(uri)}
                onHoverOut={() => setHoveredImage((prev) => (prev === uri ? null : prev))}
                onPress={() => setHoveredImage((prev) => (prev === uri ? null : uri))}
              >
                <Image source={{ uri }} style={styles.imageChipThumb} />
                {hoveredImage === uri ? (
                  <View style={[styles.imageChipOverlay, { backgroundColor: 'rgba(2, 6, 23, 0.55)' }]}>
                    <Pressable
                      style={[styles.imageAction, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                      onPress={() => setEditingImage(uri)}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>Edit</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.imageAction, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                      onPress={() =>
                        setImages((prev) => {
                          const idx = prev.indexOf(uri);
                          if (idx <= 0) return prev;
                          const next = [...prev];
                          next.splice(idx, 1);
                          next.unshift(uri);
                          return next;
                        })
                      }
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>Cover</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.imageAction, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                      onPress={() => setImages((prev) => prev.filter((v) => v !== uri))}
                    >
                      <X size={12} color={theme.text} />
                    </Pressable>
                  </View>
                ) : null}
              </Pressable>
            ))}
            {images.length < MAX_ADVANCED_IMAGES ? (
              <Pressable
                style={[styles.imageAddMore, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
                onPress={async () => {
                  const picked = await pickImageFromLibrary();
                  if (!picked) return;
                  setImages((prev) => [...prev, picked.publicUrl].slice(0, MAX_ADVANCED_IMAGES));
                  setVideoUrl(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Add image (${images.length}/${MAX_ADVANCED_IMAGES})`}
              >
                <Plus size={18} color={theme.textMuted} />
                <Text style={[styles.imageAddMoreText, { color: theme.textMuted }]}>
                  Add
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <TextInput
          value={body}
          onChangeText={setBody}
          onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
            const sel = e.nativeEvent.selection;
            bodySelectionRef.current = sel;
            if (Platform.OS !== 'web') setBodySelection(sel);
          }}
          selection={Platform.OS === 'web' ? undefined : bodySelection}
          multiline
          placeholder="Write rich drop content..."
          placeholderTextColor={theme.placeholder}
          style={[styles.editor, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg, color: theme.text }]}
        />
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
          <Text style={[styles.helpText, { color: theme.textMuted }]}>Wanna create more advance post?</Text>
        </View>
        <Pressable
          style={[styles.previewToggle, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
          onPress={() => setPreviewMode((v) => !v)}
        >
          <Text style={{ color: theme.text, fontWeight: '700' }}>{previewMode ? 'Hide preview' : 'Preview mode'}</Text>
        </Pressable>
        {previewMode ? <DropPreview title={title} body={body} imageUrls={images} videoUrl={videoUrl} /> : null}
      </ScrollView>
      <ImageCanvasEditor
        visible={!!editingImage}
        imageUrl={editingImage}
        onClose={() => setEditingImage(null)}
        onSave={(edits) => {
          if (!editingImage) return;
          setImageEdits((prev) => ({ ...prev, [editingImage]: edits }));
          setEditingImage(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 200 },
  header: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '900' },
  postBtn: { minHeight: 34, borderRadius: 17, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  postText: { fontWeight: '900' },
  disabled: { opacity: 0.5 },
  content: { padding: 14, gap: 10, paddingBottom: 120 },
  titleInput: { minHeight: 44, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, fontSize: 16, fontWeight: '700' },
  mediaRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  mediaBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 6 },
  editRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  imageChip: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, width: 88, height: 88, overflow: 'hidden', position: 'relative' },
  imageAddMore: {
    width: 88,
    height: 88,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  imageAddMoreText: { fontSize: 12, fontWeight: '700' },
  imageChipThumb: { width: '100%', height: '100%' },
  imageChipOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  imageAction: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    minHeight: 20,
    minWidth: 20,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editor: { minHeight: 220, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, textAlignVertical: 'top', fontSize: 16, lineHeight: 22 },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  helpText: { fontSize: 12, fontWeight: '600' },
  previewToggle: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
});
