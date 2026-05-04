export type CircleFaqItem = {
  id: string;
  question: string;
  answer: string;
};

/** In-app FAQ copy (English). Kept in one module for easy updates. */
export const CIRCLE_FAQ_ITEMS: CircleFaqItem[] = [
  {
    id: 'circle-id',
    question: 'What is a Circle ID?',
    answer:
      'Your Circle ID is a public handle friends can use to find you. It is separate from your display name and can be shared like a username. You can copy it from Settings or your profile when you need it for support.',
  },
  {
    id: 'chats',
    question: 'How do direct messages work?',
    answer:
      'Circle opens one conversation at a time so chats stay focused. You will get message notifications based on your notification settings. Use the You tab to adjust who can message you and read receipts.',
  },
  {
    id: 'drops',
    question: 'What are Drops?',
    answer:
      'Drops are posts you share on your timeline. You can compose text, add images, and save Drops you like for later. Saved Drops live under the You tab when you are signed in.',
  },
  {
    id: 'voice',
    question: 'Voice rooms and calls',
    answer:
      'Circle supports voice experiences in the app, including rooms and direct voice features where enabled. Use a stable connection and grant microphone permission when the app asks.',
  },
  {
    id: 'translate',
    question: 'Translation in chat',
    answer:
      'You can turn on automatic translation and pick a target language from chat settings (⋯ → Settings → Translation) or from the You tab on mobile. Translations help you read messages in the language you prefer.',
  },
  {
    id: 'privacy',
    question: 'Privacy and safety',
    answer:
      'From the You tab, open Privacy to control who can message you, invites, profile visibility, and read receipts. You can block users from the people and blocked section when you need to stop contact.',
  },
  {
    id: 'notifications',
    question: 'Notifications',
    answer:
      'Under You → Notifications you can choose which alerts you want. On mobile, the system must allow notifications for Circle — if pushes are missing, check OS settings and that you are signed in.',
  },
  {
    id: 'support',
    question: 'How do I contact support?',
    answer:
      'Open You → Circle FAQ (this screen) for quick answers. For live help, use Admin contact or AI support from the Help section on your profile. For account verification, keep your Circle ID handy.',
  },
];
