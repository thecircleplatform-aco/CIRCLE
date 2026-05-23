import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { useShellTheme } from '../contexts/ShellThemeContext';
import type { PublicUserProfile } from '../lib/circleSpacesApi';
import { getProfileCinematicUi } from '../lib/profileModalTheme';
import { UserProfileBody } from './UserProfileBody';
import { UserProfileScreenCaptureGuard } from './UserProfileScreenCaptureGuard';

type Props = {
  visible: boolean;
  sessionUserId: string | null;
  targetUserId: string | null;
  darkMode?: boolean;
  onClose: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  onOpenAccountShare?: (userId: string) => void;
  onOpenReportUser?: (targetUserId: string) => void;
  onOpenEditContact?: (targetUserId: string) => void;
  initialProfile?: PublicUserProfile | null;
};

export function UserProfileModal({
  visible,
  sessionUserId,
  targetUserId,
  darkMode: darkModeProp,
  onClose,
  onOpenDirectMessage,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
  initialProfile = null,
}: Props) {
  const { theme, toggleTheme } = useShellTheme();
  const darkMode = darkModeProp ?? theme.mode === 'dark';
  const pageBg = getProfileCinematicUi(darkMode).pageBg;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      {visible ? <UserProfileScreenCaptureGuard variant="modal" /> : null}
      <View style={[styles.root, { backgroundColor: pageBg }]}>
        <View style={styles.cardBody}>
          <UserProfileBody
            sessionUserId={sessionUserId}
            targetUserId={visible ? targetUserId : null}
            darkMode={darkMode}
            variant="modal"
            onToggleTheme={toggleTheme}
            onModalClose={onClose}
            initialProfile={visible ? initialProfile : null}
            onOpenDirectMessage={onOpenDirectMessage}
            onAfterOpenDm={onClose}
            onOpenAccountShare={onOpenAccountShare}
            onOpenReportUser={onOpenReportUser}
            onOpenEditContact={onOpenEditContact}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
  },
  cardBody: {
    flex: 1,
    minHeight: 0,
  },
});
