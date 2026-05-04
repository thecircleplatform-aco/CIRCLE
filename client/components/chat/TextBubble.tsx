import React from 'react';

import { MessageBubble } from '../MessageBubble';

type Props = React.ComponentProps<typeof MessageBubble>;

export function TextBubble(props: Props) {
  return <MessageBubble {...props} />;
}

