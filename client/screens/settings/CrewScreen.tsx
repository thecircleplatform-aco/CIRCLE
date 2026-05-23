import { ArrowLeft } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SETTINGS_SCREEN_SAFE_EDGES } from '../../lib/shellLayout';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { CrewLeadFlipCard } from '../../components/crew/CrewLeadFlipCard';
import { CREW_GOLD, resolveCrewBadgeTier, type CrewBadgeTier } from '../../lib/crewMemberTier';
import {
  fetchPublicTeamMembers,
  resolveTeamMemberAvatarUrl,
  type PublicTeamMember,
} from '../../lib/publicTeamApi';
import type { ShellTheme } from '../../lib/shellTheme';
import { youPageBackground } from '../../components/profile/youPageColors';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

function badgeLabel(tier: CrewBadgeTier, t: (k: string) => string): string {
  return tier === 'founder' ? t('crew.badge.founder') : t('crew.badge.cofounder');
}

function CrewMemberCard({
  member,
  theme,
  dark,
  compact = false,
}: {
  member: PublicTeamMember;
  theme: ShellTheme;
  dark: boolean;
  compact?: boolean;
}) {
  const { t } = useAppUiLocale();
  const avatarUrl = resolveTeamMemberAvatarUrl(member);
  const tier = resolveCrewBadgeTier(member);
  const isLead = tier !== null;
  const gold = CREW_GOLD;

  const cardStyle = [
    styles.card,
    compact && styles.cardCompact,
    {
      backgroundColor: isLead ? (dark ? gold.cardTintDark : gold.cardTint) : theme.surface,
      borderColor: isLead ? (dark ? gold.borderDark : gold.border) : theme.borderSubtle,
      borderWidth: isLead ? 2 : StyleSheet.hairlineWidth,
    },
    isLead &&
      Platform.OS === 'web' && {
        boxShadow: dark
          ? compact
            ? '0 2px 12px rgba(234, 179, 8, 0.14)'
            : '0 4px 24px rgba(234, 179, 8, 0.18)'
          : compact
            ? '0 2px 10px rgba(180, 134, 11, 0.16)'
            : '0 4px 20px rgba(180, 134, 11, 0.2)',
      },
  ];

  return (
    <View style={cardStyle}>
      {isLead ? (
        <View
          style={[
            styles.badgePill,
            compact && styles.badgePillCompact,
            {
              backgroundColor: dark ? gold.badgeBgDark : gold.badgeBg,
              borderColor: dark ? gold.ringDark : gold.ring,
            },
          ]}
        >
          <Text
            style={[
              styles.badgePillTxt,
              compact && styles.badgePillTxtCompact,
              { color: dark ? gold.badgeTextDark : gold.badgeText },
            ]}
          >
            {badgeLabel(tier, t)}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.avatarRing,
          compact && styles.avatarRingCompact,
          isLead && {
            borderColor: dark ? gold.ringDark : gold.ring,
            borderWidth: compact ? 2 : 3,
          },
        ]}
      >
        <Image
          source={{ uri: avatarUrl }}
          style={[styles.avatar, compact && styles.avatarCompact]}
          accessibilityIgnoresInvertColors
        />
      </View>

      <Text
        style={[
          styles.name,
          compact && styles.nameCompact,
          { color: isLead ? (dark ? gold.nameDark : gold.name) : theme.text },
        ]}
        numberOfLines={compact ? 2 : 2}
      >
        {member.name}
      </Text>
      {member.role ? (
        <Text
          style={[
            styles.role,
            compact && styles.roleCompact,
            { color: isLead ? (dark ? gold.badgeTextDark : gold.badgeText) : theme.accent },
          ]}
          numberOfLines={compact ? 2 : 3}
        >
          {member.role}
        </Text>
      ) : null}
      {member.focus ? (
        <View
          style={[
            styles.focusChip,
            compact && styles.focusChipCompact,
            {
              backgroundColor: isLead
                ? dark
                  ? 'rgba(234,179,8,0.2)'
                  : '#fef9c3'
                : dark
                  ? 'rgba(217,119,6,0.25)'
                  : '#fef3c7',
            },
          ]}
        >
          <Text
            style={[
              styles.focusTxt,
              compact && styles.focusTxtCompact,
              { color: isLead ? (dark ? gold.badgeTextDark : gold.badgeText) : dark ? '#fcd34d' : '#b45309' },
            ]}
            numberOfLines={compact ? 2 : 2}
          >
            {compact ? member.focus : `${t('crew.focus')}: ${member.focus}`}
          </Text>
        </View>
      ) : null}
      {member.bio && !compact ? (
        <Text style={[styles.bio, { color: theme.textSecondary }]}>{member.bio}</Text>
      ) : null}
    </View>
  );
}

export default function CrewScreen({ onBack, theme }: Props) {
  const { t } = useAppUiLocale();
  const dark = theme.mode === 'dark';
  const pageCanvas = youPageBackground(theme.mode);
  const [members, setMembers] = useState<PublicTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'refresh') setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const next = await fetchPublicTeamMembers();
      setMembers(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <View style={[styles.root, { backgroundColor: pageCanvas }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={SETTINGS_SCREEN_SAFE_EDGES}>
        <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t('crew.a11y.back')}
          >
            <ArrowLeft size={22} color={theme.icon} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {t('crew.title')}
          </Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load('refresh')}
              tintColor={theme.accent}
            />
          }
        >
          <Text style={[styles.lede, { color: theme.textMuted }]}>{t('crew.lede')}</Text>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : error ? (
            <Text style={[styles.err, { color: theme.errorText }]}>{error}</Text>
          ) : members.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={[styles.empty, { color: theme.textMuted }]}>{t('crew.empty')}</Text>
              <Text style={[styles.emptyHint, { color: theme.textMuted }]}>{t('crew.emptyAdminHint')}</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {(() => {
                const leads = members.filter((m) => resolveCrewBadgeTier(m) !== null);
                const rest = members.filter((m) => resolveCrewBadgeTier(m) === null);
                return (
                  <>
                    {leads.length > 0 ? (
                      <View style={styles.leadCards}>
                        {leads.map((m, i) => (
                          <CrewLeadFlipCard key={m.id} member={m} dark={dark} index={i} />
                        ))}
                      </View>
                    ) : null}
                    {rest.map((m) => (
                      <View key={m.id} style={styles.gridCellFull}>
                        <CrewMemberCard member={m} theme={theme} dark={dark} />
                      </View>
                    ))}
                  </>
                );
              })()}
            </View>
          )}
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
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: -0.2, textAlign: 'center' },
  spacer: { width: 40 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32 },
  lede: { fontSize: 14, fontWeight: '500', lineHeight: 21, marginBottom: 16 },
  center: { paddingVertical: 40, alignItems: 'center' },
  err: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  emptyWrap: { marginTop: 24, gap: 10, paddingHorizontal: 8 },
  empty: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  emptyHint: { fontSize: 13, fontWeight: '500', lineHeight: 20, textAlign: 'center' },
  grid: { gap: 14 },
  leadCards: {
    flexDirection: 'column',
    gap: 20,
    width: '100%',
    paddingVertical: 4,
  },
  gridCellFull: { width: '100%' },
  card: {
    borderRadius: 14,
    padding: 14,
    paddingTop: 12,
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  cardCompact: {
    borderRadius: 12,
    padding: 10,
    paddingTop: 8,
    gap: 4,
  },
  badgePill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 2,
  },
  badgePillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 0,
  },
  badgePillTxt: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  badgePillTxtCompact: {
    fontSize: 9,
    letterSpacing: 0.4,
  },
  avatarRing: {
    borderRadius: 48,
    padding: 2,
    marginBottom: 4,
  },
  avatarRingCompact: {
    borderRadius: 32,
    marginBottom: 2,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#e2e8f0',
  },
  avatarCompact: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  nameCompact: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  role: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18,
  },
  roleCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  focusChip: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '100%',
  },
  focusChipCompact: {
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  focusTxt: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  focusTxtCompact: { fontSize: 9, lineHeight: 12 },
  bio: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
    textAlign: 'center',
  },
});
