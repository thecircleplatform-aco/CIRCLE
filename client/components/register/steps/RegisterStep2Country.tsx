import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Image,
  FlatList,
  TextInput,
} from 'react-native';
import { Globe, Search } from 'lucide-react-native';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { countryFlagSource, type CountryOption } from '../../../lib/countries';
import { OptionCard } from '../OptionCard';
import { AnimatedSvg } from '../AnimatedSvg';

type Props = {
  data: any;
  onUpdate: (data: any) => void;
  onNext: () => void;
  onBack: () => void;
  busy: boolean;
  canProceed: boolean;
};

const POPULAR_COUNTRIES = ['United States', 'China', 'Japan', 'South Korea', 'United Kingdom', 'Canada', 'Australia', 'Germany'];

export function RegisterStep2Country({ data, onUpdate, onNext, onBack, busy }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const handleCountrySelect = (country: CountryOption) => {
    onUpdate({ country: country.name, countryCode: country.code });
  };

  const filteredCountries = POPULAR_COUNTRIES.filter(country =>
    country.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.cardContent}>
          <View style={styles.field}>
            <Text style={styles.label}>Where are you from?</Text>
            <Text style={styles.fieldDescription}>This helps us connect you with people nearby</Text>
            
            <View style={styles.searchWrap}>
              <Search size={18} color={theme.placeholder} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search your country..."
                placeholderTextColor={theme.placeholder}
                value={searchQuery}
                onChangeText={setSearchQuery}
                editable={!busy}
              />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Popular Countries</Text>
            <View style={styles.countryGrid}>
              {filteredCountries.map((countryName) => {
                const country = { name: countryName, code: getCountryCode(countryName) };
                const isSelected = data.country === countryName;
                
                return (
                  <OptionCard
                    key={countryName}
                    title={countryName}
                    description={country.code}
                    selected={isSelected}
                    onPress={() => handleCountrySelect(country)}
                    icon={<Image source={countryFlagSource(country.code)} style={styles.countryFlagIcon} />}
                    animationSlot={<AnimatedSvg type="country" size={80} />}
                  />
                );
              })}
            </View>
          </View>

          <Pressable style={styles.showAllBtn} onPress={() => setShowAll(!showAll)}>
            <Text style={styles.showAllText}>{showAll ? 'Show Less' : 'Show All Countries'}</Text>
          </Pressable>

          {data.country && (
            <View style={styles.selectedCountry}>
              <Text style={styles.selectedLabel}>Selected:</Text>
              <View style={styles.selectedInfo}>
                <Image source={countryFlagSource(data.countryCode || getCountryCode(data.country))} style={styles.selectedFlag} />
                <Text style={styles.selectedName}>{data.country}</Text>
              </View>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function getCountryCode(countryName: string): string {
  const codes: { [key: string]: string } = {
    'United States': 'US',
    'China': 'CN',
    'Japan': 'JP',
    'South Korea': 'KR',
    'United Kingdom': 'GB',
    'Canada': 'CA',
    'Australia': 'AU',
    'Germany': 'DE',
  };
  return codes[countryName] || 'US';
}

function makeStyles(theme: any) {
  return StyleSheet.create({
    container: {
      flex: 1,
      width: '100%',
    },
    card: {
      flex: 1,
      width: '100%',
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
    },
    cardContent: {
      flex: 1,
      paddingHorizontal: 20,
      paddingTop: 22,
      paddingBottom: 16,
    },
    field: {
      marginBottom: 24,
    },
    label: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 8,
      letterSpacing: 0.2,
    },
    fieldDescription: {
      fontSize: 13,
      color: theme.textSecondary,
      marginBottom: 16,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 50,
    },
    searchIcon: {
      marginLeft: 14,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 10,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
    },
    section: {
      marginBottom: 20,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    countryGrid: {
      gap: 12,
    },
    countryFlagIcon: {
      width: 32,
      height: 24,
      borderRadius: 4,
    },
    showAllBtn: {
      alignItems: 'center',
      paddingVertical: 12,
      marginBottom: 20,
    },
    showAllText: {
      color: theme.accent || '#007AFF',
      fontSize: 14,
      fontWeight: '600',
    },
    selectedCountry: {
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      padding: 12,
      marginBottom: 20,
    },
    selectedLabel: {
      fontSize: 12,
      color: theme.textSecondary,
      marginBottom: 8,
      fontWeight: '600',
    },
    selectedInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    selectedFlag: {
      width: 24,
      height: 18,
      borderRadius: 3,
    },
    selectedName: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.text,
    },
  });
}
