import {
  CIRCLE_STUDIO_COMMANDS,
  CIRCLE_STUDIO_WELCOME_BODY,
  CIRCLE_STUDIO_WELCOME_TITLE,
} from './circleStudioCommands';
import { STUDIO_MENU_BY_COMMAND } from './circleStudioMenus';
import { withStudioMenuFooter } from './circleStudioMenuActions';
import { STUDIO_RESTART_USER_MESSAGE } from './circleStudioConstants';
import type { PublicCircleWizardStep } from './circleStudioPublicWizard';

export const STUDIO_WELCOME_VERSION = 6;

export type CircleStudioAction = {
  id: string;
  label: string;
  command: string;
  emoji: string;
};

export type CircleStudioCard = {
  variant?: 'menu' | 'stats' | 'certificate' | 'wizard';
  wizardStep?: PublicCircleWizardStep;
  showHero?: boolean;
  title: string;
  body: string;
  actions: CircleStudioAction[];
  /** Back + Restart pinned together on the last row below the main grid. */
  bottomActions?: CircleStudioAction[];
};

export type CircleStudioTurn = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sentAt: number;
  card?: CircleStudioCard;
};

export type StudioBotReply = {
  text: string;
  card?: CircleStudioCard;
};

export function normalizeStudioCommand(raw: string): string {
  const token = raw.trim().split(/\s+/)[0] ?? '';
  const lower = token.toLowerCase();
  if (lower.startsWith('#')) return lower;
  if (lower.startsWith('/') || lower.startsWith('@')) return `#${lower.slice(1)}`;
  if (lower === 'start') return '#start';
  return lower;
}

export function isStudioRestartCommand(raw: string): boolean {
  const text = raw.trim().toLowerCase();
  return normalizeStudioCommand(text) === '#start' || text === 'start';
}

export function buildStudioWelcomeCard(): CircleStudioCard {
  return withStudioMenuFooter({
    showHero: true,
    title: CIRCLE_STUDIO_WELCOME_TITLE,
    body: CIRCLE_STUDIO_WELCOME_BODY,
    actions: [
      { id: 'help', label: 'Help', command: '#help', emoji: '💡' },
      { id: 'start', label: 'Start Studio', command: '#newcircle', emoji: '🚀' },
    ],
  });
}

export function makeStudioTurn(role: CircleStudioTurn['role'], text: string): CircleStudioTurn {
  return {
    id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    sentAt: Date.now(),
  };
}

export function isWizardAssistantTurn(turn: CircleStudioTurn): boolean {
  return turn.role === 'assistant' && turn.card?.variant === 'wizard';
}

const WIZARD_ENTRY_USER_LABEL = 'public circle';

export function isWizardStepAnswerTurn(turn: CircleStudioTurn): boolean {
  if (turn.role !== 'user') return false;
  return turn.text.trim().toLowerCase() !== WIZARD_ENTRY_USER_LABEL;
}

/** Advance wizard: replace the active wizard card; drop paired step user reply if present. */
export function applyWizardStepToTurns(
  prev: CircleStudioTurn[],
  reply: StudioBotReply
): CircleStudioTurn[] {
  const next = [...prev];
  if (next.length > 0 && isWizardAssistantTurn(next[next.length - 1]!)) {
    next.pop();
    if (next.length > 0 && isWizardStepAnswerTurn(next[next.length - 1]!)) {
      next.pop();
    }
  }
  next.push({
    ...makeStudioTurn('assistant', reply.text),
    card: reply.card,
  });
  return next;
}

/** Replace only the trailing wizard card (e.g. countdown → approved) without a user turn. */
export function replaceTrailingWizardCard(
  prev: CircleStudioTurn[],
  reply: StudioBotReply
): CircleStudioTurn[] {
  const next = [...prev];
  if (next.length > 0 && isWizardAssistantTurn(next[next.length - 1]!)) {
    next.pop();
  }
  next.push({
    ...makeStudioTurn('assistant', reply.text),
    card: reply.card,
  });
  return next;
}

export function stripTrailingWizardCard(prev: CircleStudioTurn[]): CircleStudioTurn[] {
  const next = [...prev];
  if (next.length > 0 && isWizardAssistantTurn(next[next.length - 1]!)) {
    next.pop();
  }
  return next;
}

export function seedStudioWelcomeTurn(): CircleStudioTurn {
  const card = buildStudioWelcomeCard();
  return {
    ...makeStudioTurn('assistant', card.title),
    card,
  };
}

export function isLegacyStudioWelcomeTurn(row: CircleStudioTurn): boolean {
  if (row.card) return false;
  if (row.role !== 'assistant') return false;
  const t = row.text.trim();
  return t.startsWith('Welcome to Circle Studio') || t === CIRCLE_STUDIO_WELCOME_TITLE;
}

export function needsWelcomeContentRefresh(row: CircleStudioTurn): boolean {
  if (isLegacyStudioWelcomeTurn(row)) return true;
  if (row.role !== 'assistant' || !row.card) return false;
  if (!row.card.showHero) return false;
  const c = row.card;
  return (
    c.body.toLowerCase().includes('explore circle') ||
    c.body.toLowerCase().includes('botfather') ||
    c.actions.some((a) => a.command.startsWith('/')) ||
    !c.actions.some((a) => a.id === 'info') ||
    c.actions.length < 4
  );
}

export function upgradeLegacyWelcomeTurn(row: CircleStudioTurn): CircleStudioTurn {
  const card = buildStudioWelcomeCard();
  return {
    ...makeStudioTurn('assistant', card.title),
    id: row.id,
    sentAt: row.sentAt,
    card,
  };
}

export function migrateStudioTurns(rows: CircleStudioTurn[]): CircleStudioTurn[] {
  if (!rows.length) return [seedStudioWelcomeTurn()];
  let changed = false;
  const next = rows.map((row) => {
    if (needsWelcomeContentRefresh(row)) {
      changed = true;
      return upgradeLegacyWelcomeTurn(row);
    }
    return row;
  });
  return changed ? next : rows;
}

export function studioRestartTurns(userText: string = STUDIO_RESTART_USER_MESSAGE): CircleStudioTurn[] {
  return [makeStudioTurn('user', userText.trim()), seedStudioWelcomeTurn()];
}

function commandHelpText(): string {
  const lines = CIRCLE_STUDIO_COMMANDS.map((c) => `${c.command} — ${c.description}`);
  return ['Circle Studio commands:', '', ...lines, '', 'Send @start or tap Restart Studio to begin again.'].join(
    '\n'
  );
}

function menuReply(cmd: string): StudioBotReply | null {
  const card = STUDIO_MENU_BY_COMMAND[cmd];
  if (!card) return null;
  return { text: card.title, card };
}

/** Local Studio replies until server wiring lands. */
export function buildStudioReply(raw: string): StudioBotReply {
  const text = raw.trim();
  if (!text) {
    return { text: 'Send a #command, tap a button, or open Commands on the keyboard.' };
  }

  const cmd = normalizeStudioCommand(text);
  const menu = menuReply(cmd);
  if (menu) return menu;

  if (cmd === '#help') {
    return { text: commandHelpText() };
  }
  if (cmd === '#mycircles') {
    return {
      text: 'Loading your Circles…',
    };
  }
  if (cmd === '#studio_circle_manager') {
    return {
      text:
        'Circle Manager — install this Mini Circle from Mart for advanced controls: AI connections, moderation dashboards, and admin tools.\n\n' +
        'Open Mart → search “Circle Manager” → Add to your chats.',
    };
  }
  if (cmd === '#minicircles') {
    return {
      text:
        'Mini Circles — programmable chat experiences you build and host.\n\n' +
        'Up to 20 per account. Connect your database and servers; Circle provides the chat shell and runtime.\n\n' +
        '(Mini circle list shipping in the next Studio update.)',
    };
  }
  if (cmd === '#studio_circle_admins') {
    return {
      text: 'Circle admins — assign up to 10 admins with the verified admin badge. (Admin picker shipping soon.)',
    };
  }
  if (cmd === '#studio_circle_ai') {
    return {
      text: 'Circle AI — connect your model or Circle API for member-facing assistants. (Connection flow shipping soon.)',
    };
  }
  if (cmd === '#studio_mini_runtime') {
    return {
      text: 'Mini Circle runtime — API keys, webhooks, and deployment targets. (Developer console shipping soon.)',
    };
  }
  if (cmd === '#studio_mini_limits') {
    return {
      text: 'You can create up to 20 Mini Circles per account. Usage dashboards ship in a later Studio update.',
    };
  }
  if (cmd === '#studio_get_ide') {
    return {
      text:
        'Circle IDE — write and ship Mini Circles from your phone with a simple editor, live preview, and deploy hooks.\n\n' +
        '(Circle IDE mini circle shipping in the next Studio update.)',
    };
  }
  if (cmd === '#studio_circle_invite' || cmd === '#studio_circle_template') {
    return {
      text: 'Circle setup — name, @handle.circle, and cover art come next. (Creation wizard shipping soon.)',
    };
  }
  if (cmd === '#studio_mini_blank' || cmd === '#studio_mini_template' || cmd === '#studio_mini_import') {
    return {
      text: 'Mini Circle setup — identity, commands, and hosted backend URL come next. (Creation wizard shipping soon.)',
    };
  }

  return { text: 'Unrecognized command. Tap Help below, open Commands, or tap Restart Studio.' };
}

/** @deprecated Use buildStudioReply */
export function replyForStudioUserMessage(raw: string): string {
  return buildStudioReply(raw).text;
}
