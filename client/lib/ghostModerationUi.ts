import { GHOST_GUIDE_TIPS_EN } from './ghostGuideTipsEn';

/** Client fallbacks when server copy is missing (matches server ghostModerationCopy keys). */
const UI: Record<
  string,
  {
    badge: string;
    cta: string;
    tapToSee: string;
    footer: string;
    removedTag: string;
    /** Short tombstone — mirrors “This message was deleted”. */
    tombstoneShort: string;
    adminDeletedShort: string;
    warningBody: string;
    reasonLabel: string;
    tapToSeeReason: string;
    seeGuideline: string;
    seeStatus: string;
    showInEnglish: string;
    showInOffenseLang: string;
  }
> = {
  en: {
    badge: 'Ghost',
    cta: 'Tap to see',
    tapToSee: 'Tap to see',
    footer: 'Ghost keeps circles safer — thanks for helping the community stay welcoming.',
    removedTag: 'removed',
    tombstoneShort: 'Ghost deleted this message',
    adminDeletedShort: 'Admin deleted this message',
    warningBody: 'Your message was removed for breaking circle language rules.',
    reasonLabel: 'Reason: harmful or hateful language',
    tapToSeeReason: 'Tap to see reason',
    seeGuideline: 'See guideline',
    seeStatus: 'See status',
    showInEnglish: 'Show in English',
    showInOffenseLang: 'Show original language',
  },
  si: {
    badge: 'Ghost',
    cta: 'බලන්න තට්ටු කරන්න',
    tapToSee: 'බලන්න තට්ටු කරන්න',
    footer: 'Ghost Circle වඩාත් ආරක්ෂිත කරයි.',
    removedTag: 'ඉවත් කළා',
    tombstoneShort: 'Ghost මෙම පණිවිඩය මකා දැමීය',
    adminDeletedShort: 'පරිපාලක මෙම පණිවිඩය මකා දැමීය',
    warningBody: 'Circle භාෂා නීති උල්ලංඝනය කර ඔබේ පණිවිඩය ඉවත් කළා.',
    reasonLabel: 'හේතුව: අපහාස හෝ ද්වේෂ සහිත භාෂාව',
    tapToSeeReason: 'හේතුව බලන්න තට්ටු කරන්න',
    seeGuideline: 'මාර්ගෝපදේශය බලන්න',
    seeStatus: 'තත්වය බලන්න',
    showInEnglish: 'ඉංග්‍රීසියෙන් පෙන්වන්න',
    showInOffenseLang: 'මුල් භාෂාව පෙන්වන්න',
  },
  ta: {
    badge: 'Ghost',
    cta: 'பார்க்க தட்டவும்',
    tapToSee: 'பார்க்க தட்டவும்',
    footer: 'Ghost வட்டங்களை பாதுகாப்பாக வைக்கிறது.',
    removedTag: 'நீக்கப்பட்டது',
    tombstoneShort: 'Ghost இந்த செய்தியை நீக்கியது',
    adminDeletedShort: 'நிர்வாகி இந்த செய்தியை நீக்கியது',
    warningBody: 'வட்ட மொழி விதிகளை மீறியதால் உங்கள் செய்தி அகற்றப்பட்டது.',
    reasonLabel: 'காரணம்: தீங்கு விளைவிக்கும் அல்லது வெறுப்பு மொழி',
    tapToSeeReason: 'காரணத்தைப் பார்க்க தட்டவும்',
    seeGuideline: 'வழிகாட்டி பார்க்க',
    seeStatus: 'நிலை பார்க்க',
    showInEnglish: 'ஆங்கிலத்தில் காட்டு',
    showInOffenseLang: 'அசல் மொழியில் காட்டு',
  },
  zh: {
    badge: 'Ghost',
    cta: '点击查看',
    tapToSee: '点击查看',
    footer: 'Ghost 让圈子更安全。',
    removedTag: '已移除',
    tombstoneShort: 'Ghost 已删除此消息',
    adminDeletedShort: '管理员已删除此消息',
    warningBody: '你的消息因违反圈子语言规则已被移除。',
    reasonLabel: '原因：有害或仇恨言论',
    tapToSeeReason: '点击查看原因',
    seeGuideline: '查看守则',
    seeStatus: '查看状态',
    showInEnglish: '显示英文',
    showInOffenseLang: '显示原文',
  },
};

export function resolveGhostUiLang(raw?: string | null): string {
  const s = String(raw || 'en').trim().toLowerCase();
  if (UI[s]) return s;
  if (s.startsWith('zh')) return 'zh';
  if (s.startsWith('si')) return 'si';
  if (s.startsWith('ta')) return 'ta';
  return 'en';
}

export function ghostUiLabels(lang?: string | null) {
  const key = resolveGhostUiLang(lang);
  return UI[key] || UI.en;
}

/** One-line tombstone in chat (same slot as “This message was deleted”). */
export function ghostDeletedTombstoneText(lang?: string | null): string {
  return ghostUiLabels(lang).tombstoneShort;
}

export function adminDeletedTombstoneText(lang?: string | null): string {
  return ghostUiLabels(lang).adminDeletedShort;
}

/** Legacy DB rows stored long copy — always show the short Ghost tombstone. */
export function normalizeGhostTombstoneCopy(
  raw: string | undefined,
  lang?: string | null
): string {
  const short = ghostDeletedTombstoneText(lang);
  const t = (raw || '').trim();
  if (!t) return short;
  if (/ghost/i.test(t) && /(removed|deleted)/i.test(t)) return short;
  return t;
}

/** Tombstone line for deleted rows. */
export function deletedMessageTombstoneText(
  msg: { kind?: string; text?: string; ghostModerated?: boolean; adminModerated?: boolean },
  lang?: string | null
): string {
  if (msg.ghostModerated) return normalizeGhostTombstoneCopy(msg.text, lang);
  if (msg.adminModerated) {
    const raw = typeof msg.text === 'string' ? msg.text.trim() : '';
    return raw.length > 0 ? raw : adminDeletedTombstoneText(lang);
  }
  const raw = typeof msg.text === 'string' ? msg.text.trim() : '';
  if (raw.length > 0) return raw;
  return 'This message was deleted';
}

/** When server JSON fails to parse, still render a Ghost card (never raw [GHOST_GUIDE]). */
export function fallbackGhostGuide(lang?: string | null) {
  const ui = ghostUiLabels(lang);
  const key = resolveGhostUiLang(lang);
  return {
    title: 'How to thrive in a Circle',
    subtitle: 'Full conduct guide — what Ghost removes and why',
    lang: key,
    offenseLang: key,
    warningBody: ui.warningBody,
    reasonLabel: ui.reasonLabel,
    ctaLabel: ui.tapToSee,
    badgeLabel: ui.badge,
    footerLabel: ui.footer,
    tips: GHOST_GUIDE_TIPS_EN,
  };
}
