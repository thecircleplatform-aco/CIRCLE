import { BRAND_MASCOT } from './brandAssets';

/** In-chat Rivenn agent display name and mascot asset. */
export const EDDIE_AGENT_DISPLAY_NAME = 'Rivenn';
export const RIVENN_AGENT_DISPLAY_NAME = EDDIE_AGENT_DISPLAY_NAME;

/** Primary slash command shown in autocomplete and tappable message tokens. */
export const RIVENN_SLASH_COMMAND = '/Rivenn';

/** Box-style corner radius for Rivenn reply bubbles. */
export const EDDIE_BUBBLE_RADIUS = 8;

export const EDDIE_MASCOT_IMAGE = BRAND_MASCOT;

/** Matches natural mentions like "hey Rivenn" or legacy "hey Eddie". */
export const RIVENN_NATURAL_MENTION_RE = /\b(?:eddie|rivenn)\b/i;

/** Matches `/Rivenn`, `/rivenn`, or legacy `/eddie` at message start. */
export const RIVENN_SLASH_COMMAND_RE = /^\s*\/(?:rivenn|eddie)\b/i;

/** Normalize legacy `/eddie` tokens to `/Rivenn` for display and composer insert. */
export function formatAgentCommandForDisplay(raw: string): string {
  if (/^\/(?:eddie|rivenn)\b/i.test(raw)) return RIVENN_SLASH_COMMAND;
  return raw;
}
