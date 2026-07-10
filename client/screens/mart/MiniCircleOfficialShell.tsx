import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';

import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { MiniCirclePublisherRow } from '../../components/mart/MiniCirclePublisherRow';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCatalogItem, CircleCatalogKind } from '../../lib/circleCatalogApi';
import { miniCircleVisual } from '../../lib/martMiniCircleCatalog';
import type { VerificationStarVariant } from '../../lib/verificationStarTypes';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';

const FEATURE_BULLETS: Partial<Record<CircleCatalogKind, string[]>> = {
  rivenn_ai: [
    'Ask Rivenn for drafts, ideas, and coaching inside chat.',
    'Same AI coach as the emoji keyboard — now as its own circle.',
    'Context-aware help without leaving your conversations.',
  ],
  ghost_security: [
    'Ghost mode for sensitive threads — blur previews and lock access.',
    'Security tooling built into Circle, not a separate app.',
    'Protected chats stay on your device with Circle encryption.',
  ],
  ai_support: [
    'Circle AI Support available 24/7 for troubleshooting.',
    'Guided help for account, chats, and app features.',
    'Summaries and step-by-step fixes any time.',
  ],
  translator: [
    'Translate incoming messages in real time.',
    'Compose in any language from the chat bar.',
    'Works across DMs, groups, and circles.',
  ],
  web_console: [
    'Secure in-app browser with link scanning.',
    'Choose Web Console or your phone browser for every link.',
    'Fewer trackers and safer previews from chat links.',
  ],
  family: [
    'Private family circle with members and shared chat.',
    'Invite-only space for your household.',
    'Managed under your Circle account.',
  ],
  class_study: [
    'Run a class or study group with channels.',
    'Members, shared files, and study chat in one place.',
    'Education-focused private circle template.',
  ],
  circle_notes: [
    'Quick personal notes — ideas, lists, and to-dos.',
    'Separate from Saved Messages; for your own writing.',
    'Synced to your Circle account.',
  ],
  smart_reminders: [
    'Reminders tied to chats and circles.',
    'Never miss a follow-up from a conversation.',
    'Snooze and reschedule from one feed.',
  ],
  circle_broadcast: [
    'Official announcements from the Circle team.',
    'Everyone is subscribed — read updates and comment on posts.',
    'Powered by ACO Network.',
  ],
};

type Props = {
  kind: CircleCatalogKind;
  catalogItem?: CircleCatalogItem | null;
  installTitle?: string;
  onBack: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
};

export function MiniCircleOfficialShell({
  kind,
  catalogItem,
  installTitle,
  onBack,
  children,
  footer,
}: Props) {
  const { theme } = useShellTheme();
  const visual = miniCircleVisual(kind);
  const title = installTitle?.trim() || catalogItem?.title || visual.tag;
  const description = catalogItem?.description?.trim() || '';
  const publisherName =
    catalogItem?.publisherDisplayName?.trim() || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName;
  const verificationVariant = (catalogItem?.verificationVariant ||
    OFFICIAL_PUBLISHER_FALLBACK.verificationVariant) as VerificationStarVariant;
  const bullets = FEATURE_BULLETS[kind] ?? [];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft color={theme.icon} size={24} strokeWidth={2.2} />
        </Pressable>
        <MiniCircleRowAvatar kind={kind} size={44} borderColor={theme.border} />
        <View style={styles.headerText}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
            <ChannelVerifiedBadge size={18} variant={verificationVariant} />
          </View>
          <MiniCirclePublisherRow
            displayName={publisherName}
            verificationVariant={verificationVariant}
            compact
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.hero, { backgroundColor: visual.accentSoft, borderColor: theme.border }]}>
          <MiniCircleRowAvatar kind={kind} size={72} borderColor={theme.border} />
          <Text style={[styles.heroTag, { color: visual.accent }]}>{visual.tag}</Text>
          {description ? (
            <Text style={[styles.heroBody, { color: theme.text }]}>{description}</Text>
          ) : null}
        </View>

        {bullets.length > 0 ? (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>What you get</Text>
            {bullets.map((line) => (
              <View key={line} style={styles.bulletRow}>
                <View style={[styles.bulletDot, { backgroundColor: visual.accent }]} />
                <Text style={[styles.bulletText, { color: theme.textMuted }]}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {children}
      </ScrollView>

      {footer ? <View style={[styles.footer, { borderTopColor: theme.border }]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  scroll: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  hero: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  heroTag: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  heroBody: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
});
