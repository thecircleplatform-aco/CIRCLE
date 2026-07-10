/** Circle Studio built-in AI quota (per signed-in user). */
const STUDIO_AI_LIMIT = { windowMs: 3_600_000, max: 30 };

function studioAiKey(userId) {
  return `ai-studio:${userId}`;
}

module.exports = { STUDIO_AI_LIMIT, studioAiKey };
