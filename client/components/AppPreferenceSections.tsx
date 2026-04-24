import {
  BatteryMedium,
  Bell,
  BookOpen,
  Briefcase,
  ChevronRight,
  Folder,
  Gift,
  HardDrive,
  Languages,
  MessageSquare,
  Shield,
  Smartphone,
  Sparkles,
  Star,
} from 'lucide-react-native';
import React from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../lib/circlePublicLinks';
import type { ShellTheme } from '../lib/shellTheme';

const SQUIRCLE = 40;
const S_RADIUS = 12;

function cardShadowStyle(t: ShellTheme) {
  if (t.mode === 'dark') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 2px 18px rgba(15, 23, 42, 0.07)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
      };
}

function Squircle({ backgroundColor, children }: { backgroundColor: string; children: React.ReactNode }) {
  return (
    <View style={[styles.squircle, { backgroundColor }]}>
      {children}
    </View>
  );
}

function PrefRow({
  theme,
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  right,
  isLast,
}: {
  theme: ShellTheme;
  icon: React.ReactNode;
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  disabled?: boolean;
  right?: React.ReactNode;
  isLast?: boolean;
}) {
  const body = (
    <>
      {icon}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: theme.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && !right ? <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} /> : null}
    </>
  );
  const rowStyle = [
    styles.settingRow,
    { borderBottomColor: theme.borderSubtle },
    isLast && styles.settingRowLast,
  ];
  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [rowStyle, pressed && { opacity: 0.92 }]}
        onPress={onPress}
        disabled={disabled}
      >
        {body}
      </Pressable>
    );
  }
  return <View style={rowStyle}>{body}</View>;
}

export type AppPreferenceSectionsProps = {
  theme: ShellTheme;
  variant: 'chat' | 'profile';
  translationLanguageLabel: string;
  powerSavingEnabled?: boolean;
  onTogglePowerSaving?: (enabled: boolean) => void;
  onOpenTranslationLanguagePicker?: () => void;
  /** You tab: open app UI language picker (device default + user override). */
  onOpenAppLanguage?: () => void;
  onPrivacyNavigate: () => void;
  onNotificationsNavigate: () => void;
  onDevicesNavigate: () => void;
  onAdminContactNavigate?: () => void;
  onDataStorageNavigate?: () => void;
  /** When set, opens in-app policy instead of the system browser. */
  onPrivacyPolicyPress?: () => void;
  /** Shown under “Privacy policy” (e.g. canonical URL). */
  privacyPolicySubtitleOverride?: string;
};

export function AppPreferenceSections({
  theme,
  variant,
  translationLanguageLabel,
  powerSavingEnabled = false,
  onTogglePowerSaving,
  onOpenTranslationLanguagePicker,
  onOpenAppLanguage,
  onPrivacyNavigate,
  onNotificationsNavigate,
  onDevicesNavigate,
  onAdminContactNavigate,
  onDataStorageNavigate,
  onPrivacyPolicyPress,
  privacyPolicySubtitleOverride,
}: AppPreferenceSectionsProps) {
  const { t, label: appLangLabel } = useAppUiLocale();

  const cardWrap = [
    styles.card,
    {
      backgroundColor: theme.surface,
      borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'transparent',
      borderWidth: theme.mode === 'dark' ? StyleSheet.hairlineWidth : 0,
    },
    cardShadowStyle(theme),
  ];

  const onLanguage =
    variant === 'profile' ? onOpenAppLanguage : onOpenTranslationLanguagePicker;

  const langSubtitle =
    variant === 'profile'
      ? `${appLangLabel} · ${t('pref.languageHint')}`
      : translationLanguageLabel;

  return (
    <>
      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('pref.general')}</Text>
      <View style={cardWrap}>
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#7c3aed">
              <Languages size={20} color="#f5f3ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.language')}
          subtitle={langSubtitle}
          onPress={onLanguage}
          disabled={
            (variant === 'chat' && !onOpenTranslationLanguagePicker) ||
            (variant === 'profile' && !onOpenAppLanguage)
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#ea580c">
              <BatteryMedium size={20} color="#fff7ed" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.powerSaving')}
          subtitle={
            onTogglePowerSaving
              ? powerSavingEnabled
                ? t('pref.powerOn')
                : t('pref.powerOff')
              : t('pref.powerUnavailable')
          }
          isLast
          right={
            <Switch
              value={powerSavingEnabled}
              onValueChange={onTogglePowerSaving}
              disabled={!onTogglePowerSaving}
              thumbColor={powerSavingEnabled ? '#fef3c7' : '#f8fafc'}
              trackColor={{ false: '#cbd5e1', true: '#ea580c' }}
            />
          }
        />
      </View>

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>Circle</Text>
      <View style={cardWrap}>
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor={theme.accent}>
              <Star size={20} color={theme.accentFg} strokeWidth={2.2} />
            </Squircle>
          }
          title="Circle Plus"
          subtitle="Premium badges and perks"
          onPress={() => Alert.alert('Circle Plus', 'Coming soon.')}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#f59e0b">
              <Sparkles size={20} color="#fffbeb" strokeWidth={2.2} />
            </Squircle>
          }
          title="Circle Stars"
          subtitle="Support creators in Circles"
          onPress={() => Alert.alert('Circle Stars', 'Coming soon.')}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#db2777">
              <Briefcase size={20} color="#fdf2f8" strokeWidth={2.2} />
            </Squircle>
          }
          title="Circle for teams"
          subtitle="Admin tools and shared spaces"
          onPress={() => Alert.alert('Circle for teams', 'Coming soon.')}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#ea580c">
              <Gift size={20} color="#fff7ed" strokeWidth={2.2} />
            </Squircle>
          }
          title="Send a gift"
          subtitle="Digital gifts for friends"
          isLast
          onPress={() => Alert.alert('Gifts', 'Coming soon.')}
        />
      </View>

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>Chats & data</Text>
      <View style={cardWrap}>
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#2563eb">
              <MessageSquare size={20} color="#eff6ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.chatSet')}
          subtitle={t('pref.chatSetSub')}
          onPress={() =>
            Alert.alert(
              'Chat settings',
              'Use Appearance → Theme for light or dark mode. Chat wallpapers may arrive in a later release.'
            )
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#059669">
              <Shield size={20} color="#ecfdf5" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.privacy')}
          subtitle={t('pref.privacySub')}
          onPress={onPrivacyNavigate}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#e11d48">
              <Bell size={20} color="#fff1f2" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.notify')}
          subtitle={t('pref.notifySub')}
          onPress={onNotificationsNavigate}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#0284c7">
              <HardDrive size={20} color="#f0f9ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.data')}
          subtitle={t('pref.dataSub')}
          onPress={
            onDataStorageNavigate
              ? onDataStorageNavigate
              : () =>
                  Alert.alert(
                    'Data and storage',
                    'Storage manager is available in Settings. Open this section to manage cache and sent media.'
                  )
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#0ea5e9">
              <Folder size={20} color="#f0f9ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.folders')}
          subtitle={t('pref.foldersSub')}
          onPress={() =>
            Alert.alert('Chat folders', 'Circle opens one chat at a time. Custom folders are on the roadmap.')
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#16a34a">
              <Smartphone size={20} color="#f0fdf4" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.devices')}
          subtitle={variant === 'profile' ? t('pref.devicesP') : t('pref.devicesC')}
          isLast
          onPress={onDevicesNavigate}
        />
      </View>

      <View style={cardWrap}>
        <Text style={[styles.helpInCardTitle, { color: theme.accent }]}>{t('pref.help')}</Text>
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#0ea5e9">
              <MessageSquare size={20} color="#f0f9ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.admin')}
          subtitle={t('pref.adminSub')}
          onPress={() => {
            if (onAdminContactNavigate) {
              onAdminContactNavigate();
              return;
            }
            Alert.alert('Admin contact', 'Open the You tab to start a live chat with Circle support.');
          }}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#ea580c">
              <MessageSquare size={20} color="#fff7ed" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.ask')}
          subtitle={t('pref.askSub')}
          onPress={() => {
            if (onAdminContactNavigate) {
              onAdminContactNavigate();
              return;
            }
            Alert.alert(t('pref.ask'), t('pref.askNoEmailBody'));
          }}
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#2563eb">
              <BookOpen size={20} color="#eff6ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.faq')}
          subtitle={t('pref.faqSub')}
          onPress={() =>
            void Linking.openURL('https://circle.app').catch(() =>
              Alert.alert('FAQ', 'Could not open the browser. Try again on a network connection.')
            )
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#7c3aed">
              <Sparkles size={20} color="#f5f3ff" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.whats')}
          subtitle={t('pref.whatsSub')}
          onPress={() =>
            Alert.alert(
              'What’s new',
              'Voice rooms, saved drops, translation, and Circle ID profiles. More is shipping regularly.'
            )
          }
        />
        <PrefRow
          theme={theme}
          icon={
            <Squircle backgroundColor="#059669">
              <Shield size={20} color="#ecfdf5" strokeWidth={2.2} />
            </Squircle>
          }
          title={t('pref.policy')}
          subtitle={privacyPolicySubtitleOverride ?? t('pref.policySub')}
          isLast
          onPress={() => {
            if (onPrivacyPolicyPress) {
              onPrivacyPolicyPress();
              return;
            }
            void Linking.openURL(CIRCLE_PUBLIC_PRIVACY_POLICY_URL).catch(() =>
              Alert.alert('Privacy', 'Could not open the link. Try again when online.')
            );
          }}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  card: {
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 18,
  },
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingRowLast: { borderBottomWidth: 0 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  rowSub: { marginTop: 3, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  helpInCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    letterSpacing: -0.2,
  },
});
