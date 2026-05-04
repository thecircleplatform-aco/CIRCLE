import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  clearIncomingDmVoiceInvite,
  requestDmCalleeJoinMeeting,
  setActiveTab,
  useNavigationStore,
} from '../hooks/useNavigationStore';
import { shellPathForTab } from '../lib/chatRoute';
import { useShellTheme } from '../contexts/ShellThemeContext';

export default function DmIncomingVoiceCallOverlay() {
  const { theme } = useShellTheme();
  const inv = useNavigationStore().incomingDmVoiceInvite;

  if (!inv) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.roomsCardBorder }]}>
          <Text style={[styles.title, { color: theme.roomsCardTitle }]}>Incoming call</Text>
          <Text style={[styles.sub, { color: theme.roomsCardSub }]}>{inv.callerDisplayName}</Text>
          <View style={styles.row}>
            <Pressable
              style={[styles.btn, { backgroundColor: '#64748b' }]}
              onPress={() => clearIncomingDmVoiceInvite()}
            >
              <Text style={styles.btnText}>Decline</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, { backgroundColor: theme.accent }]}
              onPress={() => {
                const mid = inv.meetingId;
                clearIncomingDmVoiceInvite();
                setActiveTab('rooms');
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const path = shellPathForTab('rooms');
                  if (window.location.pathname !== path) window.history.pushState({}, '', path);
                }
                requestDmCalleeJoinMeeting(mid);
              }}
            >
              <Text style={[styles.btnText, { color: theme.accentFg }]}>Accept</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 10,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  title: { fontWeight: '800', fontSize: 18 },
  sub: { fontWeight: '600', fontSize: 15 },
  row: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: {
    flex: 1,
    borderRadius: 8,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
