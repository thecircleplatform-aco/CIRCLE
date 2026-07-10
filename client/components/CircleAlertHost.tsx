import React from 'react';

import { CircleAlertModal } from './CircleAlertModal';
import { useCircleAlertStore } from '../hooks/useCircleAlertStore';

export function CircleAlertHost() {
  const visible = useCircleAlertStore((s) => s.visible);
  const title = useCircleAlertStore((s) => s.title);
  const message = useCircleAlertStore((s) => s.message);
  const buttons = useCircleAlertStore((s) => s.buttons);
  const dismiss = useCircleAlertStore((s) => s.dismiss);

  return (
    <CircleAlertModal
      visible={visible}
      title={title}
      message={message}
      buttons={buttons}
      onDismiss={dismiss}
    />
  );
}
