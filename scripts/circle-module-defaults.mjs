/** Default preview fixtures and migration helpers for .circle modules */

export const PREVIEW_SAMPLES = {
  ChatBubble: {
    sampleProps: { text: 'Hey Circle!', time: '2:41 PM', outgoing: false },
    variants: ['incoming', 'outgoing'],
  },
  MessageInput: {
    sampleProps: { placeholder: 'Message…', value: '' },
    variants: ['empty', 'typing'],
  },
  ChatList: {
    sampleProps: {
      items: [
        { name: 'Design Lab', preview: 'Preview updated', unread: 2 },
        { name: 'Circle Team', preview: 'Ship the module renderer', unread: 0 },
      ],
    },
    variants: ['default'],
  },
  VoiceMessage: {
    sampleProps: { duration: '0:24', progress: 0.35, outgoing: true },
    variants: ['incoming', 'outgoing'],
  },
  ReactionBar: {
    sampleProps: { reactions: ['👍', '❤️', '😂'], active: '👍' },
    variants: ['default'],
  },
  FeedCard: {
    sampleProps: {
      author: 'Alex Rivera',
      body: 'New drop from the studio sandbox.',
      likes: 42,
      comments: 8,
    },
    variants: ['default'],
  },
  CommentSection: {
    sampleProps: {
      comments: [
        { author: 'Sam', text: 'Looks clean.' },
        { author: 'Jordan', text: 'Love the spacing.' },
      ],
    },
    variants: ['default'],
  },
  MediaViewer: {
    sampleProps: { title: 'Studio walkthrough', aspect: '16:9' },
    variants: ['default'],
  },
  PostComposer: {
    sampleProps: { placeholder: 'Share a drop…', charsLeft: 1800 },
    variants: ['default'],
  },
  CircleCard: {
    sampleProps: { title: 'Design Lab', members: 1280, live: true },
    variants: ['default'],
  },
  DiscoveryGrid: {
    sampleProps: {
      items: [
        { title: 'Music', count: 12 },
        { title: 'Art', count: 8 },
        { title: 'Tech', count: 15 },
      ],
    },
    variants: ['default'],
  },
  SearchBar: {
    sampleProps: { placeholder: 'Search…', value: '' },
    variants: ['default'],
  },
  JoinButton: {
    sampleProps: { label: 'Join Circle', joined: false },
    variants: ['default', 'joined'],
  },
  ProductCard: {
    sampleProps: { title: 'Circle Hoodie', price: '$48', seller: 'Circle Mart' },
    variants: ['default'],
  },
  CategoryList: {
    sampleProps: { categories: ['Apparel', 'Digital', 'Music', 'Art'] },
    variants: ['default'],
  },
  CheckoutPanel: {
    sampleProps: { subtotal: '$48.00', fee: '$2.40', total: '$50.40' },
    variants: ['default'],
  },
  ProfileHeader: {
    sampleProps: { name: 'Studio Demo User', bio: 'Building Circle one module at a time.', handle: '@demo' },
    variants: ['default'],
  },
  SettingsList: {
    sampleProps: {
      groups: [
        { title: 'Account', items: ['Profile', 'Privacy'] },
        { title: 'Studio', items: ['Submissions', 'Credits'] },
      ],
    },
    variants: ['default'],
  },
  ActivityCard: {
    sampleProps: { title: 'Component approved', detail: 'ChatBubble · 2h ago', kind: 'success' },
    variants: ['default'],
  },
  PreferencePanel: {
    sampleProps: { theme: 'dark', notifications: true, compact: false },
    variants: ['default'],
  },
};

export function toCircleDoc(legacy, id, section) {
  if (legacy?.circleVersion) return legacy;
  const preview = legacy?.preview || PREVIEW_SAMPLES[id] || { sampleProps: {}, variants: ['default'] };
  return {
    circleVersion: '0.1.0',
    kind: 'component',
    id: legacy?.id || id,
    section: legacy?.section || section,
    name: legacy?.name || id.replace(/([A-Z])/g, ' $1').trim(),
    renderer: legacy?.renderer || id,
    description: legacy?.description || `${id} — ${section} module`,
    props: legacy?.props || {},
    styles: legacy?.styles || {},
    strings: legacy?.strings || {},
    flags: legacy?.flags || { enabled: true },
    preview,
  };
}
