import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bold, Code2, Heading1, Italic, List, ListOrdered, Minus, Quote, Strikethrough } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

export type FormattingAction =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'mono'
  | 'heading'
  | 'bullet'
  | 'number'
  | 'quote'
  | 'divider';

type Props = {
  onAction: (action: FormattingAction) => void;
  compact?: boolean;
};

const ACTIONS: Array<{ id: FormattingAction; label: string; Icon: React.ComponentType<{ size: number; color: string }> }> = [
  { id: 'bold', label: 'Bold', Icon: Bold },
  { id: 'italic', label: 'Italic', Icon: Italic },
  { id: 'strike', label: 'Strike', Icon: Strikethrough },
  { id: 'mono', label: 'Mono', Icon: Code2 },
  { id: 'heading', label: 'H1', Icon: Heading1 },
  { id: 'bullet', label: 'Bullet', Icon: List },
  { id: 'number', label: 'Number', Icon: ListOrdered },
  { id: 'quote', label: 'Quote', Icon: Quote },
  { id: 'divider', label: 'Divider', Icon: Minus },
];

export default function FormattingToolbar({ onAction, compact = false }: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {ACTIONS.map(({ id, label, Icon }) => (
          <Pressable
            key={id}
            onPress={() => onAction(id)}
            style={[styles.btn, compact ? styles.btnCompact : null, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
          >
            <Icon size={compact ? 13 : 14} color={theme.text} />
            <Text style={[styles.btnText, { color: theme.text }]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 8 },
  row: { gap: 8, alignItems: 'center' },
  btn: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnCompact: { paddingVertical: 6, paddingHorizontal: 9 },
  btnText: { fontSize: 12, fontWeight: '700' },
});
