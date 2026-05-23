import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';

export type CreateRoomWizardPayload = {
  title: string;
  description: string;
  visibility: 'public' | 'private';
  kind: 'voice' | 'video';
  maxParticipants: number;
  circleId: string;
  waitingRoom: boolean;
  lowDataMode: boolean;
  language: string;
};

type Props = {
  visible: boolean;
  circles: DiscoverCircle[];
  defaultKind: 'voice' | 'video';
  busy?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateRoomWizardPayload) => void;
};

export default function CreateRoomWizard({
  visible,
  circles,
  defaultKind,
  busy = false,
  onClose,
  onSubmit,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [kind, setKind] = useState<'voice' | 'video'>(defaultKind);
  const [maxParticipants, setMaxParticipants] = useState(kind === 'video' ? 12 : 50);
  const [circleId, setCircleId] = useState(circles[0]?.circleId ?? 'main');
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [lowDataMode, setLowDataMode] = useState(false);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[styles.heading, { color: theme.text }]}>{t('voice.wizard.title')}</Text>
          <Text style={[styles.label, { color: theme.textMuted }]}>{t('voice.wizard.name')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t('voice.wizard.name')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
          />
          <Text style={[styles.label, { color: theme.textMuted }]}>{t('voice.wizard.description')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            style={[styles.input, styles.inputMulti, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
          />
          <View style={styles.row}>
            {(['public', 'private'] as const).map((v) => (
              <Pressable
                key={v}
                onPress={() => setVisibility(v)}
                style={[styles.chip, visibility === v && { backgroundColor: theme.accentSoft }]}
              >
                <Text style={{ color: visibility === v ? theme.accent : theme.textSecondary, fontWeight: '700' }}>
                  {v === 'public' ? t('voice.wizard.public') : t('voice.wizard.private')}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            {(['voice', 'video'] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  setKind(k);
                  setMaxParticipants(k === 'video' ? 12 : 50);
                }}
                style={[styles.chip, kind === k && { backgroundColor: theme.accentSoft }]}
              >
                <Text style={{ color: kind === k ? theme.accent : theme.textSecondary, fontWeight: '700' }}>
                  {k === 'voice' ? 'Voice' : 'Video'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.label, { color: theme.textMuted }]}>
            {t('voice.wizard.maxParticipants')}: {maxParticipants}
          </Text>
          <View style={styles.row}>
            {[12, 25, 50].map((n) => (
              <Pressable key={n} onPress={() => setMaxParticipants(n)} style={styles.chip}>
                <Text style={{ color: maxParticipants === n ? theme.accent : theme.textSecondary }}>{n}</Text>
              </Pressable>
            ))}
          </View>
          {circles.map((c) => (
            <Pressable key={c.circleId} onPress={() => setCircleId(c.circleId)} style={styles.chip}>
              <Text style={{ color: circleId === c.circleId ? theme.accent : theme.textSecondary }}>
                {c.title || c.circleId}
              </Text>
            </Pressable>
          ))}
          <View style={styles.switchRow}>
            <Text style={{ color: theme.text }}>{t('voice.wizard.waitingRoom')}</Text>
            <Switch value={waitingRoom} onValueChange={setWaitingRoom} />
          </View>
          <View style={styles.switchRow}>
            <Text style={{ color: theme.text }}>{t('voice.wizard.lowData')}</Text>
            <Switch value={lowDataMode} onValueChange={setLowDataMode} />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Pressable onPress={onClose} disabled={busy} style={[styles.footerBtn, { borderColor: theme.border, borderWidth: 1 }]}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{t('voice.wizard.cancel')}</Text>
          </Pressable>
          <Pressable
            disabled={busy || !title.trim()}
            onPress={() =>
              onSubmit({
                title: title.trim(),
                description: description.trim(),
                visibility,
                kind,
                maxParticipants,
                circleId,
                waitingRoom,
                lowDataMode,
                language: 'en',
              })
            }
            style={[styles.footerBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={{ color: theme.accentFg, fontWeight: '800' }}>{t('voice.wizard.create')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 20, gap: 10, paddingBottom: 100 },
  heading: { fontSize: 22, fontWeight: '800', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  inputMulti: { minHeight: 72, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  footer: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#334155' },
  footerBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12 },
});
