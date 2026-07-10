import type { CircleStudioAction, CircleStudioCard } from './circleStudioBot';
import { STUDIO_RESTART_COMMAND } from './circleStudioConstants';

export const STUDIO_ACTION_INFO: CircleStudioAction = {
  id: 'info',
  label: 'Info',
  command: '#studio_info',
  emoji: '📊',
};

export const STUDIO_ACTION_IDE: CircleStudioAction = {
  id: 'ide',
  label: 'Get IDE',
  command: '#studio_get_ide',
  emoji: '💻',
};

export const STUDIO_ACTION_RESTART: CircleStudioAction = {
  id: 'restart',
  label: 'Restart Studio',
  command: STUDIO_RESTART_COMMAND,
  emoji: '🔄',
};

export function isStudioBackAction(action: CircleStudioAction): boolean {
  return action.id === 'back' || action.id.startsWith('back_');
}

export function withStudioMenuFooter(
  card: CircleStudioCard,
  opts?: { skipInfo?: boolean; skipIde?: boolean; skipRestart?: boolean }
): CircleStudioCard {
  const menuActions = card.actions.filter((a) => !isStudioBackAction(a));
  const backAction = card.actions.find(isStudioBackAction);

  const ids = new Set(menuActions.map((a) => a.id));
  const primary: CircleStudioAction[] = [...menuActions];
  if (!opts?.skipInfo && !ids.has(STUDIO_ACTION_INFO.id)) primary.push(STUDIO_ACTION_INFO);
  if (!opts?.skipIde && !ids.has(STUDIO_ACTION_IDE.id)) primary.push(STUDIO_ACTION_IDE);

  const bottomActions: CircleStudioAction[] = [];
  if (backAction) bottomActions.push(backAction);
  if (!opts?.skipRestart) bottomActions.push(STUDIO_ACTION_RESTART);

  return {
    ...card,
    actions: primary,
    bottomActions: bottomActions.length ? bottomActions : undefined,
  };
}

export function isStudioRestartAction(command: string): boolean {
  return command === STUDIO_RESTART_COMMAND;
}
