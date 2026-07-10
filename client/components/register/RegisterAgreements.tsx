import React from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  CIRCLE_PUBLIC_COMMUNITY_RULES_URL,
  CIRCLE_PUBLIC_GHOST_SECURITY_URL,
  CIRCLE_PUBLIC_PRIVACY_POLICY_URL,
  CIRCLE_PUBLIC_TERMS_URL,
} from '../../lib/circlePublicLinks';

export type RegisterAgreementsState = {
  agreedTerms: boolean;
  agreedPrivacy: boolean;
  agreedRules: boolean;
  agreedGhostSecurity: boolean;
};

type Props = {
  value: RegisterAgreementsState;
  onChange: (next: RegisterAgreementsState) => void;
  disabled?: boolean;
};

type RowProps = {
  checked: boolean;
  label: string;
  linkLabel: string;
  url: string;
  onToggle: () => void;
  disabled?: boolean;
};

function AgreementRow({ checked, label, linkLabel, url, onToggle, disabled }: RowProps) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  const openLink = () => {
    void Linking.openURL(url).catch(() => {});
  };

  return (
    <Pressable
      style={styles.row}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? <Check size={14} color={theme.accentFg} strokeWidth={3} /> : null}
      </View>
      <Text style={styles.rowText}>
        {label}{' '}
        <Text style={styles.link} onPress={openLink}>
          {linkLabel}
        </Text>
      </Text>
    </Pressable>
  );
}

export function RegisterAgreements({ value, onChange, disabled }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = makeStyles(theme);

  const set = (patch: Partial<RegisterAgreementsState>) => onChange({ ...value, ...patch });

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>{t('auth.register.agreements.heading')}</Text>
      <AgreementRow
        checked={value.agreedTerms}
        label={t('auth.register.agreements.termsLabel')}
        linkLabel={t('auth.register.agreements.termsLink')}
        url={CIRCLE_PUBLIC_TERMS_URL}
        onToggle={() => set({ agreedTerms: !value.agreedTerms })}
        disabled={disabled}
      />
      <AgreementRow
        checked={value.agreedPrivacy}
        label={t('auth.register.agreements.privacyLabel')}
        linkLabel={t('auth.register.agreements.privacyLink')}
        url={CIRCLE_PUBLIC_PRIVACY_POLICY_URL}
        onToggle={() => set({ agreedPrivacy: !value.agreedPrivacy })}
        disabled={disabled}
      />
      <AgreementRow
        checked={value.agreedRules}
        label={t('auth.register.agreements.rulesLabel')}
        linkLabel={t('auth.register.agreements.rulesLink')}
        url={CIRCLE_PUBLIC_COMMUNITY_RULES_URL}
        onToggle={() => set({ agreedRules: !value.agreedRules })}
        disabled={disabled}
      />
      <AgreementRow
        checked={value.agreedGhostSecurity}
        label={t('auth.register.agreements.ghostLabel')}
        linkLabel={t('auth.register.agreements.ghostLink')}
        url={CIRCLE_PUBLIC_GHOST_SECURITY_URL}
        onToggle={() => set({ agreedGhostSecurity: !value.agreedGhostSecurity })}
        disabled={disabled}
      />
      <Text style={styles.hint}>{t('auth.register.agreements.hint')}</Text>
    </View>
  );
}

export function allAgreementsAccepted(value: RegisterAgreementsState): boolean {
  return (
    value.agreedTerms &&
    value.agreedPrivacy &&
    value.agreedRules &&
    value.agreedGhostSecurity
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    wrap: {
      marginTop: 8,
      marginBottom: 8,
      gap: 10,
    },
    heading: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 4,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    box: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    boxOn: {
      backgroundColor: theme.accent,
      borderColor: theme.accent,
    },
    rowText: {
      flex: 1,
      fontSize: 13,
      color: theme.text,
      lineHeight: 20,
      fontWeight: '500',
    },
    link: {
      color: theme.accent,
      fontWeight: '700',
      textDecorationLine: Platform.OS === 'web' ? 'underline' : 'none',
    },
    hint: {
      fontSize: 11,
      color: theme.textMuted,
      lineHeight: 16,
      marginTop: 4,
    },
  });
}
