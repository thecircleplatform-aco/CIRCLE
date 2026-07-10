import { forwardRef } from 'react';

import { ChatComposerKit, type ChatComposerProps, type ChatComposerRef } from '@/src/chat-kit/composer/ChatComposerKit';

/** Thread composer — backed by `ChatComposerKit`. */
export const ComposerBar = forwardRef<ChatComposerRef, ChatComposerProps>(function ComposerBar(
  props,
  ref
) {
  return <ChatComposerKit ref={ref} {...props} />;
});
