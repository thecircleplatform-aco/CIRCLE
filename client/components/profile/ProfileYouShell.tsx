import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import ProfileYouFooter, { type YouProfileSection } from './ProfileYouFooter';
import { youPageBackground } from './youPageColors';

type Props = {
  activeSection: YouProfileSection;
  onSectionChange: (section: YouProfileSection) => void;
  children: React.ReactNode;
};

/** You tab shell: scrollable page chrome lives in ProfileYouBody; footer stays fixed. */
export default function ProfileYouShell({ activeSection, onSectionChange, children }: Props) {
  const { theme } = useShellTheme();
  const pageBg = youPageBackground(theme.mode);

  return (
    <View style={[styles.root, { backgroundColor: pageBg }]}>
      <View style={styles.bodySlot}>{children}</View>
      <ProfileYouFooter active={activeSection} onChange={onSectionChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bodySlot: { flex: 1, minHeight: 0, position: 'relative' },
});
