import React, { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, Vibration } from 'react-native';
import {
  clearIncomingDmVoiceInvite,
  requestDmCalleeJoinMeeting,
  setActiveTab,
  useNavigationStore,
} from '../hooks/useNavigationStore';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { shellPathForTab } from '../lib/chatRoute';
import { useShellTheme } from '../contexts/ShellThemeContext';

export default function DmIncomingVoiceCallOverlay() {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const inv = useNavigationStore().incomingDmVoiceInvite;

  useEffect(() => {
    if (!inv) return;
    if (Platform.OS === 'web') return;
    const id = setInterval(() => {
      try {
        Vibration.vibrate(400);
      } catch {
        /* */
      }
    }, 1200);
    return () => clearInterval(id);
  }, [inv]);

  if (!inv) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen">
      <View style={[styles.full, { backgroundColor: theme.bg }]}>
        <View style={styles.center}>
          <Text style={[styles.kicker, { color: theme.accent }]}>{t('voice.incoming.title')}</Text>
          <Text style={[styles.name, { color: theme.text }]}>{inv.callerDisplayName}</Text>
          <View style={styles.actions}>
            <Pressable
              style={[styles.btn, styles.decline, { borderColor: theme.border }]}
              onPress={() => clearIncomingDmVoiceInvite()}
              accessibilityRole="button"
            >
              <Text style={[styles.btnLabel, { color: theme.text }]}>{t('voice.incoming.decline')}</Text>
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
              accessibilityRole="button"
            >
              <Text style={[styles.btnLabel, { color: theme.accentFg }]}>{t('voice.incoming.accept')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, justifyContent: 'center', padding: 24 },
  center: { alignItems: 'center', gap: 16, width: '100%', maxWidth: 420, alignSelf: 'center' },
  kicker: { fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  name: { fontSize: 28, fontWeight: '800', textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 24, width: '100%' },
  btn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  decline: { borderWidth: StyleSheet.hairlineWidth },
  btnLabel: { fontSize: 16, fontWeight: '800' },
});
