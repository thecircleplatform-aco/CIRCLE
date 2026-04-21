import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import {
  fetchUserPublicProfileApi,
  submitModerationReportApi,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';

const REASONS: { code: string; label: string }[] = [
  { code: 'harassment', label: 'Harassment or bullying' },
  { code: 'spam', label: 'Spam or scams' },
  { code: 'explicit', label: 'Sexual or explicit content' },
  { code: 'violence', label: 'Violence or threats' },
  { code: 'misinformation', label: 'Misinformation' },
  { code: 'copyright', label: 'Copyright or impersonation' },
  { code: 'other', label: 'Something else' },
];

export type ReportUserScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
  /** When set, moderation receives `targetType: message` with this message id. */
  messageReport?: { messageId: string; chatId: string } | null;
};

export default function ReportUserScreen({
  targetUserId,
  darkMode = false,
  onBack,
  messageReport = null,
}: ReportUserScreenProps) {
  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(0, 0, 0, 0.08)';
  const accent = darkMode ? '#38bdf8' : '#0284c7';

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [reasonCode, setReasonCode] = useState('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setSessionUserId(s.userId);
        const p = await fetchUserPublicProfileApi(s.userId, targetUserId);
        if (!cancelled) setProfile(p);
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  const onSubmit = useCallback(async () => {
    if (!sessionUserId) {
      Alert.alert('Report', 'You need to be signed in.');
      return;
    }
    const hit = REASONS.find((r) => r.code === reasonCode);
    const reasonText = hit?.label || 'Report';
    const d = details.trim();
    if (d.length < 8) {
      Alert.alert('Details needed', 'Please add a few sentences (at least 8 characters) so moderators can review.');
      return;
    }
    setSubmitting(true);
    try {
      const detailsBody = messageReport
        ? `${d}\n\n---\nmessageId=${messageReport.messageId}\nchatId=${messageReport.chatId}\nreportedUserId=${targetUserId}`
        : d;
      if (messageReport) {
        await submitModerationReportApi(sessionUserId, {
          targetType: 'message',
          targetId: messageReport.messageId,
          reason: reasonText,
          details: detailsBody,
          reasonCode,
        });
      } else {
        await submitModerationReportApi(sessionUserId, {
          targetType: 'user',
          targetId: targetUserId,
          reason: reasonText,
          details: detailsBody,
          reasonCode,
        });
      }
      Alert.alert('Thanks', 'Your report was sent to the moderation team.', [{ text: 'OK', onPress: onBack }]);
    } catch (e) {
      Alert.alert('Report failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }, [sessionUserId, targetUserId, reasonCode, details, onBack, messageReport]);

  const display = profile?.displayName?.trim() || 'This member';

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
            {messageReport ? 'Report message' : 'Report'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={accent} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.lead, { color: text }]}>
              {messageReport ? (
                <>
                  You are reporting a message from{' '}
                  <Text style={{ fontWeight: '900' }}>{display}</Text> to Circle moderators. Include what violates the
                  rules. Reports are confidential.
                </>
              ) : (
                <>
                  You are reporting <Text style={{ fontWeight: '900' }}>{display}</Text> to Circle moderators. Reports
                  are confidential.
                </>
              )}
            </Text>

            <Text style={[styles.sectionLabel, { color: muted }]}>Reason</Text>
            <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              {REASONS.map((r) => {
                const on = reasonCode === r.code;
                return (
                  <Pressable
                    key={r.code}
                    onPress={() => setReasonCode(r.code)}
                    style={({ pressed }) => [
                      styles.reasonRow,
                      { borderBottomColor: border },
                      on && { backgroundColor: darkMode ? 'rgba(56,189,248,0.12)' : '#e0f2fe' },
                      pressed && { opacity: 0.88 },
                    ]}
                  >
                    <View style={[styles.radio, { borderColor: on ? accent : border }]}>
                      {on ? <View style={[styles.radioDot, { backgroundColor: accent }]} /> : null}
                    </View>
                    <Text style={[styles.reasonLabel, { color: text }]}>{r.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { color: muted }]}>What happened?</Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              placeholder="Include dates, screenshots descriptions, or links if relevant."
              placeholderTextColor={muted}
              multiline
              textAlignVertical="top"
              style={[
                styles.input,
                {
                  color: text,
                  borderColor: border,
                  backgroundColor: card,
                },
              ]}
            />

            <Pressable
              onPress={() => void onSubmit()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submit,
                { backgroundColor: accent, opacity: submitting ? 0.65 : pressed ? 0.9 : 1 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitText}>Submit report</Text>
              )}
            </Pressable>
          </ScrollView>
        )}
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
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', textAlign: 'center', marginRight: 36 },
  headerSpacer: { width: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, paddingBottom: 40 },
  lead: { fontSize: 15, lineHeight: 22, marginBottom: 20, fontWeight: '500' },
  sectionLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 16 },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  reasonLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  input: {
    minHeight: 140,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  submit: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
