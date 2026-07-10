/**
 * Seed .circle module files into Studio devkit bundle.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toCircleDoc, PREVIEW_SAMPLES } from './circle-module-defaults.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', 'Studio', 'devkit', 'bundle', 'components');
const REGISTRY = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry.json'), 'utf8'));

const EXTRAS = {
  'chats/ChatBubble': {
    styles: { incomingBg: '#1a2332', outgoingBg: '#2a6289', borderRadius: 16 },
    props: { maxWidth: '82%', showMeta: true },
  },
  'chats/MessageInput': {
    styles: { background: '#131316', borderColor: 'rgba(255,255,255,0.12)' },
    props: { multiline: true, maxLines: 6 },
  },
  'chats/ChatList': { props: { showUnreadBadge: true, avatarSize: 48 } },
  'chats/VoiceMessage': { props: { waveformBars: 24, scrubbing: true } },
  'chats/ReactionBar': { props: { emojiSet: ['👍', '❤️', '😂', '🔥'], maxVisible: 6 } },
  'drops/FeedCard': { props: { showActions: true, mediaAspect: '16:9' } },
  'drops/CommentSection': { props: { threaded: true, pageSize: 20 } },
  'drops/MediaViewer': { props: { pinchZoom: true, swipeDismiss: true } },
  'drops/PostComposer': { props: { maxChars: 2000, attachMedia: true } },
  'circles/CircleCard': { props: { showMemberCount: true, showLiveBadge: true } },
  'circles/DiscoveryGrid': { props: { columns: 2, gap: 12 } },
  'circles/SearchBar': { props: { placeholderKey: 'nav.explore', debounceMs: 300 } },
  'circles/JoinButton': { props: { variant: 'primary', showIcon: true } },
  'marketplace/ProductCard': { props: { showPrice: true, showSeller: true } },
  'marketplace/CategoryList': { props: { horizontal: true, chips: true } },
  'marketplace/CheckoutPanel': { props: { showFeeNote: true } },
  'marketplace/SearchBar': { props: { placeholderKey: 'mart.hero.sub', debounceMs: 300 } },
  'you/ProfileHeader': { props: { showEdit: true, showBio: true } },
  'you/SettingsList': { props: { grouped: true, showChevrons: true } },
  'you/ActivityCard': { props: { compact: false } },
  'you/PreferencePanel': { props: { showThemeToggle: true } },
};

for (const sec of REGISTRY.sections) {
  const dir = path.join(ROOT, sec.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const id of sec.components) {
    const key = `${sec.id}/${id}`;
    const file = path.join(dir, `${id}.circle`);
    if (!fs.existsSync(file)) {
      const preview = PREVIEW_SAMPLES[id] || { sampleProps: {}, variants: ['default'] };
      const doc = toCircleDoc({ ...EXTRAS[key], preview }, id, sec.id);
      fs.writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    }
  }
}

const wsRoot = path.join(__dirname, '..', 'Studio', 'workspace', 'components');
fs.mkdirSync(wsRoot, { recursive: true });
for (const sec of REGISTRY.sections) {
  const dir = path.join(wsRoot, sec.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const id of sec.components) {
    const from = path.join(ROOT, sec.id, `${id}.circle`);
    const to = path.join(dir, `${id}.circle`);
    if (!fs.existsSync(to) && fs.existsSync(from)) {
      fs.copyFileSync(from, to);
    }
  }
}

console.log('[seed-studio-components] .circle modules ready');
