import { Alert, Platform } from 'react-native';
import { deleteDropApi } from './dropsApi';

export type PromptDeleteDropCopy = {
  title: string;
  message: string;
  cancel: string;
  confirm: string;
  failed: string;
};

export function promptDeleteDrop(
  userId: string,
  postId: string,
  copy: PromptDeleteDropCopy,
  onDeleted: () => void
): void {
  const run = async () => {
    try {
      await deleteDropApi(userId, postId);
      onDeleted();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(`${copy.failed}\n\n${msg}`);
      } else {
        Alert.alert(copy.failed, msg);
      }
    }
  };

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(copy.message)) void run();
    return;
  }

  Alert.alert(copy.title, copy.message, [
    { text: copy.cancel, style: 'cancel' },
    { text: copy.confirm, style: 'destructive', onPress: () => void run() },
  ]);
}
