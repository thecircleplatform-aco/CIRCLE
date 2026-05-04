import React from 'react';

import { VoiceMessageBubble } from '../VoiceMessageBubble';

type Props = React.ComponentProps<typeof VoiceMessageBubble>;

export function VoiceBubble(props: Props) {
  return <VoiceMessageBubble {...props} />;
}

