import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { CircleAlertButton } from '../hooks/useCircleAlertStore';
import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  buttons: CircleAlertButton[];
  busy?: boolean;
  onDismiss: () => void;
};

export function CircleAlertModal({
  visible,
  title,
  message,
  buttons,
  busy = false,
  onDismiss,
}: Props) {
  const { theme, mode } = useShellTheme();
  const dark = mode === 'dark';

  const handlePress = useCallback(
    (btn: CircleAlertButton) => {
      if (busy) return;
      onDismiss();
      btn.onPress?.();
    },
    [busy, onDismiss]
  );

  const singleButton = buttons.length === 1;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          accessibilityRole="button"
          accessibilityLabel="Dismiss alert"
          disabled={busy}
          onPress={onDismiss}
        />
        <View
          style={[
            styles.card,
            {
              backgroundColor: dark ? '#111111' : '#ffffff',
              borderColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)',
            },
          ]}
        >
          <View style={[styles.accentBar, { backgroundColor: theme.accent }]} />
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {message ? (
            <Text style={[styles.message, { color: theme.textMuted }]}>{message}</Text>
          ) : null}
          <View style={[styles.actions, singleButton && styles.actionsSingle]}>
            {buttons.map((btn, index) => {
              const style = btn.style ?? 'default';
              const isDestructive = style === 'destructive';
              const isCancel = style === 'cancel';
              return (
                <Pressable
                  key={`${btn.text}-${index}`}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => handlePress(btn)}
                  style={({ pressed }) => [
                    styles.btn,
                    singleButton && styles.btnSingle,
                    isCancel && {
                      borderColor: theme.border,
                      backgroundColor: dark ? '#1a1a1a' : theme.surface2,
                      borderWidth: StyleSheet.hairlineWidth,
                    },
                    !isCancel &&
                      !isDestructive && {
                        backgroundColor: theme.accent,
                      },
                    isDestructive && styles.btnDestructive,
                    pressed && !busy && styles.pressed,
                    busy && styles.disabled,
                  ]}
                >
                  {busy && index === buttons.length - 1 ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text
                      style={[
                        styles.btnText,
                        isCancel && { color: theme.text },
                        !isCancel && !isDestructive && styles.btnTextPrimary,
                        isDestructive && styles.btnTextDestructive,
                      ]}
                    >
                      {btn.text}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  accentBar: {
    height: 3,
    width: '100%',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.2,
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  actionsSingle: {
    flexDirection: 'column',
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnSingle: {
    flex: 0,
    width: '100%',
  },
  btnDestructive: {
    backgroundColor: '#dc2626',
  },
  btnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  btnTextPrimary: {
    color: '#ffffff',
  },
  btnTextDestructive: {
    color: '#ffffff',
  },
  pressed: { opacity: 0.9 },
  disabled: { opacity: 0.65 },
});
