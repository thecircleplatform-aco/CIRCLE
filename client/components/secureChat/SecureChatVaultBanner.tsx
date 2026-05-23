import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Shield, ChevronRight } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { brand } from '../../src/shared/theme/tokens';

type Props = {
  hiddenCount: number;
  vaultOpen: boolean;
  onToggle: () => void;
};

export function SecureChatVaultBanner({ hiddenCount, vaultOpen, onToggle }: Props) {
  const { theme } = useShellTheme();
  if (hiddenCount === 0 && !vaultOpen) return null;

  return (
    <Pressable
      style={[
        styles.banner,
        {
          backgroundColor: theme.mode === 'dark' ? 'rgba(34, 158, 217, 0.1)' : 'rgba(34, 158, 217, 0.08)',
          borderColor: 'rgba(34, 158, 217, 0.25)',
        },
      ]}
      onPress={onToggle}
    >
      <Shield size={18} color={brand.blue} strokeWidth={2.2} />
      <View style={styles.mid}>
        <Text style={[styles.title, { color: theme.text }]}>
          {vaultOpen ? 'Secure Vault open' : 'Secure Vault'}
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          {hiddenCount} hidden {hiddenCount === 1 ? 'chat' : 'chats'}
          {vaultOpen ? ' · tap to close' : ' · tap to view'}
        </Text>
      </View>
      <ChevronRight size={18} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mid: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
});
