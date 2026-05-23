import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  FlatList,
  TextInput,
  ScrollView,
} from 'react-native';
import { Globe, Languages, Plus, X, BookOpen, GraduationCap, Award, Star } from 'lucide-react-native';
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

const LANGUAGES = [
  { code: 'en', name: 'English', icon: Globe },
  { code: 'zh', name: 'Chinese (Mandarin)', icon: Languages },
  { code: 'es', name: 'Spanish', icon: Globe },
  { code: 'fr', name: 'French', icon: Languages },
  { code: 'de', name: 'German', icon: Languages },
  { code: 'ja', name: 'Japanese', icon: Languages },
  { code: 'ko', name: 'Korean', icon: Languages },
  { code: 'pt', name: 'Portuguese', icon: Globe },
  { code: 'ru', name: 'Russian', icon: Languages },
  { code: 'ar', name: 'Arabic', icon: Languages },
  { code: 'hi', name: 'Hindi', icon: Languages },
  { code: 'it', name: 'Italian', icon: Languages },
];

const PROFICIENCY_LEVELS = [
  { value: 'beginner', label: 'Beginner', description: 'Just starting', Icon: BookOpen },
  { value: 'intermediate', label: 'Intermediate', description: 'Can hold conversations', Icon: GraduationCap },
  { value: 'advanced', label: 'Advanced', description: 'Nearly fluent', Icon: Award },
  { value: 'native', label: 'Native', description: 'Mother tongue', Icon: Star },
];

export function RegisterStep3Languages({ data, onUpdate, onNext, onBack, busy }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLanguages = LANGUAGES.filter(lang =>
    lang.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleNativeLanguageSelect = (language: typeof LANGUAGES[0]) => {
    onUpdate({ nativeLanguage: language.name, nativeLanguageCode: language.code });
  };

  const handleLearningLanguageAdd = (language: typeof LANGUAGES[0]) => {
    const current = data.learningLanguages || [];
    if (!current.find((l: any) => l.code === language.code)) {
      const newLanguages = [...current, { ...language, proficiency: 'beginner' }];
      onUpdate({ learningLanguages: newLanguages });
    }
  };

  const handleLearningLanguageRemove = (languageCode: string) => {
    const current = data.learningLanguages || [];
    const newLanguages = current.filter((l: any) => l.code !== languageCode);
    onUpdate({ learningLanguages: newLanguages });
  };

  const handleProficiencyChange = (languageCode: string, proficiency: string) => {
    const current = data.learningLanguages || [];
    const newLanguages = current.map((l: any) =>
      l.code === languageCode ? { ...l, proficiency } : l
    );
    onUpdate({ learningLanguages: newLanguages });
  };

  const canProceed = !!(data.nativeLanguage && data.learningLanguages?.length);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <View style={styles.field}>
            <Text style={styles.label}>Native Language</Text>
            <Text style={styles.fieldDescription}>What's your first language?</Text>
            
            <View style={styles.searchWrap}>
              <Globe size={18} color={theme.placeholder} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search languages..."
                placeholderTextColor={theme.placeholder}
                value={searchQuery}
                onChangeText={setSearchQuery}
                editable={!busy}
              />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Select Native Language</Text>
            <View style={styles.languageGrid}>
              {filteredLanguages.map((language) => {
                const isSelected = data.nativeLanguage === language.name;
                
                return (
                  <OptionCard
                    key={language.code}
                    title={language.name}
                    description={`Language code: ${language.code}`}
                    selected={isSelected}
                    onPress={() => handleNativeLanguageSelect(language)}
                    icon={<language.icon size={28} color={isSelected ? theme.accent : theme.textSecondary} />}
                    animationSlot={<AnimatedSvg type="language" size={80} />}
                  />
                );
              })}
            </View>
          </View>

          {data.nativeLanguage && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Languages You Want to Learn</Text>
              <Text style={styles.fieldDescription}>
                Select languages you'd like to practice with native speakers
              </Text>
              
              <View style={styles.learningLanguagesList}>
                {(data.learningLanguages || []).map((language: any) => (
                  <View key={language.code} style={styles.learningLanguageCard}>
                    <View style={styles.learningLanguageHeader}>
                      <View style={styles.learningLanguageInfo}>
                        <language.icon size={20} color={theme.textSecondary} />
                        <Text style={styles.learningLanguageName}>{language.name}</Text>
                      </View>
                      <Pressable
                        style={styles.removeBtn}
                        onPress={() => handleLearningLanguageRemove(language.code)}
                      >
                        <X size={16} color={theme.textMuted} />
                      </Pressable>
                    </View>
                    
                    <View style={styles.proficiencySection}>
                      <Text style={styles.proficiencyLabel}>Your Level:</Text>
                      <View style={styles.proficiencyOptions}>
                        {PROFICIENCY_LEVELS.map((level) => (
                          <Pressable
                            key={level.value}
                            style={[
                              styles.proficiencyBtn,
                              language.proficiency === level.value && styles.proficiencyBtnSelected,
                            ]}
                            onPress={() => handleProficiencyChange(language.code, level.value)}
                          >
                            <level.Icon size={12} color={language.proficiency === level.value ? '#FFFFFF' : theme.textSecondary} />
                            <Text style={[
                              styles.proficiencyBtnText,
                              language.proficiency === level.value && styles.proficiencyBtnTextSelected,
                            ]}>
                              {level.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.addLanguageSection}>
                <Text style={styles.addLanguageTitle}>Add More Languages</Text>
                <View style={styles.languageGrid}>
                  {filteredLanguages
                    .filter(lang => 
                      data.nativeLanguage !== lang.name && 
                      !data.learningLanguages?.find((l: any) => l.code === lang.code)
                    )
                    .slice(0, 6)
                    .map((language) => (
                      <Pressable
                        key={language.code}
                        style={styles.addLanguageCard}
                        onPress={() => handleLearningLanguageAdd(language)}
                      >
                        <Plus size={16} color={theme.accent || '#007AFF'} />
                        <language.icon size={20} color={theme.textSecondary} />
                        <Text style={styles.addLanguageName}>{language.name}</Text>
                      </Pressable>
                    ))}
                </View>
              </View>
            </View>
          )}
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
    languageGrid: {
      gap: 12,
    },

    learningLanguagesList: {
      marginBottom: 20,
    },
    learningLanguageCard: {
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      padding: 16,
      marginBottom: 12,
    },
    learningLanguageHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    learningLanguageInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    learningLanguageName: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.text,
    },
    removeBtn: {
      padding: 4,
    },
    proficiencySection: {
      marginTop: 8,
    },
    proficiencyLabel: {
      fontSize: 12,
      color: theme.textSecondary,
      marginBottom: 8,
      fontWeight: '600',
    },
    proficiencyOptions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    proficiencyBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    proficiencyBtnSelected: {
      backgroundColor: theme.accent || '#007AFF',
      borderColor: theme.accent || '#007AFF',
    },
    proficiencyBtnText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    proficiencyBtnTextSelected: {
      color: '#FFFFFF',
    },
    addLanguageSection: {
      marginTop: 16,
    },
    addLanguageTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 12,
    },
    addLanguageCard: {
      width: '48%',
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      padding: 12,
      alignItems: 'center',
      minHeight: 80,
      gap: 4,
    },
    addLanguageName: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.text,
      textAlign: 'center',
    },
  });
}
