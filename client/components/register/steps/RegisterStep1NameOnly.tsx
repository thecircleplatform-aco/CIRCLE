import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useShellTheme } from '../../../contexts/ShellThemeContext';

type Props = {
  data: any;
  onUpdate: (data: any) => void;
  busy: boolean;
  canProceed: boolean;
};

export function RegisterStep1NameOnly({ data, onUpdate, busy, canProceed }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  const handleNameChange = (name: string) => {
    onUpdate({ displayName: name });
  };

  return (
    <View style={styles.container}>
      <View style={styles.field}>
        <View style={styles.inputWrap}>
          <TextInput
            style={styles.input}
            placeholder="Enter your full name"
            placeholderTextColor={theme.placeholder}
            value={data.displayName || ''}
            onChangeText={handleNameChange}
            autoCapitalize="words"
            editable={!busy}
            maxLength={50}
            textAlign="center"
          />
        </View>
        <Text style={styles.hint}>
          {data.displayName ? `${50 - data.displayName.length} characters left` : 'Your real name helps build trust'}
        </Text>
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
      marginBottom: 36,
    },
    inputWrap: {
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 12,
    },
    input: {
      fontSize: 18,
      color: theme.text,
      fontWeight: '600',
      textAlign: 'center',
      paddingVertical: 8,
    },
    hint: {
      fontSize: 13,
      color: theme.textMuted,
      fontWeight: '500',
      textAlign: 'center',
    },
  });
}
