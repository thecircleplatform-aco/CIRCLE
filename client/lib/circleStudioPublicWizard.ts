import type { CircleCertificateInfo } from './circleSpacesApi';
import type { CircleStudioCard, StudioBotReply } from './circleStudioBot';
import { STUDIO_ACTION_RESTART } from './circleStudioMenuActions';
import {
  checkCircleHandleAvailability,
  fetchMyStudioCircles,
  publishPublicCircleFromStudio,
} from './creatorStudioApi';

export type PublicCircleWizardStep =
  | 'name'
  | 'handle'
  | 'pfp'
  | 'info'
  | 'about'
  | 'safety'
  | 'review'
  | 'pending'
  | 'approved'
  | 'dashboard';

export type PublicCircleSafetyMode = 'standard' | '18plus' | 'mature';

export type PublicCircleWizardState = {
  step: PublicCircleWizardStep;
  name: string;
  slug: string;
  iconUrl: string | null;
  info: string;
  about: string;
  safety: PublicCircleSafetyMode;
  ghostEnabled: boolean;
  submittedAt: number | null;
  acceptAt: number | null;
  circleId: string | null;
  chatId: string | null;
  founderName: string | null;
  certificate?: CircleCertificateInfo | null;
};

const RESERVED_SLUGS = new Set([
  'admin',
  'circle',
  'studio',
  'support',
  'help',
  'api',
  'ghost',
  'rivenn',
  'explore',
  'mart',
  'chats',
]);

const REVIEW_MS = 1 * 60 * 1000;

const WIZARD_STEP_ORDER: readonly PublicCircleWizardStep[] = [
  'name',
  'handle',
  'pfp',
  'info',
  'about',
  'safety',
  'review',
  'pending',
  'approved',
  'dashboard',
] as const;

export function canRetreatWizardStep(step: PublicCircleWizardStep): boolean {
  return WIZARD_STEP_ORDER.indexOf(step) > 0 && step !== 'pending' && step !== 'approved';
}

export function retreatPublicWizardStep(
  state: PublicCircleWizardState
): PublicCircleWizardState | null {
  const idx = WIZARD_STEP_ORDER.indexOf(state.step);
  if (idx <= 0) return null;
  const prev = WIZARD_STEP_ORDER[idx - 1];
  return { ...state, step: prev };
}

export function createPublicCircleWizardState(founderName?: string | null): PublicCircleWizardState {
  return {
    step: 'name',
    name: '',
    slug: '',
    iconUrl: null,
    info: '',
    about: '',
    safety: 'standard',
    ghostEnabled: true,
    submittedAt: null,
    acceptAt: null,
    circleId: null,
    chatId: null,
    founderName: founderName?.trim() || null,
  };
}

export function isPublicWizardActive(state: PublicCircleWizardState | null): boolean {
  return Boolean(state && state.step !== 'dashboard');
}

export function normalizePublicCircleSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/\.circle$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function suggestPublicCircleHandles(name: string): string[] {
  const base = normalizePublicCircleSlug(name);
  if (!base) return [];
  const compact = base.replace(/-/g, '');
  const parts = base.split('-').filter(Boolean);
  const candidates = [
    base,
    compact,
    parts.length > 1 ? parts.slice(0, 2).join('-') : null,
    `${base}-hub`,
    parts[0] || null,
  ].filter((v): v is string => Boolean(v && v.length >= 3));
  return [...new Set(candidates)].slice(0, 4);
}

export async function listAvailableHandleSuggestions(
  userId: string,
  seed: string,
  limit = 4
): Promise<string[]> {
  const normalized = normalizePublicCircleSlug(seed);
  const seeds = [
    ...suggestPublicCircleHandles(seed),
    ...(normalized ? suggestPublicCircleHandles(normalized) : []),
  ];
  const unique = [...new Set(seeds.filter((s) => s.length >= 3 && !RESERVED_SLUGS.has(s)))];
  try {
    const circles = await fetchCreatorStudioCircles(userId);
    const taken = new Set(circles.map((c) => c.slug.toLowerCase()));
    const available = unique.filter((s) => !taken.has(s));
    const base = normalized || available[0] || unique[0] || 'my-circle';
    let i = 2;
    while (available.length < limit && i < 30) {
      const alt = `${base}${i}`;
      if (alt.length >= 3 && !taken.has(alt) && !RESERVED_SLUGS.has(alt) && !available.includes(alt)) {
        available.push(alt);
      }
      i += 1;
    }
    return available.slice(0, limit);
  } catch {
    return unique.slice(0, limit);
  }
}

export function formatWizardDraftDisplay(step: PublicCircleWizardStep, draft: string): string {
  if (step === 'handle') {
    const slug = normalizePublicCircleSlug(draft);
    if (!slug && !draft.trim()) return '';
    if (slug) return `@${slug}.circle`;
    return draft.trim();
  }
  return draft;
}

export async function checkPublicCircleHandle(
  userId: string,
  slug: string
): Promise<{ ok: boolean; reason?: string; similar?: string[] }> {
  const safe = normalizePublicCircleSlug(slug);
  if (safe.length < 3) {
    return { ok: false, reason: 'Handle must be at least 3 characters.' };
  }
  if (RESERVED_SLUGS.has(safe)) {
    return { ok: false, reason: 'That handle is reserved on Circle.' };
  }
  try {
    const check = await checkCircleHandleAvailability(userId, safe);
    if (!check.ok) {
      return {
        ok: false,
        reason: check.reason || `@${safe}.circle is already taken.`,
        similar: suggestPublicCircleHandles(safe).slice(0, 4),
      };
    }
    return { ok: true };
  } catch {
    // Offline / unverified — allow local wizard to continue
    return { ok: true };
  }
}

function wizardCard(
  step: PublicCircleWizardStep,
  title: string,
  body: string,
  actions: CircleStudioCard['actions'],
  bottomActions?: CircleStudioCard['bottomActions']
): StudioBotReply {
  return {
    text: title,
    card: {
      variant: 'wizard',
      wizardStep: step,
      title,
      body,
      actions,
      bottomActions,
    },
  };
}

function wizardBackBottom(step: PublicCircleWizardStep): CircleStudioCard['bottomActions'] {
  const row: CircleStudioCard['bottomActions'] = [];
  if (canRetreatWizardStep(step)) {
    row.push({ id: 'wizard_back', label: 'Back', command: '#wizard_back', emoji: '↩️' });
  } else if (step === 'name') {
    row.push({ id: 'back_menu', label: 'Back', command: '#wizard_exit', emoji: '↩️' });
  }
  row.push(STUDIO_ACTION_RESTART);
  return row;
}

export function publicWizardTypingPlaceholder(step: PublicCircleWizardStep): string {
  const typed = publicWizardComposerPlaceholder(step);
  if (typed) return typed;
  switch (step) {
    case 'pfp':
      return 'Upload a photo or tap Skip…';
    case 'safety':
      return 'Pick a content label above…';
    case 'review':
      return 'Review and submit when ready…';
    case 'pending':
      return 'Waiting for acceptance…';
    case 'approved':
      return 'Open your dashboard…';
    case 'dashboard':
      return 'Manage your Circle…';
    default:
      return 'Type below…';
  }
}

export function publicWizardTypingActive(step: PublicCircleWizardStep): boolean {
  return publicWizardExpectsText(step);
}

export function publicWizardComposerPlaceholder(step: PublicCircleWizardStep): string | undefined {
  switch (step) {
    case 'name':
      return 'Circle name…';
    case 'handle':
      return '@yourhandle.circle';
    case 'info':
      return 'One-line info…';
    case 'about':
      return 'Describe your Circle…';
    default:
      return undefined;
  }
}

export function publicWizardExpectsText(step: PublicCircleWizardStep): boolean {
  return step === 'name' || step === 'handle' || step === 'info' || step === 'about';
}

export type WizardProgressField = {
  id: string;
  label: string;
  value: string | null;
  done: boolean;
  current: boolean;
  imageUrl?: string | null;
};

const WIZARD_FORM_STEPS: PublicCircleWizardStep[] = [
  'name',
  'handle',
  'pfp',
  'info',
  'about',
  'safety',
];

function wizardStepRank(step: PublicCircleWizardStep): number {
  const idx = WIZARD_STEP_ORDER.indexOf(step);
  return idx < 0 ? 0 : idx;
}

export function getWizardStepPrompt(step: PublicCircleWizardStep): string {
  switch (step) {
    case 'name':
      return 'Type your Circle name below.';
    case 'handle':
      return 'Pick or type your @handle below.';
    case 'pfp':
      return 'Upload a profile photo or skip for now.';
    case 'info':
      return 'Add a one-line summary below.';
    case 'about':
      return 'Describe your Circle below.';
    case 'safety':
      return 'Choose a content label above.';
    case 'review':
      return 'Check everything, then submit.';
    case 'pending':
      return 'Your application is being reviewed.';
    case 'approved':
      return 'Certificate ready — open your dashboard.';
    case 'dashboard':
      return 'Manage your public Circle.';
    default:
      return '';
  }
}

export function getWizardProgressFields(state: PublicCircleWizardState): WizardProgressField[] {
  const rank = wizardStepRank(state.step);
  const nameRank = wizardStepRank('name');
  const handleRank = wizardStepRank('handle');
  const pfpRank = wizardStepRank('pfp');
  const infoRank = wizardStepRank('info');
  const aboutRank = wizardStepRank('about');
  const safetyRank = wizardStepRank('safety');

  return [
    {
      id: 'name',
      label: 'Circle name',
      value: state.name.trim() || null,
      done: rank > nameRank,
      current: state.step === 'name',
    },
    {
      id: 'handle',
      label: 'Handle',
      value: state.slug ? `@${state.slug}.circle` : null,
      done: rank > handleRank,
      current: state.step === 'handle',
    },
    {
      id: 'pfp',
      label: 'Profile photo',
      value: state.iconUrl ? 'Photo added' : rank > pfpRank ? 'Skipped' : null,
      done: rank > pfpRank,
      current: state.step === 'pfp',
      imageUrl: state.iconUrl,
    },
    {
      id: 'info',
      label: 'Info line',
      value: state.info.trim() || null,
      done: rank > infoRank,
      current: state.step === 'info',
    },
    {
      id: 'about',
      label: 'About',
      value: state.about.trim()
        ? `${state.about.trim().slice(0, 48)}${state.about.length > 48 ? '…' : ''}`
        : null,
      done: rank > aboutRank,
      current: state.step === 'about',
    },
    {
      id: 'safety',
      label: 'Content label',
      value: rank > safetyRank ? safetyLabel(state.safety) : null,
      done: rank > safetyRank,
      current: state.step === 'safety',
    },
  ];
}

export function isWizardFormStep(step: PublicCircleWizardStep): boolean {
  return WIZARD_FORM_STEPS.includes(step) || step === 'review';
}

export function startPublicCircleWizard(founderName?: string | null): {
  state: PublicCircleWizardState;
  reply: StudioBotReply;
} {
  const state = createPublicCircleWizardState(founderName);
  return { state, reply: buildPublicWizardStepReply(state) };
}

export function buildPublicWizardStepReply(state: PublicCircleWizardState): StudioBotReply {
  switch (state.step) {
    case 'name':
      return wizardCard(
        'name',
        'Name your Circle',
        getWizardStepPrompt('name'),
        [],
        wizardBackBottom(state.step)
      );
    case 'handle':
      return wizardCard(
        'handle',
        'Choose your @handle',
        getWizardStepPrompt('handle'),
        [],
        wizardBackBottom(state.step)
      );
    case 'pfp':
      return wizardCard(
        'pfp',
        'Circle profile photo',
        getWizardStepPrompt('pfp'),
        [
          { id: 'pfp_photo', label: 'Upload photo', command: '#wizard_pfp_photo', emoji: '📷' },
          { id: 'pfp_skip', label: 'Skip for now', command: '#wizard_pfp_skip', emoji: '⏭️' },
        ],
        wizardBackBottom(state.step)
      );
    case 'info':
      return wizardCard(
        'info',
        'Circle info line',
        getWizardStepPrompt('info'),
        [],
        wizardBackBottom(state.step)
      );
    case 'about':
      return wizardCard(
        'about',
        'Explain your Circle',
        getWizardStepPrompt('about'),
        [],
        wizardBackBottom(state.step)
      );
    case 'safety':
      return wizardCard(
        'safety',
        'Ghost security & content',
        getWizardStepPrompt('safety'),
        [
          { id: 'safe_std', label: 'Standard', command: '#wizard_safety:standard', emoji: '🛡️' },
          { id: 'safe_mature', label: 'Mature (private)', command: '#wizard_safety:mature', emoji: '🔞' },
          { id: 'safe_18', label: '18+ (private)', command: '#wizard_safety:18plus', emoji: '🔒' },
        ],
        wizardBackBottom(state.step)
      );
    case 'review':
      return wizardCard(
        'review',
        'Review application',
        getWizardStepPrompt('review'),
        [{ id: 'submit', label: 'Submit application', command: '#wizard_submit', emoji: '🚀' }],
        wizardBackBottom(state.step)
      );
    case 'pending':
      return wizardCard(
        'pending',
        'Application in review',
        'Circle is reviewing your public Circle application. Please wait — acceptance is usually quick.',
        [],
        wizardBackBottom(state.step)
      );
    case 'approved':
      return wizardCard(
        'approved',
        'Certificate issued',
        `Your public Circle certificate for @${state.slug}.circle is ready — the same letter appears in Explore.`,
        [{ id: 'dash', label: 'Open dashboard', command: '#wizard_dashboard', emoji: '📊' }],
        wizardBackBottom(state.step)
      );
    case 'dashboard':
      return wizardCard(
        'dashboard',
        `@${state.slug}.circle`,
        'Manage your Circle — members, settings, and Ghost status.',
        [
          { id: 'members', label: 'Members', command: '#wizard_dash_members', emoji: '👥' },
          { id: 'edit', label: 'Edit info', command: '#wizard_dash_edit', emoji: '✏️' },
          { id: 'ghost', label: 'Ghost status', command: '#wizard_dash_ghost', emoji: '👻' },
          { id: 'chat', label: 'Open Circle', command: '#wizard_dash_chat', emoji: '💬' },
        ],
        wizardBackBottom(state.step)
      );
    default:
      return { text: 'Wizard step unknown.' };
  }
}

function safetyLabel(mode: PublicCircleSafetyMode): string {
  if (mode === '18plus') return '18+ private';
  if (mode === 'mature') return 'Mature private';
  return 'Standard public';
}

export type WizardAdvanceResult = {
  state: PublicCircleWizardState | null;
  reply: StudioBotReply;
  error?: string;
  exitWizard?: boolean;
};

export async function advancePublicWizardFromText(
  state: PublicCircleWizardState,
  text: string,
  userId: string
): Promise<WizardAdvanceResult> {
  const input = text.trim();
  const next = { ...state };

  if (state.step === 'name') {
    if (input.length < 2) {
      return {
        state,
        reply: { text: 'Name must be at least 2 characters. Try again below.' },
        error: 'short_name',
      };
    }
    next.name = input.slice(0, 80);
    next.step = 'handle';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (state.step === 'handle') {
    const slug = normalizePublicCircleSlug(input);
    const check = await checkPublicCircleHandle(userId, slug);
    if (!check.ok) {
      const hint = check.similar?.length
        ? `\n\nSimilar taken: ${check.similar.map((s) => `@${s}.circle`).join(', ')}`
        : '';
      return {
        state,
        reply: { text: `${check.reason || 'Handle unavailable.'}${hint}` },
        error: 'bad_handle',
      };
    }
    next.slug = slug;
    next.step = 'pfp';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (state.step === 'info') {
    if (input.length < 8) {
      return {
        state,
        reply: { text: 'Info line is too short — add a bit more detail (8+ characters).' },
        error: 'short_info',
      };
    }
    next.info = input.slice(0, 120);
    next.step = 'about';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (state.step === 'about') {
    if (input.length < 20) {
      return {
        state,
        reply: { text: 'Please write a fuller description (20+ characters) so members know what to expect.' },
        error: 'short_about',
      };
    }
    next.about = input.slice(0, 600);
    next.step = 'safety';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  return { state, reply: { text: 'Use the buttons above for this step, or type when prompted.' } };
}

export async function advancePublicWizardFromCommand(
  state: PublicCircleWizardState,
  command: string,
  userId: string
): Promise<WizardAdvanceResult> {
  const cmd = command.trim().toLowerCase();
  const next = { ...state };

  if (cmd === '#wizard_exit') {
    return { state: null, reply: { text: 'Public Circle setup paused.' }, exitWizard: true };
  }

  if (cmd === '#wizard_back') {
    const retreated = retreatPublicWizardStep(state);
    if (!retreated) {
      return { state: null, reply: { text: 'Public Circle setup paused.' }, exitWizard: true };
    }
    return { state: retreated, reply: buildPublicWizardStepReply(retreated) };
  }

  if (cmd.startsWith('#wizard_handle:')) {
    const slug = normalizePublicCircleSlug(cmd.slice('#wizard_handle:'.length));
    const check = await checkPublicCircleHandle(userId, slug);
    if (!check.ok) {
      return {
        state,
        reply: { text: check.reason || 'That handle is not available.' },
        error: 'bad_handle',
      };
    }
    next.slug = slug;
    next.step = 'pfp';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (cmd === '#wizard_pfp_skip') {
    next.iconUrl = null;
    next.step = 'info';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (cmd === '#wizard_pfp_photo') {
    return { state, reply: buildPublicWizardStepReply(state) };
  }

  if (cmd.startsWith('#wizard_safety:')) {
    const mode = cmd.slice('#wizard_safety:'.length) as PublicCircleSafetyMode;
    if (mode === '18plus' || mode === 'mature') {
      next.safety = mode;
      next.ghostEnabled = true;
    } else {
      next.safety = 'standard';
      next.ghostEnabled = true;
    }
    next.step = 'review';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (cmd === '#wizard_submit') {
    const now = Date.now();
    next.submittedAt = now;
    next.acceptAt = now + REVIEW_MS;
    next.step = 'pending';
    next.circleId = null;
    next.chatId = null;
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (cmd === '#wizard_dashboard') {
    next.step = 'dashboard';
    return { state: next, reply: buildPublicWizardStepReply(next) };
  }

  if (cmd.startsWith('#wizard_dash_')) {
    const action = cmd.replace('#wizard_dash_', '');
    const labels: Record<string, string> = {
      members: 'Member management opens from your Circle dashboard. (Shipping in the next Studio update.)',
      edit: 'Edit Circle info from the dashboard. (Shipping in the next Studio update.)',
      ghost: 'Ghost is active and monitoring your Circle. Status panel ships in the next Studio update.',
      chat:
        state.circleId && state.chatId
          ? `Your Circle @${state.slug}.circle is live — open it from Chats or Explore.`
          : `Your Circle @${state.slug}.circle will appear in Chats once publishing completes.`,
    };
    return { state, reply: { text: labels[action] || 'Dashboard action coming soon.' } };
  }

  return { state, reply: { text: 'Unknown wizard action.' } };
}

export function maybeAdvancePublicWizardReview(
  state: PublicCircleWizardState
): PublicCircleWizardState | null {
  if (state.step !== 'pending' || !state.acceptAt) return null;
  if (Date.now() < state.acceptAt) return null;
  if (!state.circleId) return null;
  return { ...state, step: 'approved' };
}

export async function publishApprovedPublicCircle(
  userId: string,
  state: PublicCircleWizardState
): Promise<{ state: PublicCircleWizardState; error?: string }> {
  if (!state.slug || !state.name) {
    return { state, error: 'Missing Circle name or handle.' };
  }
  try {
    const { circle, certificate } = await publishPublicCircleFromStudio(userId, {
      slug: state.slug,
      name: state.name,
      info: state.info,
      about: state.about,
      iconUrl: state.iconUrl,
      safety: state.safety,
      ghostEnabled: state.ghostEnabled,
    });
    if (!circle?.id) {
      return { state, error: 'Could not publish your Circle. Try again.' };
    }
    return {
      state: {
        ...state,
        step: 'approved',
        circleId: String(circle.id),
        chatId: circle.chat_id ? String(circle.chat_id) : null,
        certificate: certificate ?? state.certificate ?? null,
      },
    };
  } catch (e) {
    const code = typeof (e as { code?: string })?.code === 'string' ? (e as { code: string }).code : '';
    const reason = typeof (e as { reason?: string })?.reason === 'string' ? (e as { reason: string }).reason : '';
    if (code === 'slug_unavailable' && state.slug) {
      try {
        const owned = await fetchMyStudioCircles(userId);
        const existing = owned.find((c) => c.slug === state.slug);
        if (existing?.id) {
          return {
            state: {
              ...state,
              step: 'approved',
              circleId: String(existing.id),
              chatId: existing.chat_id ? String(existing.chat_id) : null,
            },
          };
        }
      } catch {
        /* fall through */
      }
    }
    const msg = reason || (e instanceof Error ? e.message : 'Publish failed.');
    return { state, error: msg };
  }
}

export function buildMyCirclesStudioReply(
  circles: Array<{ slug: string; title: string; badge_label?: string; member_count?: number }>
): StudioBotReply {
  if (!circles.length) {
    return {
      text:
        'You have no Circles yet.\n\nCreate a Public Circle from the menu — it will appear in Explore and Circle Info once published.',
    };
  }
  const lines = circles
    .slice(0, 20)
    .map((c) => {
      const badge = c.badge_label ? ` · ${c.badge_label}` : '';
      const members = typeof c.member_count === 'number' ? ` · ${c.member_count} members` : '';
      return `• @${c.slug}.circle — ${c.title}${badge}${members}`;
    })
    .join('\n');
  return {
    text: `My Circles (${circles.length})\n\n${lines}\n\nTap the Studio menu (☰) to open a Circle or create another.`,
  };
}

export function publicWizardCountdownMs(state: PublicCircleWizardState): number {
  if (!state.acceptAt) return 0;
  return Math.max(0, state.acceptAt - Date.now());
}

export function isPublicWizardCommand(command: string): boolean {
  return command.trim().toLowerCase().startsWith('#wizard_');
}
