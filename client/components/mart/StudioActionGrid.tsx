import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import { PremiumPressable } from '../premium/PremiumPressable';
import { CHAT_BUBBLE } from '../../lib/chatBubbleTheme';

export type StudioActionItem = {
  id: string;
  label: string;
  command: string;
  emoji: string;
  description?: string;
};

type Props = {
  actions: readonly StudioActionItem[];
  bottomActions?: readonly StudioActionItem[];
  darkMode?: boolean;
  onAction: (command: string) => void;
  /** 2-up cards (welcome) vs full-width list rows (keyboard). */
  layout?: 'grid' | 'list';
};

const GRID_CARD_HEIGHT = 78;
const COL_PAD = 4;

function actionEnter(index: number) {
  return FadeInDown.delay(index * 48)
    .springify()
    .damping(18)
    .stiffness(280);
}

function gridItemWidth(index: number, total: number): '50%' | '100%' {
  const lastAlone = total % 2 === 1 && index === total - 1;
  return lastAlone ? '100%' : '50%';
}

function ActionGridCard({
  action,
  index,
  colWidth,
  surface,
  border,
  text,
  onAction,
}: {
  action: StudioActionItem;
  index: number;
  colWidth: '50%' | '100%';
  surface: string;
  border: string;
  text: string;
  onAction: (command: string) => void;
}) {
  return (
    <Animated.View entering={actionEnter(index)} style={[styles.gridItemWrap, { width: colWidth }]}>
      <PremiumPressable
        accessibilityRole="button"
        accessibilityLabel={action.label}
        onPress={() => onAction(action.command)}
        style={[styles.gridCard, { backgroundColor: surface, borderColor: border }]}
        scaleTo={0.96}
      >
        <View style={styles.gridEmoji}>
          <AnimatedNotoEmoji emoji={action.emoji} size={26} compact animated />
        </View>
        <Text style={[styles.gridLabel, { color: text }]} numberOfLines={2}>
          {action.label}
        </Text>
      </PremiumPressable>
    </Animated.View>
  );
}

export function StudioActionGrid({
  actions,
  bottomActions,
  darkMode = false,
  onAction,
  layout = 'grid',
}: Props) {
  const surface = darkMode ? '#2c2c2e' : '#ffffff';
  const border = darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)';
  const text = darkMode ? '#f1f5f9' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const commandColor = CHAT_BUBBLE.mentionLinkIncoming;

  if (layout === 'list') {
    return (
      <View style={styles.list}>
        {actions.map((action, index) => (
          <Animated.View key={action.id} entering={actionEnter(index)} style={styles.listItemWrap}>
            <PremiumPressable
              accessibilityRole="button"
              accessibilityLabel={`${action.label}, ${action.command}`}
              onPress={() => onAction(action.command)}
              style={[styles.listRow, { backgroundColor: surface, borderColor: border }]}
              scaleTo={0.98}
            >
              <View style={styles.listEmoji}>
                <AnimatedNotoEmoji emoji={action.emoji} size={28} compact animated />
              </View>
              <View style={styles.listMeta}>
                <Text style={[styles.listLabel, { color: text }]} numberOfLines={1}>
                  {action.label}
                </Text>
                {action.description ? (
                  <Text style={[styles.listDesc, { color: muted }]} numberOfLines={2}>
                    {action.description}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.listCommand, { color: commandColor }]}>{action.command}</Text>
            </PremiumPressable>
          </Animated.View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.gridWrap}>
      {actions.length > 0 ? (
        <View style={styles.grid}>
          {actions.map((action, index) => (
            <ActionGridCard
              key={action.id}
              action={action}
              index={index}
              colWidth={gridItemWidth(index, actions.length)}
              surface={surface}
              border={border}
              text={text}
              onAction={onAction}
            />
          ))}
        </View>
      ) : null}

      {bottomActions && bottomActions.length > 0 ? (
        <View style={styles.bottomRow}>
          {bottomActions.map((action, index) => (
            <ActionGridCard
              key={action.id}
              action={action}
              index={actions.length + index}
              colWidth={bottomActions.length === 1 ? '100%' : '50%'}
              surface={surface}
              border={border}
              text={text}
              onAction={onAction}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gridWrap: {
    width: '100%',
    alignSelf: 'stretch',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    alignSelf: 'stretch',
    marginHorizontal: -COL_PAD,
  },
  bottomRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    width: '100%',
    alignSelf: 'stretch',
    marginHorizontal: -COL_PAD,
    marginTop: 2,
  },
  gridItemWrap: {
    flexGrow: 0,
    flexShrink: 0,
    paddingHorizontal: COL_PAD,
    marginBottom: COL_PAD * 2,
  },
  gridCard: {
    height: GRID_CARD_HEIGHT,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    width: '100%',
  },
  gridEmoji: {
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 16,
    minHeight: 32,
    width: '100%',
  },
  list: {
    gap: 8,
    width: '100%',
    alignSelf: 'stretch',
  },
  listItemWrap: {
    width: '100%',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 58,
    width: '100%',
  },
  listEmoji: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  listLabel: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  listDesc: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  listCommand: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 0,
  },
});
