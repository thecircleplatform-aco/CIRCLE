import { Bookmark, ShoppingBag } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  variant: 'saved' | 'needs_install';
  loading?: boolean;
  onDismiss: () => void;
  onViewSaved: () => void;
  onGetCircle?: () => void;
  onExploreMart?: () => void;
};

export function SaveMessageFeedbackSheet({
  visible,
  variant,
  loading = false,
  onDismiss,
  onViewSaved,
  onGetCircle,
  onExploreMart,
}: Props) {
  const { theme } = useShellTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={loading ? undefined : onDismiss}>
        <Pressable
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.iconWrap, { backgroundColor: theme.accentSoft }]}>
            <Bookmark color={theme.accent} size={28} strokeWidth={2.2} />
          </View>

          {variant === 'saved' ? (
            <>
              <Text style={[styles.title, { color: theme.text }]}>Message saved</Text>
              <Text style={[styles.body, { color: theme.textMuted }]}>
                This message is in your Saved Messages circle.
              </Text>
              <Pressable
                onPress={onViewSaved}
                disabled={loading}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.accent, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Text style={styles.primaryBtnText}>View in Saved Messages</Text>
              </Pressable>
              <Pressable onPress={onDismiss} style={styles.textBtn}>
                <Text style={[styles.textBtnLabel, { color: theme.textMuted }]}>Done</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: theme.text }]}>Get Saved Messages</Text>
              <Text style={[styles.body, { color: theme.textMuted }]}>
                Install the free Saved Messages circle from Mart to save messages from any chat.
              </Text>
              <Pressable
                onPress={onGetCircle}
                disabled={loading || !onGetCircle}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.accent, opacity: pressed || loading ? 0.9 : 1 },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Get free — save this message</Text>
                )}
              </Pressable>
              <Pressable
                onPress={onExploreMart}
                disabled={loading || !onExploreMart}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.card,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <ShoppingBag color={theme.icon} size={18} strokeWidth={2.2} />
                <Text style={[styles.secondaryBtnText, { color: theme.text }]}>Explore Mart</Text>
              </Pressable>
              <Pressable onPress={onDismiss} disabled={loading} style={styles.textBtn}>
                <Text style={[styles.textBtnLabel, { color: theme.textMuted }]}>Not now</Text>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 14,
    alignItems: 'center',
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 18,
  },
  primaryBtn: {
    alignSelf: 'stretch',
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    alignSelf: 'stretch',
    minHeight: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  textBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  textBtnLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
