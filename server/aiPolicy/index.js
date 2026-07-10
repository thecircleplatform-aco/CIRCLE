const fs = require('fs');
const path = require('path');

const POLICY_DIR = path.join(__dirname);

function readPolicy(name) {
  const p = path.join(POLICY_DIR, `${name}.md`);
  if (!fs.existsSync(p)) return '';
  return fs.readFileSync(p, 'utf8').trim();
}

function buildSystemPrompt(parts = ['core']) {
  return parts
    .map((part) => readPolicy(part))
    .filter(Boolean)
    .join('\n\n');
}

module.exports = {
  readPolicy,
  buildSystemPrompt,
  policies: {
    core: () => readPolicy('core'),
    translate: () => readPolicy('translate'),
    drops: () => readPolicy('drops'),
    escalation: () => readPolicy('escalation'),
  },
};
