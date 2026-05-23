import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ChatRowKind } from '../../hooks/useChatListPreferencesStore';
import { useSecureChatStore } from '../../hooks/useSecureChatStore';
import { useSecureChatScreenshot } from '../../hooks/useSecureChatScreenshot';
import { SecureChatLockScreen } from './SecureChatLockScreen';

type Props = {
  kind: ChatRowKind;
  listRowId: string;
  title: string;
  children: React.ReactNode;
};

/** Blocks children until secure chat is unlocked for this thread. */
export function SecureChatGate({ kind, listRowId, title, children }: Props) {
  const sessionVersion = useSecureChatStore((s) => s.sessionVersion);
  const isProtected = useSecureChatStore((s) => s.isProtected(kind, listRowId));
  const needsUnlock = useSecureChatStore((s) => s.needsUnlock(kind, listRowId));
  const getEntry = useSecureChatStore((s) => s.getEntry);
  const [localUnlocked, setLocalUnlocked] = useState(false);

  useEffect(() => {
    setLocalUnlocked(false);
  }, [kind, listRowId, sessionVersion]);

  const entry = getEntry(kind, listRowId);
  const { blurred } = useSecureChatScreenshot(
    isProtected && !localUnlocked,
    entry.screenshotPolicy,
    undefined
  );

  const showLock = isProtected && needsUnlock && !localUnlocked;

  if (!isProtected) {
    return <>{children}</>;
  }

  if (showLock) {
    return (
      <SecureChatLockScreen
        title={title}
        subtitle="Authenticate to open this protected conversation"
        kind={kind}
        listRowId={listRowId}
        onUnlocked={() => setLocalUnlocked(true)}
      />
    );
  }

  return (
    <View style={styles.wrap} key={`unlocked-${sessionVersion}`}>
      {blurred ? <View style={styles.blurOverlay} pointerEvents="none" /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  blurOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    zIndex: 9999,
  },
});
