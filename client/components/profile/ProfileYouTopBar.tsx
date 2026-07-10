import { ChevronDown, ChevronLeft, Menu } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { getTabBeforeYou, setActiveTab } from '../../hooks/useNavigationStore';
import {
  canAddAnotherAccountOnDevice,
  canRegisterAnotherPersonAccount,
  prepareNewAccountOnDevice,
  showAccountLimitAlert,
  switchToSavedAccount,
  type AccountLimitReason,
} from '../../lib/circleMultiAccount';
import { circleIdLabel } from '../../lib/circleIdLabel';
import { navSelectionHaptic } from '../../lib/haptics';
import { avatarStyleForGender } from '../../lib/userGender';
import { BlurChrome } from '../ui/BlurChrome';
import {
  ProfileAccountSwitcherSheet,
  type ProfileAccountSwitcherSheetHandle,
} from './ProfileAccountSwitcherSheet';
import { profileMediaUri } from './profileMediaUri';
import { useProfileAccountRows } from './useProfileAccountRows';

type Props = {
  displayName: string;
  circleId?: string | null;
  avatarUrl?: string | null;
  gender?: string;
  /** Navbar floats over the cover image (You tab). */
  overlayOnCover?: boolean;
  onOpenSettings: () => void;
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
  circleId,
  avatarUrl,
  gender,
  onOpenSettings,
  hasNotificationDot = false,
  onAccountContextChanged,
  onBeginNewAccount,
  onBack,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<ProfileAccountSwitcherSheetHandle>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const { accountRows, activeUserId, refresh } = useProfileAccountRows({ displayName, avatarUrl });
  const fallback = avatarStyleForGender(gender);
  const topBarAvatarUri = profileMediaUri(avatarUrl);
  const handleLabel = circleIdLabel(circleId);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    setActiveTab(getTabBeforeYou());
  }, [onBack]);

  const openSheet = useCallback(() => {
    void refresh().then(() => {
      navSelectionHaptic();
      sheetRef.current?.present();
      setSheetOpen(true);
    });
  }, [refresh]);

  const handleSwitch = useCallback(
    async (userId: string) => {
      if (!userId || userId === activeUserId || switchingId) return;
      setSwitchingId(userId);
      try {
        const ok = await switchToSavedAccount(userId);
        if (ok) {
          navSelectionHaptic();
          onAccountContextChanged?.();
        }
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
        <View style={styles.sideSlot}>
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <ChevronLeft size={24} color={theme.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={styles.centerSlot} pointerEvents="box-none">
          <Pressable
            onPress={openSheet}
            accessibilityRole="button"
            accessibilityLabel={t('profile.accountSwitcher.title')}
            style={({ pressed }) => [styles.accountRow, pressed && styles.pressed]}
          >
            {topBarAvatarUri ? (
              <Image source={{ uri: topBarAvatarUri }} style={styles.accountAvatar} resizeMode="cover" />
            ) : (
              <View style={[styles.accountAvatar, styles.accountAvatarFallback, { backgroundColor: fallback.bg }]}>
                <Text style={{ color: fallback.fg, fontWeight: '800', fontSize: 14 }}>{fallback.glyph}</Text>
              </View>
            )}
            <Text style={styles.accountNameLine} numberOfLines={1}>
              {handleLabel ? (
                <Text style={[styles.accountHandle, { color: theme.textMuted }]}>{handleLabel} </Text>
              ) : null}
              <Text style={[styles.accountName, { color: theme.text }]}>
                {displayName || t('nav.you')}
              </Text>
            </Text>
            <ChevronDown
              size={18}
              color={theme.textMuted}
              strokeWidth={2.2}
              style={{ transform: [{ rotate: sheetOpen ? '180deg' : '0deg' }] }}
            />
          </Pressable>
        </View>

        <View style={styles.sideSlot}>
          <Pressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel={t('settings.title')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Menu size={22} color={theme.text} strokeWidth={2.2} />
            {hasNotificationDot ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
          </Pressable>
        </View>
      </BlurChrome>

      <ProfileAccountSwitcherSheet
        ref={sheetRef}
        accountRows={accountRows}
        activeUserId={activeUserId}
        switchingId={switchingId}
        creatingAccount={creatingAccount}
        onSwitch={handleSwitch}
        onAddAccount={handleCreateNewAccount}
        onDismiss={() => setSheetOpen(false)}
      />
    </>
  );
}

const SIDE_SLOT_W = 44;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    zIndex: 20,
  },
  sideSlot: {
    width: SIDE_SLOT_W,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: 4,
  },
  iconBtn: {
    width: SIDE_SLOT_W,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  accountAvatar: { width: 32, height: 32, borderRadius: 16 },
  accountAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  accountNameLine: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  accountHandle: { fontWeight: '600', fontSize: 15 },
  accountName: { fontWeight: '700', fontSize: 16 },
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
