import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MapPin, Mars, Users, Venus } from 'lucide-react-native';
import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { RegisterStepCard } from '../RegisterStepCard';

type Props = {
  data: {
    gender?: 'male' | 'female' | 'other';
    city?: string;
    bio?: string;
    selfDescription?: string;
  };
  onUpdate: (data: Partial<Props['data']>) => void;
  busy: boolean;
};

export function RegisterStepAboutYou({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = makeStyles(theme);

  const genderOptions: Array<{ id: 'male' | 'female' | 'other'; label: string; Icon: typeof Mars }> = [
    { id: 'male', label: t('auth.gender.male'), Icon: Mars },
    { id: 'female', label: t('auth.gender.female'), Icon: Venus },
    { id: 'other', label: t('auth.gender.other'), Icon: Users },
  ];

  return (
    <View style={styles.container}>
      <RegisterStepCard>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.lead}>{t('auth.register.about.lead')}</Text>

          <Text style={styles.sectionLabel}>{t('auth.register.about.genderOptional')}</Text>
          <View style={styles.genderRow}>
            {genderOptions.map(({ id, label, Icon }) => {
              const selected = data.gender === id;
              return (
                <Pressable
                  key={id}
                  style={[styles.genderChip, selected && styles.genderChipOn]}
                  onPress={() => onUpdate({ gender: selected ? undefined : id })}
                  disabled={busy}
                >
                  <Icon size={18} color={selected ? theme.accent : theme.textSecondary} />
                  <Text style={[styles.genderText, selected && styles.genderTextOn]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionLabel}>{t('auth.register.about.cityOptional')}</Text>
          <View style={styles.inputWrap}>
            <MapPin size={18} color={theme.placeholder} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={t('auth.register.about.cityPlaceholder')}
              placeholderTextColor={theme.placeholder}
              value={data.city || ''}
              onChangeText={(city) => onUpdate({ city })}
              editable={!busy}
            />
          </View>

          <Text style={styles.sectionLabel}>{t('auth.register.about.bioOptional')}</Text>
          <TextInput
            style={styles.bioInput}
            placeholder={t('auth.register.about.bioPlaceholder')}
            placeholderTextColor={theme.placeholder}
            value={data.bio || ''}
            onChangeText={(bio) => onUpdate({ bio })}
            multiline
            numberOfLines={3}
            maxLength={200}
            editable={!busy}
          />
        </ScrollView>
      </RegisterStepCard>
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
    lead: {
      fontSize: 14,
      color: theme.textSecondary,
      lineHeight: 20,
      fontWeight: '500',
      marginBottom: 16,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 10,
      marginTop: 4,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 52,
      paddingHorizontal: 14,
      marginBottom: 14,
    },
    inputIcon: { marginRight: 8 },
    input: {
      flex: 1,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
      paddingVertical: 12,
    },
    genderRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginBottom: 14,
    },
    genderChip: {
      flex: 1,
      minWidth: '30%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      minHeight: 52,
    },
    genderChipOn: {
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
    },
    genderText: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.text,
    },
    genderTextOn: {
      color: theme.accent,
    },
    bioInput: {
      minHeight: 96,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: theme.text,
      textAlignVertical: 'top',
      marginBottom: 8,
    },
  });
}
