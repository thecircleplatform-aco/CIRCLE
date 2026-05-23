import React from 'react';
import { Switch } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SettingsRow } from './SettingsRow';

type Props = {
  icon: React.ReactNode;
  iconBg?: string;
  title: string;
  subtitle?: string | null;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  isLast?: boolean;
};

export function SettingsToggleRow({
  icon,
  iconBg,
  title,
  subtitle,
  value,
  onValueChange,
  disabled,
  isLast,
}: Props) {
  const { theme } = useShellTheme();
  return (
    <SettingsRow
      icon={icon}
      iconBg={iconBg}
      title={title}
      subtitle={subtitle}
      isLast={isLast}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          accessibilityLabel={title}
          thumbColor={theme.mode === 'dark' ? '#f8fafc' : '#ffffff'}
          trackColor={{ false: theme.borderSubtle, true: theme.accent }}
          ios_backgroundColor={theme.borderSubtle}
        />
      }
    />
  );
}
