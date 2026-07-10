import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StudioHeroEmoji } from './StudioHeroEmoji';
import { CircleStudioWizardHandlePanel } from './CircleStudioWizardHandlePanel';
import { CircleStudioWizardProgressPanel } from './CircleStudioWizardProgressPanel';
import { CircleStudioWizardTypingSlot } from './CircleStudioWizardTypingSlot';
import {
  formatWizardDraftDisplay,
  getWizardProgressFields,
  getWizardStepPrompt,
  isWizardFormStep,
  publicWizardTypingActive,
  publicWizardTypingPlaceholder,
} from '../../lib/circleStudioPublicWizard';
import { CircleStudioCircleCertificatePanel } from './CircleStudioCircleCertificatePanel';
import { CircleStudioStatsPanel } from './CircleStudioStatsPanel';
import { CircleStudioWizardApprovedPanel } from './CircleStudioWizardApprovedPanel';
import { CircleStudioWizardCountdownPanel } from './CircleStudioWizardCountdownPanel';
import { CircleStudioWizardDashboardPanel } from './CircleStudioWizardDashboardPanel';
import { StudioActionGrid } from './StudioActionGrid';
import { ChatBubbleWithTail } from '@/src/chat-kit/bubbles/ChatBubbleWithTail';
import { MessageBubbleFooterBar } from '../chat/MessageBubbleFooterBar';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';
import type { CircleStudioCard } from '../../lib/circleStudioBot';
import type { PublicCircleWizardState } from '../../lib/circleStudioPublicWizard';

type Props = {
  card: CircleStudioCard;
  timeLabel: string;
  darkMode?: boolean;
  bubbleTokens: {
    incomingBg: string;
    incomingBorder: string;
    textIncoming: string;
    metaIncoming: string;
    metaOutgoing: string;
  };
  maxWidth: number;
  userId?: string | null;
  wizardState?: PublicCircleWizardState | null;
  composerDraft?: string;
  isLiveWizardCard?: boolean;
  onWizardCountdownDone?: () => void;
  onOpenExploreCircle?: (slug: string) => void;
  onAction: (command: string) => void;
};

export function CircleStudioCardBubble({
  card,
  timeLabel,
  darkMode = false,
  bubbleTokens,
  maxWidth,
  userId,
  wizardState,
  composerDraft = '',
  isLiveWizardCard = false,
  onWizardCountdownDone,
  onOpenExploreCircle,
  onAction,
}: Props) {
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const isReviewWizard = card.variant === 'wizard' && card.wizardStep === 'review';
  const showProgress =
    card.variant === 'wizard' && card.wizardStep && wizardState && isWizardFormStep(card.wizardStep);
  const progressFields = wizardState && showProgress ? getWizardProgressFields(wizardState) : [];
  const stepPrompt =
    card.wizardStep && wizardState ? getWizardStepPrompt(card.wizardStep) : card.body;
  const isHandleStep = card.variant === 'wizard' && card.wizardStep === 'handle';
  const showTypingSlot =
    card.variant === 'wizard' && card.wizardStep && publicWizardTypingActive(card.wizardStep);
  const typingValue =
    isLiveWizardCard && card.wizardStep
      ? formatWizardDraftDisplay(card.wizardStep, composerDraft)
      : '';

  const bodyContent = (() => {
    if (card.variant === 'stats' && userId) {
      return <CircleStudioStatsPanel userId={userId} darkMode={darkMode} />;
    }
    if (card.variant === 'certificate') {
      return (
        <>
          <Text style={[styles.certLead, { color: muted }]}>{card.body}</Text>
          <CircleStudioCircleCertificatePanel darkMode={darkMode} />
        </>
      );
    }
    if (card.variant === 'wizard' && wizardState) {
      if (card.wizardStep === 'pending') {
        const submittedFields = getWizardProgressFields(wizardState).map((f) => ({
          ...f,
          done: true,
          current: false,
        }));
        return (
          <>
            <CircleStudioWizardCountdownPanel
              state={wizardState}
              darkMode={darkMode}
              onComplete={onWizardCountdownDone}
            />
            <CircleStudioWizardProgressPanel
              fields={submittedFields}
              darkMode={darkMode}
              showHeaderPfp
              pfpUrl={wizardState.iconUrl}
              circleName={wizardState.name}
            />
          </>
        );
      }
      if (card.wizardStep === 'approved') {
        return (
          <CircleStudioWizardApprovedPanel
            state={wizardState}
            darkMode={darkMode}
            onOpenInExplore={onOpenExploreCircle}
          />
        );
      }
      if (card.wizardStep === 'dashboard') {
        return <CircleStudioWizardDashboardPanel state={wizardState} darkMode={darkMode} />;
      }
      if (showProgress) {
        return (
          <>
            <Text style={[styles.body, { color: muted }]}>{stepPrompt}</Text>
            <CircleStudioWizardProgressPanel
              fields={progressFields}
              darkMode={darkMode}
              showHeaderPfp={Boolean(wizardState.iconUrl && wizardState.step !== 'pfp')}
              pfpUrl={wizardState.iconUrl}
              circleName={wizardState.name}
            />
          </>
        );
      }
    }
    return (
      <Text style={[isReviewWizard ? styles.reviewBody : styles.body, { color: muted }]}>{card.body}</Text>
    );
  })();

  return (
    <View style={[styles.wrap, { maxWidth, width: maxWidth }]}>
      <ChatBubbleWithTail
        side="incoming"
        backgroundColor={bubbleTokens.incomingBg}
        borderColor={bubbleTokens.incomingBorder}
        maxWidth={maxWidth}
        showTail
        style={[styles.bubbleFlat, styles.bubbleFullWidth, CHAT_BUBBLE_WEB_FLAT]}
      >
        {card.showHero ? (
          <View style={styles.heroRow}>
            <StudioHeroEmoji size={58} />
          </View>
        ) : null}
        <Text style={[styles.title, { color: bubbleTokens.textIncoming }]}>{card.title}</Text>
        {bodyContent}
        <MessageBubbleFooterBar
          time={timeLabel}
          isOutgoing={false}
          darkMode={darkMode}
          metaIncomingColor={bubbleTokens.metaIncoming}
          metaOutgoingColor={bubbleTokens.metaOutgoing}
        />
        {showTypingSlot ? (
          <CircleStudioWizardTypingSlot
            placeholder={publicWizardTypingPlaceholder(card.wizardStep!)}
            value={typingValue}
            darkMode={darkMode}
            active={isLiveWizardCard}
          />
        ) : null}
        {isHandleStep && isLiveWizardCard && userId && wizardState ? (
          <CircleStudioWizardHandlePanel
            draft={composerDraft}
            circleName={wizardState.name}
            userId={userId}
            darkMode={darkMode}
            onPick={(slug) => onAction(`#wizard_handle:${slug}`)}
          />
        ) : null}
      </ChatBubbleWithTail>

      <StudioActionGrid
        actions={card.actions}
        bottomActions={card.bottomActions}
        darkMode={darkMode}
        layout="grid"
        onAction={onAction}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    gap: 10,
  },
  bubbleFlat: { overflow: 'hidden' },
  bubbleFullWidth: { width: '100%' },
  heroRow: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.12,
    marginBottom: 6,
    textAlign: 'center',
  },
  body: {
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  certLead: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  reviewBody: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '500',
    textAlign: 'left',
    paddingHorizontal: 4,
    alignSelf: 'stretch',
  },
});
