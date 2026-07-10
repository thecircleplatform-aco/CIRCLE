import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Cake } from 'lucide-react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  ageFromBirthday,
  birthdayToIso,
  formatBirthdayDisplay,
  isValidSignupBirthday,
  parseBirthdayIso,
  signupBirthdayBounds,
  signupBirthdayError,
} from '../../lib/registerBirthday';

type Props = {
  value?: string;
  onChange: (iso: string | undefined, age: number | undefined) => void;
  disabled?: boolean;
};

export function BirthdayPicker({ value, onChange, disabled }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const bounds = useMemo(() => signupBirthdayBounds(), []);
  const parsed = parseBirthdayIso(value);
  const lastSyncedValue = useRef<string | undefined>(value);

  const [day, setDay] = useState(parsed?.day ? String(parsed.day) : '');
  const [month, setMonth] = useState(parsed?.month ? String(parsed.month) : '');
  const [year, setYear] = useState(parsed?.year ? String(parsed.year) : '');

  useEffect(() => {
    if (value === lastSyncedValue.current) return;
    lastSyncedValue.current = value;
    const p = parseBirthdayIso(value);
    if (!p) return;
    setDay(String(p.day));
    setMonth(String(p.month));
    setYear(String(p.year));
  }, [value]);

  const emit = (d: string, m: string, y: string) => {
    if (!d || !m || y.length < 4) {
      onChange(undefined, undefined);
      return;
    }
    const di = parseInt(d, 10);
    const mi = parseInt(m, 10);
    const yi = parseInt(y, 10);
    const iso = birthdayToIso(mi, di, yi);
    if (!iso || !isValidSignupBirthday(iso)) {
      onChange(undefined, undefined);
      return;
    }
    onChange(iso, ageFromBirthday(iso));
  };

  const valid = isValidSignupBirthday(value);
  const age = value ? ageFromBirthday(value) : undefined;
  const draftComplete = Boolean(day && month && year.length === 4);
  const draftDay = parseInt(day, 10);
  const draftMonth = parseInt(month, 10);
  const draftYear = parseInt(year, 10);
  const draftIso = draftComplete ? birthdayToIso(draftMonth, draftDay, draftYear) ?? undefined : undefined;
  const draftError = (() => {
    if (!draftComplete) return null;
    if (draftYear < bounds.minYear || draftYear > bounds.maxYear) {
      return t('auth.register.birthdayError.yearRange')
        .replace('{min}', String(bounds.minYear))
        .replace('{max}', String(bounds.maxYear));
    }
    if (draftMonth < 1 || draftMonth > 12) return t('auth.register.birthdayError.month');
    if (draftDay < 1 || draftDay > 31) return t('auth.register.birthdayError.day');
    if (!draftIso) return t('auth.register.birthdayError.invalidDate');
    return translateSignupError(t, draftIso);
  })();
  const error = draftError ?? translateSignupError(t, draftIso ?? value);
  const touched = Boolean(day || month || year);
  const showError = touched && !valid && draftComplete;

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Cake size={18} color={theme.accent} />
        <Text style={styles.label}>{t('auth.register.birthday')}</Text>
      </View>

      <View style={styles.boxRow}>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>{t('auth.register.birthdayDay')}</Text>
          <TextInput
            style={[styles.input, showError && styles.inputError]}
            value={day}
            onChangeText={(t) => {
              const next = t.replace(/[^0-9]/g, '').slice(0, 2);
              setDay(next);
              emit(next, month, year);
            }}
            placeholder="DD"
            placeholderTextColor={theme.placeholder}
            keyboardType="number-pad"
            returnKeyType="next"
            maxLength={2}
            editable={!disabled}
            textAlign="center"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>{t('auth.register.birthdayMonth')}</Text>
          <TextInput
            style={[styles.input, showError && styles.inputError]}
            value={month}
            onChangeText={(t) => {
              const next = t.replace(/[^0-9]/g, '').slice(0, 2);
              setMonth(next);
              emit(day, next, year);
            }}
            placeholder="MM"
            placeholderTextColor={theme.placeholder}
            keyboardType="number-pad"
            returnKeyType="next"
            maxLength={2}
            editable={!disabled}
            textAlign="center"
          />
        </View>

        <View style={[styles.field, styles.fieldYear]}>
          <Text style={styles.fieldLabel}>{t('auth.register.birthdayYear')}</Text>
          <TextInput
            style={[styles.input, showError && styles.inputError]}
            value={year}
            onChangeText={(t) => {
              const next = t.replace(/[^0-9]/g, '').slice(0, 4);
              setYear(next);
              emit(day, month, next);
            }}
            placeholder="YYYY"
            placeholderTextColor={theme.placeholder}
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={4}
            editable={!disabled}
            textAlign="center"
          />
        </View>
      </View>

      {valid && value ? (
        <Text style={[styles.hint, styles.hintOk]}>
          {t('auth.register.birthdayHintOk')
            .replace('{date}', formatBirthdayDisplay(value))
            .replace('{age}', String(age ?? ''))}
        </Text>
      ) : showError ? (
        <Text style={styles.hintError}>{error ?? t('auth.register.birthdayError.ageRange')}</Text>
      ) : (
        <Text style={styles.hint}>
          {t('auth.register.birthdayHint')
            .replace('{min}', String(bounds.minYear))
            .replace('{max}', String(bounds.maxYear))}
        </Text>
      )}
    </View>
  );
}

function translateSignupError(t: (key: string) => string, iso?: string): string | null {
  const raw = signupBirthdayError(iso);
  if (!raw) return null;
  if (raw === 'Choose your full birthday') return t('auth.register.birthdayError.choose');
  if (raw === 'Enter a valid birthday') return t('auth.register.birthdayError.invalid');
  if (raw === 'You must be at least 13 years old') return t('auth.register.birthdayError.tooYoung');
  if (raw === 'Please enter a realistic birth year') return t('auth.register.birthdayError.tooOld');
  if (raw === 'Enter a real date — unrealistic years are not accepted') {
    return t('auth.register.birthdayError.unrealistic');
  }
  const range = raw.match(/^Birth year must be between (\d+) and (\d+)$/);
  if (range) {
    return t('auth.register.birthdayError.yearRange')
      .replace('{min}', range[1])
      .replace('{max}', range[2]);
  }
  return t('auth.register.birthdayError.ageRange');
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  const danger = theme.danger ?? '#dc2626';
  return StyleSheet.create({
    wrap: { width: '100%', gap: 10 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    boxRow: { flexDirection: 'row', gap: 10 },
    field: { flex: 1, gap: 7 },
    fieldYear: { flex: 1.35 },
    fieldLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      textAlign: 'center',
    },
    input: {
      minHeight: 56,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      fontSize: 19,
      fontWeight: '800',
      color: theme.text,
      paddingHorizontal: 8,
    },
    inputError: { borderColor: danger },
    hint: {
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
      textAlign: 'center',
    },
    hintOk: { color: theme.securityPositive ?? theme.accent },
    hintError: {
      fontSize: 12,
      color: danger,
      fontWeight: '600',
      textAlign: 'center',
    },
  });
}
