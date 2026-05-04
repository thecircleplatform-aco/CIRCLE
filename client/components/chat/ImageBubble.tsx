import React from 'react';

import { ImageMessageBubble } from '../ImageMessageBubble';

type Props = React.ComponentProps<typeof ImageMessageBubble>;

export function ImageBubble(props: Props) {
  return <ImageMessageBubble {...props} />;
}

