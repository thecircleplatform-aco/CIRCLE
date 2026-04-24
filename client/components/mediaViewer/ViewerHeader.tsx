import { X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  senderName: string;
  subtitle: string;
  imageIndex?: number;
  imageTotal?: number;
  onClose: () => void;
  /** Larger hit area on mobile */
  compact?: boolean;
};

function IconGlyph({ children }: { children: React.ReactNode }) {
  return <View style={styles.glyph}>{children}</View>;
}

export function ViewerHeader({
  senderName,
  subtitle,
  imageIndex,
  imageTotal,
  onClose,
  compact,
}: Props) {
  const count =
    imageTotal && imageTotal > 1 && imageIndex
      ? ` · ${imageIndex} / ${imageTotal}`
      : '';
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View style={styles.meta}>
        <Text style={styles.name} numberOfLines={1}>
          {senderName}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {subtitle}
          {count}
        </Text>
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close viewer"
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
      >
        <IconGlyph>
          <X color="#f8fafc" size={compact ? 26 : 24} strokeWidth={2} />
        </IconGlyph>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  rowCompact: {
    paddingTop: 4,
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.2,
  },
  sub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(248, 250, 252, 0.72)',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  pressed: {
    opacity: 0.7,
  },
  glyph: {
    pointerEvents: 'none',
  },
});
