import { LogOut, Smartphone, UserPlus } from 'lucide-react-native';
import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H } from '../../lib/shellLayout';

const RED = '#dc2626';
const RED_PRESSED = '#b91c1c';
const RED_BORDER = '#991b1b';

type Props = {
  appVersion: string;
  signedIn: boolean;
  logoutBusy?: boolean;
  onSignOutThisDevice?: () => void;
  onLogoutAllDevices?: () => void | Promise<void>;
  onAddAccount?: () => void | Promise<void>;
};

type RedLogoutBtnProps = {
  label: string;
  Icon: typeof Smartphone;
  onPress: () => void;
  disabled?: boolean;
};

function RedLogoutBtn({ label, Icon, onPress, disabled }: RedLogoutBtnProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.redBtn,
        {
          backgroundColor: pressed && !disabled ? RED_PRESSED : RED,
          borderColor: RED_BORDER,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Icon size={18} color="#ffffff" strokeWidth={2.4} />
      <Text style={styles.redBtnLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SettingsHubFooter({
  appVersion,
  signedIn,
  logoutBusy,
  onSignOutThisDevice,
  onLogoutAllDevices,
  onAddAccount,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme, mode } = useShellTheme();
  const platformLabel = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;
  const versionLine = t('settings.appVersion')
    .replace('{version}', appVersion)
    .replace('{platform}', platformLabel);

  const confirmLogoutAll = () => {
    if (!onLogoutAllDevices || logoutBusy) return;
    Alert.alert(t('settings.signOutAllConfirmTitle'), t('settings.signOutAllConfirmBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.signOutAllDevicesShort'),
        style: 'destructive',
        onPress: () =>
          void Promise.resolve(onLogoutAllDevices()).catch((e) => {
            Alert.alert(
              t('settings.signOutAllDevicesShort'),
              e instanceof Error ? e.message : String(e),
            );
          }),
      },
    ]);
  };

  const showLogout = signedIn && (onSignOutThisDevice || onLogoutAllDevices);

  return (
    <View style={styles.wrap}>
      {showLogout ? (
        <View style={styles.logoutBlock}>
          <Text style={[styles.logoutHeading, { color: theme.text }]}>{t('settings.logoutHeading')}</Text>
          <View style={styles.logoutRow}>
            {onSignOutThisDevice ? (
              <RedLogoutBtn
                label={t('settings.signOutThisDeviceShort')}
                Icon={Smartphone}
                onPress={onSignOutThisDevice}
                disabled={logoutBusy}
              />
            ) : (
              <View style={styles.redBtnPlaceholder} />
            )}
            {onLogoutAllDevices ? (
              <RedLogoutBtn
                label={t('settings.signOutAllDevicesShort')}
                Icon={LogOut}
                onPress={confirmLogoutAll}
                disabled={logoutBusy}
              />
            ) : (
              <View style={styles.redBtnPlaceholder} />
            )}
          </View>
        </View>
      ) : null}

      {signedIn && onAddAccount ? (
        <Pressable
          onPress={() => void Promise.resolve(onAddAccount()).catch((e) => {
            Alert.alert(t('settings.addAccount'), e instanceof Error ? e.message : String(e));
          })}
          disabled={logoutBusy}
          accessibilityRole="button"
          accessibilityLabel={t('settings.addAccount')}
          style={({ pressed }) => [
            styles.addAccountBtn,
            {
              backgroundColor: mode === 'light' ? '#f0f9ff' : 'rgba(34, 158, 217, 0.12)',
              borderColor: mode === 'light' ? 'rgba(34, 158, 217, 0.35)' : 'rgba(34, 158, 217, 0.45)',
              opacity: logoutBusy ? 0.5 : pressed ? 0.9 : 1,
            },
          ]}
        >
          <UserPlus size={20} color={theme.accent} strokeWidth={2.2} />
          <View style={styles.addAccountText}>
            <Text style={[styles.addAccountTitle, { color: theme.text }]}>{t('settings.addAccount')}</Text>
            <Text style={[styles.addAccountSub, { color: theme.textMuted }]}>{t('settings.addAccountSub')}</Text>
          </View>
        </Pressable>
      ) : null}

      <View style={[styles.versionPill, mode === 'light' ? styles.versionPillLight : styles.versionPillDark]}>
        <Text style={[styles.versionText, { color: mode === 'light' ? '#0f172a' : '#f8fafc' }]}>
          {versionLine}
        </Text>
      </View>

      <View style={styles.brandRow}>
        <Text style={[styles.brandChip, { color: theme.text, borderColor: theme.borderSubtle }]}>
          {t('settings.securedByGhosts')}
        </Text>
        <Text style={[styles.brandChip, { color: theme.text, borderColor: theme.borderSubtle }]}>
          {t('settings.ownedByAco')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 20,
    paddingBottom: 16,
    paddingHorizontal: SCREEN_PAD_H,
  },
  logoutBlock: {
    marginBottom: 12,
  },
  logoutHeading: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.25,
    marginBottom: 10,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  redBtn: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  redBtnPlaceholder: {
    flex: 1,
  },
  redBtnLabel: {
    flexShrink: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.15,
    textAlign: 'center',
  },
  addAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 20,
  },
  addAccountText: { flex: 1, minWidth: 0, gap: 2 },
  addAccountTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  addAccountSub: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  versionPill: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 18,
  },
  versionPillLight: {
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.35)',
  },
  versionPillDark: {
    backgroundColor: 'rgba(34, 158, 217, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.45)',
  },
  versionText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  brandChip: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
