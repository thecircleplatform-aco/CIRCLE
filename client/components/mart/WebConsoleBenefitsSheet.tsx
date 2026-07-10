import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Globe, ShieldCheck } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  onDismiss: () => void;
};

/** Shown once after installing Web Console — explains secure link handling (v1 copy). */
export function WebConsoleBenefitsSheet({ visible, onDismiss }: Props) {
  const { theme } = useShellTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.iconWrap, { backgroundColor: 'rgba(14, 165, 233, 0.14)' }]}>
            <Globe color="#0ea5e9" size={28} strokeWidth={2.2} />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>Web Console installed</Text>
          <Text style={[styles.body, { color: theme.textMuted }]}>
            When someone sends you a link in any chat, Circle will ask how to open it:
          </Text>
          <View style={styles.bulletList}>
            <View style={styles.bulletRow}>
              <ShieldCheck size={16} color="#0ea5e9" strokeWidth={2.4} />
              <Text style={[styles.bullet, { color: theme.text }]}>
                <Text style={styles.bulletStrong}>Web Console</Text> — scanned pages, fewer trackers, safer preview
              </Text>
            </View>
            <Text style={[styles.bullet, { color: theme.textMuted, marginLeft: 24 }]}>
              Or your normal phone browser if you prefer
            </Text>
          </View>
          <Text style={[styles.disclaimer, { color: theme.textMuted }]}>
            Link prompts activate in a future update. Your install is saved and ready.
          </Text>
          <Pressable
            onPress={onDismiss}
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: theme.accent, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.accentFg }]}>Got it</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 22,
    gap: 10,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  bulletList: { gap: 8, marginTop: 4 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bullet: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  bulletStrong: { fontWeight: '800' },
  disclaimer: { fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 4, fontStyle: 'italic' },
  btn: {
    marginTop: 8,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { fontWeight: '800', fontSize: 15 },
});
