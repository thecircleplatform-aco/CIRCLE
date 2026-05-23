import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SettingsHubSections, {
  type SettingsHubSectionsProps,
} from '../../components/settings/SettingsHubSections';
import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = SettingsHubSectionsProps & {
  onBack: () => void;
};

export default function SettingsHubScreen({ onBack, ...sections }: Props) {
  const { mode } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.flex}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <SettingsScreenShell title={t('settings.title')} onBack={onBack}>
        <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <SettingsHubSections {...sections} />
        </View>
      </SettingsScreenShell>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1 },
});
