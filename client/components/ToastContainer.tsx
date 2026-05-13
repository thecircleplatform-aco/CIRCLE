import React from 'react';
import { StyleSheet, Text, View, Platform, Pressable } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, Layout } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore, ToastType } from '../hooks/useToastStore';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';

export function ToastContainer() {
  const { toasts, hideToast } = useToastStore();
  const insets = useSafeAreaInsets();
  const { theme } = useShellTheme();

  const getIcon = (type: ToastType) => {
    const size = 20;
    switch (type) {
      case 'success': return <CheckCircle2 size={size} color="#10b981" />;
      case 'error': return <AlertCircle size={size} color="#ef4444" />;
      case 'warning': return <AlertCircle size={size} color="#f59e0b" />;
      default: return <Info size={size} color={theme.accent} />;
    }
  };

  const getBgColor = (type: ToastType) => {
    switch (type) {
      case 'success': return '#ecfdf5';
      case 'error': return '#fef2f2';
      case 'warning': return '#fffbeb';
      default: return theme.surface;
    }
  };

  return (
    <View style={[styles.container, { top: insets.top + 10 }]} pointerEvents="box-none">
      {toasts.map((toast) => (
        <Animated.View
          key={toast.id}
          entering={FadeInUp}
          exiting={FadeOutUp}
          layout={Layout.springify()}
          style={[
            styles.toast,
            { backgroundColor: getBgColor(toast.type), borderColor: theme.border }
          ]}
        >
          <View style={styles.icon}>{getIcon(toast.type)}</View>
          <Text style={[styles.message, { color: theme.text }]}>{toast.message}</Text>
          <Pressable onPress={() => hideToast(toast.id)} style={styles.close}>
            <X size={16} color={theme.textMuted} />
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 10000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
      web: {
        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
      }
    }),
  },
  icon: {
    marginRight: 10,
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  close: {
    padding: 4,
    marginLeft: 8,
  },
});
