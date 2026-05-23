import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  ScrollView,
} from 'react-native';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react-native';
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
  onRegister: () => Promise<void>;
};

export function RegisterStep5Account({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

  function passwordScore(password: string): number {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[a-z]/.test(password)) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return score;
  }

  const pwScore = useMemo(() => passwordScore(password), [password]);

  const handleEmailChange = (val: string) => {
    setEmail(val);
    const em = val.trim().toLowerCase();
    if (emailOk(em)) onUpdate({ email: em });
  };

  const handlePasswordChange = (val: string) => {
    setPassword(val);
    onUpdate({ password: val });
  };

  const handleConfirmChange = (val: string) => {
    setConfirm(val);
    onUpdate({ confirmPassword: val });
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false}>
          <View style={styles.summarySection}>
            <Text style={styles.summaryTitle}>Review Your Information</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Name</Text>
                <Text style={styles.summaryValue}>{data.displayName}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Country</Text>
                <Text style={styles.summaryValue}>{data.country}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Native Language</Text>
                <Text style={styles.summaryValue}>{data.nativeLanguage}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Learning</Text>
                <Text style={styles.summaryValue}>
                  {data.learningLanguages?.map((l: any) => l.name).join(', ') || 'None selected'}
                </Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>City</Text>
                <Text style={styles.summaryValue}>{data.city}</Text>
              </View>
            </View>
          </View>

          <View style={styles.field}>
            <OptionCard
              title="Email Address"
              description="We'll send account updates to this email"
              icon={<Mail size={28} color={theme.textSecondary} />}
              animationSlot={<AnimatedSvg type="email" size={80} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  placeholder="your@email.com"
                  placeholderTextColor={theme.placeholder}
                  value={email}
                  onChangeText={handleEmailChange}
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
              title="Password"
              description="Create a strong password for your account"
              icon={<Lock size={28} color={theme.textSecondary} />}
              animationSlot={<AnimatedSvg type="password" size={80} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={[styles.input, styles.inputWithToggle]}
                  placeholder="Create a strong password"
                  placeholderTextColor={theme.placeholder}
                  value={password}
                  onChangeText={handlePasswordChange}
                  secureTextEntry={!showPw}
                  editable={!busy}
                />
                <Pressable
                  style={styles.eyeBtn}
                  onPress={() => setShowPw((v) => !v)}
                >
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
                    style={[
                      styles.passwordMeterBar,
                      n <= pwScore ? styles.passwordMeterBarOn : null,
                    ]}
                  />
                ))}
              </View>
              <Text style={styles.hint}>Use 8+ characters with upper, lower, number, and symbol</Text>
            </OptionCard>
          </View>

          <View style={styles.field}>
            <OptionCard
              title="Confirm Password"
              description="Re-enter your password to confirm"
              icon={<Lock size={28} color={theme.textSecondary} />}
              animationSlot={<AnimatedSvg type="password" size={80} />}
            >
              <View style={styles.inputWrap}>
                <TextInput
                  style={[styles.input, styles.inputWithToggle]}
                  placeholder="Confirm your password"
                  placeholderTextColor={theme.placeholder}
                  value={confirm}
                  onChangeText={handleConfirmChange}
                  secureTextEntry={!showPw2}
                  editable={!busy}
                />
                <Pressable
                  style={styles.eyeBtn}
                  onPress={() => setShowPw2((v) => !v)}
                >
                  {showPw2 ? (
                    <EyeOff size={20} color={theme.textMuted} />
                  ) : (
                    <Eye size={20} color={theme.textMuted} />
                  )}
                </Pressable>
              </View>
            </OptionCard>
          </View>

          <View style={styles.termsSection}>
            <Text style={styles.termsText}>
              By creating an account, you agree to our Terms of Service and Privacy Policy
            </Text>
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
    summarySection: {
      marginBottom: 24,
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      padding: 16,
    },
    summaryTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    summaryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    summaryItem: {
      width: '48%',
    },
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
    field: {
      marginBottom: 16,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 12,
    },
    input: {
      flex: 1,
      paddingVertical: 8,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
    },
    inputWithToggle: {
      paddingRight: 44,
    },
    eyeBtn: {
      position: 'absolute',
      right: 10,
      padding: 8,
    },

    hint: {
      marginTop: 8,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
    },
    passwordMeterRow: {
      marginTop: 8,
      flexDirection: 'row',
      gap: 6,
    },
    passwordMeterBar: {
      flex: 1,
      height: 6,
      borderRadius: 999,
      backgroundColor: theme.border,
    },
    passwordMeterBarOn: {
      backgroundColor: theme.accent || '#007AFF',
    },
    termsSection: {
      marginVertical: 20,
    },
    termsText: {
      fontSize: 12,
      color: theme.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
      fontWeight: '500',
    },
  });
}
