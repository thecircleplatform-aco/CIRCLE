const MARKETPLACE_ITEMS = [
  {
    id: 'mp_reactions',
    title: 'Add message reactions',
    type: 'feature_request',
    reward: '50 Circle Credits',
    description: 'Reaction picker, reactions table, and chat bubble UI.',
    difficulty: 'medium',
    claims: 0,
  },
  {
    id: 'mp_moderation',
    title: 'Community moderation workflow',
    type: 'community_challenge',
    reward: '100 Circle Credits',
    description: 'Node-based workflow for flag → review → notify.',
    difficulty: 'hard',
    claims: 0,
  },
  {
    id: 'mp_theme_preview',
    title: 'Fix preview refresh on theme change',
    type: 'bug_bounty',
    reward: '$25',
    description: 'Preview should hot-reload when theme.tokens.json changes.',
    difficulty: 'easy',
    claims: 2,
  },
  {
    id: 'mp_ai_agents',
    title: 'AI agent onboarding screen',
    type: 'improvement',
    reward: '75 Circle Credits',
    description: 'Screen + workflow for creating custom AI agents.',
    difficulty: 'medium',
    claims: 0,
  },
];

function listMarketplace() {
  return MARKETPLACE_ITEMS.map((item) => ({ ...item }));
}

function claimTask(taskId, userId) {
  const item = MARKETPLACE_ITEMS.find((m) => m.id === taskId);
  if (!item) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  item.claims += 1;
  return { ok: true, task: { ...item }, claimedBy: userId };
}

module.exports = { listMarketplace, claimTask };
