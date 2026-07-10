import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { cmsStyles } from './adminWebCmsStyles';

type Colors = { text: string; muted: string; accent: string; border: string; card: string };

type Props = {
  colors: Colors;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
};

export function AdminWebCmsPageHeader({ colors, title, subtitle, actions }: Props) {
  return (
    <View style={cmsStyles.pageHeader}>
      <View style={cmsStyles.pageHeaderText}>
        <Text style={[cmsStyles.pageTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[cmsStyles.pageSubtitle, { color: colors.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {actions ? <View style={cmsStyles.headerActions}>{actions}</View> : null}
    </View>
  );
}

export function CmsPrimaryButton({
  colors,
  label,
  onPress,
  disabled,
  icon,
}: {
  colors: Colors;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[cmsStyles.primaryBtn, { backgroundColor: disabled ? colors.muted : colors.accent, opacity: disabled ? 0.7 : 1 }]}
    >
      {icon}
      <Text style={cmsStyles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
}

export function CmsGhostButton({
  colors,
  label,
  onPress,
  disabled,
}: {
  colors: Colors;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[cmsStyles.ghostBtn, { borderColor: colors.border, backgroundColor: colors.card, opacity: disabled ? 0.6 : 1 }]}
    >
      <Text style={[cmsStyles.ghostBtnText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}
