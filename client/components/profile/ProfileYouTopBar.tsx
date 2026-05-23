import { Bell, Check, ChevronDown, ChevronLeft, Eye, Menu, Plus, User, Users } from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAuthStore } from '../../hooks/useAuthStore';
import { getTabBeforeYou, setActiveTab } from '../../hooks/useNavigationStore';
import { useSavedCircleAccounts } from '../../hooks/useSavedCircleAccounts';
import {
  canAddAnotherAccountOnDevice,
  canRegisterAnotherPersonAccount,
  prepareNewAccountOnDevice,
  showAccountLimitAlert,
  switchToSavedAccount,
  type AccountLimitReason,
} from '../../lib/circleMultiAccount';
import { avatarStyleForGender } from '../../lib/userGender';
import { AnchoredMenu, type AnchoredMenuItem } from '../ui/AnchoredMenu';
import { profileMediaUri } from './profileMediaUri';
import { BlurChrome } from '../ui/BlurChrome';

type Props = {
  displayName: string;
  avatarUrl?: string | null;
  gender?: string;
  /** Navbar floats over the cover image (You tab). */
  overlayOnCover?: boolean;
  onOpenSettings: () => void;
  onOpenAccountCenter?: () => void;
  onOpenConnections?: () => void;
  onOpenNotifications?: () => void;
  onPreviewPublicProfile?: () => void;
  hasNotificationDot?: boolean;
  /** After switching accounts or starting registration for a new account. */
  onAccountContextChanged?: () => void;
  /** Navigate to auth/register (App sets phase + AuthGate key). */
  onBeginNewAccount?: () => void | Promise<void>;
  /** Previous screen in You tab, or tab before You — not sign-out. */
  onBack?: () => void;
};

export default function ProfileYouTopBar({
  displayName,
  avatarUrl,
  gender,
  overlayOnCover = false,
  onOpenSettings,
  onOpenAccountCenter,
  onOpenConnections,
  onOpenNotifications,
  onPreviewPublicProfile,
  hasNotificationDot = false,
  onAccountContextChanged,
  onBeginNewAccount,
  onBack,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { session } = useAuthStore();
  const { accounts, refresh } = useSavedCircleAccounts();
  const insets = useSafeAreaInsets();
  const accountRef = useRef<View>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState<{ x: number; y: number; width: number; height: number } | null>(
    null
  );
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const fallback = avatarStyleForGender(gender);
  const topBarAvatarUri = profileMediaUri(avatarUrl);
  const activeUserId = session?.userId ?? null;

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    setActiveTab(getTabBeforeYou());
  }, [onBack]);

  const openMenu = () => {
    void refresh();
    accountRef.current?.measureInWindow((x, y, width, height) => {
      setAnchorRect({ x, y, width, height });
      setMenuOpen(true);
    });
  };

  const accountRows = useMemo(() => {
    const byId = new Map(accounts.map((a) => [a.userId, a]));
    if (activeUserId && !byId.has(activeUserId) && session?.accessToken) {
      byId.set(activeUserId, {
        userId: activeUserId,
        displayName: displayName || session.displayName || t('nav.you'),
        chatId: session.chatId,
        accessToken: session.accessToken,
        refreshToken: '',
        avatarUrl: avatarUrl ?? session.avatarUrl ?? null,
        gender: (session.gender as 'male' | 'female' | 'other') ?? 'other',
        savedAt: Date.now(),
      });
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (a.userId === activeUserId) return -1;
      if (b.userId === activeUserId) return 1;
      return (b.savedAt || 0) - (a.savedAt || 0);
    });
  }, [accounts, activeUserId, avatarUrl, displayName, session, t]);

  const handleSwitch = useCallback(
    async (userId: string) => {
      if (!userId || userId === activeUserId || switchingId) return;
      setSwitchingId(userId);
      try {
        const ok = await switchToSavedAccount(userId);
        if (ok) onAccountContextChanged?.();
      } finally {
        setSwitchingId(null);
      }
    },
    [activeUserId, onAccountContextChanged, switchingId]
  );

  const evaluateCreateLimits = useCallback(async (): Promise<AccountLimitReason | null> => {
    const device = await canAddAnotherAccountOnDevice();
    if (!device.ok) return device.reason;
    const person = await canRegisterAnotherPersonAccount();
    if (!person.ok) return person.reason;
    return null;
  }, []);

  const handleCreateNewAccount = useCallback(async () => {
    if (creatingAccount) return;
    const blocked = await evaluateCreateLimits();
    if (blocked) {
      showAccountLimitAlert(blocked);
      return;
    }
    setCreatingAccount(true);
    try {
      const gate = await prepareNewAccountOnDevice();
      if (!gate.ok) {
        showAccountLimitAlert(gate.reason);
        return;
      }
      await onBeginNewAccount?.();
      onAccountContextChanged?.();
    } catch (e) {
      Alert.alert('Could not add account', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setCreatingAccount(false);
    }
  }, [creatingAccount, evaluateCreateLimits, onAccountContextChanged, onBeginNewAccount]);

  const menuItems: AnchoredMenuItem[] = useMemo(() => {
    const iconColor = theme.text;
    const items: AnchoredMenuItem[] = [];

    for (const row of accountRows) {
      const isActive = row.userId === activeUserId;
      const rowAvatar = profileMediaUri(row.avatarUrl);
      const rowFallback = avatarStyleForGender(row.gender);
      const busy = switchingId === row.userId;
      const baseIcon = busy ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : rowAvatar ? (
        <Image source={{ uri: rowAvatar }} style={styles.menuAvatar} />
      ) : (
        <View style={[styles.menuAvatar, styles.menuAvatarFallback, { backgroundColor: rowFallback.bg }]}>
          <Text style={{ color: rowFallback.fg, fontWeight: '800', fontSize: 10 }}>{rowFallback.glyph}</Text>
        </View>
      );
      items.push({
        key: `acct-${row.userId}`,
        label: isActive ? `${row.displayName || t('nav.you')} · Active` : row.displayName || t('nav.you'),
        icon: isActive ? (
          <View style={styles.activeIconWrap}>
            {baseIcon}
            <Check size={14} color={theme.accent} strokeWidth={2.5} style={styles.activeCheck} />
          </View>
        ) : (
          baseIcon
        ),
        onPress: () => {
          if (isActive) return;
          void handleSwitch(row.userId);
        },
      });
    }

    items.push({
      key: 'create-account',
      label: creatingAccount ? 'Opening sign up…' : 'Create new account',
      icon: creatingAccount ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        <Plus size={18} color={iconColor} strokeWidth={2} />
      ),
      onPress: () => void handleCreateNewAccount(),
    });

    if (onPreviewPublicProfile) {
      items.push({
        key: 'preview',
        label: t('profile.previewPublicProfile'),
        icon: <Eye size={18} color={iconColor} strokeWidth={2} />,
        onPress: onPreviewPublicProfile,
      });
    }
    if (onOpenAccountCenter) {
      items.push({
        key: 'account',
        label: 'Account center',
        icon: <User size={18} color={iconColor} strokeWidth={2} />,
        onPress: onOpenAccountCenter,
      });
    }
    if (onOpenConnections) {
      items.push({
        key: 'connections',
        label: 'Connections',
        icon: <Users size={18} color={iconColor} strokeWidth={2} />,
        onPress: onOpenConnections,
      });
    }
    if (onOpenNotifications) {
      items.push({
        key: 'notifications',
        label: t('pref.notify'),
        icon: <Bell size={18} color={iconColor} strokeWidth={2} />,
        onPress: onOpenNotifications,
      });
    }

    return items;
  }, [
    accountRows,
    activeUserId,
    creatingAccount,
    handleCreateNewAccount,
    handleSwitch,
    onOpenAccountCenter,
    onOpenConnections,
    onOpenNotifications,
    onPreviewPublicProfile,
    switchingId,
    t,
    theme.accent,
    theme.text,
  ]);

  const menuEnabled = menuItems.length > 0;

  return (
    <>
      <BlurChrome
        intensity={theme.navBlurIntensity}
        tint={theme.navTint}
        style={[
          styles.bar,
          {
            paddingTop: Platform.OS === 'web' ? Math.max(insets.top, 8) : 0,
            borderBottomColor: theme.navBorder,
            backgroundColor: theme.mode === 'dark' ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)',
          },
        ]}
      >
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <ChevronLeft size={24} color={theme.text} strokeWidth={2.2} />
        </Pressable>

        <Pressable
          ref={accountRef}
          onPress={menuEnabled ? openMenu : undefined}
          accessibilityRole="button"
          accessibilityLabel="Account menu"
          style={({ pressed }) => [styles.accountRow, pressed && menuEnabled && styles.pressed]}
        >
          {topBarAvatarUri ? (
            <Image source={{ uri: topBarAvatarUri }} style={styles.accountAvatar} resizeMode="cover" />
          ) : (
            <View style={[styles.accountAvatar, styles.accountAvatarFallback, { backgroundColor: fallback.bg }]}>
              <Text style={{ color: fallback.fg, fontWeight: '800', fontSize: 14 }}>{fallback.glyph}</Text>
            </View>
          )}
          <Text style={[styles.accountName, { color: theme.text }]} numberOfLines={1}>
            {displayName || t('nav.you')}
          </Text>
          {menuEnabled ? <ChevronDown size={18} color={theme.textMuted} strokeWidth={2.2} /> : null}
        </Pressable>

        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel={t('settings.title')}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Menu size={22} color={theme.text} strokeWidth={2.2} />
          {hasNotificationDot ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
        </Pressable>
      </BlurChrome>

      <AnchoredMenu
        visible={menuOpen}
        anchorRect={anchorRect}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
        menuWidth={268}
        align="start"
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 4,
    zIndex: 20,
  },
  barOverlay: {
    paddingBottom: 10,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  accountRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  accountAvatar: { width: 32, height: 32, borderRadius: 16 },
  accountAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  accountName: { flex: 1, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  menuAvatar: { width: 22, height: 22, borderRadius: 11 },
  menuAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  activeIconWrap: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  activeCheck: { position: 'absolute', right: -4, bottom: -4 },
  pressed: { opacity: 0.82 },
  dot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
