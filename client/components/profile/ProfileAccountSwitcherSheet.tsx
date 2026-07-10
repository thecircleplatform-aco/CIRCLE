import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { Check, Plus } from 'lucide-react-native';
import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { circleIdLabel } from '../../lib/circleIdLabel';
import { MAX_ACCOUNTS_ON_DEVICE } from '../../lib/circleMultiAccount';
import type { SavedCircleAccount } from '../../lib/circleMultiAccount';
import { avatarStyleForGender } from '../../lib/userGender';
import { profileMediaUri } from './profileMediaUri';

export type ProfileAccountSwitcherSheetHandle = {
  present: () => void;
  dismiss: () => void;
};

type Props = {
  accountRows: SavedCircleAccount[];
  activeUserId: string | null;
  switchingId: string | null;
  creatingAccount: boolean;
  onSwitch: (userId: string) => void | Promise<void>;
  onAddAccount: () => void | Promise<void>;
  onDismiss?: () => void;
};

function accountSubtitle(row: SavedCircleAccount): string | null {
  const email = row.email?.trim();
  if (email) return email;
  const cid = row.circleId?.trim();
  if (cid) return cid.startsWith('@') ? cid : `@${cid}`;
  return null;
}

export const ProfileAccountSwitcherSheet = forwardRef<ProfileAccountSwitcherSheetHandle, Props>(
  function ProfileAccountSwitcherSheet(
    { accountRows, activeUserId, switchingId, creatingAccount, onSwitch, onAddAccount, onDismiss },
    ref
  ) {
    const { theme } = useShellTheme();
    const { t } = useAppUiLocale();
    const insets = useSafeAreaInsets();
    const sheetRef = useRef<BottomSheetModal>(null);
    const [webOpen, setWebOpen] = useState(false);

    const winH = Dimensions.get('window').height;
    const snapPoints = useMemo(() => {
      const header = 52;
      const row = 64;
      const footer = 108 + Math.max(insets.bottom, 12);
      const h = header + accountRows.length * row + footer;
      const pct = Math.min(58, Math.max(34, Math.round((h / winH) * 100)));
      return [`${pct}%`];
    }, [accountRows.length, insets.bottom, winH]);

    const dismiss = useCallback(() => {
      if (Platform.OS === 'web') setWebOpen(false);
      else sheetRef.current?.dismiss();
      onDismiss?.();
    }, [onDismiss]);

    const present = useCallback(() => {
      if (Platform.OS === 'web') setWebOpen(true);
      else sheetRef.current?.present();
    }, []);

    useImperativeHandle(ref, () => ({ present, dismiss }), [present, dismiss]);

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.45} />
      ),
      []
    );

    const handleRowPress = useCallback(
      (userId: string, isActive: boolean) => {
        if (isActive || switchingId) return;
        void (async () => {
          await onSwitch(userId);
          dismiss();
        })();
      },
      [dismiss, onSwitch, switchingId]
    );

    const handleAdd = useCallback(() => {
      void (async () => {
        dismiss();
        await onAddAccount();
      })();
    }, [dismiss, onAddAccount]);

    const body = (
      <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Text style={[styles.title, { color: theme.text }]}>{t('profile.accountSwitcher.title')}</Text>

        <View style={styles.list}>
          {accountRows.map((row) => {
            const isActive = row.userId === activeUserId;
            const busy = switchingId === row.userId;
            const rowAvatar = profileMediaUri(row.avatarUrl);
            const fallback = avatarStyleForGender(row.gender);
            const sub = accountSubtitle(row);
            const handle = circleIdLabel(row.circleId);
            const name = row.displayName || t('nav.you');

            return (
              <Pressable
                key={row.userId}
                onPress={() => handleRowPress(row.userId, isActive)}
                disabled={Boolean(switchingId)}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? theme.listRowPressed : 'transparent' },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={row.displayName || t('nav.you')}
              >
                <View
                  style={[
                    styles.avatarWrap,
                    isActive && { borderColor: theme.accent, borderWidth: 2 },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator color={theme.accent} />
                  ) : rowAvatar ? (
                    <Image source={{ uri: rowAvatar }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallback.bg }]}>
                      <Text style={{ color: fallback.fg, fontWeight: '800', fontSize: 16 }}>
                        {fallback.glyph}
                      </Text>
                    </View>
                  )}
                  {isActive && !busy ? (
                    <View style={[styles.checkBadge, { backgroundColor: theme.accent }]}>
                      <Check size={12} color="#fff" strokeWidth={3} />
                    </View>
                  ) : null}
                </View>

                <View style={styles.rowText}>
                  <Text style={styles.rowTitleLine} numberOfLines={1}>
                    {handle ? (
                      <Text style={[styles.rowHandle, { color: theme.textMuted }]}>{handle} </Text>
                    ) : null}
                    <Text style={[styles.rowTitle, { color: theme.text }]}>{name}</Text>
                  </Text>
                  {sub ? (
                    <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {sub}
                    </Text>
                  ) : isActive ? (
                    <Text style={[styles.rowSub, { color: theme.accent }]} numberOfLines={1}>
                      {t('profile.accountSwitcher.active')}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => void handleAdd()}
          disabled={creatingAccount}
          style={({ pressed }) => [
            styles.addBtn,
            {
              backgroundColor: theme.accent,
              opacity: pressed || creatingAccount ? 0.88 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('profile.accountSwitcher.addAccount')}
        >
          {creatingAccount ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Plus size={20} color="#fff" strokeWidth={2.4} />
              <Text style={styles.addBtnText}>
                {creatingAccount
                  ? t('profile.accountSwitcher.openingSignUp')
                  : t('profile.accountSwitcher.addAccount')}
              </Text>
            </>
          )}
        </Pressable>

        <Text style={[styles.hint, { color: theme.textMuted }]}>
          {t('profile.accountSwitcher.deviceLimitHint').replace(
            '{max}',
            String(MAX_ACCOUNTS_ON_DEVICE)
          )}
        </Text>
      </View>
    );

    return (
      <>
        {Platform.OS !== 'web' ? (
          <BottomSheetModal
            ref={sheetRef}
            snapPoints={snapPoints}
            enablePanDownToClose
            backdropComponent={renderBackdrop}
            handleIndicatorStyle={[styles.handle, { backgroundColor: theme.textMuted }]}
            backgroundStyle={[
              styles.sheetBg,
              {
                backgroundColor: theme.mode === 'dark' ? '#0f172a' : '#ffffff',
              },
            ]}
            onDismiss={onDismiss}
          >
            <BottomSheetView style={styles.sheetInner}>{body}</BottomSheetView>
          </BottomSheetModal>
        ) : null}

        {Platform.OS === 'web' ? (
          <Modal visible={webOpen} transparent animationType="slide" onRequestClose={dismiss}>
            <Pressable style={styles.webOverlay} onPress={dismiss}>
              <Pressable
                style={[
                  styles.webCard,
                  {
                    backgroundColor: theme.mode === 'dark' ? '#0f172a' : '#ffffff',
                    paddingBottom: Math.max(insets.bottom, 12),
                  },
                ]}
                onPress={(e) => e.stopPropagation()}
              >
                <View style={[styles.handle, styles.webHandle, { backgroundColor: theme.textMuted }]} />
                {body}
              </Pressable>
            </Pressable>
          </Modal>
        ) : null}
      </>
    );
  }
);

const styles = StyleSheet.create({
  sheetBg: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  sheetInner: { flex: 1 },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 8,
    marginBottom: 4,
  },
  webHandle: { marginTop: 10 },
  body: { paddingHorizontal: 16, paddingTop: 4 },
  title: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
    marginBottom: 8,
  },
  list: { gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
    minHeight: 64,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
  },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  checkBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitleLine: { fontSize: 16, letterSpacing: -0.15 },
  rowHandle: { fontWeight: '600', fontSize: 15 },
  rowTitle: { fontWeight: '600', fontSize: 16 },
  rowSub: { fontSize: 13, marginTop: 2 },
  addBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
  },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 12, textAlign: 'center', marginTop: 10, lineHeight: 16 },
  webOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  webCard: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '70%',
  },
});
