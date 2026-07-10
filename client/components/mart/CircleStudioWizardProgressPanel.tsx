import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Check, Circle } from 'lucide-react-native';

import type { WizardProgressField } from '../../lib/circleStudioPublicWizard';

type Props = {
  fields: WizardProgressField[];
  darkMode?: boolean;
  showHeaderPfp?: boolean;
  pfpUrl?: string | null;
  circleName?: string;
};

export function CircleStudioWizardProgressPanel({
  fields,
  darkMode = false,
  showHeaderPfp = false,
  pfpUrl,
  circleName,
}: Props) {
  const ink = darkMode ? '#f1f5f9' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const currentBg = darkMode ? 'rgba(36,129,204,0.14)' : 'rgba(36,129,204,0.10)';
  const currentBorder = darkMode ? 'rgba(36,129,204,0.35)' : 'rgba(36,129,204,0.28)';
  const doneColor = '#22c55e';

  return (
    <View style={styles.wrap}>
      {showHeaderPfp && pfpUrl ? (
        <View style={styles.pfpRow}>
          <Image source={{ uri: pfpUrl }} style={styles.pfp} accessibilityLabel="Circle profile photo" />
          {circleName ? (
            <Text style={[styles.pfpName, { color: ink }]} numberOfLines={1}>
              {circleName}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.list}>
        {fields.map((field) => {
          const isDone = field.done && !field.current;
          const showFieldPfp = field.id === 'pfp' && field.imageUrl;
          return (
            <View
              key={field.id}
              style={[
                styles.row,
                field.current && {
                  backgroundColor: currentBg,
                  borderColor: currentBorder,
                  borderWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={styles.tickSlot}>
                {isDone ? (
                  <View style={[styles.tickDone, { backgroundColor: `${doneColor}22` }]}>
                    <Check size={14} color={doneColor} strokeWidth={3} />
                  </View>
                ) : (
                  <Circle size={16} color={field.current ? '#2481CC' : muted} strokeWidth={2} />
                )}
              </View>
              <View style={styles.meta}>
                <Text style={[styles.label, { color: field.current ? ink : muted }]}>{field.label}</Text>
                {field.value ? (
                  <Text style={[styles.value, { color: ink }]} numberOfLines={2}>
                    {field.value}
                  </Text>
                ) : field.current ? (
                  <Text style={[styles.pending, { color: muted }]}>Waiting for your input…</Text>
                ) : null}
              </View>
              {showFieldPfp ? (
                <Image source={{ uri: field.imageUrl! }} style={styles.rowPfp} accessibilityLabel="Profile" />
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: 4,
  },
  pfpRow: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  pfp: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(15,23,42,0.08)',
  },
  pfpName: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  list: {
    gap: 6,
    alignSelf: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tickSlot: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickDone: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
  },
  value: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  pending: {
    fontSize: 12.5,
    fontWeight: '500',
    fontStyle: 'italic',
  },
  rowPfp: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15,23,42,0.08)',
  },
});
