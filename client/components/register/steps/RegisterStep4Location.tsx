import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  ScrollView,
} from 'react-native';
import { MapPin, Clock, Globe } from 'lucide-react-native';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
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

const MAJOR_CITIES = [
  'New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia',
  'San Antonio', 'San Diego', 'Dallas', 'San Jose', 'Austin', 'Jacksonville',
  'Fort Worth', 'Columbus', 'Charlotte', 'San Francisco', 'Indianapolis',
  'Seattle', 'Denver', 'Washington', 'Boston', 'El Paso', 'Nashville',
  'Detroit', 'Oklahoma City', 'Portland', 'Las Vegas', 'Memphis', 'Louisville',
  'Milwaukee', 'Baltimore', 'Albuquerque', 'Tucson', 'Fresno', 'Sacramento',
  'Kansas City', 'Mesa', 'Atlanta', 'Omaha', 'Colorado Springs', 'Raleigh',
  'Long Beach', 'Virginia Beach', 'Miami', 'Oakland', 'Minneapolis', 'Tampa'
];

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern Time (ET)', offset: 'UTC-5/-4' },
  { value: 'America/Chicago', label: 'Central Time (CT)', offset: 'UTC-6/-5' },
  { value: 'America/Denver', label: 'Mountain Time (MT)', offset: 'UTC-7/-6' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)', offset: 'UTC-8/-7' },
  { value: 'America/Anchorage', label: 'Alaska Time (AKT)', offset: 'UTC-9/-8' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HT)', offset: 'UTC-10' },
  { value: 'America/Halifax', label: 'Atlantic Time (AT)', offset: 'UTC-4/-3' },
  { value: 'America/St_Johns', label: 'Newfoundland Time (NT)', offset: 'UTC-3:30/-2:30' },
];

export function RegisterStep4Location({ data, onUpdate, onNext, onBack, busy }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  const [citySearch, setCitySearch] = useState('');

  const filteredCities = MAJOR_CITIES.filter(city =>
    city.toLowerCase().includes(citySearch.toLowerCase())
  );

  const handleCitySelect = (city: string) => {
    onUpdate({ city });
  };

  const handleTimezoneSelect = (timezone: string) => {
    onUpdate({ timezone });
  };

  const handleBioChange = (bio: string) => {
    onUpdate({ bio });
  };

  const canProceed = !!(data.city && data.timezone);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <View style={styles.field}>
          <Text style={styles.label}>Your City</Text>
          <Text style={styles.fieldDescription}>Where do you currently live?</Text>
          
          <View style={styles.searchWrap}>
            <MapPin size={18} color={theme.placeholder} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search your city..."
              placeholderTextColor={theme.placeholder}
              value={citySearch}
              onChangeText={setCitySearch}
              editable={!busy}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Popular Cities</Text>
          <View style={styles.cityGrid}>
            {filteredCities.slice(0, 6).map((city) => {
              const isSelected = data.city === city;
              
              return (
                <OptionCard
                  key={city}
                  title={city}
                  description="Select this city"
                  selected={isSelected}
                  onPress={() => handleCitySelect(city)}
                  icon={<MapPin size={28} color={isSelected ? theme.accent : theme.textSecondary} />}
                  animationSlot={<AnimatedSvg type="location" size={80} />}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Time Zone</Text>
          <Text style={styles.fieldDescription}>This helps us schedule activities at the right time for you</Text>
          
          <View style={styles.timezoneContainer}>
            {TIMEZONES.map((tz) => {
              const isSelected = data.timezone === tz.value;
              
              return (
                <OptionCard
                  key={tz.value}
                  title={tz.label}
                  description={tz.offset}
                  selected={isSelected}
                  onPress={() => handleTimezoneSelect(tz.value)}
                  icon={<Clock size={28} color={isSelected ? theme.accent : theme.textSecondary} />}
                  animationSlot={<AnimatedSvg type="location" size={80} />}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>About You</Text>
          <Text style={styles.fieldDescription}>Tell others a bit about yourself (optional)</Text>
          
          <View style={styles.bioInputWrap}>
            <TextInput
              style={styles.bioInput}
              placeholder="I love learning languages and meeting new people..."
              placeholderTextColor={theme.placeholder}
              value={data.bio || ''}
              onChangeText={handleBioChange}
              multiline
              numberOfLines={4}
              maxLength={200}
              editable={!busy}
            />
            <Text style={styles.characterCount}>
              {data.bio ? `${200 - data.bio.length} characters left` : '0/200'}
            </Text>
          </View>
        </View>
        </ScrollView>
      </View>
    </View>
  );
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
      marginBottom: 24,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    cityGrid: {
      gap: 12,
    },
    timezoneContainer: {
      gap: 12,
    },

    bioInputWrap: {
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      padding: 12,
    },
    bioInput: {
      fontSize: 15,
      color: theme.text,
      fontWeight: '500',
      minHeight: 80,
      textAlignVertical: 'top',
    },
    characterCount: {
      fontSize: 11,
      color: theme.textMuted,
      textAlign: 'right',
      marginTop: 8,
      fontWeight: '500',
    },
  });
}
