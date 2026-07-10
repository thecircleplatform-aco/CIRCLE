import {
  Activity,
  BatteryMedium,
  Bell,
  BookOpen,
  Compass,
  Eye,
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
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ShellTheme } from '../../lib/shellTheme';
import { SCREEN_PAD_H } from '../../lib/shellLayout';
import { matchesDeleteAccountSearch } from '../../lib/settingsDeleteAccountSearch';
import { settingsPageBackground } from '../profile/youPageColors';
import { SettingsSection } from '../ui/SettingsSection';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsToggleRow } from '../ui/SettingsToggleRow';
import { SettingsHubFooter } from './SettingsHubFooter';

export type SettingsHubSectionsProps = {
  translationLanguageLabel?: string;
  powerSavingEnabled?: boolean;
  onTogglePowerSaving?: (enabled: boolean) => void;
  onOpenAppLanguage?: () => void;
  onAccountCenterNavigate: () => void;
  onConnectionsNavigate?: () => void;
  onPhoneContactsNavigate?: () => void;
  onPreviewPublicProfileNavigate?: () => void;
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
  signedIn?: boolean;
  appVersion?: string;
  logoutBusy?: boolean;
  onSignOutThisDevice?: () => void;
  onLogoutAllDevices?: () => void | Promise<void>;
  onAddAccount?: () => void | Promise<void>;
  onDeleteAccount?: () => void;
};

type NavRowDef = {
  kind: 'nav';
  id: string;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  onPress?: () => void;
  disabled?: boolean;
  searchOnly?: boolean;
  destructive?: boolean;
};

type ToggleRowDef = {
  kind: 'toggle';
  id: string;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
};

type HubRowDef = NavRowDef | ToggleRowDef;

type SectionDef = {
  id: string;
  title: string;
  rows: HubRowDef[];
};

function hubIcon(Icon: LucideIcon, theme: ShellTheme) {
  return <Icon size={18} color={theme.accent} strokeWidth={2} />;
}

function rowMatchesQuery(row: HubRowDef, q: string): boolean {
  if (!q) {
    return row.kind !== 'nav' || !row.searchOnly;
  }
  if (row.kind === 'nav' && row.searchOnly && row.id === 'deleteAccount') {
    return matchesDeleteAccountSearch(q);
  }
  const hay = `${row.title} ${row.subtitle ?? ''}`.toLowerCase();
  return hay.includes(q);
}

function renderNavRow(
  row: NavRowDef,
  theme: ShellTheme,
  isLast: boolean
) {
  return (
    <SettingsRow
      key={row.id}
      icon={hubIcon(row.icon, theme)}
      iconBg={theme.accentSoft}
      title={row.title}
      subtitle={row.subtitle}
      onPress={row.onPress}
      disabled={row.disabled}
      isLast={isLast}
      destructive={row.destructive}
    />
  );
}

function renderToggleRow(
  row: ToggleRowDef,
  theme: ShellTheme,
  isLast: boolean
) {
  return (
    <SettingsToggleRow
      key={row.id}
      icon={hubIcon(row.icon, theme)}
      iconBg={theme.accentSoft}
      title={row.title}
      subtitle={row.subtitle}
      value={row.value}
      onValueChange={row.onValueChange}
      disabled={row.disabled}
      isLast={isLast}
    />
  );
}

function renderSectionRows(rows: HubRowDef[], theme: ShellTheme) {
  const visible = rows.filter((r) => r.kind !== 'nav' || r.onPress);
  return visible.map((row, index) => {
    const isLast = index === visible.length - 1;
    if (row.kind === 'toggle') return renderToggleRow(row, theme, isLast);
    return renderNavRow(row, theme, isLast);
  });
}

export default function SettingsHubSections({
  powerSavingEnabled = false,
  onTogglePowerSaving,
  onOpenAppLanguage,
  onAccountCenterNavigate,
  onConnectionsNavigate,
  onPhoneContactsNavigate,
  onPreviewPublicProfileNavigate,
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
  const [query, setQuery] = useState('');

  const sections = useMemo((): SectionDef[] => {
    const account: HubRowDef[] = [
      {
        kind: 'nav',
        id: 'account',
        title: t('menu.account.label'),
        subtitle: t('menu.account.desc'),
        icon: UserRound,
        onPress: onAccountCenterNavigate,
      },
    ];
    if (onConnectionsNavigate) {
      account.push({
        kind: 'nav',
        id: 'connections',
        title: t('settings.connections'),
        subtitle: t('settings.connectionsSub'),
        icon: Users,
        onPress: onConnectionsNavigate,
      });
    }
    if (onPhoneContactsNavigate) {
      account.push({
        kind: 'nav',
        id: 'phoneContacts',
        title: 'Phone contacts',
        subtitle: 'Find friends from your address book',
        icon: Phone,
        onPress: onPhoneContactsNavigate,
      });
    }
    if (onPreviewPublicProfileNavigate) {
      account.push({
        kind: 'nav',
        id: 'previewProfile',
        title: t('profile.previewPublicProfile'),
        subtitle: t('profile.previewPublicProfileA11y'),
        icon: Eye,
        onPress: onPreviewPublicProfileNavigate,
      });
    }
    account.push({
      kind: 'nav',
      id: 'privacy',
      title: t('pref.privacy'),
      subtitle: t('pref.privacySub'),
      icon: Shield,
      onPress: onPrivacyNavigate,
    });
    if (onSecureChatNavigate) {
      account.push({
        kind: 'nav',
        id: 'secureChat',
        title: t('settings.secureChat'),
        subtitle: t('settings.secureChatSub'),
        icon: ScanFace,
        onPress: onSecureChatNavigate,
      });
    }
    if (onDevicesNavigate) {
      account.push({
        kind: 'nav',
        id: 'devices',
        title: t('pref.devices'),
        subtitle: t('pref.devicesP'),
        icon: Smartphone,
        onPress: onDevicesNavigate,
      });
    }
    if (onDeleteAccount) {
      account.push({
        kind: 'nav',
        id: 'deleteAccount',
        title: t('settings.deleteAccount'),
        subtitle: t('settings.deleteAccountSub'),
        icon: Trash2,
        onPress: onDeleteAccount,
        searchOnly: true,
        destructive: true,
      });
    }

    const preferences: HubRowDef[] = [
      {
        kind: 'nav',
        id: 'notifications',
        title: t('pref.notify'),
        subtitle: t('settings.notifySub'),
        icon: Bell,
        onPress: onNotificationsNavigate,
      },
    ];
    if (onAppearanceNavigate) {
      preferences.push({
        kind: 'nav',
        id: 'appearance',
        title: t('settings.appearance'),
        subtitle: t('settings.appearanceSub'),
        icon: Palette,
        onPress: onAppearanceNavigate,
      });
    }
    if (onOpenAppLanguage) {
      preferences.push({
        kind: 'nav',
        id: 'language',
        title: t('pref.language'),
        subtitle: appLangLabel,
        icon: Languages,
        onPress: onOpenAppLanguage,
      });
    }
    if (onChatAppearanceNavigate) {
      preferences.push({
        kind: 'nav',
        id: 'chatAppearance',
        title: t('pref.chatSet'),
        subtitle: t('pref.chatSetSub'),
        icon: MessageSquare,
        onPress: onChatAppearanceNavigate,
      });
    }
    if (onCallSettingsNavigate) {
      preferences.push({
        kind: 'nav',
        id: 'calls',
        title: t('profile.section.calls'),
        subtitle: t('settings.callsSub'),
        icon: Phone,
        onPress: onCallSettingsNavigate,
      });
    }

    const data: HubRowDef[] = [];
    if (onDataStorageNavigate) {
      data.push({
        kind: 'nav',
        id: 'storage',
        title: t('settings.storageManager'),
        subtitle: t('settings.storageManagerSub'),
        icon: Folder,
        onPress: onDataStorageNavigate,
      });
    }
    if (onTogglePowerSaving) {
      data.push({
        kind: 'toggle',
        id: 'dataSaver',
        title: t('settings.dataSaver'),
        subtitle: t('settings.dataSaverSub'),
        icon: BatteryMedium,
        value: powerSavingEnabled,
        onValueChange: onTogglePowerSaving,
      });
    }

    const help: HubRowDef[] = [];
    if (onCircleGuideNavigate) {
      help.push({
        kind: 'nav',
        id: 'circleGuide',
        title: t('pref.circleGuide'),
        subtitle: t('pref.circleGuideSub'),
        icon: Compass,
        onPress: onCircleGuideNavigate,
      });
    }
    if (onAdminContactNavigate) {
      help.push({
        kind: 'nav',
        id: 'admin',
        title: t('pref.admin'),
        subtitle: t('pref.adminSub'),
        icon: MessageSquare,
        onPress: onAdminContactNavigate,
      });
    }
    if (onFaqNavigate) {
      help.push({
        kind: 'nav',
        id: 'faq',
        title: t('pref.faq'),
        subtitle: t('pref.faqSub'),
        icon: BookOpen,
        onPress: onFaqNavigate,
      });
    }
    if (onWhatsNewNavigate) {
      help.push({
        kind: 'nav',
        id: 'whatsNew',
        title: t('pref.whats'),
        subtitle: t('pref.whatsSub'),
        icon: Sparkles,
        onPress: onWhatsNewNavigate,
      });
    }
    if (onCrewNavigate) {
      help.push({
        kind: 'nav',
        id: 'crew',
        title: t('pref.crew'),
        subtitle: t('pref.crewSub'),
        icon: Users,
        onPress: onCrewNavigate,
      });
    }
    if (onCircleStatusNavigate) {
      help.push({
        kind: 'nav',
        id: 'circleStatus',
        title: t('pref.circleStatus.section'),
        subtitle: t('pref.circleStatus.heroTitle'),
        icon: Activity,
        onPress: onCircleStatusNavigate,
      });
    }
    if (onPrivacyPolicyNavigate) {
      help.push({
        kind: 'nav',
        id: 'policy',
        title: t('pref.policy'),
        subtitle: t('pref.policySub'),
        icon: Shield,
        onPress: onPrivacyPolicyNavigate,
      });
    }

    return [
      { id: 'account', title: t('settings.section.account'), rows: account },
      { id: 'preferences', title: t('settings.section.preferences'), rows: preferences },
      { id: 'data', title: t('settings.section.data'), rows: data },
      { id: 'help', title: t('settings.section.help'), rows: help },
    ];
  }, [
    appLangLabel,
    onAccountCenterNavigate,
    onAdminContactNavigate,
    onAppearanceNavigate,
    onCallSettingsNavigate,
    onChatAppearanceNavigate,
    onCircleGuideNavigate,
    onCircleStatusNavigate,
    onConnectionsNavigate,
    onPhoneContactsNavigate,
    onCrewNavigate,
    onDeleteAccount,
    onDataStorageNavigate,
    onDevicesNavigate,
    onFaqNavigate,
    onNotificationsNavigate,
    onOpenAppLanguage,
    onPreviewPublicProfileNavigate,
    onPrivacyNavigate,
    onPrivacyPolicyNavigate,
    onSecureChatNavigate,
    onTogglePowerSaving,
    onWhatsNewNavigate,
    powerSavingEnabled,
    t,
  ]);

  const q = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!q) {
      return sections
        .map((s) => ({
          ...s,
          rows: s.rows.filter((r) => r.kind !== 'nav' || !r.searchOnly),
        }))
        .filter((s) => s.rows.length > 0);
    }
    return sections
      .map((s) => ({
        ...s,
        rows: s.rows.filter((row) => rowMatchesQuery(row, q)),
      }))
      .filter((s) => s.rows.length > 0);
  }, [q, sections]);

  const searchFlatRows = useMemo(() => {
    if (!q) return [];
    return filteredSections.flatMap((s) => s.rows);
  }, [filteredSections, q]);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: hubBg }]}
      contentContainerStyle={[styles.scrollContent, { backgroundColor: hubBg }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.searchWrap,
          {
            backgroundColor: theme.inputBg,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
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

      {q && searchFlatRows.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>{t('settings.searchEmpty')}</Text>
      ) : null}

      {q ? (
        searchFlatRows.length > 0 ? (
          <SettingsSection>
            {renderSectionRows(searchFlatRows, theme)}
          </SettingsSection>
        ) : null
      ) : (
        filteredSections.map((section) => (
          <SettingsSection key={section.id} title={section.title}>
            {renderSectionRows(section.rows, theme)}
          </SettingsSection>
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
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 11 : 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    padding: 0,
    margin: 0,
  },
  empty: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 32,
    paddingHorizontal: SCREEN_PAD_H,
  },
});
