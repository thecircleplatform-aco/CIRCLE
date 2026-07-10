import { FadeInDown, FadeOut, ZoomOut } from 'react-native-reanimated';

/** Telegram-style dissolve when wizard step replaces previous messages. */
export const studioDustEnter = FadeInDown.springify().damping(18).stiffness(280);

export const studioDustExitUser = ZoomOut.duration(280).springify().damping(20).stiffness(320);

export const studioDustExitAssistant = FadeOut.duration(300);

export const studioDustExitRow = FadeOut.duration(280);
