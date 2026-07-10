import React, { useCallback, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { ChatListMessage } from '@/lib/circleMessagesApi';

import { DeleteDustGhostBubble, type DeleteDustGhostBubbleProps } from './DeleteDustGhostBubble';
import { MessageDeleteDustSweep, MESSAGE_DELETE_DUST_MS } from './MessageDeleteDustSweep';

type Props = {
  children: React.ReactNode;
  dustSnapshot?: ChatListMessage | null;
  dustPhase?: 'reveal' | 'hide';
  direction?: 'ltr' | 'rtl';
  onDustComplete?: () => void;
  durationMs?: number;
  darkMode?: boolean;
  ghostBubbleProps: Omit<DeleteDustGhostBubbleProps, 'snapshot' | 'children'>;
  ghostContent?: React.ReactNode;
};

/** Dissolves a full bubble clone on top while the live bubble shows underneath. */
export function MessageBubbleDustHost({
  children,
  dustSnapshot = null,
  dustPhase = 'reveal',
  direction = 'ltr',
  onDustComplete,
  durationMs = MESSAGE_DELETE_DUST_MS,
  darkMode = false,
  ghostBubbleProps,
  ghostContent,
}: Props) {
  const [hostSize, setHostSize] = useState({ width: 0, height: 0 });

  const onHostLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width < 1 || height < 1) return;
    const nw = Math.round(width);
    const nh = Math.round(height);
    setHostSize((prev) => (prev.width !== nw || prev.height !== nh ? { width: nw, height: nh } : prev));
  }, []);

  if (!dustSnapshot) {
    return <>{children}</>;
  }

  const animationKey = `${dustSnapshot.id}:${dustPhase}`;

  return (
    <View style={styles.host} onLayout={onHostLayout}>
      <View style={styles.underneath}>{children}</View>
      {hostSize.width > 0 ? (
        <MessageDeleteDustSweep
          active
          animationKey={animationKey}
          measuredWidth={hostSize.width}
          measuredHeight={hostSize.height}
          direction={direction}
          durationMs={durationMs}
          darkMode={darkMode}
          onComplete={onDustComplete}
        >
          <DeleteDustGhostBubble snapshot={dustSnapshot} {...ghostBubbleProps}>
            {ghostContent}
          </DeleteDustGhostBubble>
        </MessageDeleteDustSweep>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'relative',
    alignSelf: 'stretch',
    maxWidth: '100%',
  },
  underneath: {
    zIndex: 1,
  },
});
