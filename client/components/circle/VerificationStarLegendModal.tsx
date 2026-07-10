import { X } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  VERIFICATION_STAR_LEGEND,
  VERIFICATION_STAR_TONES,
  type VerificationStarVariant,
} from '../../lib/verificationStarTypes';
import { AnimatedLegendStar } from './AnimatedLegendStar';

type Props = {
  visible: boolean;
  activeVariant: VerificationStarVariant;
  onClose: () => void;
};

const PARCHMENT_LIGHT = '#f3e6cf';
const PARCHMENT_DARK = '#2c261c';
const INK_LIGHT = '#3d2f1f';
const INK_DARK = '#f5ead8';
const GOLD_FRAME = '#c9a227';
const GOLD_FRAME_DARK = '#d4af37';

export function VerificationStarLegendModal({ visible, activeVariant, onClose }: Props) {
  const { mode } = useShellTheme();
  const { height: windowHeight } = useWindowDimensions();
  const certMaxHeight = Math.min(windowHeight * 0.82, 560);
  const dark = mode === 'dark';
  const parchment = dark ? PARCHMENT_DARK : PARCHMENT_LIGHT;
  const ink = dark ? INK_DARK : INK_LIGHT;
  const frame = dark ? GOLD_FRAME_DARK : GOLD_FRAME;

  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const certScaleY = useRef(new Animated.Value(0.12)).current;
  const certScaleX = useRef(new Animated.Value(0.72)).current;
  const certOpacity = useRef(new Animated.Value(0)).current;
  const certRotate = useRef(new Animated.Value(0)).current;
  const sealScale = useRef(new Animated.Value(0)).current;

  const activeRow = VERIFICATION_STAR_LEGEND.find((r) => r.variant === activeVariant);
  const activeTone = VERIFICATION_STAR_TONES[activeVariant];

  useEffect(() => {
    if (!visible) return;
    backdropOpacity.setValue(0);
    certScaleY.setValue(0.12);
    certScaleX.setValue(0.72);
    certOpacity.setValue(0);
    certRotate.setValue(-0.08);
    sealScale.setValue(0);

    Animated.sequence([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.spring(certScaleY, {
          toValue: 1,
          friction: 7,
          tension: 55,
          useNativeDriver: true,
        }),
        Animated.spring(certScaleX, {
          toValue: 1,
          friction: 8,
          tension: 62,
          useNativeDriver: true,
        }),
        Animated.timing(certOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(certRotate, {
          toValue: 0,
          friction: 9,
          tension: 48,
          useNativeDriver: true,
        }),
      ]),
      Animated.spring(sealScale, {
        toValue: 1,
        friction: 5,
        tension: 80,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, backdropOpacity, certOpacity, certRotate, certScaleX, certScaleY, sealScale]);

  const paperRotate = certRotate.interpolate({
    inputRange: [-0.08, 0],
    outputRange: ['-4deg', '0deg'],
  });

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.certWrap,
            {
              opacity: certOpacity,
              transform: [
                { scaleX: certScaleX },
                { scaleY: certScaleY },
                { rotate: paperRotate },
              ],
            },
          ]}
        >
          <View style={[styles.parchment, { backgroundColor: parchment, maxHeight: certMaxHeight }]}>
            <View style={[styles.outerFrame, { borderColor: frame, maxHeight: certMaxHeight - 20 }]}>
              <View style={[styles.innerFrame, { borderColor: frame, maxHeight: certMaxHeight - 34 }]}>
                <View style={styles.cornerTL} />
                <View style={styles.cornerTR} />
                <View style={styles.cornerBL} />
                <View style={styles.cornerBR} />

                <Pressable
                  onPress={onClose}
                  hitSlop={12}
                  style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.65 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Close certificate"
                >
                  <X size={16} color={ink} strokeWidth={2.4} />
                </Pressable>

                <ScrollView
                  style={[styles.certScroll, { maxHeight: certMaxHeight - 48 }]}
                  contentContainerStyle={styles.certScrollContent}
                  showsVerticalScrollIndicator
                  bounces
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  <Text style={[styles.certKicker, { color: frame }]}>Circle Official Registry</Text>
                  <Text style={[styles.certTitle, { color: ink }]}>Certificate of{'\n'}Verification</Text>
                  <View style={[styles.rule, { backgroundColor: frame }]} />

                  <Animated.View
                    style={[
                      styles.waxSeal,
                      {
                        borderColor: frame,
                        backgroundColor: dark ? 'rgba(15, 12, 8, 0.35)' : 'rgba(255, 252, 245, 0.65)',
                        transform: [{ scale: sealScale }],
                      },
                    ]}
                  >
                    <AnimatedLegendStar variant={activeVariant} size={34} />
                  </Animated.View>

                  {activeRow ? (
                    <Text style={[styles.certLead, { color: ink }]}>
                      You tapped a <Text style={styles.certLeadStrong}>{activeRow.title}</Text>. It marks{' '}
                      {activeRow.description.toLowerCase()}
                    </Text>
                  ) : null}

                  <Text style={[styles.legendHeading, { color: frame }]}>Star colour guide</Text>

                  <View style={styles.legendList}>
                    {VERIFICATION_STAR_LEGEND.map((row, index) => {
                      const active = row.variant === activeVariant;
                      const tone = VERIFICATION_STAR_TONES[row.variant];
                      return (
                        <View
                          key={row.variant}
                          style={[
                            styles.legendRow,
                            {
                              borderColor: active ? tone.fill : `${frame}55`,
                              backgroundColor: active
                                ? dark
                                  ? 'rgba(201, 162, 39, 0.12)'
                                  : 'rgba(201, 162, 39, 0.14)'
                                : 'transparent',
                            },
                          ]}
                        >
                          <AnimatedLegendStar variant={row.variant} size={20} delayMs={index * 120} />
                          <View style={styles.legendText}>
                            <Text style={[styles.legendTitle, { color: ink }]}>{row.title}</Text>
                            <Text style={[styles.legendBody, { color: dark ? '#d6c8ae' : '#5c4a32' }]}>
                              {row.description}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <View style={[styles.footerRule, { backgroundColor: frame }]} />
                  <Text style={[styles.footer, { color: dark ? '#c4b59a' : '#6b5638' }]}>
                    Issued by Circle · Tap outside to close
                  </Text>
                  <View style={[styles.footerSealDot, { backgroundColor: activeTone.fill }]} />
                </ScrollView>
              </View>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const CORNER = 18;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 6, 4, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  certWrap: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '90%',
    flexShrink: 1,
  },
  parchment: {
    borderRadius: 4,
    padding: 10,
    maxHeight: '100%',
    flexShrink: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#1a1208',
        shadowOffset: { width: 0, height: 18 },
        shadowOpacity: 0.38,
        shadowRadius: 24,
      },
      android: { elevation: 18 },
      default: { boxShadow: '0 24px 56px rgba(26, 18, 8, 0.42)' },
    }),
  },
  outerFrame: {
    borderWidth: 2.5,
    padding: 6,
    borderRadius: 2,
    flexShrink: 1,
    maxHeight: '100%',
  },
  innerFrame: {
    borderWidth: 1,
    borderRadius: 1,
    position: 'relative',
    flexShrink: 1,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  certScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  certScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
  },
  cornerTL: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: CORNER,
    height: CORNER,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderColor: GOLD_FRAME,
    zIndex: 1,
  },
  cornerTR: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: CORNER,
    height: CORNER,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: GOLD_FRAME,
    zIndex: 1,
  },
  cornerBL: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    width: CORNER,
    height: CORNER,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderColor: GOLD_FRAME,
    zIndex: 1,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: CORNER,
    height: CORNER,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderColor: GOLD_FRAME,
    zIndex: 1,
  },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 3,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certKicker: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  certTitle: {
    textAlign: 'center',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginTop: 6,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  rule: {
    height: 1.5,
    marginTop: 12,
    marginBottom: 14,
    opacity: 0.85,
  },
  waxSeal: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  certLead: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  certLeadStrong: {
    fontWeight: '800',
  },
  legendHeading: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  legendList: { gap: 6 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  legendText: { flex: 1, minWidth: 0 },
  legendTitle: { fontSize: 13, fontWeight: '800' },
  legendBody: { fontSize: 11, lineHeight: 15, marginTop: 2, fontWeight: '500' },
  footerRule: {
    height: 1,
    marginTop: 12,
    opacity: 0.7,
  },
  footer: {
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginTop: 8,
    fontStyle: 'italic',
  },
  footerSealDot: {
    alignSelf: 'center',
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    opacity: 0.9,
  },
});
