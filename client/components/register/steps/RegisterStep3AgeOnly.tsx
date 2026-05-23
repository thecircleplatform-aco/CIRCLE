import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
  Pressable,
} from 'react-native';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react-native';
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

export function RegisterStep3AgeOnly({ data, onUpdate, onNext, onBack, busy, canProceed }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  const [ageInput, setAgeInput] = useState(data.age?.toString() || '');

  const handleAgeChange = (age: string) => {
    // Only allow numbers
    const numericAge = age.replace(/[^0-9]/g, '');
    setAgeInput(numericAge);
    
    const ageNum = parseInt(numericAge);
    if (ageNum >= 13 && ageNum <= 120) {
      onUpdate({ age: ageNum });
    }
  };

  const isValidAge = data.age && data.age >= 13 && data.age <= 120;

  // Quick age selection cards
  const ageRanges = [
    { label: '13-17', description: 'Teen', emoji: '🎒' },
    { label: '18-24', description: 'Young Adult', emoji: '🎓' },
    { label: '25-34', description: 'Adult', emoji: '💼' },
    { label: '35-44', description: 'Mid Adult', emoji: '🏠' },
    { label: '45+', description: 'Mature', emoji: '🌟' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <View style={styles.field}>
            <Text style={styles.label}>How old are you?</Text>
            <Text style={styles.fieldDescription}>Age helps us match you with appropriate content and users</Text>
            
            <View style={styles.inputWrap}>
              <Calendar size={20} color={theme.placeholder} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter your age"
                placeholderTextColor={theme.placeholder}
                value={ageInput}
                onChangeText={handleAgeChange}
                keyboardType="numeric"
                maxLength={3}
                textAlign="center"
                editable={!busy}
              />
            </View>
            <Text style={styles.hint}>
              {isValidAge ? '✓ Age verified' : 'Must be between 13 and 120 years old'}
            </Text>
          </View>

          <View style={styles.quickSelectSection}>
            <Text style={styles.quickSelectTitle}>Or select an age range:</Text>
            <View style={styles.ageRangeGrid}>
              {ageRanges.map((range, index) => {
                const sampleAges = [15, 21, 29, 39, 50];
                const sampleAge = sampleAges[index];
                const isSelected = data.age === sampleAge;
                
                return (
                  <OptionCard
                    key={index}
                    title={range.label}
                    description={range.description}
                    selected={isSelected}
                    onPress={() => {
                      setAgeInput(sampleAge.toString());
                      onUpdate({ age: sampleAge });
                    }}
                    icon={
                      <View style={styles.emojiIcon}>
                        <Text style={styles.emojiText}>{range.emoji}</Text>
                      </View>
                    }
                  />
                );
              })}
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
      marginBottom: 32,
    },
    label: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 8,
      letterSpacing: 0.2,
      textAlign: 'center',
    },
    fieldDescription: {
      fontSize: 14,
      color: theme.textSecondary,
      marginBottom: 24,
      textAlign: 'center',
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 56,
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    inputIcon: {
      marginRight: 12,
    },
    input: {
      flex: 1,
      paddingVertical: 16,
      fontSize: 18,
      color: theme.text,
      fontWeight: '600',
      textAlign: 'center',
    },
    hint: {
      fontSize: 13,
      color: theme.textMuted,
      fontWeight: '500',
      textAlign: 'center',
    },
    quickSelectSection: {
      marginTop: 20,
    },
    quickSelectTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 16,
      textAlign: 'center',
    },
    ageRangeGrid: {
      gap: 12,
    },
    emojiIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: theme.inputBorder,
    },
    emojiText: {
      fontSize: 28,
    },
  });
}
