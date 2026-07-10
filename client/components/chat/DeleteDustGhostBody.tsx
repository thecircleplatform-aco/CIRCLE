import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ChatListMessage } from '@/lib/circleMessagesApi';

type Props = {
  snapshot: ChatListMessage;
};

/** Lightweight ghost of the pre-delete message for the dust sweep overlay. */
export function DeleteDustGhostBody({ snapshot }: Props) {
  if (snapshot.kind === 'text' || snapshot.kind == null) {
    const text = typeof snapshot.text === 'string' ? snapshot.text.trim() : '';
    if (!text) {
      return <Text style={styles.muted}>Message</Text>;
    }
    return (
      <Text style={styles.body} numberOfLines={12}>
        {text}
      </Text>
    );
  }

  if (snapshot.kind === 'image' || snapshot.kind === 'image_pending') {
    return <Text style={styles.muted}>Photo</Text>;
  }
  if (snapshot.kind === 'voice' || snapshot.kind === 'voice_pending') {
    return <Text style={styles.muted}>Voice message</Text>;
  }
  if (snapshot.kind === 'video' || snapshot.kind === 'video_pending') {
    return <Text style={styles.muted}>Video</Text>;
  }
  if (snapshot.kind === 'poll') {
    return <Text style={styles.muted}>Poll</Text>;
  }

  return (
    <View>
      <Text style={styles.muted}>Message</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    fontSize: 15,
    lineHeight: 20,
    color: '#0f172a',
  },
  muted: {
    fontSize: 15,
    lineHeight: 20,
    color: '#64748b',
    fontStyle: 'italic',
  },
});
