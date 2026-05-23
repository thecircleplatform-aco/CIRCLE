import {
  Activity,
  BatteryMedium,
  Bell,
  BookOpen,
  Compass,
  Folder,
  Languages,
  MessageSquare,
  Palette,
  Phone,
  ScanFace,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  UserRound,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H } from '../../lib/shellLayout';
import { matchesDeleteAccountSearch } from '../../lib/settingsDeleteAccountSearch';
import { settingsPageBackground } from '../profile/youPageColors';
import { SettingsHubFooter } from './SettingsHubFooter';
import { SettingsHubIconBadge } from './SettingsHubIconBadge';
import { SettingsHubRow } from './SettingsHubRow';
import { SettingsHubToggleRow } from './SettingsHubToggleRow';

const SEARCH_BG = '#efefef';

export type SettingsHubSectionsProps = {
  translationLanguageLabel?: string;
  powerSavingEnabled?: boolean;
  onTogglePowerSaving?: (enabled: boolean) => void;
  onOpenAppLanguage?: () => void;
  onAccountCenterNavigate: () => void;
  onPrivacyNavigate: () => void;
  onSecureChatNavigate?: () => void;
  onNotificationsNavigate: () => void;
  onAppearanceNavigate?: () => void;
  onChatAppearanceNavigate?: () => void;
  onCallSettingsNavigate?: () => void;
  onDataStorageNavigate?: () => void;
  onDevicesNavigate?: () => void;
  onCircleGuideNavigate?: () => void;
  onAdminContactNavigate?: () => void;
  onFaqNavigate?: () => void;
  onWhatsNewNavigate?: () => void;
  onCrewNavigate?: () => void;
  onPrivacyPolicyNavigate?: () => void;
  onCircleStatusNavigate?: () => void;
  onChatFoldersPress?: () => void;
  signedIn?: boolean;
  appVersion?: string;
  logoutBusy?: boolean;
  onSignOutThisDevice?: () => void;
  onLogoutAllDevices?: () => void | Promise<void>;
  onAddAccount?: () => void | Promise<void>;
  onDeleteAccount?: () => void;
};

type HubItem =
  | {
      kind: 'nav';
      id: string;
      section: string;
      title: string;
      subtitle?: string;
      featured?: boolean;
      icon: React.ReactNode;
      onPress?: () => void;
      disabled?: boolean;
      /** Hidden from the list until the user searches (e.g. delete account). */
      searchOnly?: boolean;
    }
  | {
      kind: 'toggle';
      id: string;
      section: string;
      title: string;
      subtitle?: string;
      icon: React.ReactNode;
      value: boolean;
      onValueChange: (next: boolean) => void;
      disabled?: boolean;
    };

function hubBadge(Icon: LucideIcon, iconColor: string, iconBg: string) {
  return (
    <SettingsHubIconBadge backgroundColor={iconBg}>
      <Icon size={20} color={iconColor} strokeWidth={2.2} />
    </SettingsHubIconBadge>
  );
}

export default function SettingsHubSections({
  powerSavingEnabled = false,
  onTogglePowerSaving,
  onOpenAppLanguage,
  onAccountCenterNavigate,
  onPrivacyNavigate,
  onSecureChatNavigate,
  onNotificationsNavigate,
  onAppearanceNavigate,
  onChatAppearanceNavigate,
  onCallSettingsNavigate,
  onDataStorageNavigate,
  onDevicesNavigate,
  onCircleGuideNavigate,
  onAdminContactNavigate,
  onFaqNavigate,
  onWhatsNewNavigate,
  onCrewNavigate,
  onPrivacyPolicyNavigate,
  onCircleStatusNavigate,
  onChatFoldersPress,
  signedIn = false,
  appVersion = '1.0.0',
  logoutBusy,
  onSignOutThisDevice,
  onLogoutAllDevices,
  onAddAccount,
  onDeleteAccount,
}: SettingsHubSectionsProps) {
  const { t, label: appLangLabel } = useAppUiLocale();
  const { theme, mode } = useShellTheme();
  const hubBg = settingsPageBackground(mode);
  const searchBg = mode === 'light' ? SEARCH_BG : theme.inputBg;
  const [query, setQuery] = useState('');

  const items = useMemo((): HubItem[] => {
    const nav = (
      id: string,
      section: string,
      title: string,
      subtitle: string | undefined,
      icon: React.ReactNode,
      onPress?: () => void,
      opts?: { featured?: boolean; disabled?: boolean },
    ): HubItem => ({
      kind: 'nav',
      id,
      section,
      title,
      subtitle,
      icon,
      onPress,
      featured: opts?.featured,
      disabled: opts?.disabled,
    });

    const list: HubItem[] = [
      nav(
        'account',
        t('settings.section.account'),
        t('menu.account.label'),
        t('menu.account.desc'),
        hubBadge(UserRound, '#f0f9ff', '#3b82f6'),
        onAccountCenterNavigate,
        { featured: true },
      ),
      nav(
        'privacy',
        t('settings.section.account'),
        t('pref.privacy'),
        t('pref.privacySub'),
        hubBadge(Shield, '#ecfdf5', '#22c55e'),
        onPrivacyNavigate,
      ),
    ];

    if (onSecureChatNavigate) {
      list.push(
        nav(
          'secureChat',
          t('settings.section.account'),
          t('settings.secureChat'),
          t('settings.secureChatSub'),
          hubBadge(ScanFace, '#f5f3ff', '#a855f7'),
          onSecureChatNavigate,
        ),
      );
    }

    if (onDevicesNavigate) {
      list.push(
        nav(
          'devices',
          t('settings.section.account'),
          t('pref.devices'),
          t('pref.devicesP'),
          hubBadge(Smartphone, '#f0fdf4', '#16a34a'),
          onDevicesNavigate,
        ),
      );
    }

    list.push(
      nav(
        'notifications',
        t('settings.section.preferences'),
        t('pref.notify'),
        t('settings.notifySub'),
        hubBadge(Bell, '#fff7ed', '#f97316'),
        onNotificationsNavigate,
      ),
      nav(
        'appearance',
        t('settings.section.preferences'),
        t('settings.appearance'),
        t('settings.appearanceSub'),
        hubBadge(Palette, '#fefce8', '#eab308'),
        onAppearanceNavigate,
      ),
    );

    if (onChatAppearanceNavigate) {
      list.push(
        nav(
          'chatAppearance',
          t('settings.section.preferences'),
          t('pref.chatSet'),
          t('pref.chatSetSub'),
          hubBadge(MessageSquare, '#eff6ff', '#2563eb'),
          onChatAppearanceNavigate,
        ),
      );
    }

    list.push(
      nav(
        'language',
        t('settings.section.preferences'),
        t('pref.language'),
        appLangLabel,
        hubBadge(Languages, '#eff6ff', '#3b82f6'),
        onOpenAppLanguage,
        { disabled: !onOpenAppLanguage },
      ),
    );

    if (onCallSettingsNavigate) {
      list.push(
        nav(
          'calls',
          t('settings.section.preferences'),
          t('profile.section.calls'),
          t('settings.callsSub'),
          hubBadge(Phone, '#ecfdf5', '#22c55e'),
          onCallSettingsNavigate,
        ),
      );
    }

    list.push(
      nav(
        'storage',
        t('settings.section.data'),
        t('settings.storageManager'),
        t('settings.storageManagerSub'),
        hubBadge(Folder, '#ecfdf5', '#10b981'),
        onDataStorageNavigate,
        { disabled: !onDataStorageNavigate },
      ),
      {
        kind: 'toggle',
        id: 'dataSaver',
        section: t('settings.section.data'),
        title: t('settings.dataSaver'),
        subtitle: t('settings.dataSaverSub'),
        icon: hubBadge(BatteryMedium, '#fff7ed', '#f97316'),
        value: powerSavingEnabled,
        onValueChange: onTogglePowerSaving ?? (() => {}),
        disabled: !onTogglePowerSaving,
      },
    );

    const foldersPress =
      onChatFoldersPress ??
      (() => Alert.alert(t('pref.folders'), t('pref.foldersSub')));
    list.push(
      nav(
        'folders',
        t('settings.section.data'),
        t('pref.folders'),
        t('pref.foldersSub'),
        hubBadge(Folder, '#f0f9ff', '#0ea5e9'),
        foldersPress,
      ),
    );

    const helpSection = t('pref.help');

    if (onCircleGuideNavigate) {
      list.push(
        nav(
          'circleGuide',
          helpSection,
          t('pref.circleGuide'),
          t('pref.circleGuideSub'),
          hubBadge(Compass, '#f0f9ff', '#229ED9'),
          onCircleGuideNavigate,
        ),
      );
    }

    if (onAdminContactNavigate) {
      list.push(
        nav(
          'admin',
          helpSection,
          t('pref.admin'),
          t('pref.adminSub'),
          hubBadge(MessageSquare, '#f0f9ff', '#0ea5e9'),
          onAdminContactNavigate,
        ),
      );
    }

    if (onFaqNavigate) {
      list.push(
        nav(
          'faq',
          helpSection,
          t('pref.faq'),
          t('pref.faqSub'),
          hubBadge(BookOpen, '#eff6ff', '#2563eb'),
          onFaqNavigate,
        ),
      );
    }

    if (onWhatsNewNavigate) {
      list.push(
        nav(
          'whatsNew',
          helpSection,
          t('pref.whats'),
          t('pref.whatsSub'),
          hubBadge(Sparkles, '#f5f3ff', '#7c3aed'),
          onWhatsNewNavigate,
        ),
      );
    }

    if (onCrewNavigate) {
      list.push(
        nav(
          'crew',
          helpSection,
          t('pref.crew'),
          t('pref.crewSub'),
          hubBadge(Users, '#fffbeb', '#d97706'),
          onCrewNavigate,
        ),
      );
    }

    if (onCircleStatusNavigate) {
      list.push(
        nav(
          'circleStatus',
          helpSection,
          t('pref.circleStatus.section'),
          t('pref.circleStatus.heroTitle'),
          hubBadge(Activity, '#f0f9ff', '#6366f1'),
          onCircleStatusNavigate,
        ),
      );
    }

    if (onPrivacyPolicyNavigate) {
      list.push(
        nav(
          'policy',
          helpSection,
          t('pref.policy'),
          t('pref.policySub'),
          hubBadge(Shield, '#ecfdf5', '#059669'),
          onPrivacyPolicyNavigate,
        ),
      );
    }

    if (onDeleteAccount) {
      list.push({
        kind: 'nav',
        id: 'deleteAccount',
        section: t('settings.section.account'),
        title: t('settings.deleteAccount'),
        subtitle: t('settings.deleteAccountSub'),
        icon: hubBadge(Trash2, '#fef2f2', '#dc2626'),
        onPress: onDeleteAccount,
        searchOnly: true,
      });
    }

    return list;
  }, [
    appLangLabel,
    onAccountCenterNavigate,
    onAdminContactNavigate,
    onAppearanceNavigate,
    onChatAppearanceNavigate,
    onCallSettingsNavigate,
    onChatFoldersPress,
    onCircleGuideNavigate,
    onCircleStatusNavigate,
    onCrewNavigate,
    onDeleteAccount,
    onDataStorageNavigate,
    onDevicesNavigate,
    onFaqNavigate,
    onNotificationsNavigate,
    onOpenAppLanguage,
    onPrivacyNavigate,
    onPrivacyPolicyNavigate,
    onSecureChatNavigate,
    onTogglePowerSaving,
    onWhatsNewNavigate,
    powerSavingEnabled,
    t,
  ]);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) {
      return items.filter((item) => item.kind !== 'nav' || !item.searchOnly);
    }
    return items.filter((item) => {
      if (item.kind === 'nav' && item.searchOnly && item.id === 'deleteAccount') {
        return matchesDeleteAccountSearch(q);
      }
      const hay = `${item.title} ${item.subtitle ?? ''} ${item.section}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, q]);

  const sections = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, HubItem[]>();
    for (const item of filtered) {
      if (!map.has(item.section)) {
        order.push(item.section);
        map.set(item.section, []);
      }
      map.get(item.section)!.push(item);
    }
    return order.map((title) => ({ title, rows: map.get(title)! }));
  }, [filtered]);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: hubBg }]}
      contentContainerStyle={[styles.scrollContent, { backgroundColor: hubBg }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.searchWrap, { backgroundColor: searchBg }]}>
        <Search size={18} color={theme.placeholder} strokeWidth={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('settings.searchPlaceholder')}
          placeholderTextColor={theme.placeholder}
          style={[styles.searchInput, { color: theme.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel={t('settings.searchPlaceholder')}
        />
      </View>

      {sections.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>{t('settings.searchEmpty')}</Text>
      ) : (
        sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.settingsSectionKicker }]}>
              {section.title}
            </Text>
            <View style={styles.sectionRows}>
              {section.rows.map((row, index) => {
                const isLast = index === section.rows.length - 1;
                if (row.kind === 'toggle') {
                  return (
                    <SettingsHubToggleRow
                      key={row.id}
                      icon={row.icon}
                      title={row.title}
                      subtitle={row.subtitle}
                      value={row.value}
                      onValueChange={row.onValueChange}
                      disabled={row.disabled}
                      isLast={isLast}
                    />
                  );
                }
                return (
                  <SettingsHubRow
                    key={row.id}
                    icon={row.icon}
                    title={row.title}
                    subtitle={row.subtitle}
                    onPress={row.onPress}
                    disabled={row.disabled}
                    featured={row.featured}
                    destructive={row.kind === 'nav' && row.id === 'deleteAccount'}
                    isLast={isLast}
                  />
                );
              })}
            </View>
          </View>
        ))
      )}

      {!q ? (
        <SettingsHubFooter
          appVersion={appVersion}
          signedIn={signedIn}
          logoutBusy={logoutBusy}
          onSignOutThisDevice={onSignOutThisDevice}
          onLogoutAllDevices={onLogoutAllDevices}
          onAddAccount={onAddAccount}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {
    paddingBottom: 32,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: SCREEN_PAD_H,
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 11 : 9,
    borderRadius: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    padding: 0,
    margin: 0,
  },
  section: {
    marginTop: 18,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
    marginBottom: 4,
    paddingHorizontal: SCREEN_PAD_H,
  },
  sectionRows: {},
  empty: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 32,
    paddingHorizontal: SCREEN_PAD_H,
  },
});
