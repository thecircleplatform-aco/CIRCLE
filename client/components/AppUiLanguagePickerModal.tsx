import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import type { AppUiLang } from '../lib/appUiLang';
import { APP_UI_LANG_OPTIONS } from '../lib/appUiLang';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (lang: AppUiLang) => void;
};

export default function AppUiLanguagePickerModal({ visible, onClose, onSelect }: Props) {
  const { theme } = useShellTheme();
  const { t, lang: active } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderSubtle,
              maxHeight: height * 0.72,
              paddingBottom: Math.max(16, insets.bottom + 8),
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>{t('modal.appLanguage')}</Text>
              <Text style={[styles.sheetSub, { color: theme.textMuted }]}>{t('modal.appLanguageSub')}</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.7 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <X size={22} color={theme.icon} strokeWidth={2.2} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {APP_UI_LANG_OPTIONS.map((opt) => {
              const selected = opt.key === active;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => onSelect(opt.key)}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      borderBottomColor: theme.borderSubtle,
                      backgroundColor: pressed ? theme.listRowBg : 'transparent',
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.optionLabel, { color: theme.text }]}>{opt.label}</Text>
                  {selected ? (
                    <Text style={[styles.check, { color: theme.accent }]}>✓</Text>
                  ) : null}
                </Pressable>
              );
            })}
            <Text style={[styles.footerHint, { color: theme.textMuted }]}>{t('settings.localeAutoHint')}</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingTop: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    marginBottom: 8,
    gap: 10,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  sheetSub: { marginTop: 4, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  closeBtn: { padding: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionLabel: { fontSize: 16, fontWeight: '700' },
  check: { fontSize: 18, fontWeight: '900' },
  footerHint: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 8,
  },
});
