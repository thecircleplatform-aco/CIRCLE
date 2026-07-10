import { Alert } from 'react-native';

export type MessageDeleteChoice = 'for_me' | 'for_everyone' | 'for_specific';

type Options = {
  canDeleteForMe: boolean;
  canDeleteForEveryone: boolean;
  canDeleteForSpecificMembers?: boolean;
  /** Moderator removing another member's message in a group/circle. */
  isModeratorDelete?: boolean;
};

/** Telegram-style delete picker. */
export function promptMessageDeleteChoice(options: Options): Promise<MessageDeleteChoice | null> {
  const {
    canDeleteForMe,
    canDeleteForEveryone,
    canDeleteForSpecificMembers,
    isModeratorDelete,
  } = options;
  if (!canDeleteForMe && !canDeleteForEveryone && !canDeleteForSpecificMembers) {
    return Promise.resolve(null);
  }

  const everyoneLabel = isModeratorDelete ? 'Delete for all members' : 'Delete for everyone';

  return new Promise((resolve) => {
    const buttons: {
      text: string;
      style?: 'destructive' | 'cancel';
      onPress: () => void;
    }[] = [];

    if (canDeleteForMe) {
      buttons.push({
        text: 'Delete for me',
        onPress: () => resolve('for_me'),
      });
    }
    if (canDeleteForSpecificMembers) {
      buttons.push({
        text: 'Delete for specific members…',
        onPress: () => resolve('for_specific'),
      });
    }
    if (canDeleteForEveryone) {
      buttons.push({
        text: everyoneLabel,
        style: 'destructive',
        onPress: () => resolve('for_everyone'),
      });
    }
    buttons.push({
      text: 'Cancel',
      style: 'cancel',
      onPress: () => resolve(null),
    });

    Alert.alert(
      'Delete message',
      'Choose who this delete applies to.',
      buttons,
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}
