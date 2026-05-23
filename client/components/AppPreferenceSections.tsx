import {
  BatteryMedium,
  Bell,
  BookOpen,
  ChevronRight,
  Compass,
  Folder,
  HardDrive,
  Languages,
  MessageSquare,
  Shield,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react-native';
import React from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../lib/circlePublicLinks';
import type { ShellTheme } from '../lib/shellTheme';
import { CircleAccountStatusSection } from './CircleAccountStatusSection';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { SettingsToggleRow } from './ui/SettingsToggleRow';

const SQUIRCLE = 34;
const S_RADIUS = 8;

function cardShadowStyle(t: ShellTheme) {
  if (t.mode === 'dark') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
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
      {onPress && !right ? <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} /> : null}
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
  onSecureChatNavigate?: () => void;
  onChatAppearanceNavigate?: () => void;
  onNotificationsNavigate: () => void;
  onDevicesNavigate: () => void;
  onAdminContactNavigate?: () => void;
  /** In-app FAQ; when omitted, opens the public marketing site. */
  onFaqNavigate?: () => void;
  /** Premium Circle Guide (tutorials, gestures, what's new) — separate from FAQ. */
  onCircleGuideNavigate?: () => void;
  onDataStorageNavigate?: () => void;
  /** When set, opens in-app policy instead of the system browser. */
  onPrivacyPolicyPress?: () => void;
  /** Shown under “Privacy policy” (e.g. canonical URL). */
  privacyPolicySubtitleOverride?: string;
  /** Stable seed for illustrative Circle status metrics (e.g. Circle ID). */
  circleAccountStatusSeed?: string | null;
  /** When set with a valid session, loads `/api/me/account-trust` for live Circle status. */
  circleTrustSessionUserId?: string | null;
  /** You tab: open in-app What’s new (admin blog + release notes). Chat settings: omit to keep legacy alert. */
  onWhatsNewPress?: () => void;
  /** You tab / settings: open in-app Crew (team members). */
  onCrewNavigate?: () => void;
  /** You tab footer: scroll target Y for Circle status block (layout.y in profile scroll). */
  onStatusSectionLayout?: (y: number) => void;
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
  onSecureChatNavigate,
  onChatAppearanceNavigate,
  onNotificationsNavigate,
  onDevicesNavigate,
  onAdminContactNavigate,
  onFaqNavigate,
  onCircleGuideNavigate,
  onDataStorageNavigate,
  onPrivacyPolicyPress,
  privacyPolicySubtitleOverride,
  circleAccountStatusSeed,
  circleTrustSessionUserId,
  onWhatsNewPress,
  onCrewNavigate,
  onStatusSectionLayout,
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

  if (variant === 'profile') {
    return (
      <>
        <View
          collapsable={false}
          onLayout={(e) => onStatusSectionLayout?.(e.nativeEvent.layout.y)}
        />
        <SettingsSection title="Account">
          <CircleAccountStatusSection
            theme={theme}
            accountSeed={circleAccountStatusSeed}
            trustSessionUserId={circleTrustSessionUserId}
          />
          <SettingsRow
            icon={<Smartphone size={18} color="#f0fdf4" strokeWidth={2} />}
            iconBg="#16a34a"
            title={t('pref.devices')}
            subtitle={t('pref.devicesP')}
            isLast
            onPress={onDevicesNavigate}
          />
        </SettingsSection>

        <SettingsSection title="Preferences">
          <SettingsRow
            icon={<Languages size={18} color="#f5f3ff" strokeWidth={2} />}
            iconBg="#7c3aed"
            title={t('pref.language')}
            subtitle={langSubtitle}
            onPress={onLanguage}
            disabled={!onOpenAppLanguage}
          />
          <SettingsToggleRow
            icon={<BatteryMedium size={18} color="#fff7ed" strokeWidth={2} />}
            iconBg="#ea580c"
            title={t('pref.powerSaving')}
            subtitle={
              onTogglePowerSaving
                ? powerSavingEnabled
                  ? t('pref.powerOn')
                  : t('pref.powerOff')
                : t('pref.powerUnavailable')
            }
            value={powerSavingEnabled}
            onValueChange={onTogglePowerSaving ?? (() => {})}
            disabled={!onTogglePowerSaving}
          />
          <SettingsRow
            icon={<MessageSquare size={18} color="#eff6ff" strokeWidth={2} />}
            iconBg="#2563eb"
            title={t('pref.chatSet')}
            subtitle={t('pref.chatSetSub')}
            onPress={onChatAppearanceNavigate ?? (() => Alert.alert('Chat settings', 'Open from Settings on web.'))}
          />
          <SettingsRow
            icon={<Shield size={18} color="#ecfdf5" strokeWidth={2} />}
            iconBg="#059669"
            title={t('pref.privacy')}
            subtitle={t('pref.privacySub')}
            onPress={onPrivacyNavigate}
          />
          {onSecureChatNavigate ? (
            <SettingsRow
              icon={<Shield size={18} color="#7dd3fc" strokeWidth={2} />}
              iconBg="#0f172a"
              title="Secure Chat"
              subtitle="Lock chats, biometrics, hidden vault, and notification privacy"
              onPress={onSecureChatNavigate}
            />
          ) : null}
          <SettingsRow
            icon={<Bell size={18} color="#fff1f2" strokeWidth={2} />}
            iconBg="#e11d48"
            title={t('pref.notify')}
            subtitle={t('pref.notifySub')}
            onPress={onNotificationsNavigate}
            isLast
          />
        </SettingsSection>

        <SettingsSection title="Data & Storage">
          <SettingsRow
            icon={<HardDrive size={18} color="#f0f9ff" strokeWidth={2} />}
            iconBg="#0284c7"
            title={t('pref.data')}
            subtitle={t('pref.dataSub')}
            onPress={onDataStorageNavigate ?? (() => Alert.alert('Data and storage', 'Open Storage from Settings.'))}
          />
          <SettingsRow
            icon={<Folder size={18} color="#f0f9ff" strokeWidth={2} />}
            iconBg="#0ea5e9"
            title={t('pref.folders')}
            subtitle={t('pref.foldersSub')}
            isLast
            onPress={() => Alert.alert('Chat folders', 'Custom folders are on the roadmap.')}
          />
        </SettingsSection>

        <SettingsSection title={t('pref.help')}>
          {onCircleGuideNavigate ? (
            <SettingsRow
              icon={<Compass size={18} color="#f0f9ff" strokeWidth={2} />}
              iconBg="#229ED9"
              title={t('pref.circleGuide')}
              subtitle={t('pref.circleGuideSub')}
              onPress={onCircleGuideNavigate}
            />
          ) : null}
          <SettingsRow
            icon={<MessageSquare size={18} color="#f0f9ff" strokeWidth={2} />}
            iconBg="#0ea5e9"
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
          <SettingsRow
            icon={<BookOpen size={18} color="#eff6ff" strokeWidth={2} />}
            iconBg="#2563eb"
            title={t('pref.faq')}
            subtitle={t('pref.faqSub')}
            onPress={() => {
              if (onFaqNavigate) {
                onFaqNavigate();
                return;
              }
              void Linking.openURL('https://circle.app').catch(() =>
                Alert.alert('FAQ', 'Could not open the browser. Try again on a network connection.')
              );
            }}
          />
          <SettingsRow
            icon={<Sparkles size={18} color="#f5f3ff" strokeWidth={2} />}
            iconBg="#7c3aed"
            title={t('pref.whats')}
            subtitle={t('pref.whatsSub')}
            onPress={
              onWhatsNewPress
                ? onWhatsNewPress
                : () => Alert.alert('What’s new', 'Voice rooms, saved drops, translation, and Circle ID profiles.')
            }
          />
          <SettingsRow
            icon={<Users size={18} color="#fffbeb" strokeWidth={2} />}
            iconBg="#d97706"
            title={t('pref.crew')}
            subtitle={t('pref.crewSub')}
            onPress={() => {
              if (onCrewNavigate) {
                onCrewNavigate();
                return;
              }
              Alert.alert('Crew', 'Open the You tab to meet the Circle team.');
            }}
          />
          <SettingsRow
            icon={<Shield size={18} color="#ecfdf5" strokeWidth={2} />}
            iconBg="#059669"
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
        </SettingsSection>
      </>
    );
  }

  return (
    <>
      <SettingsSection title={t('pref.general')}>
        <SettingsRow
          icon={<Languages size={18} color="#f5f3ff" strokeWidth={2} />}
          iconBg="#7c3aed"
          title={t('pref.language')}
          subtitle={langSubtitle}
          onPress={onLanguage}
          disabled={!onOpenTranslationLanguagePicker}
        />
        <SettingsToggleRow
          icon={<BatteryMedium size={18} color="#fff7ed" strokeWidth={2} />}
          iconBg="#ea580c"
          title={t('pref.powerSaving')}
          subtitle={
            onTogglePowerSaving
              ? powerSavingEnabled
                ? t('pref.powerOn')
                : t('pref.powerOff')
              : t('pref.powerUnavailable')
          }
          value={powerSavingEnabled}
          onValueChange={onTogglePowerSaving ?? (() => {})}
          disabled={!onTogglePowerSaving}
          isLast
        />
      </SettingsSection>

      <View
        collapsable={false}
        onLayout={(e) => onStatusSectionLayout?.(e.nativeEvent.layout.y)}
      />
      <CircleAccountStatusSection
        theme={theme}
        accountSeed={circleAccountStatusSeed}
        trustSessionUserId={circleTrustSessionUserId}
      />

      <SettingsSection title={t('pref.chatData')}>
        <SettingsRow
          icon={<MessageSquare size={18} color="#eff6ff" strokeWidth={2} />}
          iconBg="#2563eb"
          title={t('pref.chatSet')}
          subtitle={t('pref.chatSetSub')}
          onPress={
            onChatAppearanceNavigate ??
            (() =>
              Alert.alert(
                t('pref.chatSet'),
                t('settings.appearanceThemeHint')
              ))
          }
        />
        <SettingsRow
          icon={<Shield size={18} color="#ecfdf5" strokeWidth={2} />}
          iconBg="#059669"
          title={t('pref.privacy')}
          subtitle={t('pref.privacySub')}
          onPress={onPrivacyNavigate}
        />
        {onSecureChatNavigate ? (
          <SettingsRow
            icon={<Shield size={18} color="#7dd3fc" strokeWidth={2} />}
            iconBg="#0f172a"
            title="Secure Chat"
            subtitle="Lock chats, biometrics, hidden vault, and notification privacy"
            onPress={onSecureChatNavigate}
          />
        ) : null}
        <SettingsRow
          icon={<Bell size={18} color="#fff1f2" strokeWidth={2} />}
          iconBg="#e11d48"
          title={t('pref.notify')}
          subtitle={t('pref.notifySub')}
          onPress={onNotificationsNavigate}
        />
        <SettingsRow
          icon={<HardDrive size={18} color="#f0f9ff" strokeWidth={2} />}
          iconBg="#0284c7"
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
        <SettingsRow
          icon={<Folder size={18} color="#f0f9ff" strokeWidth={2} />}
          iconBg="#0ea5e9"
          title={t('pref.folders')}
          subtitle={t('pref.foldersSub')}
          onPress={() =>
            Alert.alert('Chat folders', 'Circle opens one chat at a time. Custom folders are on the roadmap.')
          }
        />
        <SettingsRow
          icon={<Smartphone size={18} color="#f0fdf4" strokeWidth={2} />}
          iconBg="#16a34a"
          title={t('pref.devices')}
          subtitle={t('pref.devicesC')}
          isLast
          onPress={onDevicesNavigate}
        />
      </SettingsSection>

      <SettingsSection title={t('pref.help')}>
        {onCircleGuideNavigate ? (
          <SettingsRow
            icon={<Compass size={18} color="#f0f9ff" strokeWidth={2} />}
            iconBg="#229ED9"
            title={t('pref.circleGuide')}
            subtitle={t('pref.circleGuideSub')}
            onPress={onCircleGuideNavigate}
          />
        ) : null}
        <SettingsRow
          icon={<MessageSquare size={18} color="#f0f9ff" strokeWidth={2} />}
          iconBg="#0ea5e9"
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
        <SettingsRow
          icon={<BookOpen size={18} color="#eff6ff" strokeWidth={2} />}
          iconBg="#2563eb"
          title={t('pref.faq')}
          subtitle={t('pref.faqSub')}
          onPress={() => {
            if (onFaqNavigate) {
              onFaqNavigate();
              return;
            }
            void Linking.openURL('https://circle.app').catch(() =>
              Alert.alert('FAQ', 'Could not open the browser. Try again on a network connection.')
            );
          }}
        />
        <SettingsRow
          icon={<Sparkles size={18} color="#f5f3ff" strokeWidth={2} />}
          iconBg="#7c3aed"
          title={t('pref.whats')}
          subtitle={t('pref.whatsSub')}
          onPress={
            onWhatsNewPress
              ? onWhatsNewPress
              : () =>
                  Alert.alert(
                    'What’s new',
                    'Voice rooms, saved drops, translation, and Circle ID profiles. More is shipping regularly.'
                  )
          }
        />
        <SettingsRow
          icon={<Users size={18} color="#fffbeb" strokeWidth={2} />}
          iconBg="#d97706"
          title={t('pref.crew')}
          subtitle={t('pref.crewSub')}
          onPress={() => {
            if (onCrewNavigate) {
              onCrewNavigate();
              return;
            }
            Alert.alert('Crew', 'Open the You tab to meet the Circle team.');
          }}
        />
        <SettingsRow
          icon={<Shield size={18} color="#ecfdf5" strokeWidth={2} />}
          iconBg="#059669"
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
      </SettingsSection>
    </>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginLeft: 2,
  },
  card: {
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 14,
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
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingRowLast: { borderBottomWidth: 0 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
  rowSub: { marginTop: 2, fontSize: 12, fontWeight: '500', lineHeight: 17 },
  helpInCardTitle: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
    letterSpacing: -0.15,
  },
});
