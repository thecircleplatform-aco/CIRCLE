import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  /** Compact sheets: icon-first chips. Wider layouts: show labels next to icons. */
  variant?: 'icons' | 'iconsWithLabels';
};

const ACTIONS: Array<{
  id: FormattingAction;
  label: string;
  a11yHint: string;
  Icon: React.ComponentType<{ size: number; color: string }>;
}> = [
  { id: 'bold', label: 'Bold', a11yHint: 'Bold', Icon: Bold },
  { id: 'italic', label: 'Italic', a11yHint: 'Italic', Icon: Italic },
  { id: 'strike', label: 'Strike', a11yHint: 'Strikethrough', Icon: Strikethrough },
  { id: 'mono', label: 'Mono', a11yHint: 'Monospace', Icon: Code2 },
  { id: 'heading', label: 'H1', a11yHint: 'Heading', Icon: Heading1 },
  { id: 'bullet', label: 'List', a11yHint: 'Bullet list', Icon: List },
  { id: 'number', label: '123', a11yHint: 'Numbered list', Icon: ListOrdered },
  { id: 'quote', label: 'Quote', a11yHint: 'Quote', Icon: Quote },
  { id: 'divider', label: 'Line', a11yHint: 'Divider', Icon: Minus },
];

export default function FormattingToolbar({ onAction, variant = 'icons' }: Props) {
  const { theme } = useShellTheme();
  const { width: winW } = useWindowDimensions();
  const showLabels = variant === 'iconsWithLabels' || winW >= 720;

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {ACTIONS.map(({ id, label, a11yHint, Icon }) => (
          <Pressable
            key={id}
            onPress={() => onAction(id)}
            accessibilityRole="button"
            accessibilityLabel={a11yHint}
            style={({ pressed }) => [
              showLabels ? styles.btnLabeled : styles.btnIcon,
              {
                backgroundColor: pressed ? theme.surface2 : theme.inputBg,
                borderColor: theme.inputBorder,
              },
            ]}
          >
            <Icon size={showLabels ? 15 : 17} color={theme.text} />
            {showLabels ? <Text style={[styles.btnText, { color: theme.text }]}>{label}</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  row: { gap: 6, alignItems: 'center', paddingVertical: 2 },
  btnIcon: {
    minWidth: 40,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLabeled: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  btnText: { fontSize: 12, fontWeight: '700' },
});
