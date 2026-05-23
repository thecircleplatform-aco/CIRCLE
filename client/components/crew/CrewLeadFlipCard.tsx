import { RotateCcw } from 'lucide-react-native';
import React, { useCallback, useEffect } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { CREW_GOLD, resolveCrewBadgeTier, type CrewBadgeTier } from '../../lib/crewMemberTier';
import { resolveTeamMemberAvatarUrl, type PublicTeamMember } from '../../lib/publicTeamApi';
import { radius, shadow, spacing } from '../../src/shared/theme/tokens';

type Props = {
  member: PublicTeamMember;
  dark: boolean;
  index?: number;
};

/** Front-face circular profile photo (px). */
const LEAD_AVATAR_SIZE = 88;

/** ISO/IEC 7810 ID-1 credit card width ÷ height. */
const BANK_CARD_ASPECT = 1.586;
const COFOUNDER_ACCENT = '#94a3b8';

function badgeLabel(tier: CrewBadgeTier, t: (k: string) => string): string {
  return tier === 'founder' ? t('crew.badge.founder') : t('crew.badge.cofounder');
}

function cardGrad(dark: boolean, tier: CrewBadgeTier) {
  if (tier === 'founder') {
    return dark
      ? ['#120e06', '#3d2e0a', '#6b5218', '#a67c00']
      : ['#1a1208', '#4a3810', '#8b6914', '#d4af37'];
  }
  return dark
    ? ['#0a1018', '#152238', '#1e3a5f', '#334155']
    : ['#0f172a', '#1e3a5f', '#475569', '#64748b'];
}

const WATERMARK_RING_SIZES = [220, 170, 120, 78] as const;

function circleIconUri(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return `${window.location.origin}/circle-icon.svg`;
}

type AnimatedStyleProp = ReturnType<typeof useAnimatedStyle>;

/** Faint portrait + circle motif over the card gradient (keeps PF thumbnail crisp on top). */
function CardArtBackground({
  avatarUrl,
  variant,
  veilStyle,
  ringsStyle,
}: {
  avatarUrl: string;
  variant: 'founder' | 'cofounder';
  veilStyle: AnimatedStyleProp;
  ringsStyle: AnimatedStyleProp;
}) {
  const ringStroke = variant === 'founder' ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.1)';
  const meshStyle =
    Platform.OS === 'web'
      ? {
          // @ts-expect-error web-only
          backgroundImage: `repeating-linear-gradient(
            -32deg,
            rgba(255,255,255,0.045) 0px,
            rgba(255,255,255,0.045) 1px,
            transparent 1px,
            transparent 14px
          )`,
        }
      : null;
  const logoUri = circleIconUri();

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.artMesh, meshStyle]} />
      <Image
        source={{ uri: avatarUrl }}
        style={[
          styles.artWatermarkPhoto,
          Platform.OS === 'web' && {
            // @ts-expect-error web-only
            filter: 'blur(14px) saturate(1.1)',
          },
        ]}
        resizeMode="cover"
        blurRadius={Platform.OS === 'web' ? 0 : 16}
        accessibilityIgnoresInvertColors
      />
      <Animated.View
        style={[
          styles.artWatermarkVeil,
          variant === 'founder' ? styles.artWatermarkVeilGold : styles.artWatermarkVeilSlate,
          veilStyle,
        ]}
      />
      <Animated.View style={[styles.artRingsWrap, ringsStyle]}>
        {WATERMARK_RING_SIZES.map((size) => (
          <View
            key={size}
            style={[
              styles.artRing,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderColor: ringStroke,
                marginTop: -size / 2,
                marginLeft: -size / 2,
              },
            ]}
          />
        ))}
      </Animated.View>
      {logoUri ? (
        <Image source={{ uri: logoUri }} style={styles.artLogo} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <View style={styles.artLogoFallback}>
          <Text style={styles.artLogoFallbackTxt}>○</Text>
        </View>
      )}
    </View>
  );
}

function CardGradient({
  colors,
  dark,
  shadeStyle,
}: {
  colors: string[];
  dark: boolean;
  shadeStyle: AnimatedStyleProp;
}) {
  if (Platform.OS === 'web') {
    return (
      <>
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              // @ts-expect-error web-only
              backgroundImage: `linear-gradient(128deg, ${colors[0]} 0%, ${colors[1]} 42%, ${colors[2]} 78%, ${colors[3]} 100%)`,
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              // @ts-expect-error web-only
              backgroundImage: `linear-gradient(148deg, transparent 0%, ${colors[2]}88 55%, ${colors[3]}aa 100%)`,
            },
            shadeStyle,
          ]}
        />
      </>
    );
  }
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors[0] }]} />
      <Animated.View
        style={[
          styles.gradLayer,
          { backgroundColor: colors[1], opacity: dark ? 0.82 : 0.7 },
          shadeStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.gradLayerB,
          { backgroundColor: colors[2], opacity: dark ? 0.5 : 0.42 },
          shadeStyle,
        ]}
      />
    </>
  );
}

function LeadAvatarPhoto({
  avatarUrl,
  borderColor,
}: {
  avatarUrl: string;
  borderColor: string;
}) {
  return (
    <View
      style={[styles.photoHolder, { borderColor }]}
      accessibilityRole="image"
      accessibilityLabel="Profile photo"
    >
      <Image
        source={{ uri: avatarUrl }}
        style={styles.photoImg}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

export function CrewLeadFlipCard({ member, dark, index = 0 }: Props) {
  const { t } = useAppUiLocale();
  const tier = resolveCrewBadgeTier(member);
  if (!tier) return null;

  const isFounder = tier === 'founder';
  const isWeb = Platform.OS === 'web';
  /** 3D rotateY blanks the back face on Android; native uses opacity crossfade only. */
  const use3dFlip = isWeb;
  const accentRing = isFounder ? CREW_GOLD.ring : COFOUNDER_ACCENT;
  const avatarUrl = resolveTeamMemberAvatarUrl(member);
  const grad = cardGrad(dark, tier);
  const flipped = useSharedValue(0);
  const press = useSharedValue(1);
  const shimmer = useSharedValue(0);
  const floatPhase = useSharedValue(0);
  const shadePulse = useSharedValue(0);
  const rank = isFounder ? 1 : 2;
  const hintColor = isFounder ? 'rgba(253,230,138,0.5)' : 'rgba(186,230,253,0.55)';

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    floatPhase.value = withRepeat(
      withTiming(1, { duration: 3400, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    shadePulse.value = withRepeat(
      withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [shimmer, floatPhase, shadePulse]);

  const toggleFlip = useCallback(() => {
    const next = flipped.value > 0.5 ? 0 : 1;
    flipped.value = withTiming(next, {
      duration: 680,
      easing: Easing.bezier(0.45, 0.05, 0.25, 1),
    });
  }, [flipped]);

  const cardPressIn = useCallback(() => {
    press.value = withSpring(0.98, { damping: 20, stiffness: 400 });
  }, [press]);

  const cardPressOut = useCallback(() => {
    press.value = withSpring(1, { damping: 14, stiffness: 280 });
  }, [press]);

  const shellStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: press.value },
      {
        rotateZ: `${interpolate(press.value, [0.98, 1], [0.4, 0])}deg`,
      },
      { translateY: interpolate(floatPhase.value, [0, 1], [2, -5]) },
    ],
  }));

  const shadowStyle = useAnimatedStyle(() => {
    const lift = interpolate(shadePulse.value, [0, 1], [0, 1]);
    if (isWeb) {
      const y = 4 + lift * 8;
      const blur = 28 + lift * 14;
      const spread = 0.24 + lift * 0.08;
      return {
        // @ts-expect-error web-only
        boxShadow: `0 ${y}px ${blur}px rgba(0,0,0,${spread}), 0 2px 8px rgba(0,0,0,0.14), 0 0 0 1px rgba(255,255,255,0.06) inset`,
      };
    }
    return {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 + lift * 6 },
      shadowOpacity: 0.22 + lift * 0.14,
      shadowRadius: 10 + lift * 9,
      elevation: 8 + lift * 5,
    };
  });

  const flipperStyle = useAnimatedStyle(() => {
    if (use3dFlip) {
      return {
        transform: [
          { perspective: 1200 },
          { rotateY: `${interpolate(flipped.value, [0, 1], [0, 180])}deg` },
        ],
      };
    }
    return {
      transform: [
        {
          scale: interpolate(flipped.value, [0, 0.5, 1], [1, 0.98, 1]),
        },
      ],
    };
  });

  const frontFaceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(flipped.value, [0, 0.45, 0.55, 1], [1, 1, 0, 0]),
    zIndex: flipped.value < 0.5 ? 2 : 0,
  }));

  const backFaceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(flipped.value, [0, 0.45, 0.55, 1], [0, 0, 1, 1]),
    zIndex: flipped.value >= 0.5 ? 2 : 0,
  }));

  const holoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(shimmer.value, [0, 1], [-100, 220]) },
      { rotate: '14deg' },
    ],
    opacity: interpolate(shimmer.value, [0, 0.5, 1], [0.08, 0.32, 0.08]),
  }));

  const edgeGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shadePulse.value, [0, 1], [0.16, 0.38]),
  }));

  const gradShadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shadePulse.value, [0, 1], [0.72, 1]),
  }));

  const artVeilStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shadePulse.value, [0, 1], [0.88, 1]),
  }));

  const artRingsStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(shadePulse.value, [0, 1], [0.96, 1.04]) },
      { rotate: `${interpolate(shadePulse.value, [0, 1], [-2, 2])}deg` },
    ],
    opacity: interpolate(shadePulse.value, [0, 1], [0.75, 1]),
  }));

  const flipA11y = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: t('crew.card.a11yFlip').replace('{name}', member.name),
    accessibilityHint: t('crew.card.tapFlip'),
  };

  return (
    <Animated.View
      entering={FadeInDown.delay(index * 80)
        .duration(520)
        .springify()
        .damping(18)}
      style={styles.wrap}
    >
      <Animated.View style={[styles.cardShell, shellStyle, shadowStyle]}>
        <Pressable
          onPress={toggleFlip}
          onPressIn={cardPressIn}
          onPressOut={cardPressOut}
          style={styles.perspectiveBox}
          {...flipA11y}
        >
            <Animated.View style={[styles.flipper, flipperStyle]}>
              {/* Front */}
              <Animated.View style={[styles.face, styles.faceFront, frontFaceStyle]} pointerEvents="box-none">
                <View style={styles.cardFace}>
                  <CardGradient colors={grad} dark={dark} shadeStyle={gradShadeStyle} />
                  <CardArtBackground
                    avatarUrl={avatarUrl}
                    variant={isFounder ? 'founder' : 'cofounder'}
                    veilStyle={artVeilStyle}
                    ringsStyle={artRingsStyle}
                  />
                  <Animated.View style={[styles.holoBand, holoStyle]} pointerEvents="none" />
                  <Animated.View style={[styles.cardEdgeHighlight, edgeGlowStyle]} pointerEvents="none" />

                  <View style={styles.frontContent} pointerEvents="none">
                    <View style={styles.bankRowTop}>
                      <View style={styles.bankRowTopLeft}>
                        <View style={[styles.rankBadge, { borderColor: accentRing }]}>
                          <Text style={styles.rankNum}>{rank}</Text>
                        </View>
                        <View style={styles.chip}>
                          <View style={styles.chipLine} />
                          <View style={[styles.chipLine, styles.chipLineShort]} />
                        </View>
                      </View>
                      <Text style={styles.brandMark}>CIRCLE</Text>
                    </View>

                    <View style={styles.bankRowMid}>
                      <View style={styles.bankText}>
                        <View style={[styles.tierPill, { borderColor: accentRing }]}>
                          <Text style={styles.tierPillTxt}>{badgeLabel(tier, t)}</Text>
                        </View>
                        <Text style={styles.cardName} numberOfLines={1}>
                          {member.name}
                        </Text>
                        {member.role ? (
                          <Text style={styles.cardRole} numberOfLines={1}>
                            {member.role}
                          </Text>
                        ) : null}
                      </View>
                      <LeadAvatarPhoto avatarUrl={avatarUrl} borderColor={accentRing} />
                    </View>

                    <View style={styles.bankRowBottom}>
                      {member.focus ? (
                        <Text style={styles.cardFocus} numberOfLines={1}>
                          {member.focus}
                        </Text>
                      ) : (
                        <View />
                      )}
                      <View style={styles.flipHint}>
                        <RotateCcw size={11} color={hintColor} strokeWidth={2.2} />
                        <Text style={[styles.flipHintTxt, { color: hintColor }]}>
                          {t('crew.card.tapFlip')}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </Animated.View>

              {/* Back — web: pre-rotated 180°; native: upright crossfade */}
              <Animated.View
                style={[
                  styles.face,
                  use3dFlip ? styles.faceBack : styles.faceBackNative,
                  backFaceStyle,
                ]}
                pointerEvents="box-none"
              >
                <View style={styles.cardFace}>
                  <View style={styles.backPaper}>
                    <View style={styles.magneticStripe} />
                    <View style={styles.backBadgeRow}>
                      <Text style={styles.backBadgeTxt}>{t('crew.card.backLabel')}</Text>
                    </View>
                    <View style={styles.signaturePanel}>
                      <Text style={styles.signaturePanelTxt}>Authorized signature</Text>
                      <Text style={styles.signatureName} numberOfLines={1}>
                        {member.name}
                      </Text>
                    </View>
                    <View style={styles.backBody}>
                      <View style={styles.backHeadRow}>
                        <View style={[styles.backThumb, { borderColor: accentRing }]}>
                          <Image
                            source={{ uri: avatarUrl }}
                            style={styles.photoImg}
                            resizeMode="cover"
                            accessibilityIgnoresInvertColors
                          />
                        </View>
                        <View style={styles.backHeadMeta}>
                          <Text style={styles.backMetaLabel}>CIRCLE CREW · #{rank}</Text>
                          {member.role ? (
                            <Text style={styles.backMetaRole} numberOfLines={1}>
                              {member.role}
                            </Text>
                          ) : null}
                          {member.focus ? (
                            <Text style={styles.backMetaFocus} numberOfLines={1}>
                              {member.focus}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <Text style={styles.backBio} numberOfLines={4}>
                        {member.bio?.trim() ||
                          member.focus?.trim() ||
                          t('crew.card.backBioFallback')}
                      </Text>
                      <View style={styles.flipHintBack}>
                        <RotateCcw size={11} color="#64748b" strokeWidth={2.2} />
                        <Text style={styles.flipHintBackTxt}>{t('crew.card.tapFlipBack')}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              </Animated.View>
            </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const cardRadius = radius.lg;
const shellShadow = Platform.select({
  web: {
    boxShadow:
      '0 4px 6px rgba(0,0,0,0.12), 0 14px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06) inset',
  },
  default: shadow.lg,
});

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  cardShell: {
    borderRadius: cardRadius,
    overflow: 'hidden',
    ...shellShadow,
  },
  perspectiveBox: {
    aspectRatio: BANK_CARD_ASPECT,
    minHeight: 168,
    width: '100%',
    borderRadius: cardRadius,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        perspective: 1400,
        // @ts-expect-error web-only
        transformStyle: 'preserve-3d',
      },
      default: {},
    }),
  },
  flipper: {
    ...StyleSheet.absoluteFillObject,
    ...Platform.select({
      web: {
        // @ts-expect-error web-only
        transformStyle: 'preserve-3d',
      },
      default: {},
    }),
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    ...Platform.select({
      web: {
        // @ts-expect-error web-only
        backfaceVisibility: 'hidden',
      },
      default: {},
    }),
    ...Platform.select({
      android: { elevation: 0 },
      default: {},
    }),
  },
  faceFront: {},
  faceBack: {
    transform: [{ rotateY: '180deg' }],
  },
  faceBackNative: {},
  cardFace: {
    flex: 1,
    borderRadius: cardRadius,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cardEdgeHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.22)',
    zIndex: 3,
  },
  gradLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: '70%',
    borderBottomRightRadius: 100,
  },
  gradLayerB: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: '65%',
    height: '60%',
    borderTopLeftRadius: 80,
  },
  holoBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 56,
    backgroundColor: 'rgba(255,255,255,0.2)',
    zIndex: 2,
  },
  artMesh: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.85,
  },
  artWatermarkPhoto: {
    position: 'absolute',
    right: -48,
    top: -36,
    width: '78%',
    height: '130%',
    opacity: 0.22,
  },
  artWatermarkVeil: {
    ...StyleSheet.absoluteFillObject,
  },
  artWatermarkVeilGold: {
    backgroundColor: 'rgba(18,14,6,0.42)',
  },
  artWatermarkVeilSlate: {
    backgroundColor: 'rgba(10,16,24,0.48)',
  },
  artRingsWrap: {
    position: 'absolute',
    right: -56,
    top: '12%',
    width: 240,
    height: '76%',
  },
  artRing: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    borderWidth: 1,
  },
  artLogo: {
    position: 'absolute',
    right: 18,
    bottom: 14,
    width: 52,
    height: 52,
    opacity: 0.12,
  },
  artLogoFallback: {
    position: 'absolute',
    right: 22,
    bottom: 18,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.14,
  },
  artLogoFallbackTxt: {
    fontSize: 40,
    fontWeight: '200',
    color: '#fff',
  },
  frontContent: {
    flex: 1,
    zIndex: 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    justifyContent: 'space-between',
  },
  bankRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bankRowTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankNum: {
    fontSize: 15,
    fontWeight: '900',
    color: '#fde68a',
  },
  chip: {
    width: 38,
    height: 28,
    borderRadius: 6,
    backgroundColor: 'rgba(234,179,8,0.32)',
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.5)',
    padding: 5,
    justifyContent: 'center',
    gap: 3,
  },
  chipLine: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,251,235,0.88)',
    width: '100%',
  },
  chipLineShort: { width: '65%' },
  brandMark: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 3.2,
    color: 'rgba(255,255,255,0.9)',
  },
  bankRowMid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minHeight: 0,
  },
  bankText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    justifyContent: 'center',
  },
  tierPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    marginBottom: 4,
  },
  tierPillTxt: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#fde68a',
    textTransform: 'uppercase',
  },
  cardName: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#fffbeb',
    textTransform: 'uppercase',
  },
  cardRole: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 0.2,
  },
  photoHolder: {
    width: LEAD_AVATAR_SIZE,
    height: LEAD_AVATAR_SIZE,
    borderRadius: LEAD_AVATAR_SIZE / 2,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.4)',
    flexShrink: 0,
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  bankRowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardFocus: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 0.3,
  },
  flipHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  flipHintTxt: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  backPaper: {
    flex: 1,
    minHeight: 168,
    backgroundColor: '#e8ecf1',
  },
  magneticStripe: {
    height: 40,
    backgroundColor: '#1a1a1a',
  },
  backBadgeRow: {
    position: 'absolute',
    top: 46,
    right: spacing.md,
    zIndex: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
  },
  backBadgeTxt: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#475569',
    textTransform: 'uppercase',
  },
  signaturePanel: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    height: 36,
    backgroundColor: '#f1f5f9',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.08)',
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
  },
  signaturePanelTxt: {
    fontSize: 7,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  signatureName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    fontStyle: 'italic',
    marginTop: 2,
  },
  backBody: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  backHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    overflow: 'hidden',
  },
  backHeadMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  backMetaLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#64748b',
    textTransform: 'uppercase',
  },
  backMetaRole: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  backMetaFocus: {
    fontSize: 11,
    fontWeight: '600',
    color: '#b45309',
  },
  backBio: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    color: '#475569',
    flex: 1,
    minHeight: 48,
  },
  flipHintBack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  flipHintBackTxt: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748b',
  },
});
