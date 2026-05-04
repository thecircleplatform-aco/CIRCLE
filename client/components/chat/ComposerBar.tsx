import React, { forwardRef } from 'react';

import { ChatComposer, type ChatComposerProps, type ChatComposerRef } from '../ChatComposer';

export const ComposerBar = forwardRef<ChatComposerRef, ChatComposerProps>(function ComposerBar(
  props,
  ref
) {
  return <ChatComposer ref={ref} {...props} />;
});

