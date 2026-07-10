import { StatusBar } from 'expo-status-bar';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { CIRCLE_FAQ_ITEMS } from '../../lib/circleFaqContent';
import { SCREEN_PAD_H } from '../../lib/shellLayout';

type Props = {
  onBack: () => void;
};

const MORE_URL = 'https://circle.app';

export default function FaqScreen({ onBack }: Props) {
  const { t } = useAppUiLocale();
  const { theme, mode } = useShellTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const toggle = useCallback((id: string) => {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return (
    <View style={styles.flex}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <SettingsScreenShell title={t('pref.faq')} onBack={onBack}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.intro, { color: theme.textMuted }]}>{t('pref.faqSub')}</Text>

          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.settingsCardBg,
                borderColor: theme.settingsCardBorder,
              },
            ]}
          >
            {CIRCLE_FAQ_ITEMS.map((item, index) => {
              const expanded = !!open[item.id];
              const isLast = index === CIRCLE_FAQ_ITEMS.length - 1;
              return (
                <View
                  key={item.id}
                  style={[
                    !isLast && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.borderSubtle,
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
                    <Text
                      style={[
                        styles.answer,
                        { color: theme.textSecondary, borderTopColor: theme.borderSubtle },
                      ]}
                    >
                      {item.answer}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>

          <Pressable
            style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.85 }]}
            onPress={() => void Linking.openURL(MORE_URL).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel="Open circle.app in browser"
          >
            <Text style={[styles.linkText, { color: theme.accent }]}>circle.app</Text>
          </Pressable>
        </ScrollView>
      </SettingsScreenShell>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    paddingTop: 12,
    paddingHorizontal: SCREEN_PAD_H,
  },
  intro: { fontSize: 14, fontWeight: '500', lineHeight: 20, marginBottom: 14 },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  qRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  question: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  answer: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 10,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  linkRow: { marginTop: 20, paddingVertical: 8 },
  linkText: { fontSize: 14, fontWeight: '700' },
});
