import { ChevronLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  onClose: () => void;
};

export default function E2eeInfoScreen({ onClose }: Props) {
  const { theme } = useShellTheme();

  return (
    <View style={styles.overlayRoot}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} accessibilityLabel="Dismiss" />
      <View style={[styles.overlayCard, { backgroundColor: theme.bg }]}>
        <SafeAreaView style={styles.safe} edges={['top']}>
          <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <ChevronLeft size={24} color={theme.icon} strokeWidth={2.2} />
            </Pressable>
            <Text style={[styles.topTitle, { color: theme.text }]} numberOfLines={1}>
              Security standards
            </Text>
            <View style={styles.topSpacer} />
          </View>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.lead, { color: theme.text }]}>
              When Chats shows “Private & protected ... (Ghosts)”, it means Circle is applying its official security
              system for protected sign-in, encrypted connections, and strong message safeguards. Details below.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>Official Ghosts security system</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              Ghosts is Circle&apos;s official security system. It combines transport encryption, account and session
              protections, and product-level privacy controls designed to keep your Circle activity protected across the
              app experience.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>Message protection and encryption</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              In everyday terms, “end-to-end” means your messages are intended to stay between you and the people you
              talk to, not readable by random intermediaries on the way. Coverage can vary by chat type and feature,
              but the goal is complete message protection in normal use.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>What “Ghosts” means in Circle</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              Ghosts is not a separate company. It is Circle&apos;s in-product name for the official security stack and
              the protections behind secure chats and account safety.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>What you should still do</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              Keep your own safety habits in place: use a strong device passcode, watch for phishing, and verify who
              you are talking to before sharing sensitive details. Security is strongest when platform safeguards and
              user caution work together.
            </Text>

            <Text style={[styles.note, { color: theme.textMuted }]}>
              Details can change as features ship or improve. If you need something specific for compliance or
              reporting, ask your admin or support with the exact feature in mind.
            </Text>
          </ScrollView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    zIndex: 101,
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
  },
  overlayCard: {
    maxHeight: '88%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  safe: { flex: 1, minHeight: 320 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8, width: 44, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  topSpacer: { width: 44 },
  scroll: { padding: 20, paddingBottom: 36 },
  lead: { fontSize: 16, fontWeight: '700', lineHeight: 23, marginBottom: 20 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },
  p: { fontSize: 15, fontWeight: '500', lineHeight: 22 },
  note: { fontSize: 13, fontWeight: '500', lineHeight: 19, marginTop: 22, fontStyle: 'italic' },
});
