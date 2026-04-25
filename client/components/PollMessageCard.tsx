import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HighlightedPlainText } from './HighlightedPlainText';

type PollOption = {
  optionId: string;
  text: string;
  votes: number;
};

type PollData = {
  pollId: string;
  question: string;
  isClosed: boolean;
  totalVotes: number;
  myOptionId: string | null;
  options: PollOption[];
};

type Props = {
  poll: PollData;
  onVote: (optionId: string) => void;
  disabled?: boolean;
  highlightQuery?: string;
};

export function PollMessageCard({ poll, onVote, disabled = false, highlightQuery = '' }: Props) {
  const maxVotes = Math.max(1, ...poll.options.map((o) => o.votes));
  return (
    <View style={styles.card}>
      <HighlightedPlainText
        text={poll.question}
        highlightQuery={highlightQuery}
        style={styles.question}
        matchStyle={styles.pollHighlightMatch}
      />
      <Text style={styles.sub}>{poll.totalVotes} votes</Text>
      {poll.options.map((o) => {
        const selected = poll.myOptionId === o.optionId;
        const widthPct = Math.max(6, Math.round((o.votes / maxVotes) * 100));
        return (
          <Pressable
            key={o.optionId}
            disabled={disabled || poll.isClosed}
            onPress={() => onVote(o.optionId)}
            style={({ pressed }) => [
              styles.optionWrap,
              selected && styles.optionWrapSelected,
              pressed && !disabled && !poll.isClosed && styles.optionWrapPressed,
            ]}
          >
            <View style={[styles.fill, { width: `${widthPct}%` }]} />
            <View style={styles.optionRow}>
              <HighlightedPlainText
                text={o.text}
                highlightQuery={highlightQuery}
                style={[styles.optionText, selected && styles.optionTextSelected]}
                matchStyle={styles.pollHighlightMatch}
                numberOfLines={1}
                ellipsizeMode="tail"
              />
              <Text style={[styles.optionVotes, selected && styles.optionTextSelected]}>{o.votes}</Text>
            </View>
          </Pressable>
        );
      })}
      {poll.isClosed ? <Text style={styles.closed}>Poll closed</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148,163,184,0.45)',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 220,
  },
  question: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '800',
  },
  pollHighlightMatch: {
    backgroundColor: '#fde047',
    color: '#713f12',
    borderRadius: 3,
    overflow: 'hidden',
    fontWeight: '800',
  },
  sub: {
    marginTop: 2,
    marginBottom: 6,
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  optionWrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148,163,184,0.45)',
    backgroundColor: '#f8fafc',
    marginBottom: 6,
  },
  optionWrapSelected: {
    borderColor: 'rgba(2,132,199,0.65)',
  },
  optionWrapPressed: {
    opacity: 0.82,
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(125,211,252,0.45)',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingVertical: 8,
    gap: 8,
  },
  optionText: {
    flex: 1,
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '600',
  },
  optionTextSelected: {
    color: '#075985',
    fontWeight: '800',
  },
  optionVotes: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
  },
  closed: {
    color: '#b91c1c',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
});
