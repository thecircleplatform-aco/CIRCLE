import type { CircleCatalogKind } from './circleCatalogApi';
import { isMartMiniCircleKind } from './martMiniCircleCatalog';
import { CIRCLE_BROADCAST_KIND } from './officialBroadcast';

export const MINI_CIRCLE_ROW_PREFIX = 'mini:';

export const SAVE_MESSAGES_ROW_ID = `${MINI_CIRCLE_ROW_PREFIX}save_messages`;

/** Short list/header title — avoids truncation in chat rows. */
export const SAVE_MESSAGES_DISPLAY_TITLE = 'Saved Messages';

export function normalizeSaveMessagesTitle(title?: string | null): string {
  const t = title?.trim();
  if (!t || /^saved messages(\s+circle)?$/i.test(t)) return SAVE_MESSAGES_DISPLAY_TITLE;
  return t.replace(/\s+Circle$/i, '').trim() || SAVE_MESSAGES_DISPLAY_TITLE;
}

export function miniCircleRowId(kind: CircleCatalogKind): string {
  return `${MINI_CIRCLE_ROW_PREFIX}${kind}`;
}

export function isMiniCircleRowId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(MINI_CIRCLE_ROW_PREFIX);
}

export function miniCircleKindFromRowId(id: string): CircleCatalogKind | null {
  if (!isMiniCircleRowId(id)) return null;
  const kind = id.slice(MINI_CIRCLE_ROW_PREFIX.length);
  if (kind === CIRCLE_BROADCAST_KIND) return CIRCLE_BROADCAST_KIND;
  return isMartMiniCircleKind(kind) ? kind : null;
}

/** Mart mini-circles that open the standard AI chat thread (`ChatThreadScreen` mode `ai`). */
export const AI_MINI_CIRCLE_TARGETS: Partial<Record<CircleCatalogKind, string>> = {
  rivenn_ai: 'rivenn',
  ai_support: 'ai-support',
  ghost_security: 'ghost',
};

/** Storage bucket for the Rivenn Mart mini-circle canvas (not a real chat id). */
export const RIVENN_MINI_CIRCLE_CHAT_ID = 'rivenn-mini-circle';

export function isMartRivennCanvasKind(kind: CircleCatalogKind): boolean {
  return kind === 'rivenn_ai';
}

export function aiAssistantTargetFromMiniKind(
  kind: CircleCatalogKind,
  opts?: { mart?: boolean }
): string | null {
  if (opts?.mart && isMartRivennCanvasKind(kind)) return null;
  return AI_MINI_CIRCLE_TARGETS[kind] ?? null;
}

/** Personal Chats segment — system mini-circles (Saved Messages, etc.). */
export function miniCircleChatsSegment(): 'private' {
  return 'private';
}

export type MiniCircleChatRow = {
  id: string;
  kind: 'miniCircle';
  miniCircleKind: CircleCatalogKind;
  title: string;
  subtitle: string;
  timestampLabel?: string;
  lastActivityAt: number;
  leaveCircleTarget: '';
  showOfficialBadge: true;
};

const DEFAULT_SUBTITLES: Partial<Record<CircleCatalogKind, { en: string; zh: string }>> = {
  circle_studio: { en: 'Create Circles & Mini Circles', zh: '创建圈子与迷你圈子' },
  save_messages: { en: 'Save messages from any chat', zh: '从任意会话保存消息' },
  pinned_messages: { en: 'Pinned across your chats', zh: '跨会话置顶消息' },
  rivenn_ai: { en: 'AI coach in your pocket', zh: '随身 AI 教练' },
  ghost_security: { en: 'Protected security chats', zh: '安全保护会话' },
  ai_support: { en: 'Help any time', zh: '全天候帮助' },
  translator: { en: 'Translate in chat', zh: '会话内翻译' },
  web_console: { en: 'Secure in-app browser', zh: '安全内置浏览器' },
  family: { en: 'Your family circle', zh: '家庭圈子' },
  class_study: { en: 'Class & study space', zh: '班级学习空间' },
  circle_notes: { en: 'Quick personal notes', zh: '快速个人笔记' },
  smart_reminders: { en: 'Never miss a follow-up', zh: '不错过任何跟进' },
  circle_broadcast: { en: 'Official updates from Circle', zh: 'Circle 官方动态' },
};

export function defaultMiniCircleSubtitle(kind: CircleCatalogKind, isZh?: boolean): string {
  const row = DEFAULT_SUBTITLES[kind];
  if (!row) return isZh ? 'Circle 官方迷你圈子' : 'Official Circle mini-circle';
  return isZh ? row.zh : row.en;
}

export function buildMiniCircleChatRow(opts: {
  catalogKind: CircleCatalogKind;
  title?: string;
  subtitle?: string;
  timestampLabel?: string;
  lastActivityAt?: number;
  isZh?: boolean;
}): MiniCircleChatRow {
  const kind = opts.catalogKind;
  let title = opts.title?.trim() || '';
  if (kind === 'save_messages') {
    title = normalizeSaveMessagesTitle(title);
  }
  if (!title) title = kind.replace(/_/g, ' ');

  return {
    id: miniCircleRowId(kind),
    kind: 'miniCircle',
    miniCircleKind: kind,
    title,
    subtitle:
      opts.subtitle?.trim() || defaultMiniCircleSubtitle(kind, opts.isZh),
    timestampLabel: opts.timestampLabel,
    lastActivityAt: opts.lastActivityAt ?? Date.now(),
    leaveCircleTarget: '',
    showOfficialBadge: true,
  };
}

/** @deprecated Use buildMiniCircleChatRow */
export type SaveMessagesChatRow = MiniCircleChatRow & { id: typeof SAVE_MESSAGES_ROW_ID };

/** @deprecated Use buildMiniCircleChatRow */
export function buildSaveMessagesChatRow(opts: {
  title?: string;
  subtitle?: string;
  timestampLabel?: string;
  lastActivityAt?: number;
  isZh?: boolean;
}): SaveMessagesChatRow {
  return buildMiniCircleChatRow({ ...opts, catalogKind: 'save_messages' }) as SaveMessagesChatRow;
}
