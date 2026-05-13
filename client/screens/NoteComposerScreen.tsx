import { ChevronLeft, ImagePlus, Send, X } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createProfileNoteApi } from '../lib/profileNotesApi';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { compressAndUploadPickedImage } from '../lib/imageSend';
import * as ImagePicker from 'expo-image-picker';

const SCREEN_W = Dimensions.get('window').width;

export type NoteComposerScreenProps = {
  sessionUserId: string;
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

export default function NoteComposerScreen({ sessionUserId, targetUserId, darkMode = false, onBack }: NoteComposerScreenProps) {
  const { theme } = useShellTheme();

  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(0, 0, 0, 0.08)';
  const accent = darkMode ? '#38bdf8' : '#0284c7';

  const [body, setBody] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const pickImage = async () => {
    if (imageUrls.length >= 4) {
      Alert.alert('Limit', 'You can attach up to 4 images.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.length) return;
      const slots = 4 - imageUrls.length;
      const assets = result.assets.slice(0, slots);
      for (const asset of assets) {
        setUploading(true);
        try {
          const { publicUrl } = await compressAndUploadPickedImage(
            asset.uri,
            asset.width || 800,
            asset.height || 600
          );
          setImageUrls((prev) => [...prev, publicUrl]);
        } catch (e) {
          Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
        } finally {
          setUploading(false);
        }
      }
    } catch (e) {
      Alert.alert('Picker error', e instanceof Error ? e.message : String(e));
    }
  };

  const removeImage = (idx: number) => {
    setImageUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const onSend = useCallback(async () => {
    const trimmed = body.trim();
    if (!trimmed && imageUrls.length === 0) {
      Alert.alert('Empty', 'Please write something or attach an image.');
      return;
    }
    setSending(true);
    try {
      await createProfileNoteApi(sessionUserId, targetUserId, {
        body: trimmed,
        imageUrls,
      });
      onBack();
    } catch (e) {
      Alert.alert('Post failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }, [body, imageUrls, sessionUserId, targetUserId, onBack]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}
      >
        <View style={[styles.header, { borderBottomColor: border }]}>
          <Pressable onPress={onBack} hitSlop={12} style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}>
            <ChevronLeft color={text} size={28} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: text }]} numberOfLines={1}>
            Write a note
          </Text>
          <Pressable
            onPress={() => void onSend()}
            disabled={sending || uploading}
            style={({ pressed }) => [styles.sendTop, { opacity: sending || uploading ? 0.5 : pressed ? 0.8 : 1 }]}
          >
            {sending ? (
              <ActivityIndicator size="small" color={accent} />
            ) : (
              <Send size={22} color={accent} />
            )}
          </Pressable>
        </View>

        <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What would you like to say?"
            placeholderTextColor={muted}
            multiline
            textAlignVertical="top"
            style={[styles.input, { color: text, borderColor: border, backgroundColor: card }]}
            maxLength={2000}
          />

          {imageUrls.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageRow}>
              {imageUrls.map((uri, idx) => (
                <View key={idx} style={styles.imageWrap}>
                  <Image source={{ uri }} style={styles.image} resizeMode="cover" />
                  <Pressable onPress={() => removeImage(idx)} style={styles.removeBtn}>
                    <X size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}

          <Pressable
            onPress={pickImage}
            disabled={uploading || imageUrls.length >= 4}
            style={({ pressed }) => [
              styles.imageBtn,
              { borderColor: border, opacity: uploading || imageUrls.length >= 4 ? 0.5 : pressed ? 0.85 : 1 },
            ]}
          >
            <ImagePlus size={20} color={accent} />
            <Text style={[styles.imageBtnText, { color: accent }]}>
              {uploading ? 'Uploading…' : `Add image (${imageUrls.length}/4)`}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  back: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', textAlign: 'center', marginHorizontal: 8 },
  sendTop: { padding: 8 },
  body: { flex: 1, padding: 16 },
  input: {
    minHeight: 140,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 15,
    lineHeight: 22,
  },
  imageRow: { marginTop: 12 },
  imageWrap: { marginRight: 10, position: 'relative' },
  image: { width: 120, height: 120, borderRadius: 12 },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  imageBtnText: { fontSize: 14, fontWeight: '600' },
});
