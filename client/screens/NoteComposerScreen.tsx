import { ChevronDown, ChevronLeft, ImagePlus, Send, Sparkles, X } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';

import NoteComposerChip from '../components/notes/NoteComposerChip';
import { notesPalette } from '../components/notes/notesTheme';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { aiCompanionGeminiRequest } from '../lib/aiCompanionApi';
import { compressAndUploadPickedImage } from '../lib/imageSend';
import { uiImpactLight } from '../lib/haptics';
import {
  createProfileNoteApi,
  NOTE_MOODS,
  NOTE_PRIVACY_OPTIONS,
  type NoteMood,
  type NotePrivacy,
} from '../lib/notesApi';
import { getNoteMoodLucideIcon, getNotePrivacyLucideIcon } from '../lib/notesMoodIcons';
import { playNoteSendFeedback } from '../lib/uiSendFeedback';
import { radius, spacing } from '../src/shared/theme/tokens';

export type NoteComposerScreenProps = {
  sessionUserId: string;
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

const CHIP_STRIP = {
  paddingRight: spacing.lg,
  gap: spacing.sm,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
};

export default function NoteComposerScreen({
  sessionUserId,
  targetUserId,
  darkMode = false,
  onBack,
}: NoteComposerScreenProps) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const c = notesPalette(theme, darkMode);
  const { width: windowWidth } = useWindowDimensions();
  const desktopWeb = Platform.OS === 'web' && windowWidth >= 768;

  const [body, setBody] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [mood, setMood] = useState<NoteMood | null>(null);
  const [privacy, setPrivacy] = useState<NotePrivacy>('public');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const draftTrimmed = body.trim();
  const canPolishWithAi = draftTrimmed.length >= 3 && !aiBusy;

  const selectedPrivacy = useMemo(
    () => NOTE_PRIVACY_OPTIONS.find((o) => o.id === privacy) ?? NOTE_PRIVACY_OPTIONS[0],
    [privacy]
  );
  const SelectedPrivacyIcon = getNotePrivacyLucideIcon(selectedPrivacy.iconKey);

  const pickImage = async () => {
    if (imageUrls.length >= 6) {
      Alert.alert(t('notes.composer.limit'), t('notes.composer.limitImages'));
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.length) return;
      for (const asset of result.assets.slice(0, 6 - imageUrls.length)) {
        setUploading(true);
        try {
          const { publicUrl } = await compressAndUploadPickedImage(
            asset.uri,
            asset.width || 800,
            asset.height || 600
          );
          setImageUrls((prev) => [...prev, publicUrl]);
        } catch (e) {
          Alert.alert(t('notes.composer.uploadFail'), e instanceof Error ? e.message : String(e));
        } finally {
          setUploading(false);
        }
      }
    } catch (e) {
      Alert.alert(t('notes.composer.pickerFail'), e instanceof Error ? e.message : String(e));
    }
  };

  const polishWithAi = async () => {
    if (!canPolishWithAi) return;
    setAiBusy(true);
    try {
      const moodLine = mood?.activity
        ? ` Mood context: ${[mood.emoji, mood.activity].filter(Boolean).join(' ')}.`
        : '';
      const polished = await aiCompanionGeminiRequest({
        userId: sessionUserId,
        history: [],
        intent: 'companion',
        message:
          `You are helping polish a short personal note for a social profile. Improve clarity, warmth, and flow. ` +
          `Keep the same meaning and language as the draft. Do not add hashtags or emojis unless the draft already has them. ` +
          `Return ONLY the polished note text, nothing else.${moodLine}\n\nDraft:\n${draftTrimmed}`,
      });
      const next = polished.trim();
      if (next) {
        setBody(next);
        uiImpactLight();
      }
    } catch (e) {
      Alert.alert(t('notes.composer.aiFail'), e instanceof Error ? e.message : String(e));
    } finally {
      setAiBusy(false);
    }
  };

  const onSend = useCallback(async () => {
    const trimmed = body.trim();
    if (!trimmed && imageUrls.length === 0) {
      Alert.alert(t('notes.composer.emptyTitle'), t('notes.composer.emptyBody'));
      return;
    }
    setSending(true);
    try {
      await createProfileNoteApi(sessionUserId, targetUserId, {
        body: trimmed || ' ',
        imageUrls,
        media: imageUrls.map((url) => ({ type: 'image', url })),
        noteType: imageUrls.length ? 'photo' : mood ? 'mood' : 'text',
        privacy,
        mood: mood || undefined,
        commentsEnabled,
      });
      await playNoteSendFeedback();
      onBack();
    } catch (e) {
      Alert.alert(t('notes.composer.postFail'), e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }, [body, imageUrls, mood, privacy, commentsEnabled, sessionUserId, targetUserId, onBack, t]);

  const trackOff = darkMode ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.45)';
  const trackOn = darkMode ? theme.accent : theme.accent;
  const thumbColor = '#ffffff';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}
      >
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Pressable onPress={onBack} hitSlop={12}>
            <ChevronLeft color={c.text} size={28} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: c.text }]}>{t('notes.composer.title')}</Text>
          <Pressable onPress={() => void onSend()} disabled={sending || uploading}>
            {sending ? <ActivityIndicator color={c.accent} /> : <Send size={22} color={c.accent} />}
          </Pressable>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.bodyContent, desktopWeb && styles.bodyContentDesktop]}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <Animated.View entering={FadeInDown.duration(320).springify().damping(20)}>
            <Text style={[styles.sectionLabel, { color: c.muted }]}>{t('notes.composer.mood')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipStripScroll}
              contentContainerStyle={CHIP_STRIP}
              nestedScrollEnabled
            >
              {NOTE_MOODS.map((m) => {
                const active = mood?.activity === m.activity;
                const MoodIcon = getNoteMoodLucideIcon(m.iconKey);
                return (
                  <NoteComposerChip
                    key={m.activity}
                    label={m.activity}
                    selected={active}
                    icon={MoodIcon}
                    emojiAccent={m.emoji}
                    onPress={() =>
                      setMood(active ? null : { emoji: m.emoji, label: m.label, activity: m.activity })
                    }
                  />
                );
              })}
            </ScrollView>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(40).duration(320).springify().damping(20)}>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder={t('notes.composer.placeholder')}
              placeholderTextColor={c.muted}
              multiline
              textAlignVertical="top"
              style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.card }]}
              maxLength={4000}
            />

            <Pressable
              onPress={() => void polishWithAi()}
              disabled={!canPolishWithAi}
              style={[styles.aiRow, !canPolishWithAi && styles.aiRowDisabled]}
            >
              {aiBusy ? (
                <ActivityIndicator size="small" color={c.accent} />
              ) : (
                <Sparkles size={16} color={canPolishWithAi ? c.accent : c.muted} />
              )}
              <Text style={[styles.aiTxt, { color: canPolishWithAi ? c.accent : c.muted }]}>
                {aiBusy ? t('notes.composer.aiBusy') : t('notes.composer.aiCaption')}
              </Text>
            </Pressable>
            {!draftTrimmed ? (
              <Text style={[styles.aiHint, { color: c.muted }]}>{t('notes.composer.aiHint')}</Text>
            ) : null}

            {imageUrls.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageRow}>
                {imageUrls.map((uri, idx) => (
                  <View key={idx} style={styles.imageWrap}>
                    <Image source={{ uri }} style={styles.image} />
                    <Pressable
                      onPress={() => setImageUrls((p) => p.filter((_, i) => i !== idx))}
                      style={styles.removeBtn}
                    >
                      <X size={14} color="#fff" />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.mediaRow}>
              <View style={styles.audienceWrap}>
                <Pressable
                  onPress={() => setAudienceOpen((v) => !v)}
                  style={[
                    styles.audienceTrigger,
                    { borderColor: c.border, backgroundColor: c.card },
                    audienceOpen && { borderColor: c.accent },
                  ]}
                >
                  <SelectedPrivacyIcon size={18} color={c.accent} strokeWidth={2.2} />
                  <View style={styles.audienceTriggerText}>
                    <Text style={[styles.audienceKicker, { color: c.muted }]}>
                      {t('notes.composer.audienceLabel')}
                    </Text>
                    <Text style={[styles.audienceValue, { color: c.text }]} numberOfLines={1}>
                      {t(selectedPrivacy.labelKey)}
                    </Text>
                  </View>
                  <View style={audienceOpen ? styles.chevronOpen : undefined}>
                    <ChevronDown size={18} color={c.muted} />
                  </View>
                </Pressable>
                {audienceOpen ? (
                  <View
                    style={[
                      styles.audienceMenu,
                      { borderColor: c.border, backgroundColor: c.card },
                    ]}
                  >
                    {NOTE_PRIVACY_OPTIONS.map((opt) => {
                      const PrivacyIcon = getNotePrivacyLucideIcon(opt.iconKey);
                      const selected = privacy === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => {
                            setPrivacy(opt.id);
                            setAudienceOpen(false);
                            uiImpactLight();
                          }}
                          style={[
                            styles.audienceItem,
                            selected && { backgroundColor: c.accentSoft },
                          ]}
                        >
                          <PrivacyIcon size={16} color={selected ? c.accent : c.muted} />
                          <Text
                            style={[
                              styles.audienceItemTxt,
                              { color: selected ? c.accent : c.text },
                            ]}
                          >
                            {t(opt.labelKey)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={pickImage}
                disabled={uploading || imageUrls.length >= 6}
                style={[
                  styles.mediaBtn,
                  { borderColor: c.border, backgroundColor: c.card },
                  (uploading || imageUrls.length >= 6) && styles.mediaBtnDisabled,
                ]}
              >
                <ImagePlus size={20} color={c.accent} />
                <Text style={[styles.mediaBtnTxt, { color: c.accent }]} numberOfLines={1}>
                  {uploading ? t('notes.composer.uploading') : t('notes.composer.addMedia')}
                </Text>
              </Pressable>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(320).springify().damping(20)}>
            <View
              style={[
                styles.toggleCard,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <View style={styles.toggleCopy}>
                <Text style={[styles.toggleLabel, { color: c.text }]}>
                  {t('notes.composer.commentsOn')}
                </Text>
                <Text style={[styles.toggleSub, { color: c.muted }]}>
                  {commentsEnabled
                    ? t('notes.composer.commentsOnSub')
                    : t('notes.composer.commentsOffSub')}
                </Text>
              </View>
              <Switch
                value={commentsEnabled}
                onValueChange={setCommentsEnabled}
                trackColor={{ false: trackOff, true: trackOn }}
                thumbColor={thumbColor}
                ios_backgroundColor={trackOff}
              />
            </View>
          </Animated.View>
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
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  body: { flex: 1 },
  bodyContent: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  bodyContentDesktop: {
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  chipStripScroll: { marginBottom: spacing.md },
  input: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
    fontSize: 16,
    lineHeight: 24,
  },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  aiRowDisabled: { opacity: 0.55 },
  aiTxt: { fontSize: 13, fontWeight: '700' },
  aiHint: { fontSize: 11, marginTop: 4, marginLeft: 2 },
  imageRow: { marginTop: spacing.md },
  imageWrap: { marginRight: spacing.sm, position: 'relative' },
  image: { width: 100, height: 100, borderRadius: radius.lg },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  audienceWrap: {
    flex: 1,
    minWidth: 0,
    zIndex: 4,
  },
  audienceTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 48,
  },
  audienceTriggerText: { flex: 1, minWidth: 0 },
  audienceKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  audienceValue: { fontSize: 14, fontWeight: '700', marginTop: 1 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  audienceMenu: {
    marginTop: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  audienceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  audienceItemTxt: { fontSize: 14, fontWeight: '600', flex: 1 },
  mediaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 48,
    maxWidth: '46%',
  },
  mediaBtnDisabled: { opacity: 0.5 },
  mediaBtnTxt: { fontSize: 13, fontWeight: '700' },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  toggleCopy: { flex: 1, paddingRight: spacing.md },
  toggleLabel: { fontSize: 15, fontWeight: '700' },
  toggleSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
});
