import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Minus, Plus } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { SETTINGS_SCREEN_SAFE_EDGES } from '../../lib/shellLayout';
import {
  DEFAULT_CHAT_APPEARANCE,
  bubbleFontSizeFromScale,
  bubbleLineHeightFromScale,
  doodleOpacityFromStrength,
  useChatAppearancePrefs,
} from '../../lib/chatAppearancePrefs';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import { chatBubbleFromTheme } from '../../lib/chatBubbleTheme';
import type { ShellTheme } from '../../lib/shellTheme';
import { SETTINGS_CARD_RADIUS } from '../../lib/shellLayout';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

function Stepper({
  label,
  valueLabel,
  onDec,
  onInc,
  canDec,
  canInc,
  theme,
}: {
  label: string;
  valueLabel: string;
  onDec: () => void;
  onInc: () => void;
  canDec: boolean;
  canInc: boolean;
  theme: ShellTheme;
}) {
  return (
    <View style={styles.stepperRow}>
      <View style={styles.stepperTextCol}>
        <Text style={[styles.stepperLabel, { color: theme.text }]}>{label}</Text>
        <Text style={[styles.stepperValue, { color: theme.textMuted }]}>{valueLabel}</Text>
      </View>
      <View style={styles.stepperBtns}>
        <Pressable
          onPress={onDec}
          disabled={!canDec}
          style={({ pressed }) => [
            styles.stepBtn,
            { backgroundColor: theme.surface2, borderColor: theme.border },
            !canDec && styles.stepBtnDisabled,
            pressed && canDec && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
        >
          <Minus size={18} color={canDec ? theme.icon : theme.textMuted} strokeWidth={2.4} />
        </Pressable>
        <Pressable
          onPress={onInc}
          disabled={!canInc}
          style={({ pressed }) => [
            styles.stepBtn,
            { backgroundColor: theme.surface2, borderColor: theme.border },
            !canInc && styles.stepBtnDisabled,
            pressed && canInc && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
        >
          <Plus size={18} color={canInc ? theme.icon : theme.textMuted} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

export default function ChatAppearanceSettingsScreen({ onBack, theme }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';
  const { prefs, setPrefs } = useChatAppearancePrefs();
  const bubbles = useMemo(() => chatBubbleFromTheme(theme), [theme]);

  const previewIncoming = {
    backgroundColor: bubbles.incomingBg,
    borderColor: bubbles.incomingBorder,
    borderRadius: prefs.bubbleRadius,
  };
  const previewOutgoing = {
    backgroundColor: bubbles.outgoingBg,
    borderColor: bubbles.outgoingBorder,
    borderRadius: prefs.bubbleRadius,
  };
  const previewFont = bubbleFontSizeFromScale(prefs.textScale);
  const previewLine = bubbleLineHeightFromScale(prefs.textScale);
  const doodlePreviewOpacity = doodleOpacityFromStrength(prefs.wallpaperStrength);

  const textLabel =
    prefs.textScale < 0.96 ? 'Compact' : prefs.textScale > 1.04 ? 'Large' : 'Default';
  const wallpaperLabel =
    prefs.wallpaperStrength < 0.34 ? 'Subtle' : prefs.wallpaperStrength > 0.66 ? 'Bold' : 'Balanced';

  const bumpText = useCallback(
    (delta: number) => {
      const next = Math.round((prefs.textScale + delta) * 100) / 100;
      void setPrefs({ textScale: next });
    },
    [prefs.textScale, setPrefs]
  );

  const bumpWallpaper = useCallback(
    (delta: number) => {
      const next = Math.round((prefs.wallpaperStrength + delta) * 100) / 100;
      void setPrefs({ wallpaperStrength: next });
    },
    [prefs.wallpaperStrength, setPrefs]
  );

  const bumpRadius = useCallback(
    (delta: number) => {
      void setPrefs({ bubbleRadius: prefs.bubbleRadius + delta });
    },
    [prefs.bubbleRadius, setPrefs]
  );

  const reset = useCallback(() => {
    void setPrefs({ ...DEFAULT_CHAT_APPEARANCE });
  }, [setPrefs]);

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(theme.mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={SETTINGS_SCREEN_SAFE_EDGES}>
        <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={22} color={theme.icon} />
          </Pressable>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {t('pref.chatSet')}
          </Text>
          <Pressable
            onPress={reset}
            style={({ pressed }) => [styles.resetBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Reset chat appearance"
          >
            <Text style={[styles.resetText, { color: theme.accent }]}>Reset</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.intro, { color: theme.textMuted }]}>{t('chatAppearance.intro')}</Text>

          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: dark ? theme.surface2 : '#ffffff',
                borderColor: theme.border,
                borderRadius: SETTINGS_CARD_RADIUS,
              },
            ]}
          >
            <View
              style={[
                styles.previewWall,
                {
                  backgroundColor: dark ? '#0f172a' : '#ffffff',
                },
              ]}
            >
              <View
                style={[
                  styles.previewDoodle,
                  {
                    opacity: doodlePreviewOpacity,
                    backgroundColor: theme.accent,
                  },
                ]}
              />
            </View>
            <View style={styles.previewBubbles}>
              <View style={[styles.bubble, previewIncoming, styles.bubbleIncoming]}>
                <Text
                  style={[
                    styles.bubbleBody,
                    { fontSize: previewFont, lineHeight: previewLine, color: bubbles.textIncoming },
                  ]}
                >
                  Hey — how does this look?
                </Text>
                <Text style={[styles.bubbleMeta, { color: bubbles.metaIncoming }]}>2:41 pm</Text>
              </View>
              <View style={[styles.bubble, previewOutgoing, styles.bubbleOutgoing]}>
                <Text
                  style={[
                    styles.bubbleBody,
                    { fontSize: previewFont, lineHeight: previewLine, color: bubbles.textOutgoing },
                  ]}
                >
                  Sharp and readable ✓
                </Text>
                <Text style={[styles.bubbleMeta, { color: bubbles.metaOutgoing, alignSelf: 'flex-end' }]}>
                  2:42 pm
                </Text>
              </View>
            </View>
          </View>

          <View
            style={[
              styles.controlsCard,
              { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: SETTINGS_CARD_RADIUS },
            ]}
          >
            <Stepper
              label="Text size"
              valueLabel={`${textLabel} · ${previewFont}px`}
              onDec={() => bumpText(-0.04)}
              onInc={() => bumpText(0.04)}
              canDec={prefs.textScale > 0.88}
              canInc={prefs.textScale < 1.12}
              theme={theme}
            />
            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
            <Stepper
              label="Wallpaper pattern"
              valueLabel={wallpaperLabel}
              onDec={() => bumpWallpaper(-0.12)}
              onInc={() => bumpWallpaper(0.12)}
              canDec={prefs.wallpaperStrength > 0}
              canInc={prefs.wallpaperStrength < 1}
              theme={theme}
            />
            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
            <Stepper
              label="Bubble corners"
              valueLabel={`${prefs.bubbleRadius}px`}
              onDec={() => bumpRadius(-1)}
              onInc={() => bumpRadius(1)}
              canDec={prefs.bubbleRadius > 14}
              canInc={prefs.bubbleRadius < 22}
              theme={theme}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  resetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resetText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  intro: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    marginBottom: 14,
  },
  previewCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginBottom: 14,
  },
  previewWall: {
    height: 56,
    overflow: 'hidden',
  },
  previewDoodle: {
    ...StyleSheet.absoluteFillObject,
  },
  previewBubbles: {
    padding: 14,
    gap: 10,
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleIncoming: {
    alignSelf: 'flex-start',
  },
  bubbleOutgoing: {
    alignSelf: 'flex-end',
  },
  bubbleBody: {
    fontWeight: '500',
  },
  bubbleMeta: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '500',
  },
  controlsCard: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  stepperTextCol: {
    flex: 1,
    minWidth: 0,
  },
  stepperLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  stepperValue: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: '600',
  },
  stepperBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    opacity: 0.45,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
