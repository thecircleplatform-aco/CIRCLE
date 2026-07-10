/** English conduct guide — keep in sync with server/ghostGuideTipsEn.js */

export type GhostGuideTipItem = {
  section?: string;
  id: string;
  title: string;
  body: string;
};

export const GHOST_GUIDE_TIPS_EN: GhostGuideTipItem[] = [
  {
    section: 'The basics',
    id: 'respect',
    title: 'Lead with respect',
    body: 'Disagree with ideas, not people. Everyone in the circle deserves a baseline of courtesy.',
  },
  {
    section: 'The basics',
    id: 'threads',
    title: 'Threads count too',
    body: 'Reply threads under Rivenn posts or any message are still the circle. The same rules apply there.',
  },
  {
    section: 'The basics',
    id: 'topic',
    title: 'Stay on topic',
    body: 'Keep channels useful for the community. Unrelated drama, pile-ons, or spam derail the space.',
  },
  {
    section: 'The basics',
    id: 'language',
    title: 'Use clear, civil language',
    body: 'Strong opinions are fine. Personal attacks, dehumanizing language, and baiting are not.',
  },
  {
    section: 'Never allowed — hate',
    id: 'racism',
    title: 'Racism & ethnic hate',
    body: 'Slurs, stereotypes used to attack, or content that demeans people because of race or ethnicity.',
  },
  {
    section: 'Never allowed — hate',
    id: 'religion',
    title: 'Religious hate',
    body: 'Attacks on people because of faith or belief, including slurs and calls for exclusion or harm.',
  },
  {
    section: 'Never allowed — hate',
    id: 'gender',
    title: 'Sexism, homophobia & transphobia',
    body: 'Misgendering to harass, slurs, or denying someone’s identity as a weapon against them.',
  },
  {
    section: 'Never allowed — hate',
    id: 'disability',
    title: 'Ableism & disability slurs',
    body: 'Mocking disability, using slurs, or telling people to harm themselves because of how they are.',
  },
  {
    section: 'Never allowed — hate',
    id: 'nationality',
    title: 'Xenophobia & nationality attacks',
    body: 'Dehumanizing people based on where they are from, immigration status, or national origin.',
  },
  {
    section: 'Never allowed — harassment',
    id: 'threats',
    title: 'Threats & wishes of harm',
    body: 'Threatening violence, death, or serious harm — even as a “joke” or in song lyrics pasted to target someone.',
  },
  {
    section: 'Never allowed — harassment',
    id: 'harassment',
    title: 'Targeted harassment',
    body: 'Repeated insults, dogpiling, or following someone across threads to pressure or humiliate them.',
  },
  {
    section: 'Never allowed — harassment',
    id: 'bullying',
    title: 'Bullying & humiliation',
    body: 'Sharing private embarrassments, mockery of appearance, or ganging up on a member who is already down.',
  },
  {
    section: 'Never allowed — harassment',
    id: 'sexual-harassment',
    title: 'Sexual harassment',
    body: 'Unwanted sexual comments, propositions, or graphic descriptions aimed at a person without consent.',
  },
  {
    section: 'Never allowed — slurs',
    id: 'slurs',
    title: 'Slurs & reclaimed slurs used as attacks',
    body: 'Racial, homophobic, transphobic, and other slurs — including when used to insult, not reclaim.',
  },
  {
    section: 'Never allowed — slurs',
    id: 'profanity-targeted',
    title: 'Profanity aimed at a person',
    body: 'Heavy swearing at someone to demean them. Casual swearing not directed at a person is handled case by case.',
  },
  {
    section: 'Never allowed — violence',
    id: 'violence',
    title: 'Violence & gore',
    body: 'Celebrating real-world violence, encouraging fights, or sharing graphic gore to shock the chat.',
  },
  {
    section: 'Never allowed — violence',
    id: 'self-harm',
    title: 'Self-harm encouragement',
    body: 'Telling someone to hurt or kill themselves, or encouraging eating disorders or self-injury.',
  },
  {
    section: 'Never allowed — sexual content',
    id: 'sexual-explicit',
    title: 'Explicit sexual content',
    body: 'Porn, explicit nudity, or detailed sexual acts in public circle channels or threads.',
  },
  {
    section: 'Never allowed — sexual content',
    id: 'minors',
    title: 'Anything involving minors',
    body: 'Sexual content, grooming, or suggestive material involving anyone under 18 — zero tolerance.',
  },
  {
    section: 'Never allowed — safety',
    id: 'doxxing',
    title: 'Doxxing & privacy violations',
    body: 'Posting private addresses, phone numbers, workplace info, or photos meant to expose someone.',
  },
  {
    section: 'Never allowed — safety',
    id: 'impersonation',
    title: 'Impersonation & fraud',
    body: 'Pretending to be another member, staff, or Rivenn/Ghost to trick people or steal accounts.',
  },
  {
    section: 'Never allowed — safety',
    id: 'scams',
    title: 'Scams & dangerous links',
    body: 'Phishing, crypto scams, malware links, or tricking members into sending money or credentials.',
  },
  {
    section: 'Never allowed — safety',
    id: 'illegal',
    title: 'Illegal activity',
    body: 'Selling illegal goods, instructions for serious crimes, or coordinating harm against others.',
  },
  {
    section: 'Spam & noise',
    id: 'spam',
    title: 'Spam & flooding',
    body: 'Copy-paste floods, repeated identical messages, or ads unrelated to the circle without permission.',
  },
  {
    section: 'Spam & noise',
    id: 'raid',
    title: 'Raids & brigading',
    body: 'Bringing outside groups in to overwhelm a channel, mass-report abuse, or coordinate attacks.',
  },
  {
    section: 'Spam & noise',
    id: 'caps',
    title: 'Screaming & rage-bait',
    body: 'ALL CAPS rants, outrage farming, or content designed only to start fights.',
  },
  {
    section: 'Voice & media',
    id: 'voice',
    title: 'Voice rooms & clips',
    body: 'What you say live or in voice messages must follow the same rules as text — Ghost moderates those too.',
  },
  {
    section: 'Voice & media',
    id: 'media',
    title: 'Images, video & stickers',
    body: 'Hateful memes, violent clips, or sexual media in the timeline are treated like text violations.',
  },
  {
    section: 'Agents & commands',
    id: 'rivenn',
    title: '/Rivenn & agent posts',
    body: 'Comments on Rivenn posts are public threads. No hate or harassment in replies there either.',
  },
  {
    section: 'Agents & commands',
    id: 'ghost-cmd',
    title: '/ghost is for safety reports',
    body: 'Use /ghost to ask about rules or report patterns — not to evade moderation or harass others.',
  },
  {
    section: 'What Ghost does',
    id: 'removal',
    title: 'When Ghost removes a message',
    body: 'The message becomes a short removal notice. Others do not see your original text.',
  },
  {
    section: 'What Ghost does',
    id: 'warning',
    title: 'Warning in the chat',
    body: 'Ghost may post a warning card so you know which rule was broken and how to read the guideline.',
  },
  {
    section: 'What Ghost does',
    id: 'status',
    title: 'Circle status & trust',
    body: 'Repeated violations can lower your Circle health score in Settings — see “See status” on the warning.',
  },
  {
    section: 'What Ghost does',
    id: 'appeal',
    title: 'Accidental removal',
    body: 'If you believe it was a mistake, slow down, re-read the guideline, and avoid repeating the same language.',
  },
  {
    section: 'What you can do',
    id: 'report',
    title: 'Report unsafe behavior',
    body: 'Use in-app report tools or tell moderators. Do not retaliate with the same kind of language.',
  },
  {
    section: 'What you can do',
    id: 'dm',
    title: 'Take disputes to DMs',
    body: 'Heated 1:1 arguments belong in DMs with consent — not in the shared circle timeline.',
  },
  {
    section: 'What you can do',
    id: 'welcome',
    title: 'Help newcomers',
    body: 'Point people to this guideline. Welcoming circles grow when everyone knows the line.',
  },
];
