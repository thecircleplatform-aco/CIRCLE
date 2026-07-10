import Animated, { FadeIn } from 'react-native-reanimated';

import React from 'react';

import { Image, Pressable, StyleSheet, Text, View } from 'react-native';



import { useShellTheme } from '../../contexts/ShellThemeContext';

import type { DropAudiencePreview } from '../../lib/dropAudienceTypes';



type Props = {

  preview: DropAudiencePreview | null;

  loading?: boolean;

  noMatches?: boolean;

  reachLabel: string;

  ofMembersLabel: string;

  topMatchLabel?: string | null;

  onPress?: () => void;

};



function ReachSkeleton({ muted, block }: { muted: string; block: string }) {

  return (

    <>

      <View style={[styles.skeletonCount, { backgroundColor: block }]} />

      <View style={styles.avatarRow}>

        {[0, 1, 2, 3].map((i) => (

          <View

            key={i}

            style={[

              styles.avatar,

              styles.avatarFallback,

              styles.skeletonAvatar,

              { backgroundColor: block, borderColor: muted },

            ]}

          />

        ))}

      </View>

      <View style={[styles.skeletonSub, { backgroundColor: block }]} />

    </>

  );

}



export default function AudienceReachHero({

  preview,

  loading,

  noMatches,

  reachLabel,

  ofMembersLabel,

  topMatchLabel,

  onPress,

}: Props) {

  const { theme } = useShellTheme();

  const sample = preview?.sampleUsers?.slice(0, 5) ?? [];

  const extra = Math.max(0, (preview?.eligibleCount ?? 0) - sample.length);



  const body = (

    <Animated.View entering={FadeIn.duration(220)} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>

      <Text style={[styles.kicker, { color: theme.textMuted }]}>{reachLabel}</Text>

      {loading ? (

        <ReachSkeleton muted={theme.bg} block={theme.inputBg} />

      ) : noMatches ? (

        <Text style={[styles.noMatch, { color: theme.errorText }]}>{ofMembersLabel}</Text>

      ) : (

        <>

          <Text style={[styles.count, { color: theme.text }]}>

            {ofMembersLabel}

          </Text>

          <View style={styles.avatarRow}>

            {sample.map((u) => (

              <View key={u.userId} style={[styles.avatarWrap, { borderColor: theme.bg }]}>

                {u.avatarUrl ? (

                  <Image source={{ uri: u.avatarUrl }} style={styles.avatar} />

                ) : (

                  <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.inputBg }]}>

                    <Text style={[styles.avatarLetter, { color: theme.accent }]}>

                      {(u.displayName || '?').slice(0, 1).toUpperCase()}

                    </Text>

                  </View>

                )}

              </View>

            ))}

            {extra > 0 ? (

              <View style={[styles.moreBadge, { backgroundColor: theme.inputBg }]}>

                <Text style={[styles.moreText, { color: theme.accent }]}>+{extra}</Text>

              </View>

            ) : null}

          </View>

          {topMatchLabel ? (

            <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>

              {topMatchLabel}

            </Text>

          ) : null}

        </>

      )}

    </Animated.View>

  );



  if (onPress) {

    return (

      <Pressable onPress={onPress} accessibilityRole="button">

        {body}

      </Pressable>

    );

  }

  return body;

}



const styles = StyleSheet.create({

  card: {

    borderRadius: 14,

    borderWidth: StyleSheet.hairlineWidth,

    padding: 14,

    gap: 8,

  },

  kicker: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },

  count: { fontSize: 22, fontWeight: '800' },

  noMatch: { fontSize: 15, fontWeight: '700' },

  skeletonCount: {

    height: 26,

    width: '72%',

    borderRadius: 6,

    marginTop: 2,

  },

  skeletonSub: {

    height: 14,

    width: '55%',

    borderRadius: 4,

    marginTop: 2,

  },

  skeletonAvatar: {

    borderWidth: 2,

    marginRight: -8,

  },

  avatarRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },

  avatarWrap: { marginRight: -8, borderWidth: 2, borderRadius: 18 },

  avatar: { width: 36, height: 36, borderRadius: 18 },

  avatarFallback: { alignItems: 'center', justifyContent: 'center' },

  avatarLetter: { fontSize: 14, fontWeight: '800' },

  moreBadge: {

    marginLeft: 10,

    paddingHorizontal: 10,

    paddingVertical: 6,

    borderRadius: 999,

  },

  moreText: { fontSize: 12, fontWeight: '800' },

  sub: { fontSize: 13, fontWeight: '600' },

});


