import React from 'react';
import { View, StyleSheet } from 'react-native';

import { useVoiceTranscription } from '../../hooks/useVoiceTranscription';
import { VideoMessageBubble } from '../VideoMessageBubble';
import { VoiceTranscriptPanel } from '../voice/VoiceTranscriptPanel';
import type { VoiceTranscriptMeta } from '../../lib/voiceTranscriptionTypes';

type VideoProps = React.ComponentProps<typeof VideoMessageBubble>;

type Props = VideoProps & {
  messageId: string;
  voiceTranscript?: string;
  voiceTranscriptMeta?: VoiceTranscriptMeta;
  transcriptionUserId?: string | null;
  transcriptionChatId?: string | null;
  preferredLang?: string;
  outgoing?: boolean;
};

export function VideoBubble({
  messageId,
  voiceTranscript,
  voiceTranscriptMeta,
  transcriptionUserId,
  transcriptionChatId,
  preferredLang = 'en',
  outgoing = false,
  ...videoProps
}: Props) {
  const tx = useVoiceTranscription({
    userId: transcriptionUserId ?? null,
    chatId: transcriptionChatId ?? null,
    messageId,
    voiceTranscript,
    voiceTranscriptMeta,
    preferredLang,
    voiceMedia: videoProps.uri
      ? { mimeType: 'video/mp4', mediaUrl: videoProps.uri }
      : undefined,
    pollWhileProcessing: Boolean(transcriptionUserId && transcriptionChatId),
  });

  const hasTranslation = Boolean(tx.meta?.translations?.[preferredLang]?.trim());

  return (
    <View style={styles.wrap}>
      <VideoMessageBubble {...videoProps} />
      {transcriptionUserId && transcriptionChatId ? (
        <VoiceTranscriptPanel
          outgoing={outgoing}
          expanded={tx.expanded}
          onToggleExpanded={tx.toggleExpanded}
          displayText={tx.displayText}
          mode={tx.mode}
          onModeChange={tx.setMode}
          processing={tx.processing}
          statusLine={tx.statusLine}
          busy={tx.busy}
          error={tx.error}
          showAiBadge={tx.showAiBadge}
          detectedLanguage={tx.detectedLanguage}
          onTranslate={() => void tx.requestTranslate()}
          onRetry={() => void tx.requestTranscription()}
          summary={tx.summary}
          keyPoints={tx.keyPoints}
          hasTranslation={hasTranslation}
        />
      ) : voiceTranscript?.trim() ? (
        <VoiceTranscriptPanel
          outgoing={outgoing}
          expanded
          onToggleExpanded={() => {}}
          displayText={voiceTranscript}
          mode="enhanced"
          onModeChange={() => {}}
          processing={false}
          statusLine=""
          busy={false}
          error={null}
          showAiBadge={false}
          onTranslate={() => {}}
          hasTranslation={false}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minWidth: 0,
  },
});
