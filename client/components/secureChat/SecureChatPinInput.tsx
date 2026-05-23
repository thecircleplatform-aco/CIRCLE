import React, { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Delete } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { brand } from '../../src/shared/theme/tokens';

type Props = {
  length?: number;
  mode?: 'pin' | 'password';
  onComplete: (value: string) => void;
  error?: string | null;
};

export function SecureChatPinInput({ length = 6, mode = 'pin', onComplete, error }: Props) {
  const { theme } = useShellTheme();
  const [value, setValue] = useState('');
  const isPin = mode === 'pin';

  const append = useCallback(
    (digit: string) => {
      if (isPin && !/^\d$/.test(digit)) return;
      const next = value + digit;
      setValue(next);
      if (isPin && next.length >= length) {
        onComplete(next.slice(0, length));
        setValue('');
      }
    },
    [isPin, length, onComplete, value]
  );

  const backspace = useCallback(() => setValue((v) => v.slice(0, -1)), []);

  if (!isPin) {
    return (
      <View style={styles.passwordWrap}>
        <TextInput
          value={value}
          onChangeText={setValue}
          secureTextEntry
          placeholder="Password"
          placeholderTextColor={theme.textMuted}
          style={[
            styles.passwordField,
            { color: theme.text, borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
          ]}
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => {
            if (value.length >= 8) onComplete(value);
          }}
        />
        <Pressable
          style={[styles.submitBtn, { backgroundColor: brand.blue }]}
          onPress={() => onComplete(value)}
        >
          <Text style={styles.submitText}>Unlock</Text>
        </Pressable>
        {error ? <Text style={[styles.error, { color: theme.errorText }]}>{error}</Text> : null}
      </View>
    );
  }

  const dots = Array.from({ length }, (_, i) => i < value.length);

  return (
    <View style={styles.wrap}>
      <View style={styles.dots}>
        {dots.map((filled, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                borderColor: filled ? brand.blue : theme.inputBorder,
                backgroundColor: filled ? brand.blue : 'transparent',
              },
            ]}
          />
        ))}
      </View>
      {error ? <Text style={[styles.error, { color: theme.errorText }]}>{error}</Text> : null}
      <View style={styles.pad}>
        {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'del']].map((row, ri) => (
          <View key={ri} style={styles.padRow}>
            {row.map((key) => {
              if (key === '') return <View key="empty" style={styles.padKeyEmpty} />;
              if (key === 'del') {
                return (
                  <Pressable key="del" style={styles.padKey} onPress={backspace}>
                    <Delete size={22} color={theme.textSecondary} />
                  </Pressable>
                );
              }
              return (
                <Pressable key={key} style={styles.padKey} onPress={() => append(key)}>
                  <Text style={[styles.padDigit, { color: theme.text }]}>{key}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 16, width: '100%' },
  dots: { flexDirection: 'row', gap: 14, marginBottom: 4 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  error: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  pad: { gap: 10, marginTop: 8 },
  padRow: { flexDirection: 'row', gap: 18, justifyContent: 'center' },
  padKey: {
    width: 72,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' as const },
      default: {},
    }),
  },
  padKeyEmpty: { width: 72, height: 56 },
  padDigit: { fontSize: 26, fontWeight: '500' },
  passwordWrap: { width: '100%', gap: 12, paddingHorizontal: 8 },
  passwordField: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  submitBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
});
