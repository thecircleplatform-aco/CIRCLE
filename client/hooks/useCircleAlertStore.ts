import { create } from 'zustand';

export type CircleAlertButtonStyle = 'default' | 'cancel' | 'destructive';

export type CircleAlertButton = {
  text: string;
  style?: CircleAlertButtonStyle;
  onPress?: () => void;
};

type CircleAlertState = {
  visible: boolean;
  title: string;
  message: string;
  buttons: CircleAlertButton[];
  show: (payload: {
    title: string;
    message?: string;
    buttons?: CircleAlertButton[];
  }) => void;
  dismiss: () => void;
};

const DEFAULT_BUTTONS: CircleAlertButton[] = [{ text: 'OK', style: 'default' }];

export const useCircleAlertStore = create<CircleAlertState>((set) => ({
  visible: false,
  title: '',
  message: '',
  buttons: DEFAULT_BUTTONS,
  show: ({ title, message = '', buttons }) => {
    set({
      visible: true,
      title,
      message,
      buttons: buttons?.length ? buttons : DEFAULT_BUTTONS,
    });
  },
  dismiss: () => set({ visible: false }),
}));
