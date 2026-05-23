import { ArrowLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../profile/youPageColors';

type Props = {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
  /** @deprecated Light canvas is always white; kept for call-site compatibility. */
  hubCanvas?: boolean;
};

/** Full-screen settings chrome: back control + centered title + scroll body. */
export default function SettingsScreenShell({ title, onBack, children }: Props) {
  const { theme } = useShellTheme();
  const canvasBg = settingsPageBackground(theme.mode);

  return (
    <View style={[styles.root, { backgroundColor: canvasBg }]}>
      <View style={styles.topBar}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ArrowLeft color={theme.icon} size={24} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.topSpacer} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  topSpacer: { width: 44 },
});
