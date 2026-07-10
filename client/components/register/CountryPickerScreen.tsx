import { Search, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { COUNTRY_OPTIONS, countryFlagSource, type CountryOption } from '../../lib/countries';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (country: CountryOption) => void;
  /** Override modal title (e.g. filter sheet). */
  title?: string;
};

export default function CountryPickerScreen({ visible, onClose, onPick, title }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const handlePick = (item: CountryOption) => {
    onPick(item);
    onClose();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const featuredCodes = ['LK', 'CN', 'IN', 'JP'];
      const featured = featuredCodes
        .map((code) => COUNTRY_OPTIONS.find((c) => c.code === code))
        .filter((c): c is CountryOption => Boolean(c));
      const rest = COUNTRY_OPTIONS.filter((c) => !featuredCodes.includes(c.code));
      return [...featured, ...rest];
    }
    return COUNTRY_OPTIONS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>{title ?? t('auth.countryPicker.title')}</Text>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} color={theme.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <Search size={16} color={theme.placeholder} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t('auth.countryPicker.search')}
            placeholderTextColor={theme.placeholder}
            autoCapitalize="words"
            autoCorrect={false}
          />
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.code}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item, index }) => (
            <>
            {!query.trim() && index === 0 ? (
              <Text style={styles.sectionTitle}>{t('auth.countryPicker.popular')}</Text>
            ) : null}
            {!query.trim() && index === 4 ? (
              <Text style={styles.sectionTitle}>{t('auth.countryPicker.all')}</Text>
            ) : null}
            <Pressable style={styles.row} onPress={() => handlePick(item)}>
              <View style={styles.rowTextWrap}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowSub}>{item.code}</Text>
              </View>
              <Image source={countryFlagSource(item.code)} style={styles.flagIcon} resizeMode="cover" />
            </Pressable>
            </>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    header: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    title: { color: theme.text, fontSize: 18, fontWeight: '800' },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.inputBg,
      borderWidth: 1,
      borderColor: theme.inputBorder,
    },
    searchWrap: {
      margin: 16,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      borderRadius: 8,
      paddingHorizontal: 12,
      minHeight: 48,
      backgroundColor: theme.inputBg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchInput: {
      flex: 1,
      color: theme.text,
      fontSize: 15,
      paddingVertical: 10,
    },
    listContent: { paddingHorizontal: 16, paddingBottom: 24 },
    sectionTitle: {
      color: theme.textMuted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.4,
      textTransform: 'uppercase',
      marginBottom: 8,
      marginTop: 8,
    },
    row: {
      borderWidth: 1,
      borderColor: theme.borderSubtle,
      backgroundColor: theme.surface,
      borderRadius: 8,
      paddingHorizontal: 12,
      minHeight: 54,
      marginBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    flagIcon: {
      width: 28,
      height: 20,
      borderRadius: 3,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
    },
    rowTextWrap: { flex: 1 },
    rowTitle: { color: theme.text, fontWeight: '700', fontSize: 14 },
    rowSub: { color: theme.textMuted, fontSize: 12, marginTop: 1 },
  });
}

