import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { MessageReadSummaryReader } from '../../../lib/circleMessagesApi';
import { sanitizePublicMediaUrl } from '../../../lib/sanitizeMediaUrl';
import { ReadSummarySheetHeader } from './ReadSummarySheetHeader';

export type ReadSummarySheetData = {
  messageId: string;
  loading: boolean;
  readers: MessageReadSummaryReader[];
  error: string | null;
};

export type ReadSummarySheetProps = {
  visible: boolean;
  sheet: ReadSummarySheetData | null;
  darkMode: boolean;
  onClose: () => void;
};

export function ReadSummarySheet({ visible, sheet, darkMode, onClose }: ReadSummarySheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.readSummaryBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.readSummaryCard, darkMode && styles.readSummaryCardDark]}
          onPress={(e) => e.stopPropagation()}
        >
          <ReadSummarySheetHeader darkMode={darkMode} />
          {sheet?.loading ? (
            <Text style={[styles.readSummaryBody, darkMode && styles.readSummaryBodyDark]}>Loading…</Text>
          ) : sheet?.error ? (
            <Text style={styles.readSummaryError}>{sheet.error}</Text>
          ) : sheet && sheet.readers.length === 0 ? (
            <Text style={[styles.readSummaryBody, darkMode && styles.readSummaryBodyDark]}>
              No other members yet, or nobody’s read cursor has reached this message.
            </Text>
          ) : (
            <ScrollView style={styles.readSummaryList} keyboardShouldPersistTaps="handled">
              {(sheet?.readers ?? []).map((r) => {
                const uri = r.avatarUrl ? sanitizePublicMediaUrl(r.avatarUrl) : null;
                return (
                  <View key={r.userId} style={styles.readSummaryRow}>
                    {uri ? (
                      <Image source={{ uri }} style={styles.readSummaryAvatar} />
                    ) : (
                      <View style={[styles.readSummaryAvatar, styles.readSummaryAvatarFallback]}>
                        <Text style={styles.readSummaryAvatarLetter}>
                          {(r.displayName || '?').trim().charAt(0).toUpperCase() || '?'}
                        </Text>
                      </View>
                    )}
                    <Text
                      style={[styles.readSummaryName, darkMode && styles.readSummaryNameDark]}
                      selectable={false}
                    >
                      {r.displayName}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          )}
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.readSummaryCloseBtn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Text style={styles.readSummaryCloseBtnText}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  readSummaryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  readSummaryCard: {
    maxHeight: '70%',
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 18,
  },
  readSummaryCardDark: {
    backgroundColor: '#1e293b',
  },
  readSummaryBody: {
    fontSize: 14,
    color: '#475569',
  },
  readSummaryBodyDark: {
    color: '#cbd5e1',
  },
  readSummaryError: {
    fontSize: 14,
    color: '#b91c1c',
    marginTop: 4,
  },
  readSummaryList: {
    maxHeight: 280,
  },
  readSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8f0',
  },
  readSummaryAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  readSummaryAvatarFallback: {
    backgroundColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readSummaryAvatarLetter: {
    color: '#f8fafc',
    fontWeight: '800',
    fontSize: 14,
  },
  readSummaryName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
  readSummaryNameDark: {
    color: '#e2e8f0',
  },
  readSummaryCloseBtn: {
    marginTop: 14,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: '#0ea5e9',
  },
  readSummaryCloseBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
});
