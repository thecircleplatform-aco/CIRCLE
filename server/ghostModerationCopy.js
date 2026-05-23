const { one } = require('./db');
const { GHOST_GUIDE_TIPS_EN } = require('./ghostGuideTipsEn');

const GHOST_GUIDE_START = '[GHOST_GUIDE]';
const GHOST_GUIDE_END = '[/GHOST_GUIDE]';

/** @type {Record<string, { tombstone: string; replyLead: string; cta: string; badge: string; footer: string; guide: object }>} */
const COPY = {
  en: {
    tombstone: 'Ghost deleted this message',
    tapToSee: 'Tap to see',
    replyLead: 'Tap to see',
    cta: 'Tap to see',
    badge: 'Ghost',
    warningBody: 'Your message was removed for breaking circle language rules.',
    reasonLabel: 'Reason: harmful or hateful language',
    footer: 'Ghost keeps circles safer — thanks for helping the community stay welcoming.',
    guide: {
      title: 'How to thrive in a Circle',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: GHOST_GUIDE_TIPS_EN,
    },
  },
  si: {
    tombstone: 'මෙම පණිවිඩය ඉවත් කළා',
    tapToSee: 'බලන්න තට්ටු කරන්න',
    replyLead: 'බලන්න තට්ටු කරන්න',
    cta: 'බලන්න තට්ටු කරන්න',
    badge: 'Ghost',
    footer: 'Ghost Circle වඩාත් ආරක්ෂිත කරයි — ප්‍රජාව සාදරයෙන් තබා ගැනීමට ස්තූතියි.',
    guide: {
      title: 'Circle එකක සාර්ථකව සිටීම',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: [
        {
          id: 'respect',
          title: 'ගෞරවයෙන් කතා කරන්න',
          body: 'අදහස්වලට එරෙහි වන්න, මිනිසුන්ට නොවේ. අපහාස, තර්ජන හෝ හිංසන භාෂාව භාවිතා නොකරන්න.',
        },
        {
          id: 'topic',
          title: 'විෂයට සිටින්න',
          body: 'Threads සහ channels ප්‍රජාවට ප්‍රයෝජනවත් වන ලෙස තබන්න.',
        },
        {
          id: 'threads',
          title: 'Threads වලදීත් එකම නීති',
          body: 'පිළිතුරු threads ද Circle එකේම කොටසක්. එහිදීත් එකම භාෂා නීති වලට අනුකූල වන්න.',
        },
        {
          id: 'voice',
          title: 'හඬ සහ මාධ්‍ය',
          body: 'Voice rooms වලදී කියන දේ text එකේ ඔබේ ස්වරයට ගැලපිය යුතුය.',
        },
        {
          id: 'report',
          title: 'අවශ්‍ය නම් වාර්තා කරන්න',
          body: 'අනාරක්ෂිත දෙයක් දුටුවාද? වාර්තා කරන්න හෝ /ghost සඳහන් කරන්න.',
        },
      ],
    },
  },
  ta: {
    tombstone: 'இந்த செய்தி நீக்கப்பட்டது',
    tapToSee: 'பார்க்க தட்டவும்',
    replyLead: 'பார்க்க தட்டவும்',
    cta: 'பார்க்க தட்டவும்',
    badge: 'Ghost',
    footer: 'Ghost வட்டங்களை பாதுகாப்பாக வைக்கிறது — நன்றி.',
    guide: {
      title: 'வட்டத்தில் நன்றாக இருப்பது எப்படி',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: [
        {
          id: 'respect',
          title: 'மரியாதையுடன் பேசுங்கள்',
          body: 'எண்ணங்களுக்கு எதிராக இருங்கள், மனிதர்களுக்கு அல்ல. அவமானம், மிரட்டல் இல்லை.',
        },
        {
          id: 'topic',
          title: 'தலைப்பில் இருங்கள்',
          body: 'த்ரெட் மற்றும் சேனல்கள் சமூகத்திற்கு பயனுள்ளதாக இருக்கட்டும்.',
        },
        {
          id: 'threads',
          title: 'த்ரெட்களும் அதே விதி',
          body: 'பதில் த்ரெட்களும் வட்டத்தின் பகுதியே — அதே மொழி விதிகள்.',
        },
        { id: 'voice', title: 'குரல் & ஊடகம்', body: 'குரல் அறைகளிலும் அதே நடத்தை பின்பற்றுங்கள்.' },
        { id: 'report', title: 'தேவைப்பட்டால் புகார்', body: 'அச்சுறுத்தல்? புகார் செய்யுங்கள் அல்லது /ghost.' },
      ],
    },
  },
  zh: {
    tombstone: '此消息已移除',
    tapToSee: '点击查看',
    replyLead: '点击查看',
    cta: '点击查看',
    badge: 'Ghost',
    footer: 'Ghost 让圈子更安全 — 感谢帮助社区保持友好。',
    guide: {
      title: '如何在 Circle 中相处',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: [
        { id: 'respect', title: '尊重为先', body: '对事不对人。禁止辱骂、威胁或骚扰。' },
        { id: 'topic', title: '保持主题', body: '让频道和讨论对社区有用。' },
        { id: 'threads', title: '回复串同样适用', body: '回复串也是圈子的一部分，规则相同。' },
        { id: 'voice', title: '语音与媒体', body: '语音房间里的语气应与文字一致。' },
        { id: 'report', title: '需要时举报', body: '看到不安全内容？举报或使用 /ghost。' },
      ],
    },
  },
  hi: {
    tombstone: 'यह संदेश हटा दिया गया',
    tapToSee: 'देखने के लिए टैप करें',
    replyLead: 'देखने के लिए टैप करें',
    cta: 'देखने के लिए टैप करें',
    badge: 'Ghost',
    footer: 'Ghost सर्कल को सुरक्षित रखता है — धन्यवाद।',
    guide: {
      title: 'Circle में कैसे रहें',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: [
        { id: 'respect', title: 'सम्मान से बोलें', body: 'विचारों से भिड़ें, लोगों से नहीं।' },
        { id: 'topic', title: 'विषय पर रहें', body: 'चैनल और थ्रेड समुदाय के लिए उपयोगी रखें।' },
        { id: 'threads', title: 'थ्रेड भी गिनते हैं', body: 'रिप्लाई थ्रेड में भी वही नियम।' },
        { id: 'voice', title: 'वॉइस और मीडिया', body: 'वॉइस रूम में भी वही टोन।' },
        { id: 'report', title: 'रिपोर्ट करें', body: 'खतरनाक? रिपोर्ट करें या /ghost।' },
      ],
    },
  },
  ar: {
    tombstone: 'تمت إزالة هذه الرسالة',
    tapToSee: 'اضغط للعرض',
    replyLead: 'اضغط للعرض',
    cta: 'اضغط للعرض',
    badge: 'Ghost',
    footer: 'Ghost يحافظ على الدوائر — شكراً لمساعدتكم.',
    guide: {
      title: 'كيف تكون مرحباً في الدائرة',
      subtitle: 'Full conduct guide — what Ghost removes and why',
      tips: [
        { id: 'respect', title: 'كن محترماً', body: 'ناقش الأفكار لا الأشخاص. لا إهانات أو تهديدات.' },
        { id: 'topic', title: 'التزم بالموضوع', body: 'اجعل القنوات مفيدة للمجتمع.' },
        { id: 'threads', title: 'الردود أيضاً', body: 'نفس القواعد في سلاسل الردود.' },
        { id: 'voice', title: 'الصوت والوسائط', body: 'نفس الأسلوب في الغرف الصوتية.' },
        { id: 'report', title: 'أبلغ عند الحاجة', body: 'محتوى غير آمن؟ أبلغ أو /ghost.' },
      ],
    },
  },
};

function resolveLangCode(raw) {
  const s = String(raw || 'en').trim().toLowerCase();
  if (!s) return 'en';
  if (COPY[s]) return s;
  if (s.startsWith('zh')) return 'zh';
  if (s.startsWith('si')) return 'si';
  if (s.startsWith('ta')) return 'ta';
  if (s.startsWith('hi')) return 'hi';
  if (s.startsWith('ar')) return 'ar';
  const base = s.split('-')[0];
  if (COPY[base]) return base;
  return 'en';
}

function guidePayloadForLang(langCode, offenseLang) {
  const key = resolveLangCode(langCode);
  const row = COPY[key] || COPY.en;
  const offenseKey = offenseLang ? resolveLangCode(offenseLang) : key;
  const locales = {};
  for (const loc of Object.keys(COPY)) {
    const g = COPY[loc].guide;
    const locRow = COPY[loc] || COPY.en;
    locales[loc] = {
      ...g,
      tips: GHOST_GUIDE_TIPS_EN,
      ctaLabel: locRow.tapToSee || locRow.cta,
      badgeLabel: locRow.badge,
      footerLabel: locRow.footer,
      warningBody: locRow.warningBody || COPY.en.warningBody,
      reasonLabel: locRow.reasonLabel || COPY.en.reasonLabel,
    };
  }
  return {
    ...row.guide,
    tips: GHOST_GUIDE_TIPS_EN,
    lang: key,
    offenseLang: offenseKey,
    ctaLabel: row.tapToSee || row.cta,
    badgeLabel: row.badge,
    footerLabel: row.footer,
    warningBody: row.warningBody,
    reasonLabel: row.reasonLabel,
    locales,
  };
}

function packForLang(langCode, offenseLang) {
  const key = resolveLangCode(langCode);
  const row = COPY[key] || COPY.en;
  return {
    lang: key,
    ...row,
    guide: guidePayloadForLang(langCode, offenseLang),
  };
}

async function langForUser(userId) {
  if (!userId) return 'en';
  try {
    const row = await one('SELECT translation_lang FROM users WHERE id = ? LIMIT 1', [userId]);
    return resolveLangCode(row?.translation_lang);
  } catch {
    return 'en';
  }
}

function ghostTombstoneText(langCode) {
  return packForLang(langCode).tombstone;
}

function buildGhostModerationReplyText(langCode, offenseLang) {
  const pack = packForLang(langCode, offenseLang);
  const guideJson = JSON.stringify(pack.guide);
  const visible = pack.warningBody || pack.tapToSee;
  return `${visible}\n\n${GHOST_GUIDE_START}${guideJson}${GHOST_GUIDE_END}`;
}

function detectTextLang(text) {
  const s = String(text || '');
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[\u0d80-\u0dff]/.test(s)) return 'si';
  if (/[\u0b80-\u0bff]/.test(s)) return 'ta';
  if (/[\u0600-\u06ff]/.test(s)) return 'ar';
  if (/[\u0900-\u097f]/.test(s)) return 'hi';
  return 'en';
}

module.exports = {
  GHOST_GUIDE_START,
  GHOST_GUIDE_END,
  resolveLangCode,
  packForLang,
  langForUser,
  ghostTombstoneText,
  buildGhostModerationReplyText,
  detectTextLang,
};
