import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Platform,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { blur, radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  children?: React.ReactNode;
  title: string;
  description?: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  animationSlot?: React.ReactNode;
};

export function OptionCard({
  children,
  title,
  description,
  selected = false,
  onPress,
  disabled = false,
  icon,
}: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  return (
    <View
      style={[
        styles.card,
        selected && styles.cardSelected,
        disabled && styles.cardDisabled,
      ]}
    >
      <Pressable 
        onPress={onPress} 
        disabled={disabled}
        style={styles.cardHeaderPressable}
      >
        <View style={styles.cardHeader}>
          {icon && <View style={styles.iconContainer}>{icon}</View>}
          <View style={styles.textContainer}>
            <Text style={[styles.title, selected && styles.titleSelected]}>
              {title}
            </Text>
            {description && (
              <Text style={styles.description}>{description}</Text>
            )}
          </View>
        </View>
      </Pressable>
      
      {children && <View style={styles.cardContent}>{children}</View>}
    </View>
  );
}

const isWeb = Platform.OS === 'web';

function makeStyles(theme: any) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.inputBg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      overflow: 'hidden',
      marginBottom: isWeb ? spacing.sm : spacing.lg,
      ...Platform.select({
        ios: {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        },
        android: {
          elevation: 4,
        },
        web: {
          backdropFilter: `blur(${blur.md}px)`,
          WebkitBackdropFilter: `blur(${blur.md}px)`,
        },
      }),
    },
    cardSelected: {
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
      ...Platform.select({
        ios: {
          shadowColor: theme.accent,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.3,
          shadowRadius: 16,
        },
        android: {
          elevation: 6,
        },
      }),
    },
    cardDisabled: {
      opacity: 0.5,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: isWeb ? spacing.md : spacing.xl,
      gap: isWeb ? spacing.md : spacing.lg,
    },
    cardHeaderPressable: {
      width: '100%',
    },
    iconContainer: {
      width: isWeb ? 40 : 56,
      height: isWeb ? 40 : 56,
      borderRadius: isWeb ? 20 : 28,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: theme.inputBorder,
    },
    textContainer: {
      flex: 1,
    },
    title: {
      fontSize: isWeb ? 15 : 18,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 4,
    },
    titleSelected: {
      color: theme.accent,
    },
    description: {
      fontSize: isWeb ? 12 : 14,
      color: theme.textMuted,
      lineHeight: isWeb ? 17 : 20,
    },
    cardContent: {
      paddingHorizontal: isWeb ? 14 : 20,
      paddingBottom: isWeb ? 12 : 16,
    },
  });
}