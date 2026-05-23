import React from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  title: string;
  onBack?: () => void;
  children: React.ReactNode;
  scrollProps?: Omit<ScrollViewProps, 'children'>;
  end?: React.ReactNode;
};

export function ListScreenLayout({ title, onBack, children, scrollProps, end }: Props) {
  const { theme } = useShellTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
            <ArrowLeft size={22} color={theme.text} strokeWidth={2.2} />
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.headerEnd}>{end}</View>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        {...scrollProps}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backSpacer: { width: 40 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: -0.2, textAlign: 'center' },
  headerEnd: { width: 40, alignItems: 'flex-end', justifyContent: 'center' },
  scroll: { paddingTop: 8, paddingBottom: 32 },
});
