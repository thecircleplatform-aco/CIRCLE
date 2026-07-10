import { FadeInLeft, FadeInRight } from 'react-native-reanimated';

/** Telegram-style spring slide when the user sends a message. */
export const chatOutgoingBubbleEntering = FadeInRight.duration(260)
  .springify()
  .damping(17)
  .stiffness(290);

/** Subtle slide for incoming live messages (native). */
export const chatIncomingBubbleEntering = FadeInLeft.duration(200)
  .springify()
  .damping(19)
  .stiffness(240);
