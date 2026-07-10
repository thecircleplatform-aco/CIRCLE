import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand/index.js';

const STORAGE_KEY = 'circle:message-outbox:v1';

export type OutboxItem = {
  id: string;
  chatId: string;
  body: Record<string, unknown>;
  createdAt: number;
  attempts: number;
};

type OutboxState = {
  items: OutboxItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueue: (chatId: string, body: Record<string, unknown>) => Promise<string>;
  remove: (id: string) => Promise<void>;
  bumpAttempt: (id: string) => Promise<void>;
};

async function readStored(): Promise<OutboxItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OutboxItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeStored(items: OutboxItem[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export const useMessageOutboxStore = create<OutboxState>((set, get) => ({
  items: [],
  hydrated: false,

  hydrate: async () => {
    const items = await readStored();
    set({ items, hydrated: true });
  },

  enqueue: async (chatId, body) => {
    const id = `outbox-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const item: OutboxItem = { id, chatId, body, createdAt: Date.now(), attempts: 0 };
    const next = [...get().items, item];
    await writeStored(next);
    set({ items: next });
    return id;
  },

  remove: async (id) => {
    const next = get().items.filter((x) => x.id !== id);
    await writeStored(next);
    set({ items: next });
  },

  bumpAttempt: async (id) => {
    const next = get().items.map((x) => (x.id === id ? { ...x, attempts: x.attempts + 1 } : x));
    await writeStored(next);
    set({ items: next });
  },
}));
