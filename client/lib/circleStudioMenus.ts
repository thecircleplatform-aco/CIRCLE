import type { CircleStudioCard } from './circleStudioBot';
import { withStudioMenuFooter } from './circleStudioMenuActions';

export const STUDIO_MENU_START: CircleStudioCard = withStudioMenuFooter({
  title: 'What are you setting up?',
  body: 'Pick a path below — learn what Circles and Mini Circles are, manage what you have, or create something new.',
  actions: [
    { id: 'what_circle', label: 'What is a Circle?', command: '#studio_what_circle', emoji: '❓' },
    { id: 'what_mini', label: 'What is a Mini Circle?', command: '#studio_what_minicircle', emoji: '💡' },
    { id: 'have_circles', label: 'I have Circles', command: '#studio_have_circles', emoji: '🌐' },
    { id: 'have_mini', label: 'I have Mini Circles', command: '#studio_have_minicircles', emoji: '💬' },
    { id: 'new_circle', label: 'Create Circle', command: '#studio_new_circle', emoji: '✨' },
    { id: 'new_mini', label: 'Create Mini Circle', command: '#studio_new_minicircle', emoji: '⚡' },
  ],
});

export const STUDIO_MENU_WHAT_CIRCLE: CircleStudioCard = withStudioMenuFooter({
  title: 'What is a Circle?',
  body:
    'A Circle is a community on Circle — members, admins, and chat. ' +
    'You get a @handle.circle identity, verified admin badge, and up to 10 admins. ' +
    'Each account may create up to 20 Circles. Connect your own AI or Circle API for members.',
  actions: [{ id: 'back', label: 'Back to menu', command: '#newcircle', emoji: '↩️' }],
});

export const STUDIO_MENU_WHAT_MINICIRCLE: CircleStudioCard = withStudioMenuFooter({
  title: 'What is a Mini Circle?',
  body:
    'A Mini Circle is a programmable chat app you build and host — custom commands, keyboards, and flows. ' +
    'Circle provides the chat shell and runtime; you bring your database and servers. Up to 20 per account.',
  actions: [{ id: 'back', label: 'Back to menu', command: '#newcircle', emoji: '↩️' }],
});

export const STUDIO_MENU_HAVE_CIRCLES: CircleStudioCard = withStudioMenuFooter({
  title: 'Manage your Circles',
  body: 'Public communities — members, admins, and integrations.',
  actions: [
    { id: 'list', label: 'Open My Circles', command: '#mycircles', emoji: '📋' },
    { id: 'manager', label: 'Circle Manager', command: '#studio_circle_manager', emoji: '⚙️' },
    { id: 'admins', label: 'Manage admins', command: '#studio_circle_admins', emoji: '👥' },
    { id: 'ai', label: 'Connect AI', command: '#studio_circle_ai', emoji: '🤖' },
    { id: 'back', label: 'Back', command: '#newcircle', emoji: '↩️' },
  ],
});

export const STUDIO_MENU_HAVE_MINICIRCLES: CircleStudioCard = withStudioMenuFooter({
  title: 'Manage Mini Circles',
  body: 'Programmable chat apps on your infrastructure.',
  actions: [
    { id: 'list', label: 'Open Mini Circles', command: '#minicircles', emoji: '📱' },
    { id: 'runtime', label: 'Runtime & API keys', command: '#studio_mini_runtime', emoji: '🔑' },
    { id: 'limits', label: 'Usage & limits', command: '#studio_mini_limits', emoji: '📊' },
    { id: 'back', label: 'Back', command: '#newcircle', emoji: '↩️' },
  ],
});

export const STUDIO_MENU_NEW_CIRCLE: CircleStudioCard = withStudioMenuFooter({
  title: 'New Circle',
  body: 'Choose how you want to launch your community. Up to 20 Circles per account — each gets its own release certificate.',
  actions: [
    { id: 'circle_info', label: 'Info', command: '#studio_new_circle_info', emoji: '📜' },
    { id: 'public', label: 'Public Circle', command: '#studio_circle_public', emoji: '🌍' },
    { id: 'invite', label: 'Invite-only', command: '#studio_circle_invite', emoji: '🔒' },
    { id: 'template', label: 'From template', command: '#studio_circle_template', emoji: '📄' },
    { id: 'back', label: 'Back', command: '#newcircle', emoji: '↩️' },
  ],
});

export const STUDIO_MENU_NEW_CIRCLE_INFO: CircleStudioCard = withStudioMenuFooter(
  {
    variant: 'certificate',
    title: 'Circle Release Certificate',
    body: 'Read before you publish. Ghost enforces what you declare — and what you hide.',
    actions: [{ id: 'back_new', label: 'Back', command: '#studio_new_circle', emoji: '↩️' }],
  },
  { skipInfo: true }
);

export const STUDIO_MENU_NEW_MINICIRCLE: CircleStudioCard = withStudioMenuFooter({
  title: 'New Mini Circle',
  body: 'Pick a starting point for your programmable chat app.',
  actions: [
    { id: 'blank', label: 'Blank Mini Circle', command: '#studio_mini_blank', emoji: '📝' },
    { id: 'template', label: 'From template', command: '#studio_mini_template', emoji: '🧩' },
    { id: 'import', label: 'Import project', command: '#studio_mini_import', emoji: '📦' },
    { id: 'back', label: 'Back', command: '#newcircle', emoji: '↩️' },
  ],
});

export const STUDIO_MENU_INFO: CircleStudioCard = withStudioMenuFooter(
  {
    variant: 'stats',
    title: 'Studio Info',
    body: 'Your Circle and Mini Circle usage, limits, and live status.',
    actions: [{ id: 'back', label: 'Back to menu', command: '#newcircle', emoji: '↩️' }],
  },
  { skipInfo: true, skipIde: true }
);

export const STUDIO_MENU_BY_COMMAND: Record<string, CircleStudioCard> = {
  '#newcircle': STUDIO_MENU_START,
  '#studio_what_circle': STUDIO_MENU_WHAT_CIRCLE,
  '#studio_what_minicircle': STUDIO_MENU_WHAT_MINICIRCLE,
  '#studio_have_circles': STUDIO_MENU_HAVE_CIRCLES,
  '#studio_have_minicircles': STUDIO_MENU_HAVE_MINICIRCLES,
  '#studio_new_circle': STUDIO_MENU_NEW_CIRCLE,
  '#studio_new_circle_info': STUDIO_MENU_NEW_CIRCLE_INFO,
  '#studio_new_minicircle': STUDIO_MENU_NEW_MINICIRCLE,
  '#studio_info': STUDIO_MENU_INFO,
};
