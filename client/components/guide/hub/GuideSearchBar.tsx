import { Search, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { ShellTheme } from '../../../lib/shellTheme';

type Props = {
  theme: ShellTheme;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
};

export default function GuideSearchBar({ theme, value, onChange, placeholder }: Props) {
  return (
    <View style={[styles.wrap, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
      <Search size={18} color={theme.textMuted} strokeWidth={2} />
      <TextInput
        style={[styles.input, { color: theme.text }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {value.length > 0 ? (
        <Pressable onPress={() => onChange('')} hitSlop={8}>
          <X size={18} color={theme.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  input: { flex: 1, fontSize: 15, fontWeight: '500', padding: 0 },
});
