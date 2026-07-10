import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import { formatBirthdayDisplay } from '../../../lib/registerBirthday';
import { RegisterAgreements, allAgreementsAccepted, type RegisterAgreementsState } from '../RegisterAgreements';
import { RegisterStepCard } from '../RegisterStepCard';
import { OptionCard } from '../OptionCard';

type Props = {
  data: {
    displayName?: string;
    country?: string;
    birthday?: string;
    age?: number;
    gender?: string;
    city?: string;
    bio?: string;
    interests?: string[];
    email?: string;
    password?: string;
    confirmPassword?: string;
    agreements?: RegisterAgreementsState;
  };
  onUpdate: (data: Partial<Props['data']>) => void;
  busy: boolean;
};

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

const DEFAULT_AGREEMENTS: RegisterAgreementsState = {
  agreedTerms: false,
  agreedPrivacy: false,
  agreedRules: false,
  agreedGhostSecurity: false,
};

export function RegisterStep5Account({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = makeStyles(theme);
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);

  const password = data.password || '';
  const confirm = data.confirmPassword || '';
  const email = data.email || '';
  const agreements = data.agreements ?? DEFAULT_AGREEMENTS;
  const pwScore = useMemo(() => passwordScore(password), [password]);

  const interestsLabel =
    data.interests?.length ? data.interests.join(', ') : t('auth.register.account.noneSelected');

  return (
    <View style={styles.container}>
      <RegisterStepCard>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <View style={styles.summarySection}>
            <Text style={styles.summaryTitle}>{t('auth.register.account.review')}</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{t('auth.displayName')}</Text>
                <Text style={styles.summaryValue}>{data.displayName}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{t('auth.country')}</Text>
                <Text style={styles.summaryValue}>{data.country}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{t('auth.register.interests.whatInto')}</Text>
                <Text style={styles.summaryValue} numberOfLines={2}>
                  {interestsLabel}
                </Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{t('auth.register.birthday')}</Text>
                <Text style={styles.summaryValue}>
                  {data.birthday ? formatBirthdayDisplay(data.birthday) : '—'}
                </Text>
              </View>
              {data.city ? (
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>{t('auth.register.about.cityOptional')}</Text>
                  <Text style={styles.summaryValue}>{data.city}</Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.field}>
            <OptionCard
              title={t('auth.register.account.emailTitle')}
              description={t('auth.register.account.emailDesc')}
              icon={<Mail size={Platform.OS === 'web' ? 20 : 24} color={theme.textSecondary} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  placeholder={t('auth.email.placeholder')}
                  placeholderTextColor={theme.placeholder}
                  value={email}
                  onChangeText={(val) => {
                    const em = val.trim().toLowerCase();
                    onUpdate({ email: emailOk(em) ? em : val.trim().toLowerCase() });
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy}
                />
              </View>
            </OptionCard>
          </View>

          <View style={styles.field}>
            <OptionCard
              title={t('auth.register.account.passwordTitle')}
              description={t('auth.register.account.passwordDesc')}
              icon={<Lock size={Platform.OS === 'web' ? 20 : 24} color={theme.textSecondary} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={[styles.input, styles.inputWithToggle]}
                  placeholder={t('auth.register.account.passwordPlaceholder')}
                  placeholderTextColor={theme.placeholder}
                  value={password}
                  onChangeText={(val) => onUpdate({ password: val })}
                  secureTextEntry={!showPw}
                  editable={!busy}
                />
                <Pressable style={styles.eyeBtn} onPress={() => setShowPw((v) => !v)}>
                  {showPw ? (
                    <EyeOff size={20} color={theme.textMuted} />
                  ) : (
                    <Eye size={20} color={theme.textMuted} />
                  )}
                </Pressable>
              </View>
              <View style={styles.passwordMeterRow}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <View
                    key={n}
                    style={[styles.passwordMeterBar, n <= pwScore ? styles.passwordMeterBarOn : null]}
                  />
                ))}
              </View>
              <Text style={styles.hint}>{t('auth.password.hintStrong')}</Text>
            </OptionCard>
          </View>

          <View style={styles.field}>
            <OptionCard
              title={t('auth.register.account.confirmTitle')}
              description={t('auth.register.account.confirmDesc')}
              icon={<Lock size={Platform.OS === 'web' ? 20 : 24} color={theme.textSecondary} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={[styles.input, styles.inputWithToggle]}
                  placeholder={t('auth.register.account.confirmPlaceholder')}
                  placeholderTextColor={theme.placeholder}
                  value={confirm}
                  onChangeText={(val) => onUpdate({ confirmPassword: val })}
                  secureTextEntry={!showPw2}
                  editable={!busy}
                />
                <Pressable style={styles.eyeBtn} onPress={() => setShowPw2((v) => !v)}>
                  {showPw2 ? (
                    <EyeOff size={20} color={theme.textMuted} />
                  ) : (
                    <Eye size={20} color={theme.textMuted} />
                  )}
                </Pressable>
              </View>
              {confirm && confirm !== password ? (
                <Text style={styles.mismatch}>{t('auth.register.account.passwordMismatch')}</Text>
              ) : null}
            </OptionCard>
          </View>

          <RegisterAgreements
            value={agreements}
            onChange={(next) => onUpdate({ agreements: next })}
            disabled={busy}
          />
          {!allAgreementsAccepted(agreements) ? (
            <Text style={styles.agreementHint}>{t('auth.register.account.acceptAll')}</Text>
          ) : null}
        </ScrollView>
      </RegisterStepCard>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, width: '100%' },
    cardContent: {
      flex: 1,
      paddingHorizontal: Platform.OS === 'web' ? 16 : 20,
      paddingTop: Platform.OS === 'web' ? 16 : 22,
      paddingBottom: 28,
    },
    summarySection: {
      marginBottom: 16,
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      padding: 12,
    },
    summaryTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 10,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    summaryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    summaryItem: { width: '48%' },
    summaryLabel: {
      fontSize: 11,
      color: theme.textMuted,
      marginBottom: 2,
      fontWeight: '600',
      textTransform: 'uppercase',
    },
    summaryValue: {
      fontSize: 13,
      color: theme.text,
      fontWeight: '600',
    },
    field: { marginBottom: Platform.OS === 'web' ? 10 : 16 },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 8,
    },
    input: {
      flex: 1,
      paddingVertical: 8,
      fontSize: Platform.OS === 'web' ? 15 : 16,
      color: theme.text,
      fontWeight: '500',
    },
    inputWithToggle: { paddingRight: 44 },
    eyeBtn: { position: 'absolute', right: 10, padding: 8 },
    hint: {
      marginTop: 4,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
    },
    mismatch: {
      fontSize: 12,
      color: theme.danger ?? '#dc2626',
      fontWeight: '600',
      marginTop: 4,
    },
    passwordMeterRow: {
      marginTop: 6,
      flexDirection: 'row',
      gap: 6,
    },
    passwordMeterBar: {
      flex: 1,
      height: 5,
      borderRadius: 999,
      backgroundColor: theme.border,
    },
    passwordMeterBarOn: {
      backgroundColor: theme.accent,
    },
    agreementHint: {
      fontSize: 12,
      color: theme.textMuted,
      textAlign: 'center',
      marginBottom: 8,
      fontWeight: '500',
    },
  });
}
