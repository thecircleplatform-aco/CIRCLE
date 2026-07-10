/**
 * Phase 2 — compile declarative *.circlehook.json into internal hook manifests on approve.
 * Does not expose canonical server source to contributors.
 */

const ALLOWED_TRIGGERS = new Set([
  'on_drop_post',
  'on_message_send',
  'on_circle_join',
  'on_profile_update',
  'scheduled_daily',
]);

function validateHook(hook, filePath = '') {
  const errors = [];
  if (!hook || typeof hook !== 'object') {
    return { ok: false, errors: ['invalid_hook'] };
  }
  if (!hook.id || typeof hook.id !== 'string') errors.push(`${filePath}:missing_id`);
  if (!hook.version) errors.push(`${filePath}:missing_version`);
  if (hook.trigger && !ALLOWED_TRIGGERS.has(hook.trigger)) {
    errors.push(`${filePath}:forbidden_trigger:${hook.trigger}`);
  }
  if (hook.rules && !Array.isArray(hook.rules)) errors.push(`${filePath}:rules_must_be_array`);
  return { ok: errors.length === 0, errors };
}

function compileHook(hook, sourcePath) {
  const check = validateHook(hook, sourcePath);
  if (!check.ok) {
    const err = new Error('invalid_hook');
    err.code = 'invalid_hook';
    err.details = check.errors;
    throw err;
  }
  return {
    id: String(hook.id).slice(0, 64),
    version: String(hook.version || '0.1.0'),
    trigger: hook.trigger || 'on_drop_post',
    description: String(hook.description || '').slice(0, 500),
    rules: Array.isArray(hook.rules) ? hook.rules.slice(0, 32) : [],
    sourcePath,
    compiledAt: Date.now(),
    runtime: 'studio-hook-v1',
  };
}

function compileChangesetHooks(changeset) {
  const files = Array.isArray(changeset?.files) ? changeset.files : [];
  const hooks = [];
  const errors = [];
  for (const file of files) {
    const p = String(file?.path || '');
    if (!p.includes('/hooks/') && !p.endsWith('.circlehook.json')) continue;
    try {
      const hook = JSON.parse(String(file.content || '{}'));
      const compiled = compileHook(hook, p);
      hooks.push(compiled);
    } catch (e) {
      errors.push(`${p}:${e?.message || 'parse_error'}`);
    }
  }
  return { hooks, errors, hookCount: hooks.length };
}

module.exports = { validateHook, compileHook, compileChangesetHooks, ALLOWED_TRIGGERS };
