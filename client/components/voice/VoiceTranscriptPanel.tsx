import * as Clipboard from 'expo-clipboard';
import { ChevronDown, ChevronUp, Copy, Languages, Sparkles } from 'lucide-react-native';
import React, { memo } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { VoiceTranscriptDisplayMode } from '../../lib/voiceTranscriptionTypes';

type Props = {
  outgoing?: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  displayText: string;
  mode: VoiceTranscriptDisplayMode;
  onModeChange: (m: VoiceTranscriptDisplayMode) => void;
  processing: boolean;
  statusLine: string;
  busy: boolean;
  error: string | null;
  showAiBadge: boolean;
  detectedLanguage?: string | null;
  onTranslate: () => void;
  onRetry?: () => void;
  summary?: string | null;
  keyPoints?: string[];
  hasTranslation: boolean;
};

function ModeChip({
  label,
  active,
  onPress,
  outgoing,
  accent,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  outgoing: boolean;
  accent: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active && { backgroundColor: outgoing ? 'rgba(255,255,255,0.22)' : `${accent}22`, borderColor: accent },
        !active && { borderColor: outgoing ? 'rgba(255,255,255,0.2)' : 'rgba(148,163,184,0.35)' },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text
        style={[
          styles.chipText,
          { color: outgoing ? '#fff' : active ? accent : '#64748b' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function VoiceTranscriptPanelInner(props: Props) {
  const { theme } = useShellTheme();
  const outgoing = props.outgoing ?? false;
  const textColor = outgoing ? 'rgba(255,255,255,0.94)' : theme.text;
  const muted = outgoing ? 'rgba(255,255,255,0.72)' : theme.textMuted;

  const onCopy = () => {
    if (!props.displayText.trim()) return;
    void Clipboard.setStringAsync(props.displayText.trim());
  };

  const showBody = props.expanded;

  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <Pressable
        onPress={props.onToggleExpanded}
        style={styles.toggleRow}
        accessibilityRole="button"
        accessibilityLabel={props.expanded ? 'Hide transcript' : 'Show transcript'}
      >
        {props.expanded ? (
          <ChevronUp size={14} color={muted} strokeWidth={2.2} />
        ) : (
          <ChevronDown size={14} color={muted} strokeWidth={2.2} />
        )}
        <Text style={[styles.toggleLabel, { color: muted }]}>
          {props.expanded ? 'Hide transcript' : 'Show transcript'}
        </Text>
        {props.showAiBadge && props.displayText.trim() ? (
          <View
            style={[
              styles.aiBadge,
              { backgroundColor: outgoing ? 'rgba(255,255,255,0.18)' : theme.accentSoft },
            ]}
          >
            <Sparkles size={10} color={outgoing ? '#fff' : theme.accent} strokeWidth={2.4} />
            <Text style={[styles.aiBadgeText, { color: outgoing ? '#fff' : theme.accent }]}>AI</Text>
          </View>
        ) : null}
        {props.detectedLanguage ? (
          <Text style={[styles.langTag, { color: muted }]}>{props.detectedLanguage}</Text>
        ) : null}
      </Pressable>

      {showBody ? (
        <View style={styles.body}>
          {props.processing || props.busy ? (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color={outgoing ? '#fff' : theme.accent} />
              <Text style={[styles.statusText, { color: muted }]}>
                {props.statusLine || 'Processing…'}
              </Text>
            </View>
          ) : null}

          {props.error ? (
            <View style={styles.errBlock}>
              <Text style={[styles.errText, { color: outgoing ? '#fecaca' : '#b91c1c' }]}>
                {props.error}
              </Text>
              {props.onRetry ? (
                <Pressable onPress={props.onRetry} accessibilityRole="button">
                  <Text style={[styles.retry, { color: outgoing ? '#fff' : theme.accent }]}>Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {props.displayText.trim() ? (
            <>
              <View style={styles.modeRow}>
                <ModeChip
                  label="Original"
                  active={props.mode === 'original'}
                  onPress={() => props.onModeChange('original')}
                  outgoing={outgoing}
                  accent={theme.accent}
                />
                <ModeChip
                  label="Enhanced"
                  active={props.mode === 'enhanced'}
                  onPress={() => props.onModeChange('enhanced')}
                  outgoing={outgoing}
                  accent={theme.accent}
                />
                {(props.hasTranslation || props.mode === 'translated') && (
                  <ModeChip
                    label="Translated"
                    active={props.mode === 'translated'}
                    onPress={() => props.onModeChange('translated')}
                    outgoing={outgoing}
                    accent={theme.accent}
                  />
                )}
              </View>

              <Text
                style={[styles.transcript, { color: textColor }]}
                selectable
                accessibilityLabel="Voice message transcript"
                maxFontSizeMultiplier={Platform.OS === 'web' ? undefined : 1.6}
              >
                {props.displayText.trim()}
              </Text>

              {props.summary ? (
                <View style={[styles.summaryBox, { borderColor: outgoing ? 'rgba(255,255,255,0.15)' : theme.borderSubtle }]}>
                  <Text style={[styles.summaryTitle, { color: muted }]}>Summary</Text>
                  <Text style={[styles.summaryText, { color: textColor }]}>{props.summary}</Text>
                  {props.keyPoints && props.keyPoints.length > 0 ? (
                    <View style={styles.keyPoints}>
                      {props.keyPoints.map((p) => (
                        <Text key={p} style={[styles.keyPoint, { color: textColor }]}>
                          • {p}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.actions}>
                <Pressable
                  onPress={onCopy}
                  style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Copy transcript"
                >
                  <Copy size={14} color={muted} strokeWidth={2} />
                  <Text style={[styles.actionLabel, { color: muted }]}>Copy</Text>
                </Pressable>
                <Pressable
                  onPress={props.onTranslate}
                  disabled={props.busy}
                  style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Translate transcript"
                >
                  <Languages size={14} color={muted} strokeWidth={2} />
                  <Text style={[styles.actionLabel, { color: muted }]}>Translate</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {!props.displayText.trim() &&
          !props.processing &&
          !props.busy &&
          !props.error ? (
            <Text style={[styles.emptyHint, { color: muted }]}>
              Transcribing this voice message…
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export const VoiceTranscriptPanel = memo(VoiceTranscriptPanelInner);

const styles = StyleSheet.create({
  wrap: {
    marginTop: 6,
    width: '100%',
    minWidth: 0,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  toggleLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  langTag: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'lowercase',
  },
  body: {
    marginTop: 8,
    gap: 8,
  },
  emptyHint: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  errBlock: {
    gap: 6,
  },
  errText: {
    fontSize: 12,
    fontWeight: '600',
  },
  retry: {
    fontSize: 12,
    fontWeight: '800',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  transcript: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  summaryBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 4,
  },
  summaryTitle: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  keyPoints: {
    marginTop: 4,
    gap: 2,
  },
  keyPoint: {
    fontSize: 12,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
});
