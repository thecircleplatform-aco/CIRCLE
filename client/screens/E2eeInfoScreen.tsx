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
              If Chats shows “Private & protected” with Ghosts, you&apos;re on Circle&apos;s full security path:
              safer sign-in, encrypted connections, and stronger safeguards for what you send. Here&apos;s the
              short version.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>What Ghosts does for you</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              Ghosts is Circle&apos;s name for the protections that run across the app—encryption in transit, account
              and session checks, and privacy controls so your Circle activity stays yours, not something that leaks
              by accident.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>Messages and encryption</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              “End-to-end” is the everyday phrase for messages meant only for you and the people you chose—not for
              strangers along the way. How much applies can depend on chat type or feature, but the aim is real
              protection in normal use.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>Why it says “Ghosts”</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              Ghosts isn&apos;t another brand or company. It&apos;s the in-app label for Circle&apos;s own security
              stack—the same layer behind safer chats and account safety you see elsewhere in the product.
            </Text>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>Your part stays important</Text>
            <Text style={[styles.p, { color: theme.text }]}>
              A strong device passcode, watching out for phishing, and double-checking who you&apos;re talking to
              still matter. The app can do a lot; pairing that with good habits is what keeps you safest.
            </Text>

            <Text style={[styles.note, { color: theme.textMuted }]}>
              We may update this as features evolve. For compliance or reporting questions, contact your admin or
              support and name the feature you care about.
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
