import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import type { AdminAgentPrompts } from '../../../lib/adminApi';
import {
  fetchAdminAgentPrompts,
  fetchAdminAiSupportKnowledge,
  updateAdminAgentPrompts,
  updateAdminAiSupportKnowledge,
} from '../../../lib/adminApi';
import { webStyles as styles } from './adminWebSharedStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  neutralBtn: string;
};

type Props = {
  colors: Colors;
  sessionUserId: string | null;
  refreshTick: number | null;
  withRefresh: (fn: () => Promise<void>) => Promise<void>;
};

export default function AdminWebAgentsScreen({ colors, sessionUserId, refreshTick, withRefresh }: Props) {
  const [eddie, setEddie] = useState('');
  const [ghost, setGhost] = useState('');
  const [aiKnowledgeMd, setAiKnowledgeMd] = useState('');
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [dirtyAiMd, setDirtyAiMd] = useState(false);

  const load = useCallback(async () => {
    if (!sessionUserId) {
      setEddie('');
      setGhost('');
      setAiKnowledgeMd('');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [next, kb] = await Promise.all([
        fetchAdminAgentPrompts(sessionUserId),
        fetchAdminAiSupportKnowledge(sessionUserId),
      ]);
      setEddie(next.eddieSystemPrompt);
      setGhost(next.ghostSystemPrompt);
      setAiKnowledgeMd(kb);
      setDirty(false);
      setDirtyAiMd(false);
    } catch (e) {
      Alert.alert('Load failed', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, padding: 24 }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>Agents & AI Support knowledge</Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          Rivenn/Ghost prompts override in-chat slash agents. AI Support knowledge (ai.md) is injected into Admin
          Contact → AI Support (DeepSeek text + Gemini images). Super-admin required to save agent prompts and
          knowledge.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
            onPress={() => {
              setEddie('');
              setGhost('');
              setDirty(true);
            }}
          >
            <Text style={styles.actionText}>Clear fields</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const next = await updateAdminAgentPrompts(sessionUserId, {
                      eddieSystemPrompt: eddie,
                      ghostSystemPrompt: ghost,
                    });
                    setEddie(next.eddieSystemPrompt);
                    setGhost(next.ghostSystemPrompt);
                    setDirty(false);
                    Alert.alert('Saved', 'Agent prompts updated.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{dirty ? 'Save prompts' : 'Saved'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Rivenn (/Rivenn)</Text>
        <TextInput
          placeholder="Custom system prompt prefix…"
          placeholderTextColor={colors.muted}
          value={eddie}
          onChangeText={(v) => {
            setEddie(v);
            setDirty(true);
          }}
          multiline
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 160, textAlignVertical: 'top' }]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Ghost (/ghost)</Text>
        <TextInput
          placeholder="Custom system prompt prefix…"
          placeholderTextColor={colors.muted}
          value={ghost}
          onChangeText={(v) => {
            setGhost(v);
            setDirty(true);
          }}
          multiline
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 160, textAlignVertical: 'top' }]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Support knowledge (ai.md)</Text>
        <Text style={[styles.small, { color: colors.muted, marginBottom: 8 }]}>
          Markdown describing the product (tabs, flows, policies). End users never see this file; the support models
          read it server-side with each reply.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const next = await updateAdminAiSupportKnowledge(sessionUserId, aiKnowledgeMd);
                    setAiKnowledgeMd(next);
                    setDirtyAiMd(false);
                    Alert.alert('Saved', 'AI Support knowledge updated.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{dirtyAiMd ? 'Save ai.md' : 'Knowledge saved'}</Text>
          </Pressable>
        </View>
        <TextInput
          placeholder="# Circle app…"
          placeholderTextColor={colors.muted}
          value={aiKnowledgeMd}
          onChangeText={(v) => {
            setAiKnowledgeMd(v);
            setDirtyAiMd(true);
          }}
          multiline
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.cardSoft,
              borderColor: colors.border,
              minHeight: 280,
              textAlignVertical: 'top',
            },
          ]}
        />
      </View>
    </View>
  );
}
