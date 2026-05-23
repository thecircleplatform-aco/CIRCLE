import { ArrowLeft, Phone } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { CircleCallPrefsApi } from '../../lib/dmP2pCallApi';
import { SettingsRow } from '../../components/ui/SettingsRow';
import { SettingsSection } from '../../components/ui/SettingsSection';
import { SettingsToggleRow } from '../../components/ui/SettingsToggleRow';
import { SCREEN_PAD_H } from '../../lib/shellLayout';

type Props = {
  onBack: () => void;
  callPrefs: CircleCallPrefsApi | null;
  onPatch: (patch: Partial<CircleCallPrefsApi>) => void;
  onOpenCallHistory: () => void;
};

export default function CallSettingsScreen({ onBack, callPrefs, onPatch, onOpenCallHistory }: Props) {
  const { mode, theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ArrowLeft color={theme.icon} size={24} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>{t('profile.section.calls')}</Text>
        <View style={styles.topSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}
        showsVerticalScrollIndicator={false}
      >
        {!callPrefs ? (
          <ActivityIndicator color={theme.accent} style={{ marginTop: 32 }} />
        ) : (
          <>
            <SettingsSection title={t('settings.section.preferences')}>
              <SettingsRow
                icon={<Phone size={20} color="#ecfdf5" strokeWidth={2.2} />}
                iconBg="#22c55e"
                title="Incoming calls"
                subtitle={
                  callPrefs.incomingPolicy === 'everyone'
                    ? 'Everyone on Circle'
                    : callPrefs.incomingPolicy === 'circles_only'
                      ? 'People you Circling or Circled By'
                      : 'Nobody'
                }
                onPress={() => {
                  Alert.alert('Who can call you', 'Voice and video calls from other people.', [
                    { text: 'Everyone', onPress: () => onPatch({ incomingPolicy: 'everyone' }) },
                    { text: 'Circle only', onPress: () => onPatch({ incomingPolicy: 'circles_only' }) },
                    {
                      text: 'Nobody',
                      style: 'destructive',
                      onPress: () => onPatch({ incomingPolicy: 'nobody' }),
                    },
                    { text: 'Cancel', style: 'cancel' },
                  ]);
                }}
              />
              <SettingsToggleRow
                icon={<Phone size={20} color="#fff7ed" strokeWidth={2.2} />}
                iconBg="#f97316"
                title="Low data mode"
                subtitle="Lower video quality and bitrate"
                value={callPrefs.lowData}
                onValueChange={(v) => onPatch({ lowData: v })}
              />
              <SettingsToggleRow
                icon={<Phone size={20} color="#f5f3ff" strokeWidth={2.2} />}
                iconBg="#6366f1"
                title="Speaker preference"
                subtitle="Prefer loudspeaker when supported"
                value={callPrefs.autoSpeaker}
                onValueChange={(v) => onPatch({ autoSpeaker: v })}
              />
              <SettingsToggleRow
                icon={<Phone size={20} color="#eff6ff" strokeWidth={2.2} />}
                iconBg="#3b82f6"
                title="Camera on for video calls"
                subtitle="Off joins video muted until you enable it"
                value={callPrefs.cameraDefaultOn}
                onValueChange={(v) => onPatch({ cameraDefaultOn: v })}
              />
              <SettingsRow
                icon={<Phone size={20} color="#f0f9ff" strokeWidth={2.2} />}
                iconBg="#0ea5e9"
                title={t('voice.history.title')}
                subtitle="Recents"
                onPress={onOpenCallHistory}
              />
              <SettingsToggleRow
                icon={<Phone size={20} color="#f5f3ff" strokeWidth={2.2} />}
                iconBg="#6366f1"
                title="Call history in chat"
                subtitle="System lines for missed calls and duration"
                value={callPrefs.saveCallHistory}
                onValueChange={(v) => onPatch({ saveCallHistory: v })}
                isLast
              />
            </SettingsSection>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  topSpacer: { width: 44 },
  content: {
    paddingTop: 12,
    paddingHorizontal: SCREEN_PAD_H,
  },
});
