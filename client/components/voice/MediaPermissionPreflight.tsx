import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useMediaPermissions } from '../../hooks/useMediaPermissions';

type Props = {
  wantVideo: boolean;
  onReady: () => void;
};

export default function MediaPermissionPreflight({ wantVideo, onReady }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { mic, camera, checking, ready, request } = useMediaPermissions(wantVideo);

  React.useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);

  if (ready) return null;

  const denied = mic === 'denied' || (wantVideo && camera === 'denied');

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <Text style={[styles.title, { color: theme.text }]}>{t('voice.permissions.title')}</Text>
      <Text style={[styles.body, { color: theme.textMuted }]}>{t('voice.permissions.body')}</Text>
      {checking ? <ActivityIndicator color={theme.accent} style={{ marginTop: 16 }} /> : null}
      <Pressable
        onPress={() => void request().then((ok) => ok && onReady())}
        style={[styles.btn, { backgroundColor: theme.accent }]}
        accessibilityRole="button"
      >
        <Text style={[styles.btnText, { color: theme.accentFg }]}>
          {denied ? t('voice.permissions.openSettings') : t('voice.permissions.retry')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 340 },
  btn: { marginTop: 12, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  btnText: { fontSize: 15, fontWeight: '800' },
});
