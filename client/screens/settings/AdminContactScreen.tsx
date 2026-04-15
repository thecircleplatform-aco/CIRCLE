import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Headset, MessageSquare, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  onBack: () => void;
  onStartLiveChat: () => void;
};

export default function AdminContactScreen({ onBack, onStartLiveChat }: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Admin Contact</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface2 }]}>
          <View style={styles.headerRow}>
            <View style={[styles.iconBubble, { backgroundColor: '#2563eb' }]}>
              <Headset size={20} color="#eff6ff" strokeWidth={2.2} />
            </View>
            <View style={styles.headerBody}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Circle Support Admin</Text>
              <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
                Help with account, payments, reports, and urgent access issues.
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

          <View style={styles.infoRow}>
            <MessageSquare size={16} color={theme.accent} strokeWidth={2.2} />
            <Text style={[styles.infoText, { color: theme.textMuted }]}>
              Live chat uses the same Circle chat interface.
            </Text>
          </View>
          <View style={styles.infoRow}>
            <ShieldCheck size={16} color={theme.accent} strokeWidth={2.2} />
            <Text style={[styles.infoText, { color: theme.textMuted }]}>
              Keep your Circle ID ready for faster support verification.
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.liveChatBtn,
              { backgroundColor: theme.accent },
              pressed && { opacity: 0.9 },
            ]}
            onPress={onStartLiveChat}
          >
            <MessageSquare size={18} color={theme.accentFg} strokeWidth={2.2} />
            <Text style={[styles.liveChatText, { color: theme.accentFg }]}>Start Live Chat</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 12 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  iconBubble: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBody: { flex: 1, minWidth: 0 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { marginTop: 4, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  infoText: { fontSize: 13, fontWeight: '600', flex: 1 },
  liveChatBtn: {
    marginTop: 10,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  liveChatText: { fontSize: 14, fontWeight: '800' },
});
