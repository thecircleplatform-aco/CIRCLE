import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CircleHelp } from 'lucide-react-native';

const READ_SUMMARY_HINT =
  'Based on each member’s read position in this chat — not a precise per-message receipt.';

export type ReadSummarySheetHeaderProps = {
  darkMode: boolean;
};

export function ReadSummarySheetHeader({ darkMode }: ReadSummarySheetHeaderProps) {
  const [hintOpen, setHintOpen] = useState(false);
  const iconColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <View style={styles.readSummaryTitleRow}>
      <Pressable
        hitSlop={12}
        style={styles.readSummaryHelpHit}
        onPress={
          Platform.OS !== 'web'
            ? () => Alert.alert('Seen by (approx.)', READ_SUMMARY_HINT)
            : undefined
        }
        onHoverIn={Platform.OS === 'web' ? () => setHintOpen(true) : undefined}
        onHoverOut={Platform.OS === 'web' ? () => setHintOpen(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel="What does Seen by mean?"
        accessibilityHint={READ_SUMMARY_HINT}
      >
        <CircleHelp size={18} color={iconColor} strokeWidth={2.2} />
      </Pressable>
      <Text
        style={[styles.readSummaryTitle, darkMode && styles.readSummaryTitleDark, styles.readSummaryTitleInRow]}
      >
        Seen by (approx.)
      </Text>
      {hintOpen && Platform.OS === 'web' ? (
        <View
          style={[styles.readSummaryTooltip, darkMode && styles.readSummaryTooltipDark]}
          pointerEvents="none"
        >
          <Text style={[styles.readSummaryTooltipText, darkMode && styles.readSummaryTooltipTextDark]}>
            {READ_SUMMARY_HINT}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  readSummaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    position: 'relative',
    zIndex: 2,
  },
  readSummaryHelpHit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  readSummaryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
    flex: 1,
  },
  readSummaryTitleInRow: {
    marginBottom: 0,
  },
  readSummaryTitleDark: {
    color: '#f1f5f9',
  },
  readSummaryTooltip: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    zIndex: 20,
    ...Platform.select({
      web: {
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
      },
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      },
    }),
  },
  readSummaryTooltipDark: {
    backgroundColor: '#334155',
    borderColor: '#475569',
  },
  readSummaryTooltipText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
  readSummaryTooltipTextDark: {
    color: '#e2e8f0',
  },
});
