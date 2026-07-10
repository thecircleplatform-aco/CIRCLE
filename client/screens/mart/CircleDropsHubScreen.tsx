import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CircleDropsPanel } from '../../components/circle/CircleDropsPanel';
import { MiniCircleOfficialShell } from './MiniCircleOfficialShell';
import type { CircleCatalogItem } from '../../lib/circleCatalogApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  circleId: string;
  circleSlug: string;
  circleTitle: string;
  viewerIsAdmin?: boolean;
  isMember?: boolean;
  onBack: () => void;
  onOpenChat?: (slugOrId: string) => void;
  catalogItem?: CircleCatalogItem | null;
};

export default function CircleDropsHubScreen({
  circleId,
  circleSlug,
  circleTitle,
  viewerIsAdmin = false,
  isMember = true,
  onBack,
  onOpenChat,
  catalogItem,
}: Props) {
  const { theme, mode } = useShellTheme();

  const openChat = useCallback(() => {
    onOpenChat?.(circleSlug || circleId);
  }, [circleId, circleSlug, onOpenChat]);

  return (
    <MiniCircleOfficialShell
      kind="circle_manager"
      catalogItem={catalogItem}
      installTitle={`${circleTitle} Drops`}
      onBack={onBack}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['bottom']}>
        <View style={styles.body}>
          <CircleDropsPanel
            circleId={circleId}
            circleSlug={circleSlug}
            circleTitle={circleTitle}
            isMember={isMember}
            viewerIsAdmin={viewerIsAdmin}
            onOpenChat={onOpenChat ? openChat : undefined}
            embedded={false}
          />
        </View>
      </SafeAreaView>
    </MiniCircleOfficialShell>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 12, paddingTop: 8 },
});
