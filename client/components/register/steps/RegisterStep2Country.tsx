import React, { useCallback, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Globe, Search } from 'lucide-react-native';
import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { COUNTRY_OPTIONS, countryFlagSource, type CountryOption } from '../../../lib/countries';
import CountryPickerScreen from '../CountryPickerScreen';
import { RegisterStepCard } from '../RegisterStepCard';

type Props = {
  data: { country?: string; countryCode?: string };
  onUpdate: (data: { country: string; countryCode: string }) => void;
  busy: boolean;
};

const FEATURED_CODES = ['LK', 'US', 'IN', 'CN', 'JP', 'GB', 'CA', 'AU', 'DE', 'FR', 'BR', 'KR'];

export function RegisterStep2Country({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = makeStyles(theme);
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const blockPickerRef = useRef(false);

  const openPicker = useCallback(() => {
    if (busy || blockPickerRef.current) return;
    Keyboard.dismiss();
    setPickerOpen(true);
  }, [busy]);

  const pick = useCallback(
    (country: CountryOption) => {
      blockPickerRef.current = true;
      onUpdate({ country: country.name, countryCode: country.code });
      setSearchQuery('');
      setPickerOpen(false);
      Keyboard.dismiss();
      setTimeout(() => {
        blockPickerRef.current = false;
      }, 400);
    },
    [onUpdate]
  );

  const filtered = searchQuery.trim()
    ? COUNTRY_OPTIONS.filter(
        (c) =>
          c.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          c.code.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ).slice(0, 12)
    : FEATURED_CODES.map((code) => COUNTRY_OPTIONS.find((c) => c.code === code)).filter(
        (c): c is CountryOption => Boolean(c)
      );

  return (
    <View style={styles.container}>
      <RegisterStepCard>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.heroRow}>
            <Globe size={22} color={theme.accent} />
            <Text style={styles.hint}>{t('auth.register.country.hint')}</Text>
          </View>

          <View style={styles.searchWrap}>
            <Search size={18} color={theme.placeholder} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder={t('auth.countryPicker.search')}
              placeholderTextColor={theme.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
              editable={!busy}
              returnKeyType="search"
            />
          </View>

          <Text style={styles.sectionTitle}>
            {searchQuery.trim() ? t('auth.register.country.matches') : t('auth.register.country.popular')}
          </Text>
          <View style={styles.countryGrid}>
            {filtered.map((country) => {
              const isSelected = data.country === country.name;
              return (
                <Pressable
                  key={country.code}
                  style={[styles.countryTile, isSelected && styles.countryTileOn]}
                  onPress={() => pick(country)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Image source={countryFlagSource(country.code)} style={styles.flag} />
                  <Text style={[styles.countryName, isSelected && styles.countryNameOn]} numberOfLines={2}>
                    {country.name}
                  </Text>
                  {isSelected ? <Check size={16} color={theme.accent} style={styles.check} /> : null}
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.browseBtn} onPress={openPicker} disabled={busy}>
            <Globe size={18} color={theme.accentFg} />
            <Text style={styles.browseText}>{t('auth.register.country.browseAll')}</Text>
          </Pressable>

          {data.country ? (
            <View style={styles.selectedBanner}>
              <Image source={countryFlagSource(data.countryCode || 'US')} style={styles.selectedFlag} />
              <View style={styles.selectedTextWrap}>
                <Text style={styles.selectedLabel}>{t('auth.register.country.yourCountry')}</Text>
                <Text style={styles.selectedName}>{data.country}</Text>
              </View>
              <Check size={20} color={theme.securityPositive ?? theme.accent} />
            </View>
          ) : null}
        </ScrollView>
      </RegisterStepCard>

      <CountryPickerScreen
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={pick}
        title="Select your country"
      />
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, width: '100%' },
    cardContent: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 16,
    },
    heroRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 16,
      padding: 12,
      borderRadius: 12,
      backgroundColor: theme.accentSoft,
      borderWidth: 1,
      borderColor: theme.border,
    },
    hint: {
      flex: 1,
      fontSize: 14,
      color: theme.textSecondary,
      lineHeight: 20,
      fontWeight: '500',
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 52,
      marginBottom: 16,
    },
    searchIcon: { marginLeft: 14 },
    searchInput: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 12,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.textSecondary,
      marginBottom: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    countryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    countryTile: {
      width: '47%',
      minHeight: 72,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
    },
    countryTileOn: {
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
    },
    flag: { width: 32, height: 24, borderRadius: 4 },
    countryName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: theme.text,
      lineHeight: 18,
    },
    countryNameOn: { color: theme.accent },
    check: { marginRight: 2 },
    browseBtn: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      minHeight: 52,
      borderRadius: 12,
      backgroundColor: theme.accent,
      paddingHorizontal: 16,
    },
    browseText: {
      color: theme.accentFg,
      fontSize: 15,
      fontWeight: '800',
    },
    selectedBanner: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 12,
      backgroundColor: theme.inputBg,
      borderWidth: 1,
      borderColor: theme.accent,
    },
    selectedFlag: { width: 36, height: 26, borderRadius: 4 },
    selectedTextWrap: { flex: 1 },
    selectedLabel: {
      fontSize: 11,
      color: theme.textMuted,
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    selectedName: { fontSize: 16, fontWeight: '800', color: theme.text, marginTop: 2 },
  });
}
