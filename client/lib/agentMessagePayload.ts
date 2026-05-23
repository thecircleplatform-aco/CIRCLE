export type GhostGuideTip = {
  id?: string;
  section?: string;
  title: string;
  body: string;
};

export type GhostGuidePayload = {
  title: string;
  subtitle?: string;
  tips: GhostGuideTip[];
  ctaLabel?: string;
  badgeLabel?: string;
  footerLabel?: string;
  lang?: string;
  /** Language of the removed message (for bilingual Ghost notice). */
  offenseLang?: string;
  warningBody?: string;
  reasonLabel?: string;
  locales?: Record<string, GhostGuidePayload>;
};

export function messageHasGhostGuideMarker(text: string): boolean {
  return String(text || '').includes(GHOST_GUIDE_START);
}

const GHOST_GUIDE_START = '[GHOST_GUIDE]';
const GHOST_GUIDE_END = '[/GHOST_GUIDE]';

export function resolveGhostGuideForLang(
  guide: GhostGuidePayload,
  userLang?: string | null
): GhostGuidePayload {
  const key = String(userLang || 'en')
    .trim()
    .toLowerCase();
  const base = key.startsWith('zh') ? 'zh' : key.split('-')[0];
  const loc = guide.locales?.[base] || guide.locales?.[key];
  if (loc) {
    return {
      ...loc,
      locales: guide.locales,
      lang: base,
      offenseLang: guide.offenseLang,
      warningBody: loc.warningBody || guide.warningBody,
      reasonLabel: loc.reasonLabel || guide.reasonLabel,
    };
  }
  return guide;
}

export function parseGhostGuidePayload(text: string): {
  plainText: string;
  guide: GhostGuidePayload | null;
} {
  const src = String(text || '');
  const s = src.indexOf(GHOST_GUIDE_START);
  if (s < 0) return { plainText: src.trim(), guide: null };
  let e = src.indexOf(GHOST_GUIDE_END, s);
  let jsonPart: string;
  let tailStart: number;
  if (e > s) {
    jsonPart = src.slice(s + GHOST_GUIDE_START.length, e).trim();
    tailStart = e + GHOST_GUIDE_END.length;
  } else {
    jsonPart = src.slice(s + GHOST_GUIDE_START.length).trim();
    tailStart = src.length;
  }
  const plainText = `${src.slice(0, s).trim()}\n${src.slice(tailStart).trim()}`.trim();
  try {
    const parsed = JSON.parse(jsonPart) as Partial<GhostGuidePayload>;
    const tips = Array.isArray(parsed.tips)
      ? parsed.tips
          .map((t) => ({
            id: typeof t?.id === 'string' ? t.id : undefined,
            title: String(t?.title || '').trim(),
            body: String(t?.body || '').trim(),
          }))
          .filter((t) => t.title && t.body)
          .slice(0, 8)
      : [];
    if (!parsed.title || tips.length === 0) return { plainText, guide: null };
    return {
      plainText,
      guide: {
        title: String(parsed.title).slice(0, 120),
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 160) : undefined,
        tips,
        ctaLabel: typeof parsed.ctaLabel === 'string' ? parsed.ctaLabel.slice(0, 200) : undefined,
        badgeLabel: typeof parsed.badgeLabel === 'string' ? parsed.badgeLabel.slice(0, 80) : undefined,
        footerLabel:
          typeof parsed.footerLabel === 'string' ? parsed.footerLabel.slice(0, 240) : undefined,
        lang: typeof parsed.lang === 'string' ? parsed.lang.slice(0, 12) : undefined,
        offenseLang:
          typeof parsed.offenseLang === 'string' ? parsed.offenseLang.slice(0, 12) : undefined,
        warningBody:
          typeof parsed.warningBody === 'string' ? parsed.warningBody.slice(0, 320) : undefined,
        reasonLabel:
          typeof parsed.reasonLabel === 'string' ? parsed.reasonLabel.slice(0, 160) : undefined,
        locales:
          parsed.locales && typeof parsed.locales === 'object'
            ? (parsed.locales as Record<string, GhostGuidePayload>)
            : undefined,
      },
    };
  } catch {
    return { plainText, guide: null };
  }
}

/** Strip guide block so list previews / fallbacks never show raw JSON. */
export function ghostGuidePlainLine(text: string): string {
  const { plainText, guide } = parseGhostGuidePayload(text);
  if (guide?.warningBody?.trim()) return guide.warningBody.trim();
  if (plainText.trim()) return plainText.trim();
  if (messageHasGhostGuideMarker(text)) return 'Tap to see';
  return '';
}

export type AgentChartPayload = {
  title: string;
  labels: string[];
  values: number[];
  chartType?: 'bar' | 'pie';
  size?: 'small' | 'normal';
};

const START = '[CHART_JSON]';
const END = '[/CHART_JSON]';

export function parseAgentChartPayload(text: string): {
  plainText: string;
  chart: AgentChartPayload | null;
} {
  const src = String(text || '');
  const s = src.indexOf(START);
  const e = src.indexOf(END);
  if (s < 0 || e < 0 || e <= s) return { plainText: src, chart: null };
  const jsonPart = src.slice(s + START.length, e).trim();
  const plainText = `${src.slice(0, s).trim()}\n${src.slice(e + END.length).trim()}`.trim();
  try {
    const parsed = JSON.parse(jsonPart) as Partial<AgentChartPayload>;
    const labels = Array.isArray(parsed.labels) ? parsed.labels.map((v) => String(v)).slice(0, 8) : [];
    const values = Array.isArray(parsed.values)
      ? parsed.values.map((v) => Number(v)).filter((n) => Number.isFinite(n)).slice(0, 8)
      : [];
    if (!parsed.title || labels.length === 0 || values.length === 0 || labels.length !== values.length) {
      return { plainText, chart: null };
    }
    return {
      plainText,
      chart: {
        title: String(parsed.title).slice(0, 80),
        labels,
        values,
        chartType: parsed.chartType === 'pie' ? 'pie' : 'bar',
        size: parsed.size === 'small' ? 'small' : 'normal',
      },
    };
  } catch {
    return { plainText, chart: null };
  }
}
