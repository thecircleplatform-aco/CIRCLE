import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Camera, Search, type LucideIcon } from 'lucide-react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  title: string;
  /** One line under the title (e.g. value prop). */
  subtitle?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** Default true for Chats parity; set false if not needed. */
  showCamera?: boolean;
  onCameraPress?: () => void;
  rightActionIcon?: LucideIcon;
  rightActionLabel?: string;
  onRightActionPress?: () => void;
};

export function SearchHeader({
  title,
  subtitle,
  value,
  onChange,
  placeholder = 'Search',
  showCamera = true,
  onCameraPress,
  rightActionIcon: RightActionIcon,
  rightActionLabel = 'Action',
  onRightActionPress,
}: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: theme.textMuted }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.topActions}>
          {RightActionIcon ? (
            <Pressable
              onPress={onRightActionPress}
              style={[styles.iconBtn, { backgroundColor: theme.inputBg }]}
              accessibilityRole="button"
              accessibilityLabel={rightActionLabel}
            >
              <RightActionIcon size={20} color={theme.icon} strokeWidth={2.2} />
            </Pressable>
          ) : null}
          {showCamera ? (
            <Pressable
              onPress={onCameraPress}
              style={[styles.iconBtn, { backgroundColor: theme.inputBg }]}
              accessibilityRole="button"
              accessibilityLabel="Camera"
            >
              <Camera size={20} color={theme.icon} strokeWidth={2.2} />
            </Pressable>
          ) : (
            <View style={styles.iconSpacer} />
          )}
        </View>
      </View>
      <View
        style={[
          styles.search,
          { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
        ]}
      >
        <Search size={16} color={theme.placeholder} strokeWidth={2.2} />
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.placeholder}
          style={[styles.input, { color: theme.text }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  titleBlock: { flex: 1, paddingRight: 8, minWidth: 0 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 29, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpacer: { width: 34, height: 34 },
  search: {
    marginTop: 10,
    minHeight: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, fontSize: 14, fontWeight: '500', paddingVertical: 0 },
});
