import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
} from 'react-native';
import { UserRound, Mars, Venus, Users, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useShellTheme } from '../../../contexts/ShellThemeContext';

type Props = {
  data: any;
  onUpdate: (data: any) => void;
  onNext: () => void;
  onBack: () => void;
  busy: boolean;
  canProceed: boolean;
};

export function RegisterStep1Name({ data, onUpdate, onNext, onBack, busy, canProceed }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  const handleNameChange = (name: string) => {
    onUpdate({ displayName: name });
  };

  const handleGenderChange = (gender: 'male' | 'female' | 'other') => {
    onUpdate({ gender });
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.cardContent}>
          <View style={styles.field}>
            <Text style={styles.label}>Display Name</Text>
            <View style={styles.inputWrap}>
              <UserRound size={18} color={theme.placeholder} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="What should we call you?"
                placeholderTextColor={theme.placeholder}
                value={data.displayName || ''}
                onChangeText={handleNameChange}
                autoCapitalize="words"
                editable={!busy}
                maxLength={30}
              />
            </View>
            <Text style={styles.hint}>
              {data.displayName ? `${30 - data.displayName.length} characters left` : 'This is how others will see you'}
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Gender</Text>
            <Text style={styles.fieldDescription}>This helps us personalize your experience</Text>
            <View style={styles.genderRow}>
              {[
                { key: 'male' as const, label: 'Male', Icon: Mars },
                { key: 'female' as const, label: 'Female', Icon: Venus },
                { key: 'other' as const, label: 'Other', Icon: Users },
              ].map((item) => (
                <Pressable
                  key={item.key}
                  onPress={() => handleGenderChange(item.key)}
                  style={[
                    styles.genderBtn,
                    data.gender === item.key && styles.genderBtnActive,
                  ]}
                >
                  <item.Icon
                    size={24}
                    color={data.gender === item.key ? theme.accent : theme.textSecondary}
                    style={styles.genderIcon}
                  />
                  <Text
                    style={[
                      styles.genderBtnText,
                      data.gender === item.key && styles.genderBtnTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
        
        <View style={styles.cardFooter}>
          <View style={styles.buttonRow}>
            <Pressable style={[styles.backBtn, styles.backBtnHidden]} disabled>
              <ChevronLeft size={24} color={theme.textMuted} />
            </Pressable>
            <Pressable
              style={[
                styles.nextBtn,
                (!data.displayName || data.displayName.trim().length < 2) && styles.nextBtnDisabled,
              ]}
              onPress={onNext}
              disabled={!data.displayName || data.displayName.trim().length < 2 || busy}
            >
              <ChevronRight size={24} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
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
    cardFooter: {
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.inputBg,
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
      marginBottom: 12,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 50,
    },
    inputIcon: {
      marginLeft: 14,
    },
    input: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 10,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
    },
    hint: {
      marginTop: 8,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
    },
    genderRow: {
      flexDirection: 'row',
      gap: 8,
    },
    genderBtn: {
      flex: 1,
      minHeight: 80,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.inputBg,
      gap: 8,
    },
    genderBtnActive: {
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
    },
    genderIcon: {
      marginBottom: 8,
    },
    genderBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    genderBtnTextActive: {
      color: theme.text,
    },
    buttonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 32,
      gap: 12,
    },
    backBtn: {
      width: 48,
      height: 48,
      backgroundColor: theme.inputBg,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.inputBorder,
    },
    backBtnHidden: {
      opacity: 0,
    },
    nextBtn: {
      width: 48,
      height: 48,
      backgroundColor: theme.accent,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nextBtnDisabled: {
      backgroundColor: theme.border,
      opacity: 0.6,
    },
  });
}
