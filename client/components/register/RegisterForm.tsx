import { Mail, UserRound, Lock, Eye, EyeOff, Sparkles } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

export type RegisterFieldValues = {
  displayName: string;
  email: string;
  password: string;
  gender: 'male' | 'female' | 'other';
  confirmPassword: string;
};

type Props = {
  onRegister: (values: Omit<RegisterFieldValues, 'confirmPassword'>) => Promise<void>;
  onGoSignIn: () => void;
  busy: boolean;
};

const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export function RegisterForm({ onRegister, onGoSignIn, busy }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('other');
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const strengthHint = useMemo(() => {
    if (password.length < 8) return null;
    const hasLo = /[a-z]/.test(password);
    const hasUp = /[A-Z]/.test(password);
    const hasNum = /\d/.test(password);
    if (hasLo && hasUp && hasNum) return null;
    return 'Tip: mix upper & lower case and add a number for a stronger password.';
  }, [password]);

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
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setFormError('Passwords do not match.');
      return;
    }
    try {
      await onRegister({ displayName: dn, email: em, password, gender });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'email_taken') setFormError('That email is already registered.');
      else if (msg === 'bad_display_name') setFormError('Check your display name.');
      else if (msg === 'bad_email') setFormError('Invalid email.');
      else if (msg === 'bad_password') setFormError('Password is too weak.');
      else if (msg === 'rate_limited') setFormError('Too many attempts. Try again in a few minutes.');
      else if (msg === 'network_unreachable')
        setFormError(
          'Cannot reach the Circle server. Use the same Wi‑Fi as your computer, or set EXPO_PUBLIC_CIRCLE_API_URL in client/.env to http://YOUR_LAN_IP:3004 and restart Expo.'
        );
      else if (msg === 'invalid_server_response')
        setFormError('The server returned an unexpected response. Is the API running on port 3004?');
      else if (msg === 'server_misconfigured')
        setFormError('Server configuration error. Ask the admin to check server/.env (e.g. DATABASE_URL, JWT_SECRET).');
      else if (msg === 'circle_id_exhausted') setFormError('Could not allocate a Circle ID. Try again in a moment.');
      else setFormError(msg || 'Something went wrong. Try again.');
    }
  }, [displayName, email, password, confirm, gender, onRegister]);

  return (
    <View style={styles.card}>
      <View style={styles.brandRow}>
        <View style={styles.brandIcon}>
          <Sparkles color="#fff" size={22} strokeWidth={2.2} />
        </View>
        <View>
          <Text style={styles.brandTitle}>Join Circle</Text>
          <Text style={styles.brandSub}>Create your account in seconds</Text>
        </View>
      </View>

      {formError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{formError}</Text>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={styles.label}>Display name</Text>
        <View style={styles.inputWrap}>
          <UserRound size={18} color="#94a3b8" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="How should we call you?"
            placeholderTextColor="#94a3b8"
            value={displayName}
            onChangeText={setDisplayName}
            autoCapitalize="words"
            editable={!busy}
            accessibilityLabel="Display name"
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Email</Text>
        <View style={styles.inputWrap}>
          <Mail size={18} color="#94a3b8" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor="#94a3b8"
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
        <Text style={styles.label}>Password</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.inputWithToggle]}
            placeholder="At least 8 characters"
            placeholderTextColor="#94a3b8"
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
              <EyeOff size={20} color="#64748b" />
            ) : (
              <Eye size={20} color="#64748b" />
            )}
          </Pressable>
        </View>
        {strengthHint ? <Text style={styles.hint}>{strengthHint}</Text> : null}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Gender</Text>
        <View style={styles.genderRow}>
          {[
            { key: 'male' as const, label: 'Male' },
            { key: 'female' as const, label: 'Female' },
            { key: 'other' as const, label: 'Other' },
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
              <Text
                style={[
                  styles.genderBtnText,
                  gender === item.key && styles.genderBtnTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Confirm password</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.inputWithToggle]}
            placeholder="Repeat password"
            placeholderTextColor="#94a3b8"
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
              <EyeOff size={20} color="#64748b" />
            ) : (
              <Eye size={20} color="#64748b" />
            )}
          </Pressable>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && styles.primaryBtnPressed]}
        onPress={() => void submit()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Create account"
      >
        <Text style={styles.primaryBtnText}>{busy ? 'Creating account...' : 'Create account'}</Text>
      </Pressable>

      <Pressable style={styles.secondaryWrap} onPress={onGoSignIn} disabled={busy}>
        <Text style={styles.secondary}>
          Already have an account? <Text style={styles.secondaryBold}>Sign in</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: 'rgba(6, 10, 22, 0.86)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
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
    backgroundColor: 'rgba(94, 92, 230, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: -0.4,
  },
  brandSub: {
    fontSize: 14,
    color: '#94a3b8',
    fontWeight: '500',
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: 'rgba(127, 29, 29, 0.26)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(248, 113, 113, 0.42)',
  },
  errorText: {
    color: '#fecaca',
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dbeafe',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.46)',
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
    color: '#f8fafc',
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
    color: '#94a3b8',
    fontWeight: '500',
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
    borderColor: 'rgba(148, 163, 184, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
  },
  genderBtnActive: {
    borderColor: 'rgba(94, 92, 230, 0.9)',
    backgroundColor: 'rgba(94, 92, 230, 0.22)',
  },
  genderBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  genderBtnTextActive: {
    color: '#eef2ff',
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: '#5E5CE6',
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
    color: '#fff',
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
    color: '#94a3b8',
    fontWeight: '500',
  },
  secondaryBold: {
    color: '#5E5CE6',
    fontWeight: '800',
  },
});
