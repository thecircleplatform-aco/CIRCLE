/** Slash or tap-to-send button on the first keyboard tab (replaces emoji grid). */
export type CustomKeyboardCommand = {
  id?: string;
  command: string;
  label: string;
  description?: string;
  emoji?: string;
};

export type CustomKeyboardTabVisibility = {
  /** Rivenn coach tab (default true). */
  rivenn?: boolean;
  /** Stickers tab (default true). */
  stickers?: boolean;
};

/**
 * Per-surface keyboard customization — same capsule chrome, swappable first tab body.
 * Mini circles / Circle Studio pass this into `ChatSubKeyboardPanel`.
 */
export type CustomKeyboardCustomization = {
  /** `commands` shows text buttons instead of emoji on the first tab. */
  primaryTabMode?: 'emoji' | 'commands';
  /** Capsule label for the first tab (e.g. "Commands"). */
  primaryTabLabel?: string;
  commands?: CustomKeyboardCommand[];
  accentColor?: string;
  showEmojiSearch?: boolean;
  tabs?: CustomKeyboardTabVisibility;
};

export function isCommandsKeyboardMode(custom?: CustomKeyboardCustomization | null): boolean {
  return (
    custom?.primaryTabMode === 'commands' &&
    Array.isArray(custom.commands) &&
    custom.commands.length > 0
  );
}

export function primaryKeyboardTabLabel(custom?: CustomKeyboardCustomization | null): string {
  if (custom?.primaryTabLabel?.trim()) return custom.primaryTabLabel.trim();
  return isCommandsKeyboardMode(custom) ? 'Commands' : 'Emoji';
}

export function keyboardShowsRivennTab(custom?: CustomKeyboardCustomization | null): boolean {
  return custom?.tabs?.rivenn !== false;
}

export function keyboardShowsStickersTab(custom?: CustomKeyboardCustomization | null): boolean {
  return custom?.tabs?.stickers !== false;
}

export function buildCommandsKeyboard(opts: {
  commands: CustomKeyboardCommand[];
  primaryTabLabel?: string;
  accentColor?: string;
  tabs?: CustomKeyboardTabVisibility;
}): CustomKeyboardCustomization {
  return {
    primaryTabMode: 'commands',
    primaryTabLabel: opts.primaryTabLabel ?? 'Commands',
    commands: opts.commands,
    accentColor: opts.accentColor,
    showEmojiSearch: false,
    tabs: opts.tabs,
  };
}
