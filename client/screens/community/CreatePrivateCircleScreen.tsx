import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChevronLeft, Shield, Sparkles, Users, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  CATEGORY_OPTIONS,
  GROUP_TYPE_OPTIONS,
  LANGUAGE_OPTIONS,
  PRIVATE_CIRCLE_MEMBER_CAP,
} from '../../lib/community/constants';
import { createPrivateCircleApi } from '../../lib/community/privateCirclesApi';
import type { CreatePrivateCircleInput, PrivateCircleGroupType, PrivateCircleVisibility } from '../../lib/community/types';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  visible: boolean;
  userId: string | null;
  onClose: () => void;
  onCreated: (privateCircleId: string) => void;
};

export default function CreatePrivateCircleScreen({ visible, userId, onClose, onCreated }: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [groupType, setGroupType] = useState<PrivateCircleGroupType>('friend_group');
  const [category, setCategory] = useState('general');
  const [primaryLanguage, setPrimaryLanguage] = useState('en');
  const [visibility, setVisibility] = useState<PrivateCircleVisibility>('private');
  const [aiModeration, setAiModeration] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [invitePolicy, setInvitePolicy] = useState<'open' | 'owner_approval' | 'link_only'>('owner_approval');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const reset = useCallback(() => {
    setStep(0);
    setTitle('');
    setDescription('');
    setGroupType('friend_group');
    setCategory('general');
    setPrimaryLanguage('en');
    setVisibility('private');
    setAiModeration(true);
    setVoiceEnabled(true);
    setInvitePolicy('owner_approval');
    setBusy(false);
    setErr(null);
  }, []);

  const close = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  const canNext = useMemo(() => {
    if (step === 0) return title.trim().length >= 2;
    return true;
  }, [step, title]);

  const submit = useCallback(async () => {
    if (!userId || busy) return;
    setErr(null);
    setBusy(true);
    try {
      const input: CreatePrivateCircleInput = {
        title: title.trim(),
        description: description.trim(),
        groupType,
        category,
        primaryLanguage,
        visibility,
        aiModerationEnabled: aiModeration,
        voiceRoomsEnabled: voiceEnabled,
        invitePolicy,
        messagePermissions: 'all_members',
      };
      const out = await createPrivateCircleApi(userId, input);
      close();
      onCreated(out.privateCircleId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create Private Circle');
    } finally {
      setBusy(false);
    }
  }, [
    userId,
    busy,
    title,
    description,
    groupType,
    category,
    primaryLanguage,
    visibility,
    aiModeration,
    voiceEnabled,
    invitePolicy,
    close,
    onCreated,
  ]);

  const stepTitle =
    step === 0 ? 'Name your space' : step === 1 ? 'Community type' : step === 2 ? 'Privacy & tools' : 'Ready to launch';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Pressable onPress={step > 0 ? () => setStep((s) => s - 1) : close} hitSlop={12}>
            {step > 0 ? <ChevronLeft size={24} color={theme.text} /> : <X size={24} color={theme.textSecondary} />}
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={[styles.headerEyebrow, { color: theme.accent }]}>Private Circle</Text>
            <Text style={[styles.headerTitle, { color: theme.text }]}>{stepTitle}</Text>
          </View>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.progressRow}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[
                styles.progressDot,
                { backgroundColor: i <= step ? theme.accent : theme.border },
              ]}
            />
          ))}
        </View>

        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {step === 0 && (
              <>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Circle name</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Night Study Crew"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
                  maxLength={80}
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Description</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="What is this community about?"
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[
                    styles.input,
                    styles.textArea,
                    { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
                  ]}
                  maxLength={2000}
                />
                <View style={[styles.hintCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Users size={18} color={theme.accent} />
                  <Text style={[styles.hintText, { color: theme.textSecondary }]}>
                    Private Circles grow up to {PRIVATE_CIRCLE_MEMBER_CAP.toLocaleString()} members. You can apply to
                    upgrade into a public Circle later.
                  </Text>
                </View>
              </>
            )}

            {step === 1 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Group type</Text>
                <View style={styles.chipGrid}>
                  {GROUP_TYPE_OPTIONS.map((opt) => {
                    const active = groupType === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setGroupType(opt.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? theme.accent : theme.border,
                            backgroundColor: active ? `${theme.accent}18` : theme.surface,
                          },
                        ]}
                      >
                        <Text style={styles.chipEmoji}>{opt.emoji}</Text>
                        <Text style={[styles.chipLabel, { color: theme.text }]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Category</Text>
                <View style={styles.rowChips}>
                  {CATEGORY_OPTIONS.map((c) => {
                    const active = category === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCategory(c.id)}
                        style={[
                          styles.rowChip,
                          {
                            borderColor: active ? theme.accent : theme.border,
                            backgroundColor: active ? `${theme.accent}18` : theme.surface,
                          },
                        ]}
                      >
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: active ? '700' : '500' }}>
                          {c.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Primary language</Text>
                <View style={styles.rowChips}>
                  {LANGUAGE_OPTIONS.slice(0, 6).map((l) => {
                    const active = primaryLanguage === l.id;
                    return (
                      <Pressable
                        key={l.id}
                        onPress={() => setPrimaryLanguage(l.id)}
                        style={[
                          styles.rowChip,
                          {
                            borderColor: active ? theme.accent : theme.border,
                            backgroundColor: active ? `${theme.accent}18` : theme.surface,
                          },
                        ]}
                      >
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: active ? '700' : '500' }}>
                          {l.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {step === 2 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Visibility</Text>
                {(
                  [
                    ['private', 'Private', 'Invite-only, hidden from discovery'],
                    ['invite_only', 'Invite only', 'Join via link or approval'],
                  ] as const
                ).map(([id, label, sub]) => {
                  const active = visibility === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setVisibility(id)}
                      style={[
                        styles.optionRow,
                        { borderColor: active ? theme.accent : theme.border, backgroundColor: theme.surface },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.optionTitle, { color: theme.text }]}>{label}</Text>
                        <Text style={[styles.optionSub, { color: theme.textMuted }]}>{sub}</Text>
                      </View>
                      <View style={[styles.radio, { borderColor: active ? theme.accent : theme.border }]}>
                        {active ? <View style={[styles.radioInner, { backgroundColor: theme.accent }]} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
                <View style={[styles.toggleRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                  <Shield size={20} color={theme.accent} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <Text style={[styles.optionTitle, { color: theme.text }]}>AI moderation assist</Text>
                    <Text style={[styles.optionSub, { color: theme.textMuted }]}>
                      Helps detect spam — never auto-punishes without admin review
                    </Text>
                  </View>
                  <Switch value={aiModeration} onValueChange={setAiModeration} trackColor={{ true: theme.accent }} />
                </View>
                <View style={[styles.toggleRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                  <Sparkles size={20} color={theme.accent} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <Text style={[styles.optionTitle, { color: theme.text }]}>Voice rooms</Text>
                    <Text style={[styles.optionSub, { color: theme.textMuted }]}>Live voice & video lounges</Text>
                  </View>
                  <Switch value={voiceEnabled} onValueChange={setVoiceEnabled} trackColor={{ true: theme.accent }} />
                </View>
              </>
            )}

            {step === 3 && (
              <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.summaryTitle, { color: theme.text }]}>{title.trim()}</Text>
                {description.trim() ? (
                  <Text style={[styles.summaryBody, { color: theme.textSecondary }]}>{description.trim()}</Text>
                ) : null}
                <Text style={[styles.summaryMeta, { color: theme.textMuted }]}>
                  {GROUP_TYPE_OPTIONS.find((g) => g.id === groupType)?.label} ·{' '}
                  {visibility === 'private' ? 'Private' : 'Invite only'}
                </Text>
                <Text style={[styles.summaryMeta, { color: theme.textMuted }]}>
                  Default channels: General, Announcements, Media, Study, Voice, AI, Events
                </Text>
              </View>
            )}

            {err ? <Text style={[styles.err, { color: theme.errorText }]}>{err}</Text> : null}
          </ScrollView>
        </KeyboardAvoidingView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg, borderTopColor: theme.border }]}>
          {step < 3 ? (
            <Pressable
              disabled={!canNext}
              onPress={() => setStep((s) => s + 1)}
              style={[styles.primaryBtn, { backgroundColor: canNext ? theme.accent : theme.border }]}
            >
              <Text style={styles.primaryBtnText}>Continue</Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={busy || !userId}
              onPress={() => void submit()}
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Create Private Circle</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  headerTitle: { fontSize: 17, fontWeight: '700', marginTop: 2 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
  },
  progressDot: { width: 28, height: 4, borderRadius: 2 },
  scroll: { padding: spacing.lg },
  label: { fontSize: 13, fontWeight: '600', marginBottom: spacing.sm, marginTop: spacing.md },
  input: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: Platform.OS === 'web' ? 12 : 14,
    fontSize: 16,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  hintCard: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.xl,
  },
  hintText: { flex: 1, fontSize: 13, lineHeight: 19 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: spacing.lg, marginBottom: spacing.md },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  chipEmoji: { fontSize: 20 },
  chipLabel: { fontSize: 13, fontWeight: '600', flex: 1 },
  rowChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rowChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, borderWidth: 1 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  optionTitle: { fontSize: 15, fontWeight: '600' },
  optionSub: { fontSize: 12, marginTop: 2 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  summaryCard: { padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1 },
  summaryTitle: { fontSize: 22, fontWeight: '800' },
  summaryBody: { fontSize: 14, lineHeight: 20, marginTop: spacing.sm },
  summaryMeta: { fontSize: 12, marginTop: spacing.md },
  err: { marginTop: spacing.lg, fontSize: 13 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    borderRadius: radius.xl,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
