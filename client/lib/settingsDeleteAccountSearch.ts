/** Only exact words/phrases — typing "de" or "del" must not reveal delete account. */
const DELETE_PHRASES = new Set([
  'delete',
  'deletion',
  'deleting',
  'delete account',
  'delete my account',
  'account deletion',
  'account delete',
  'remove account',
]);

export function matchesDeleteAccountSearch(raw: string): boolean {
  const q = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return false;
  return DELETE_PHRASES.has(q);
}
