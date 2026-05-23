import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { brand, radius, spacing } from '../../../src/shared/theme/tokens';

export function TranslationDemo() {
  const { t } = useAppUiLocale();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1) % 3), 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={styles.col}>
      <Animated.View entering={FadeIn.duration(400)} style={styles.msgOriginal}>
        <Text style={styles.langTag}>中文</Text>
        <Text style={styles.msgText}>{t('guide.demo.translateOriginal')}</Text>
      </Animated.View>
      {phase >= 1 ? (
        <Animated.View entering={FadeInDown.duration(350)} style={styles.msgTranslated}>
          <Text style={styles.langTag}>EN</Text>
          <Text style={styles.msgText}>{t('guide.demo.translateResult')}</Text>
        </Animated.View>
      ) : null}
      {phase >= 2 ? (
        <Animated.View entering={FadeInDown.duration(350)} style={styles.aiLayer}>
          <Text style={styles.aiLabel}>{t('guide.demo.aiUnderstanding')}</Text>
          <Text style={styles.aiText}>{t('guide.demo.aiUnderstandingText')}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

export function VoiceAiDemo() {
  const { t } = useAppUiLocale();
  return (
    <View style={styles.col}>
      <View style={styles.voiceBar}>
        {[0.3, 0.7, 0.5, 0.9, 0.4, 0.8, 0.55].map((h, i) => (
          <View key={i} style={[styles.wave, { height: 12 + h * 28 }]} />
        ))}
      </View>
      <Text style={styles.caption}>{t('guide.demo.voiceCaption')}</Text>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>{t('guide.demo.summaryTitle')}</Text>
        <Text style={styles.summaryBody}>{t('guide.demo.summaryBody')}</Text>
      </View>
    </View>
  );
}

export function NotesCirclesDemo() {
  const { t } = useAppUiLocale();
  const items = [
    { key: 'chat', color: '#2563eb', titleKey: 'guide.demo.itemChat' },
    { key: 'note', color: '#16a34a', titleKey: 'guide.demo.itemNote' },
    { key: 'circle', color: '#229ED9', titleKey: 'guide.demo.itemCircle' },
    { key: 'drop', color: '#d97706', titleKey: 'guide.demo.itemDrop' },
  ];
  return (
    <View style={styles.grid}>
      {items.map((item, i) => (
        <Animated.View
          key={item.key}
          entering={FadeInDown.delay(i * 80).duration(300)}
          style={[styles.gridCard, { borderColor: `${item.color}55` }]}
        >
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.gridTitle}>{t(item.titleKey)}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

export function SecureDemo() {
  const { t } = useAppUiLocale();
  return (
    <View style={styles.col}>
      <View style={styles.lockRow}>
        <Text style={styles.lockEmoji}>🔒</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.lockTitle}>{t('guide.demo.secureTitle')}</Text>
          <Text style={styles.lockSub}>{t('guide.demo.secureSub')}</Text>
        </View>
      </View>
      <View style={styles.chipRow}>
        <Text style={styles.chip}>{t('guide.demo.chipFingerprint')}</Text>
        <Text style={styles.chip}>{t('guide.demo.chipHidden')}</Text>
        <Text style={styles.chip}>{t('guide.demo.chipPrivateNotify')}</Text>
      </View>
    </View>
  );
}

export function NotificationsDemo() {
  const { t } = useAppUiLocale();
  return (
    <View style={styles.col}>
      <View style={styles.notifyGroup}>
        <Text style={styles.notifyGroupTitle}>{t('guide.demo.notifyGroup')}</Text>
        <Text style={styles.notifyItem}>· {t('guide.demo.notifyItem1')}</Text>
        <Text style={styles.notifyItem}>· {t('guide.demo.notifyItem2')}</Text>
      </View>
      <Text style={styles.quiet}>{t('guide.demo.quietMode')}</Text>
    </View>
  );
}

export function HiddenFeaturesDemo() {
  const { t } = useAppUiLocale();
  const tips = ['guide.demo.hidden1', 'guide.demo.hidden2', 'guide.demo.hidden3'];
  return (
    <View style={styles.col}>
      {tips.map((key, i) => (
        <Animated.View key={key} entering={FadeInDown.delay(i * 100).duration(280)} style={styles.tipRow}>
          <Text style={styles.tipSpark}>✦</Text>
          <Text style={styles.tipText}>{t(key)}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: spacing.md },
  msgOriginal: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  msgTranslated: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(34, 158, 217, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.35)',
    marginLeft: spacing.lg,
  },
  langTag: { fontSize: 10, fontWeight: '700', color: brand.blue, marginBottom: 4, letterSpacing: 0.5 },
  msgText: { color: brand.white, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  aiLayer: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  aiLabel: { fontSize: 10, fontWeight: '700', color: '#c4b5fd', marginBottom: 4 },
  aiText: { color: '#e9d5ff', fontSize: 13, lineHeight: 18 },
  voiceBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 48, justifyContent: 'center' },
  wave: { width: 5, borderRadius: 3, backgroundColor: brand.blue },
  caption: { color: brand.splashMuted, fontSize: 13, textAlign: 'center', fontWeight: '500' },
  summaryCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  summaryTitle: { color: brand.white, fontWeight: '700', fontSize: 13, marginBottom: 4 },
  summaryBody: { color: brand.splashMuted, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  gridCard: {
    width: '47%',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 8 },
  gridTitle: { color: brand.white, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  lockRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  lockEmoji: { fontSize: 32 },
  lockTitle: { color: brand.white, fontSize: 16, fontWeight: '700' },
  lockSub: { color: brand.splashMuted, fontSize: 13, marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    color: brand.splashText,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(34, 158, 217, 0.2)',
    overflow: 'hidden',
  },
  notifyGroup: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  notifyGroupTitle: { color: brand.white, fontWeight: '700', marginBottom: 6 },
  notifyItem: { color: brand.splashMuted, fontSize: 13, lineHeight: 20 },
  quiet: { color: '#6ee7b7', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  tipRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  tipSpark: { color: brand.blue, fontSize: 14, marginTop: 2 },
  tipText: { flex: 1, color: brand.splashText, fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
