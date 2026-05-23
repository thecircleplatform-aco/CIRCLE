import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { SETTINGS_SCREEN_SAFE_EDGES } from '../../lib/shellLayout';
import { CIRCLE_FAQ_ITEMS } from '../../lib/circleFaqContent';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { ShellTheme } from '../../lib/shellTheme';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

const MORE_URL = 'https://circle.app';

export default function FaqScreen({ onBack, theme }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const toggle = useCallback((id: string) => {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(theme.mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={SETTINGS_SCREEN_SAFE_EDGES}>
        <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={22} color={theme.icon} />
          </Pressable>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {t('pref.faq')}
          </Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.intro, { color: theme.textMuted }]}>{t('pref.faqSub')}</Text>

          {CIRCLE_FAQ_ITEMS.map((item, index) => {
            const expanded = !!open[item.id];
            const isLast = index === CIRCLE_FAQ_ITEMS.length - 1;
            return (
              <View
                key={item.id}
                style={[
                  styles.block,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.surface2,
                    marginBottom: isLast ? 0 : 10,
                  },
                ]}
              >
                <Pressable
                  onPress={() => toggle(item.id)}
                  style={({ pressed }) => [styles.qRow, pressed && { opacity: 0.92 }]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <Text style={[styles.question, { color: theme.text }]}>{item.question}</Text>
                  {expanded ? (
                    <ChevronUp size={20} color={theme.textMuted} strokeWidth={2.2} />
                  ) : (
                    <ChevronDown size={20} color={theme.textMuted} strokeWidth={2.2} />
                  )}
                </Pressable>
                {expanded ? (
                  <Text style={[styles.answer, { color: theme.textSecondary, borderTopColor: theme.borderSubtle }]}>
                    {item.answer}
                  </Text>
                ) : null}
              </View>
            );
          })}

          <Pressable
            style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.85 }]}
            onPress={() => void Linking.openURL(MORE_URL).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel="Open circle.app in browser"
          >
            <Text style={[styles.linkText, { color: theme.accent }]}>circle.app</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 8 },
  title: { flex: 1, textAlign: 'center', fontWeight: '800', fontSize: 17 },
  spacer: { width: 42 },
  scroll: { padding: 16, paddingBottom: 36 },
  intro: { fontSize: 14, fontWeight: '600', lineHeight: 20, marginBottom: 16 },
  block: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  qRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  question: { flex: 1, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  answer: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 10,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  linkRow: { marginTop: 20, paddingVertical: 8 },
  linkText: { fontSize: 14, fontWeight: '800' },
});
