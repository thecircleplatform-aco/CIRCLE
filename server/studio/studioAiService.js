const { companionAiRespond } = require('../aiCompanionGeminiService');

const STUDIO_SYSTEM = `You are Circle AI inside Circle Studio — a contributor platform for Circle.
You ONLY work with .circle files (Circle Studio's private format — not JavaScript or Python).
Help with Components (existing UI) and Plugins (new features) in .circle format.
Pages are locked: Drops, Circles, Chats, Marketplace, You. Contributors improve them via components and plugins.
Never mention React Native, FastAPI, databases, git, or production infrastructure.
Be concise and friendly for non-developers.`;

function offlineFallback(message) {
  const q = String(message || '').toLowerCase();
  if (q.includes('chatbubble') || q.includes('component')) {
    return 'Open Components, pick ChatBubble, and use Visual properties or Circle syntax. The preview updates as you type.';
  }
  if (q.includes('submit') || q.includes('review')) {
    return 'Click Submit in the preview panel when you are happy with your changes. Sign in with your Circle account first.';
  }
  if (q.includes('color') || q.includes('spacing') || q.includes('modern')) {
    return 'Describe the look you want — AI will update the active component. Try "softer colors" or "more padding".';
  }
  return 'Circle AI is offline. Set DEEPSEEK_API_KEY or GEMINI_API_KEY in server/.env, or edit components manually in the Components section.';
}

async function studioAiChat({ message, history = [], context = {} }) {
  const msg = String(message || '').trim().slice(0, 4000);
  if (!msg) {
    const err = new Error('empty_message');
    err.code = 'empty_message';
    throw err;
  }

  const contextBlock = [
    context.activeFile ? `Active file: ${context.activeFile}` : '',
    context.activePanel ? `Panel: ${context.activePanel}` : '',
    context.selection ? `Selection:\n${String(context.selection).slice(0, 2000)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const augmented = contextBlock
    ? `${msg}\n\n--- Studio context ---\n${contextBlock}`
    : msg;

  try {
    const reply = await companionAiRespond({
      history: [
        { role: 'user', text: STUDIO_SYSTEM },
        { role: 'assistant', text: 'Understood. I will help with Circle Studio UI and hooks only.' },
        ...(Array.isArray(history) ? history.slice(-12) : []),
      ],
      message: augmented,
      intent: 'companion',
    });
    return { reply: String(reply || '').trim(), mode: 'live' };
  } catch (e) {
    return {
      reply: offlineFallback(msg, context),
      mode: 'offline',
      reason: e?.code || e?.message || 'ai_unavailable',
    };
  }
}

async function generateComponentSubmissionSummary({ componentId, section, changeSummary, diff } = {}) {
  const fallback = String(changeSummary || diff?.summary || `Updated ${section}/${componentId}`).slice(0, 500);
  const prompt = `Write a 1-2 sentence contributor-friendly summary of this component change for reviewers.
Component: ${section}/${componentId}
Contributor note: ${changeSummary || '(none)'}
Technical diff summary: ${diff?.summary || '(none)'}
Reply with plain text only, no markdown.`;

  try {
    const reply = await companionAiRespond({
      history: [
        { role: 'user', text: 'You summarize UI component contributions for a design review queue.' },
        { role: 'assistant', text: 'Understood.' },
      ],
      message: prompt,
      intent: 'companion',
    });
    return String(reply || fallback).trim().slice(0, 2000) || fallback;
  } catch {
    return fallback;
  }
}

module.exports = { studioAiChat, generateComponentSubmissionSummary, STUDIO_SYSTEM };
