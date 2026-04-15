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
