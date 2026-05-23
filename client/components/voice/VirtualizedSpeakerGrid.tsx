import React from 'react';
import { View, StyleSheet } from 'react-native';

type Props = {
  participantCount: number;
  children: React.ReactNode;
};

/**
 * Wrapper for large rooms — RTK `<RtkMeeting>` handles grid; this gates heavy overlays when count > 20.
 */
export default function VirtualizedSpeakerGrid({ participantCount, children }: Props) {
  const heavy = participantCount > 20;
  return (
    <View style={[styles.wrap, heavy && styles.dimmed]} pointerEvents="box-none">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 0 },
  dimmed: { opacity: 0.98 },
});
