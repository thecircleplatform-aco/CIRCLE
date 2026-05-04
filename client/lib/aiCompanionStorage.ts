import AsyncStorage from '@react-native-async-storage/async-storage';

const SESSION_INDEX_KEY = 'circle_ai_sessions_index_v2';
const msgKey = (sessionId: string) => `circle_ai_session_msgs_v2_${sessionId}`;

export type AiTurnRole = 'user' | 'assistant';

export type AiStoredMessage =
  | {
      id: string;
      role: 'user';
      kind: 'text';
      text: string;
      createdAt: number;
    }
  | {
      id: string;
      role: 'user';
      kind: 'image';
      /** Local URI for display (same session lifetime). */
      localUri: string;
      caption?: string;
      createdAt: number;
    }
  | {
      id: string;
      role: 'assistant';
      kind: 'text';
      text: string;
      createdAt: number;
    };

export type AiSessionSummary = {
  id: string;
  title: string;
  updatedAt: number;
};

function sortSessions(s: AiSessionSummary[]): AiSessionSummary[] {
  return [...s].sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
}

export async function loadAiSessionSummaries(): Promise<AiSessionSummary[]> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out = parsed.filter(
      (x): x is AiSessionSummary =>
        Boolean(x && typeof x === 'object' && typeof (x as AiSessionSummary).id === 'string')
    );
    return sortSessions(out);
  } catch {
    return [];
  }
}

export async function saveAiSessionSummaries(rows: AiSessionSummary[]): Promise<void> {
  await AsyncStorage.setItem(SESSION_INDEX_KEY, JSON.stringify(sortSessions(rows)));
}

export async function upsertAiSessionSummary(row: AiSessionSummary): Promise<void> {
  const prev = await loadAiSessionSummaries();
  const next = sortSessions([...prev.filter((s) => s.id !== row.id), row]);
  await saveAiSessionSummaries(next);
}

export async function loadAiMessages(sessionId: string): Promise<AiStoredMessage[]> {
  try {
    const raw = await AsyncStorage.getItem(msgKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(Boolean) as AiStoredMessage[];
  } catch {
    return [];
  }
}

export async function saveAiMessages(sessionId: string, messages: AiStoredMessage[]): Promise<void> {
  await AsyncStorage.setItem(msgKey(sessionId), JSON.stringify(messages));
}
