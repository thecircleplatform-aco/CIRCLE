import { buildCommandsKeyboard } from '../src/chat-kit/keyboard/customKeyboardConfig';

/** Hash commands shown in Circle Studio keyboard (Commands tab). */
export type CircleStudioCommand = {
  command: string;
  label: string;
  description: string;
  emoji: string;
};

export const CIRCLE_STUDIO_COMMANDS: readonly CircleStudioCommand[] = [
  {
    command: '#newcircle',
    label: 'Start Studio',
    description: 'Open the setup menu',
    emoji: '🚀',
  },
  {
    command: '#mycircles',
    label: 'My Circles',
    description: 'Manage your community circles',
    emoji: '🌐',
  },
  {
    command: '#minicircles',
    label: 'Mini Circles',
    description: 'Manage your mini circles (up to 20)',
    emoji: '💬',
  },
  {
    command: '#help',
    label: 'Help',
    description: 'Circle Studio commands',
    emoji: '💡',
  },
] as const;

/** Default Circle Studio mini-circle keyboard — commands tab, no emoji grid. */
export const CIRCLE_STUDIO_KEYBOARD = buildCommandsKeyboard({
  commands: CIRCLE_STUDIO_COMMANDS.map((c) => ({
    id: c.command,
    command: c.command,
    label: c.label,
    description: c.description,
    emoji: c.emoji,
  })),
  primaryTabLabel: 'Commands',
  accentColor: '#2481CC',
  tabs: { rivenn: false, stickers: false },
});

export const CIRCLE_STUDIO_WELCOME_TITLE = 'Welcome to Circle Studio';

export const CIRCLE_STUDIO_WELCOME_BODY =
  'Design public Circles, deploy Mini Circles on your infrastructure, and manage teams, admins, and integrations from one workspace.';

/** @deprecated Plain welcome string — use welcome card in circleStudioBot instead. */
export const CIRCLE_STUDIO_WELCOME =
  `${CIRCLE_STUDIO_WELCOME_TITLE}\n\n` +
  `${CIRCLE_STUDIO_WELCOME_BODY}\n\n` +
  'Tap Help or Start Studio below, or open Commands on the keyboard.';
