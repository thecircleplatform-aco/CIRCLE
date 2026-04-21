import { Mail, UserRound, Lock, Eye, EyeOff, Mars, Venus, CircleDot, ChevronRight } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import CircleLogo from '../CircleLogo';
import { showCircleApiDevHintsInUi } from '../../lib/circleApiEnv';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import CountryPickerScreen from './CountryPickerScreen';
import { countryFlagSource, type CountryOption } from '../../lib/countries';

export type RegisterFieldValues = {
  displayName: string;
  email: string;
  password: string;
  gender: 'male' | 'female' | 'other';
  confirmPassword: string;
};

type Props = {
  onRegister: (
    values: Omit<RegisterFieldValues, 'confirmPassword'> & {
      country: string;
      humanCheckId: string;
      humanCheckAnswer: string;
    }
  ) => Promise<void>;
  onGoSignIn: () => void;
  busy: boolean;
  humanCheck: { challengeId: string; prompt: string; choices: string[] } | null;
  humanCheckLoading?: boolean;
  humanCheckError?: string | null;
  onReloadHumanCheck: () => Promise<void>;
};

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

function isSuspiciousEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  if (!lower.includes('@')) return false;
  const [local, domain = ''] = lower.split('@');
  const localSuspicious = ['test', 'demo', 'fake', 'temp', 'asdf', 'qwerty', 'admin', 'sample'];
  const disposableDomains = [
    'mailinator.com',
    'tempmail.com',
    '10minutemail.com',
    'guerrillamail.com',
    'yopmail.com',
  ];
  return (
    localSuspicious.some((w) => local === w || local.startsWith(`${w}.`) || local.startsWith(`${w}_`)) ||
    disposableDomains.includes(domain)
  );
}

export function RegisterForm({
  onRegister,
  onGoSignIn,
  busy,
  humanCheck,
  humanCheckLoading = false,
  humanCheckError = null,
  onReloadHumanCheck,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('other');
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [country, setCountry] = useState<CountryOption | null>(null);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [humanAnswer, setHumanAnswer] = useState('');
  const [emailConfirmed, setEmailConfirmed] = useState(false);

  const pwScore = useMemo(() => passwordScore(password), [password]);
  const suspiciousEmail = useMemo(() => isSuspiciousEmail(email), [email]);
  useEffect(() => {
    setEmailConfirmed(false);
  }, [email]);

  const submit = useCallback(async () => {
    setFormError(null);
    const dn = displayName.trim();
    const em = email.trim().toLowerCase();
    if (dn.length < 2) {
      setFormError('Display name must be at least 2 characters.');
      return;
    }
    if (!emailOk(em)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (pwScore < 5) {
      setFormError('Use a stronger password: 8+ chars with upper, lower, number, and symbol.');
      return;
    }
    if (password !== confirm) {
      setFormError('Passwords do not match.');
      return;
    }
    if (!country) {
      setFormError('Please choose your country.');
      return;
    }
    if (!humanCheck?.challengeId || !humanAnswer.trim()) {
      setFormError('Human Check Required');
      return;
    }
    if (suspiciousEmail && !emailConfirmed) {
      Alert.alert(
        'Confirm email',
        `Are you sure "${em}" is your real email?`,
        [
          { text: 'Edit email', style: 'cancel' },
          {
            text: 'Yes, continue',
            onPress: () => {
              setEmailConfirmed(true);
              setTimeout(() => {
                void submit();
              }, 0);
            },
          },
        ],
        { cancelable: true }
      );
      return;
    }
    try {
      await onRegister({
        displayName: dn,
        email: em,
        password,
        gender,
        country: country.name,
        humanCheckId: humanCheck.challengeId,
        humanCheckAnswer: humanAnswer.trim(),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'email_taken') setFormError('That email is already registered.');
      else if (msg === 'bad_display_name') setFormError('Check your display name.');
      else if (msg === 'bad_email') setFormError('Invalid email.');
      else if (msg === 'bad_password') setFormError('Password is too weak.');
      else if (msg === 'rate_limited') setFormError('Too many attempts. Try again in a few minutes.');
      else if (msg === 'network_unreachable')
        setFormError(
          showCircleApiDevHintsInUi()
            ? 'Cannot reach the Circle server. Use the same Wi‑Fi as your computer, or set EXPO_PUBLIC_CIRCLE_API_URL in client/.env to http://YOUR_LAN_IP:3004 and restart Expo.'
            : "We couldn't connect. Check your internet and try again."
        );
      else if (msg === 'invalid_server_response')
        setFormError(
          showCircleApiDevHintsInUi()
            ? 'The server returned an unexpected response. Is the API running on port 3004?'
            : 'Something went wrong. Please try again in a moment.'
        );
      else if (msg === 'server_misconfigured')
        setFormError('Server configuration error. Ask the admin to check server/.env (e.g. DATABASE_URL, JWT_SECRET).');
      else if (msg === 'circle_id_exhausted') setFormError('Could not allocate a Circle ID. Try again in a moment.');
      else if (msg === 'human_check_required') setFormError('Human Check Required');
      else if (msg === 'human_check_expired' || msg === 'human_check_failed') {
        setFormError('Human Check Required');
        setHumanAnswer('');
        void onReloadHumanCheck();
      }
      else setFormError(msg || 'Something went wrong. Try again.');
    }
  }, [displayName, email, password, pwScore, confirm, gender, country, suspiciousEmail, emailConfirmed, onRegister, humanCheck, humanAnswer, onReloadHumanCheck]);

  return (
    <>
    <View style={styles.card}>
      <View style={styles.brandRow}>
        <View style={styles.brandIcon}>
          <CircleLogo size={26} strokeWidth={3} />
        </View>
        <View>
          <Text style={styles.brandTitle}>{t('auth.register.joinCircle')}</Text>
          <Text style={styles.brandSub}>{t('auth.register.createFast')}</Text>
        </View>
      </View>

      {formError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{formError}</Text>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.displayName')}</Text>
        <View style={styles.inputWrap}>
          <UserRound size={18} color={theme.placeholder} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder={t('auth.displayName.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={displayName}
            onChangeText={setDisplayName}
            autoCapitalize="words"
            editable={!busy}
            accessibilityLabel="Display name"
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.email')}</Text>
        <View style={styles.inputWrap}>
          <Mail size={18} color={theme.placeholder} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder={t('auth.email.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            accessibilityLabel="Email"
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.password')}</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color={theme.placeholder} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.inputWithToggle]}
            placeholder={t('auth.password.placeholderMin')}
            placeholderTextColor={theme.placeholder}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            editable={!busy}
            accessibilityLabel="Password"
          />
          <Pressable
            style={styles.eyeBtn}
            onPress={() => setShowPw((v) => !v)}
            accessibilityLabel={showPw ? 'Hide password' : 'Show password'}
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
        <Text style={styles.hint}>{t('auth.password.hintStrong')}</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.gender')}</Text>
        <View style={styles.genderRow}>
          {[
            { key: 'male' as const, label: t('auth.gender.male'), icon: Mars },
            { key: 'female' as const, label: t('auth.gender.female'), icon: Venus },
            { key: 'other' as const, label: t('auth.gender.other'), icon: CircleDot },
          ].map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setGender(item.key)}
              style={[
                styles.genderBtn,
                gender === item.key && styles.genderBtnActive,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Select ${item.label}`}
            >
              <View style={styles.genderBtnInner}>
                <item.icon
                  size={14}
                  color={gender === item.key ? theme.text : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.genderBtnText,
                    gender === item.key && styles.genderBtnTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.country')}</Text>
        <Pressable
          style={styles.countryBtn}
          onPress={() => setCountryPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('auth.country.choose')}
        >
          <View style={styles.countryTextWrap}>
            <Text style={styles.countryText}>{country?.name || t('auth.country.select')}</Text>
            {country ? <Text style={styles.countryCode}>{country.code}</Text> : null}
          </View>
          {country ? (
            <Image source={countryFlagSource(country.code)} style={styles.countryFlagIcon} />
          ) : (
            <View style={styles.countryFlagPlaceholder}>
              <Text style={styles.countryFlagPlaceholderText}>--</Text>
            </View>
          )}
          <ChevronRight size={18} color={theme.textMuted} />
        </Pressable>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.humanCheck')}</Text>
        <View style={[styles.inputWrap, { padding: 10, minHeight: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
          <Text style={[styles.hint, { marginTop: 0, marginBottom: 8 }]}>
            {humanCheck?.prompt || (humanCheckLoading ? t('auth.humanCheck.loading') : t('auth.humanCheck.unavailable'))}
          </Text>
          {humanCheckError ? <Text style={styles.errorText}>{humanCheckError}</Text> : null}
          <View style={styles.genderRow}>
            {(humanCheck?.choices || []).map((choice) => {
              const active = humanAnswer === choice;
              return (
                <Pressable
                  key={choice}
                  style={[styles.genderBtn, active && styles.genderBtnActive]}
                  onPress={() => setHumanAnswer(choice)}
                >
                  <Text style={[styles.genderBtnText, active && styles.genderBtnTextActive]}>{choice}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            style={({ pressed }) => [styles.secondaryWrap, pressed && { opacity: 0.8 }, { marginTop: 8 }]}
            onPress={() => void onReloadHumanCheck()}
            disabled={busy || humanCheckLoading}
          >
            <Text style={styles.secondaryBold}>
              {humanCheckLoading ? t('auth.humanCheck.loading') : t('auth.humanCheck.reload')}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('auth.confirmPassword')}</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color={theme.placeholder} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.inputWithToggle]}
            placeholder={t('auth.confirmPassword.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry={!showPw2}
            editable={!busy}
            accessibilityLabel="Confirm password"
          />
          <Pressable
            style={styles.eyeBtn}
            onPress={() => setShowPw2((v) => !v)}
            accessibilityLabel={showPw2 ? 'Hide confirm password' : 'Show confirm password'}
          >
            {showPw2 ? (
              <EyeOff size={20} color={theme.textMuted} />
            ) : (
              <Eye size={20} color={theme.textMuted} />
            )}
          </Pressable>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && styles.primaryBtnPressed]}
        onPress={() => void submit()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={t('auth.createAccount')}
      >
        <Text style={styles.primaryBtnText}>{busy ? t('auth.creatingAccount') : t('auth.createAccount')}</Text>
      </Pressable>

      <Pressable style={styles.secondaryWrap} onPress={onGoSignIn} disabled={busy}>
        <Text style={styles.secondary}>
          {t('auth.alreadyHave')} <Text style={styles.secondaryBold}>{t('auth.signIn.submit')}</Text>
        </Text>
      </Pressable>
    </View>
      <CountryPickerScreen
        visible={countryPickerOpen}
        onClose={() => setCountryPickerOpen(false)}
        onPick={(next) => {
          setCountry(next);
          setCountryPickerOpen(false);
        }}
      />
    </>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 22,
    paddingVertical: 26,
    ...Platform.select({
      web: {
        boxShadow: '0 24px 90px rgba(0, 0, 0, 0.52)',
      },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.42,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 18 },
        elevation: 10,
      },
    }),
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 22,
  },
  brandIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.inputBg,
    borderWidth: 1,
    borderColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.text,
    letterSpacing: -0.4,
  },
  brandSub: {
    fontSize: 14,
    color: theme.textMuted,
    fontWeight: '500',
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: theme.errorBg,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.errorBorder,
  },
  errorText: {
    color: theme.errorText,
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.textSecondary,
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.inputBg,
    borderRadius: 14,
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
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
      default: null,
    }),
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
    backgroundColor: theme.borderSubtle,
  },
  passwordMeterBarOn: {
    backgroundColor: theme.accent,
  },
  genderRow: {
    flexDirection: 'row',
    gap: 8,
  },
  genderBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.inputBg,
  },
  genderBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  genderBtnActive: {
    borderColor: theme.accent,
    backgroundColor: theme.accentSoft,
  },
  genderBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  genderBtnTextActive: {
    color: theme.text,
  },
  countryBtn: {
    borderRadius: 12,
    minHeight: 52,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  countryFlagIcon: {
    width: 28,
    height: 20,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.inputBorder,
    backgroundColor: theme.surface,
  },
  countryFlagPlaceholder: {
    width: 28,
    height: 20,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.inputBorder,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryFlagPlaceholderText: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  countryTextWrap: { flex: 1 },
  countryText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  countryCode: { color: theme.textMuted, fontSize: 12 },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: theme.accent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  primaryBtnPressed: {
    opacity: 0.88,
  },
  primaryBtnText: {
    color: theme.accentFg,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  secondaryWrap: {
    marginTop: 20,
    alignItems: 'center',
    paddingVertical: 8,
  },
  secondary: {
    fontSize: 14,
    color: theme.textMuted,
    fontWeight: '500',
  },
  secondaryBold: {
    color: theme.accent,
    fontWeight: '800',
  },
});
}
