/**
 * Turns API `error` string codes into readable copy for `Error.message` / UI.
 * Preserves codes that screens match on exactly (auth/register flows).
 */

const PRESERVE_EXACT_MESSAGE = new Set<string>([
  'network_unreachable',
  'invalid_server_response',
  'bad_credentials',
  'rate_limited',
  'email_taken',
  'bad_display_name',
  'bad_email',
  'bad_password',
  'server_misconfigured',
  'circle_id_exhausted',
  'bad_device_fingerprint',
  'device_account_limit',
]);

const OVERRIDES: Record<string, string> = {
  server_error: 'Something went wrong on our end. Please try again in a moment.',
  not_found: "We couldn't find that resource on the server.",
  mart_api_missing:
    'Mini-circles need the latest Circle API. Run npm run dev:mobile on your PC, then reload the app.',
  mart_install_bad_response: 'Could not finish installing this mini-circle. Try again.',
  no_install: 'Install Saved Messages from Mart first (Mart tab → Get), then try again.',
  mart_save_messages_unavailable: 'Saved Messages is not available yet. Open Mart and tap Get first.',
  read_summary_route_missing:
    'Read receipts need a newer Circle API. Restart the API server (port 3004) and reload the app.',
  not_member: "You're not a member of this circle.",
  forbidden: "You don't have permission to do that.",
  bad_request: 'That request was not valid.',
  bad_payload: 'That request was not valid.',
  bad_room: 'That voice room is not available.',
  bad_peer: 'That contact is not valid.',
  peer_not_found: 'That user could not be found.',
  user_blocked: 'This chat is not available because one of you has blocked the other.',
  blocked: 'This chat is not available because one of you has blocked the other.',
  posting_forbidden: 'You cannot post in this circle.',
  cooldown: 'Please wait a moment before trying again.',
  slug_unavailable: 'That handle was taken while publishing. Pick a different @handle.circle.',
  limit_reached: 'You have reached the maximum number of Circles you can create.',
  https_required: 'This server requires HTTPS for that action.',
  socket_unavailable: 'Live updates are temporarily unavailable. Try again shortly.',
  cannot_ring_self: 'You cannot call yourself.',
  empty_body: 'Nothing to send.',
  proxy_upload_failed: 'Upload failed. Please try again.',
  cms_ai_disabled: 'Blog AI is off until the server has a valid DEEPSEEK_API_KEY (same as translation).',
  cms_ai_bad_key: 'The DeepSeek API key on the server is invalid. Update DEEPSEEK_API_KEY and redeploy.',
  invalid_or_expired_upload_token: 'Upload link expired or invalid. Please try again.',
  dm_prefs_missing: 'Chat preferences were missing from the server response. Please try again.',
  unauthorized: 'Your sign-in expired. Please sign in again.',
  invalid_token: 'Your sign-in expired. Please sign in again.',
  bad_refresh: 'Your sign-in expired. Please sign in again.',
};

function humanizeSnake(code: string): string {
  return code
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** When the body has no `error` string, returns null so callers can use an HTTP/status fallback. */
export function apiUserFacingErrorMessage(raw: string | undefined | null): string | null {
  if (raw == null) return null;
  const code = String(raw).trim();
  if (!code) return null;
  if (PRESERVE_EXACT_MESSAGE.has(code)) return code;
  if (OVERRIDES[code]) return OVERRIDES[code];
  if (/^[a-z][a-z0-9_]*$/i.test(code) && /^[a-z0-9_]+$/.test(code)) {
    return humanizeSnake(code);
  }
  return code;
}

export function apiErrorOrHttpFallback(raw: string | undefined | null, httpFallback: string): string {
  return apiUserFacingErrorMessage(raw) ?? httpFallback;
}
