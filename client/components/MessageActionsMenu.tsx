import React from 'react';
import { MessageContextMenu, type MessageMenuItem } from './MessageContextMenu';

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  items: MessageMenuItem[];
  onClose: () => void;
};

export function MessageActionsMenu(props: Props) {
  return <MessageContextMenu {...props} />;
}
