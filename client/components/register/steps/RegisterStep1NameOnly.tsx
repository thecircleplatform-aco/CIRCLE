import React from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { User } from 'lucide-react-native';
import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { BRAND_MASCOT } from '../../../lib/brandAssets';
import { useRegisterWideLayout } from '../RegisterDesktopShell';
import { BirthdayPicker } from '../BirthdayPicker';
import { RegisterStepCard } from '../RegisterStepCard';

type Props = {
  data: {
    displayName?: string;
    birthday?: string;
    age?: number;
  };
  onUpdate: (data: Partial<Props['data']>) => void;
  busy: boolean;
  canProceed: boolean;
};

export function RegisterStep1NameOnly({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const isWide = useRegisterWideLayout();
  const styles = makeStyles(theme);

  return (
    <View style={styles.container}>
      {!isWide ? (
        <View style={styles.mascotRow}>
          <Image source={BRAND_MASCOT} style={styles.mascot} resizeMode="contain" />
          <View style={styles.mascotCopy}>
            <Text style={styles.welcome}>{t('auth.register.welcome')}</Text>
            <Text style={styles.welcomeSub}>{t('auth.register.welcomeSub')}</Text>
          </View>
        </View>
      ) : null}

      <RegisterStepCard>
        <View style={styles.cardBody}>
          <View style={styles.labelRow}>
            <User size={18} color={theme.accent} />
            <Text style={styles.sectionLabel}>{t('auth.register.yourName')}</Text>
          </View>
          <View style={styles.inputWrap}>
            <TextInput
              style={styles.input}
              placeholder={t('auth.register.fullNamePlaceholder')}
              placeholderTextColor={theme.placeholder}
              value={data.displayName || ''}
              onChangeText={(displayName) => onUpdate({ displayName })}
              autoCapitalize="words"
              editable={!busy}
              maxLength={50}
            />
          </View>
          <Text style={styles.charHint}>
            {data.displayName
              ? t('auth.register.charsLeft').replace('{n}', String(50 - data.displayName.length))
              : t('auth.register.nameHint')}
          </Text>

          <View style={styles.divider} />

          <BirthdayPicker
            value={data.birthday}
            disabled={busy}
            onChange={(birthday, age) => onUpdate({ birthday, age })}
          />
        </View>
      </RegisterStepCard>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    container: { width: '100%', gap: 14 },
    mascotRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 4,
    },
    mascot: { width: 64, height: 64 },
    mascotCopy: { flex: 1 },
    welcome: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.3,
    },
    welcomeSub: {
      marginTop: 4,
      fontSize: 13,
      color: theme.textSecondary,
      fontWeight: '500',
      lineHeight: 18,
    },
    cardBody: { padding: 18 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    inputWrap: {
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      paddingHorizontal: 16,
      minHeight: 56,
      justifyContent: 'center',
    },
    input: {
      fontSize: 18,
      color: theme.text,
      fontWeight: '700',
      paddingVertical: 12,
    },
    charHint: {
      marginTop: 8,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
    },
    divider: {
      height: 1,
      backgroundColor: theme.border,
      marginVertical: 18,
    },
  });
}
