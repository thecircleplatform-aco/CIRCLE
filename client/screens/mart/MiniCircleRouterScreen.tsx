import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { MiniCircleOfficialShell } from './MiniCircleOfficialShell';
import SaveMessageCircleScreen from './SaveMessageCircleScreen';
import PinnedMessageCircleScreen from './PinnedMessageCircleScreen';
import RivennMiniCircleScreen from './RivennMiniCircleScreen';
import CircleDropsAdminHubScreen from './CircleDropsAdminHubScreen';
import CircleStudioMiniCircleScreen from './CircleStudioMiniCircleScreen';
import CircleOfficialMiniCircleScreen from './CircleOfficialMiniCircleScreen';
import type { ChatScreenProps } from '../ChatScreen';
import type { OpenChatAtMessagePayload } from './SaveMessageCircleScreen';
import {
  fetchCircleCatalogApi,
  fetchMyCircleInstallsApi,
  type CircleCatalogItem,
  type CircleCatalogKind,
  type CircleInstall,
} from '../../lib/circleCatalogApi';
import {
  FALLBACK_MART_MINI_CIRCLES,
} from '../../lib/martMiniCircleAssets';
import { aiAssistantTargetFromMiniKind, isMartRivennCanvasKind } from '../../lib/miniCircleRoutes';
import { prepareChatApiSession } from '../../lib/circleSession';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  kind: CircleCatalogKind;
  onBack: () => void;
  onOpenChatAtMessage?: (payload: OpenChatAtMessagePayload) => void;
  onOpenMessageThread?: ChatScreenProps['onOpenMessageThread'];
  onOpenPrivateCircle?: (privateCircleId: string) => void;
  onOpenAiSupport?: () => void;
  onOpenAiAssistantChat?: (targetId: string) => void;
  onOpenExploreCircle?: (slug: string) => void;
  onOpenChat?: (slugOrId: string) => void;
};

export default function MiniCircleRouterScreen({
  kind,
  onBack,
  onOpenChatAtMessage,
  onOpenMessageThread,
  onOpenPrivateCircle,
  onOpenAiSupport,
  onOpenAiAssistantChat,
  onOpenExploreCircle,
  onOpenChat,
}: Props) {
  const { theme } = useShellTheme();
  const [catalogItem, setCatalogItem] = useState<CircleCatalogItem | null>(null);
  const [install, setInstall] = useState<CircleInstall | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await prepareChatApiSession();
      const [catalog, installs] = await Promise.all([
        fetchCircleCatalogApi(s.userId).catch(() => []),
        fetchMyCircleInstallsApi(s.userId).catch(() => []),
      ]);
      const item =
        catalog.find((c) => c.kind === kind) ??
        FALLBACK_MART_MINI_CIRCLES.find((c) => c.kind === kind) ??
        null;
      setCatalogItem(item);
      setInstall(installs.find((i) => i.kind === kind) ?? null);
    } catch {
      setCatalogItem(FALLBACK_MART_MINI_CIRCLES.find((c) => c.kind === kind) ?? null);
      setInstall(null);
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void load();
  }, [load]);

  const aiTarget =
    kind === 'rivenn_ai' ? null : aiAssistantTargetFromMiniKind(kind, { mart: true });

  useEffect(() => {
    if (!aiTarget || !onOpenAiAssistantChat) return;
    onOpenAiAssistantChat(aiTarget);
  }, [aiTarget, onOpenAiAssistantChat]);

  if (kind === 'rivenn_ai') {
    return <RivennMiniCircleScreen onBack={onBack} catalogItem={catalogItem} />;
  }

  if (kind === 'circle_manager') {
    return (
      <CircleDropsAdminHubScreen
        onBack={onBack}
        catalogItem={catalogItem}
        onOpenChat={onOpenChat}
      />
    );
  }

  if (kind === 'circle_studio') {
    return <CircleStudioMiniCircleScreen onBack={onBack} catalogItem={catalogItem} onOpenExploreCircle={onOpenExploreCircle} />;
  }

  if (kind === 'circle_broadcast') {
    return (
      <CircleOfficialMiniCircleScreen
        onBack={onBack}
        catalogItem={catalogItem}
        onOpenMessageThread={onOpenMessageThread}
      />
    );
  }

  if (aiTarget && onOpenAiAssistantChat) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  if (kind === 'save_messages') {
    return <SaveMessageCircleScreen onBack={onBack} onOpenChatAtMessage={onOpenChatAtMessage} />;
  }

  if (kind === 'pinned_messages') {
    return <PinnedMessageCircleScreen onBack={onBack} onOpenMessageThread={onOpenMessageThread} catalogItem={catalogItem} />;
  }

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  const installTitle = install?.title?.trim() || undefined;

  if ((kind === 'family' || kind === 'class_study') && install?.privateCircleId && onOpenPrivateCircle) {
    return (
      <MiniCircleOfficialShell kind={kind} catalogItem={catalogItem} installTitle={installTitle} onBack={onBack}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Your circle is ready</Text>
          <Text style={[styles.cardBody, { color: theme.textMuted }]}>
            Open your {kind === 'family' ? 'family' : 'class'} hub to chat with members and manage the space.
          </Text>
          <Text
            onPress={() => onOpenPrivateCircle(install.privateCircleId!)}
            style={[styles.link, { color: theme.accent }]}
          >
            Open {installTitle || catalogItem?.title}
          </Text>
        </View>
      </MiniCircleOfficialShell>
    );
  }

  if (kind === 'ai_support' && onOpenAiSupport) {
    return (
      <MiniCircleOfficialShell kind={kind} catalogItem={catalogItem} onBack={onBack}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Start AI Support</Text>
          <Text style={[styles.cardBody, { color: theme.textMuted }]}>
            Open the full Circle AI Support chat for troubleshooting and guided help.
          </Text>
          <Text onPress={onOpenAiSupport} style={[styles.link, { color: theme.accent }]}>
            Open AI Support 24/7
          </Text>
        </View>
      </MiniCircleOfficialShell>
    );
  }

  return <MiniCircleOfficialShell kind={kind} catalogItem={catalogItem} installTitle={installTitle} onBack={onBack} />;
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  link: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
  },
});
