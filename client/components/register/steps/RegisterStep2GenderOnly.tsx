import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Mars, Venus, Users } from 'lucide-react-native';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { blur } from '../../../src/shared/theme/tokens';
import { OptionCard } from '../OptionCard';

type Props = {
  data: any;
  onUpdate: (data: any) => void;
  busy: boolean;
  canProceed: boolean;
};

export function RegisterStep2GenderOnly({ data, onUpdate, busy, canProceed }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  const handleGenderChange = (gender: 'male' | 'female' | 'other') => {
    onUpdate({ gender });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <View style={styles.container}>
      <View style={styles.field}>
        <Text style={styles.label}>What's your gender?</Text>
        <Text style={styles.fieldDescription}>This helps us personalize your Circle experience</Text>
        
        <View style={styles.optionsContainer}>
          <OptionCard
            title="Male"
            description="Identify as male"
            selected={data.gender === 'male'}
            onPress={() => handleGenderChange('male')}
            icon={<Mars size={28} color={data.gender === 'male' ? theme.accent : theme.textSecondary} />}
          />
          
          <OptionCard
            title="Female"
            description="Identify as female"
            selected={data.gender === 'female'}
            onPress={() => handleGenderChange('female')}
            icon={<Venus size={28} color={data.gender === 'female' ? theme.accent : theme.textSecondary} />}
          />
          
          <OptionCard
            title="Other"
            description="Identify differently"
            selected={data.gender === 'other'}
            onPress={() => handleGenderChange('other')}
            icon={<Users size={28} color={data.gender === 'other' ? theme.accent : theme.textSecondary} />}
          />
        </View>
      </View>
    </View>
  );
}

function makeStyles(theme: any) {
  return StyleSheet.create({
    container: {
      width: '100%',
    },
    field: {
      marginBottom: 28,
    },
    label: {
      fontSize: 24,
      fontWeight: '800',
      color: theme.text,
      marginBottom: 12,
      letterSpacing: -0.5,
      textAlign: 'center',
    },
    fieldDescription: {
      fontSize: 15,
      color: theme.textSecondary,
      marginBottom: 32,
      textAlign: 'center',
      lineHeight: 22,
    },
    optionsContainer: {
      gap: 16,
    },
  });
}
