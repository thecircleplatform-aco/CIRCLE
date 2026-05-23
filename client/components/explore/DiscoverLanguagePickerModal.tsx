import { Check, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { DISCOVER_FILTER_LANGUAGES } from '../../lib/discoverFilterLanguages';
import type { ShellTheme } from '../../lib/shellTheme';

type Props = {
  visible: boolean;
  selectedCode: string;
  onClose: () => void;
  onPick: (code: string) => void;
  title?: string;
};

export default function DiscoverLanguagePickerModal({
  visible,
  selectedCode,
  onClose,
  onPick,
  title,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const selected = selectedCode.trim().toLowerCase();
  const sheetMaxH = Math.round(height * 0.78);
  const bottomPad = Math.max(16, insets.bottom + 10);
  const listMaxH = Math.max(200, sheetMaxH - 56 - bottomPad - 12);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              maxHeight: sheetMaxH,
              paddingBottom: bottomPad,
            },
          ]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{title ?? t('explore.filters.languagePicker')}</Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={theme.icon} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView
            style={[styles.listScroll, { height: listMaxH, maxHeight: listMaxH }]}
            contentContainerStyle={styles.listScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={Platform.OS !== 'web'}
            nestedScrollEnabled
            bounces
          >
            <Pressable
              onPress={() => onPick('')}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t('explore.filters.languageAny')}</Text>
              </View>
              {!selected ? (
                <View style={styles.checkWrap}>
                  <Check size={16} color={theme.accentFg} strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>

            {DISCOVER_FILTER_LANGUAGES.map((lang) => {
              const on = selected === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => onPick(lang.code)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, on && styles.rowTitleOn]}>{lang.label}</Text>
                    {lang.native ? <Text style={styles.rowSub}>{lang.native}</Text> : null}
                  </View>
                  {on ? (
                    <View style={styles.checkWrap}>
                      <Check size={16} color={theme.accentFg} strokeWidth={3} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(theme: ShellTheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: theme.mode === 'dark' ? 'rgba(8, 8, 10, 0.72)' : 'rgba(15, 23, 42, 0.4)',
    },
    sheet: {
      width: '100%',
      flexShrink: 1,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: 0,
      borderColor: theme.borderSubtle,
      backgroundColor: theme.mode === 'dark' ? theme.elevated : theme.surface,
      paddingTop: 12,
      ...Platform.select({
        web: {
          boxShadow:
            theme.mode === 'dark'
              ? '0 -12px 40px rgba(0,0,0,0.5)'
              : '0 -8px 32px rgba(15,23,42,0.12)',
        } as object,
        default: {},
      }),
    },
    listScroll: {
      flexGrow: 0,
      flexShrink: 1,
      ...Platform.select({
        web: { overflow: 'auto' } as object,
        default: {},
      }),
    },
    listScrollContent: {
      paddingBottom: 4,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingBottom: 10,
      gap: 12,
    },
    title: {
      flex: 1,
      fontSize: 18,
      fontWeight: '800',
      letterSpacing: -0.3,
      color: theme.text,
    },
    closeBtn: { padding: 6 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: 18,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.borderSubtle,
      gap: 12,
    },
    rowPressed: {
      backgroundColor: theme.listRowPressed,
    },
    rowText: { flex: 1, minWidth: 0, gap: 2 },
    rowTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.text,
    },
    rowTitleOn: {
      color: theme.accent,
    },
    rowSub: {
      fontSize: 13,
      fontWeight: '500',
      color: theme.textMuted,
    },
    checkWrap: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.accent,
    },
  });
}
