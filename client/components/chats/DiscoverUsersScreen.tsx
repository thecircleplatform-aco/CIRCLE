import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Globe,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { COUNTRY_OPTIONS } from '../../lib/countries';
import {
  discoverUsersForDmApi,
  fetchUserPublicProfileApi,
  openDmApi,
  type DiscoverableDmUser,
} from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';

const QUICK_COUNTRY_CHIPS = COUNTRY_OPTIONS.slice(0, 14).map((o) => ({
  label: o.code,
  filterValue: o.name.trim().toLowerCase(),
}));

/** Years since account `createdAt` (ms), or null if unknown. */
function accountTenureYears(createdAt?: number): number | null {
  if (createdAt == null || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  return (Date.now() - createdAt) / (86400000 * 365.25);
}

type TenureFilterKey = '' | 'lt1' | 'y1to3' | 'gt3';

type Props = {
  userId: string | null;
  onBack: () => void;
  onOpenedDm: (peerUserId: string) => void;
  /** Opens new chat by user ID (e.g. FindUserByIdModal); shown as + in the top bar. */
  onNewChat?: () => void;
};

export default function DiscoverUsersScreen({ userId, onBack, onOpenedDm, onNewChat }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const sheetMaxH = Math.min(Math.round(winH * 0.84), 640);
  const filterSheetScrollMaxH = Math.max(240, sheetMaxH - 172);
  const isWeb = Platform.OS === 'web';
  const sheetShadow = useMemo(
    () =>
      Platform.select({
        web: {
          boxShadow:
            theme.mode === 'dark'
              ? '0 24px 56px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(148, 163, 184, 0.14)'
              : '0 20px 44px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(148, 163, 184, 0.22)',
        },
        ios: {
          shadowColor: '#000000',
          shadowOpacity: theme.mode === 'dark' ? 0.5 : 0.18,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 14 },
        },
        android: { elevation: 16 },
        default: {},
      }),
    [theme.mode]
  );
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'nameAsc' | 'nameDesc'>('default');
  const [requireCircleId, setRequireCircleId] = useState(false);
  const [requireAvatar, setRequireAvatar] = useState(false);
  const [filterCountry, setFilterCountry] = useState('');
  const [filterGender, setFilterGender] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('');
  const [filterTenure, setFilterTenure] = useState<TenureFilterKey>('');
  const [filterActiveToday, setFilterActiveToday] = useState(false);
  const [selfGender, setSelfGender] = useState<string | null>(null);
  const [selfPreferredLang, setSelfPreferredLang] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    void (async () => {
      try {
        const me = await fetchUserPublicProfileApi(userId, userId);
        const g = String(me.gender || '')
          .trim()
          .toLowerCase();
        setSelfGender(g || null);
        const pl = String(me.preferredLanguage || '')
          .trim()
          .toLowerCase();
        setSelfPreferredLang(pl.slice(0, 12) || null);
      } catch {
        setSelfGender(null);
        setSelfPreferredLang(null);
      }
    })();
  }, [userId]);

  const loadUsers = useCallback(
    async (searchRaw: string) => {
      if (!userId) return;
      setLoading(true);
      setError(null);
      try {
        const rows = await discoverUsersForDmApi(userId, {
          limit: 60,
          search: searchRaw.trim(),
          country: filterCountry.trim(),
          gender: filterGender.trim(),
          language: filterLanguage.trim(),
        });
        setUsers(rows);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [filterCountry, filterGender, filterLanguage, userId]
  );

  /** Debounce so typing in the search field actually loads results (not only on submit). */
  useEffect(() => {
    if (!userId) return;
    const id = setTimeout(() => {
      void loadUsers(query);
    }, 320);
    return () => clearTimeout(id);
  }, [userId, filterCountry, filterGender, filterLanguage, query, loadUsers]);

  const onStartDm = useCallback(
    async (peerUserId: string) => {
      if (!userId) return;
      setOpeningPeerId(peerUserId);
      setError(null);
      try {
        await openDmApi(userId, peerUserId);
        onOpenedDm(peerUserId);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setOpeningPeerId(null);
      }
    },
    [onOpenedDm, userId]
  );

  const canSearch = useMemo(() => !loading && Boolean(userId), [loading, userId]);

  const filteredUsers = useMemo(() => {
    let rows = [...users];
    if (requireCircleId) {
      rows = rows.filter((u) => Boolean(u.circleId?.trim()));
    }
    if (requireAvatar) {
      rows = rows.filter((u) => Boolean(u.avatarUrl?.trim()));
    }
    if (filterActiveToday) {
      rows = rows.filter((u) => Boolean(u.activeToday));
    }
    if (filterTenure) {
      rows = rows.filter((u) => {
        const y = accountTenureYears(u.createdAt);
        if (y == null) return false;
        if (filterTenure === 'lt1') return y < 1;
        if (filterTenure === 'y1to3') return y >= 1 && y < 3;
        if (filterTenure === 'gt3') return y >= 3;
        return true;
      });
    }
    if (sortBy === 'nameAsc') {
      rows.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));
    } else if (sortBy === 'nameDesc') {
      rows.sort((a, b) => b.displayName.localeCompare(a.displayName, undefined, { sensitivity: 'base' }));
    }
    return rows;
  }, [users, requireCircleId, requireAvatar, sortBy, filterActiveToday, filterTenure]);

  const demographicFiltersActive =
    Boolean(filterCountry.trim()) ||
    Boolean(filterGender.trim()) ||
    Boolean(filterLanguage.trim());

  const filtersActive =
    sortBy !== 'default' ||
    requireCircleId ||
    requireAvatar ||
    demographicFiltersActive ||
    Boolean(filterTenure) ||
    filterActiveToday;

  const applySelfDemographics = useCallback(() => {
    if (selfGender) setFilterGender(selfGender);
    if (selfPreferredLang) setFilterLanguage(selfPreferredLang);
  }, [selfGender, selfPreferredLang]);

  const clearFilters = useCallback(() => {
    setSortBy('default');
    setRequireCircleId(false);
    setRequireAvatar(false);
    setFilterCountry('');
    setFilterGender('');
    setFilterLanguage('');
    setFilterTenure('');
    setFilterActiveToday(false);
  }, []);

  const countryChips = useMemo(
    () => [{ label: t('discoverUsers.chip.any'), filterValue: '' }, ...QUICK_COUNTRY_CHIPS],
    [t]
  );

  const genderChips = useMemo(
    () => [
      { label: t('discoverUsers.chip.any'), value: '' },
      { label: t('discoverUsers.gender.women'), value: 'female' },
      { label: t('discoverUsers.gender.men'), value: 'male' },
      { label: t('discoverUsers.gender.other'), value: 'other' },
    ],
    [t]
  );

  const langChips = useMemo(
    () => [
      { label: t('discoverUsers.chip.any'), value: '' },
      { label: 'EN', value: 'en' },
      { label: 'ES', value: 'es' },
      { label: 'FR', value: 'fr' },
      { label: 'DE', value: 'de' },
      { label: 'PT', value: 'pt' },
      { label: 'JA', value: 'ja' },
      { label: 'ZH', value: 'zh' },
      { label: 'KO', value: 'ko' },
    ],
    [t]
  );

  const tenureChips = useMemo(
    () =>
      [
        { key: '' as TenureFilterKey, label: t('discoverUsers.chip.any') },
        { key: 'lt1' as TenureFilterKey, label: t('discoverUsers.tenure.lt1') },
        { key: 'y1to3' as TenureFilterKey, label: t('discoverUsers.tenure.y1to3') },
        { key: 'gt3' as TenureFilterKey, label: t('discoverUsers.tenure.gt3') },
      ] as const,
    [t]
  );

  const sortOptions = useMemo(
    () =>
      [
        { key: 'default' as const, label: t('discoverUsers.sort.default') },
        { key: 'nameAsc' as const, label: t('discoverUsers.sort.nameAsc') },
        { key: 'nameDesc' as const, label: t('discoverUsers.sort.nameDesc') },
      ] as const,
    [t]
  );

  const renderStripChip = (label: string, selected: boolean, onPress: () => void, key: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      style={[
        styles.stripChip,
        styles.stripChipCompact,
        {
          borderColor: selected ? theme.dropsChipBorderActive : theme.dropsChipBorder,
          backgroundColor: selected ? theme.dropsChipBgActive : theme.dropsChipBg,
        },
      ]}
    >
      <Text
        style={[
          styles.stripChipText,
          styles.stripChipTextCompact,
          { color: selected ? theme.dropsChipTextActive : theme.dropsChipText },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border, backgroundColor: theme.bg }]}>
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={t('discoverUsers.a11y.back')}
        >
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <View style={styles.headerSearchRow}>
          <View
            style={[
              styles.searchField,
              {
                borderColor: theme.inputBorder,
                backgroundColor: theme.inputBg,
                flex: 1,
                flexShrink: 1,
                minWidth: 0,
              },
            ]}
          >
            <Search size={16} color={theme.textMuted} strokeWidth={2.3} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void loadUsers(query)}
              placeholder={t('discoverUsers.search.placeholder')}
              placeholderTextColor={theme.placeholder}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, styles.searchInputWeb, { color: theme.text }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discoverUsers.a11y.search')}
            onPress={() => void loadUsers(query)}
            disabled={!canSearch}
            style={({ pressed }) => [
              styles.iconActionBtn,
              {
                borderColor: theme.inputBorder,
                backgroundColor: theme.inputBg,
                opacity: !canSearch || pressed ? 0.65 : 1,
              },
            ]}
          >
            <Search size={18} color={theme.accent} strokeWidth={2.4} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filtersOpen ? t('discoverUsers.a11y.closeFilters') : t('discoverUsers.a11y.openFilters')}
            accessibilityState={{ expanded: filtersOpen }}
            disabled={!userId}
            onPress={() => userId && setFiltersOpen((o) => !o)}
            style={({ pressed }) => [
              styles.filterBtn,
              {
                borderColor: filtersActive ? theme.accent : theme.inputBorder,
                backgroundColor: filtersActive ? theme.accentSoft : theme.inputBg,
                opacity: !userId ? 0.42 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <SlidersHorizontal
              size={17}
              color={filtersActive ? theme.accent : theme.icon}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>
        {onNewChat ? (
          <Pressable
            onPress={onNewChat}
            style={({ pressed }) => [styles.headerEndBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t('discoverUsers.a11y.newChat')}
          >
            <Plus size={22} color={theme.accent} strokeWidth={2.4} />
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.screenScrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'}
        nestedScrollEnabled
        showsVerticalScrollIndicator
      >
      {!userId ? (
        <View style={[styles.filterDeck, { borderBottomColor: theme.border, backgroundColor: theme.bg }]}>
          <View style={[styles.noSessionBanner, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
            <Text style={[styles.noSessionText, { color: theme.errorText }]}>{t('discoverUsers.noSession')}</Text>
          </View>
        </View>
      ) : null}

      {userId ? (
        <View style={styles.exploreIntro}>
          <Text style={[styles.exploreIntroText, { color: theme.textMuted }]}>{t('discoverUsers.listHint')}</Text>
        </View>
      ) : null}

      {error ? (
        <View style={[styles.errorBox, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
          <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.listContent}>
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={[styles.loadingLabel, { color: theme.textMuted }]}>{t('discoverUsers.loading')}</Text>
          </View>
        ) : null}

        {!loading && users.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>{t('discoverUsers.empty.noResults')}</Text>
          </View>
        ) : null}

        {!loading && users.length > 0 && filteredUsers.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>{t('discoverUsers.empty.filteredOut')}</Text>
          </View>
        ) : null}

        {filteredUsers.map((user, rowIndex) => {
          const initials = user.displayName
            .split(/\s+/)
            .map((w) => w[0] || '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const fallbackAvatar = avatarStyleForGender(user.gender);
          const isOpening = openingPeerId === user.peerUserId;
          const displayInterests =
            Array.isArray(user.interests) && user.interests.length ? user.interests.slice(0, 5) : [];
          const shortBio = user.bio?.trim() || '';
          const metaBits: string[] = [];
          if (user.country?.trim()) metaBits.push(user.country.trim());
          if (user.translationLang?.trim()) metaBits.push(user.translationLang.trim().toUpperCase());
          if (user.profileLanguages?.trim()) {
            const pl = user.profileLanguages.trim();
            metaBits.push(`${pl.slice(0, 42)}${pl.length > 42 ? '…' : ''}`);
          }
          const prefersSameLang = Boolean(
            user.translationLang &&
              selfPreferredLang &&
              user.translationLang === selfPreferredLang
          );
          const pillBg =
            prefersSameLang && theme.mode === 'dark'
              ? 'rgba(34, 158, 217, 0.2)'
              : prefersSameLang
                ? 'rgba(34, 158, 217, 0.12)'
                : theme.surface2 || theme.accentSoft;
          const online = Boolean(user.activeToday);
          const hasExtras = displayInterests.length > 0 || prefersSameLang || Boolean(shortBio);
          const sameLangLabel = t('discoverUsers.card.sameLang').replace(
            '{lang}',
            String(selfPreferredLang || '').toUpperCase()
          );
          const isLast = rowIndex === filteredUsers.length - 1;
          return (
            <View
              key={user.peerUserId}
              style={[
                styles.rowWrap,
                {
                  borderBottomColor: theme.listRowBorder,
                  backgroundColor: theme.listRowBg,
                  ...(isLast ? styles.rowWrapLast : {}),
                },
              ]}
            >
              {/* Top row: avatar + identity only beside Message — avoids squeezing badges/bio */}
              <View style={styles.cardHeaderRow}>
                <View
                  style={[
                    styles.avatarRing,
                    {
                      borderColor: theme.listAvatarBorder,
                    },
                  ]}
                >
                  <View style={styles.avatarWrapInner}>
                    {user.avatarUrl ? (
                      <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
                        <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
                          {fallbackAvatar.glyph || initials || '?'}
                        </Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.onlineDot,
                        {
                          backgroundColor: online ? '#22c55e' : 'rgba(148, 163, 184, 0.55)',
                          borderColor: theme.surface,
                        },
                      ]}
                    />
                  </View>
                </View>
                <View style={styles.nameCol}>
                  <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                    {user.displayName}
                  </Text>
                  {user.circleId?.trim() ? (
                    <Text
                      style={[styles.circleIdLine, { color: theme.textSecondary }]}
                      numberOfLines={1}
                    >
                      {user.circleId.trim()}
                    </Text>
                  ) : null}
                  {metaBits.length > 0 ? (
                    <View style={styles.metaRow}>
                      <MapPin size={11} color={theme.textMuted} strokeWidth={2.2} />
                      <Text style={[styles.metaInline, { color: theme.textSecondary }]} numberOfLines={1}>
                        {metaBits.join(' · ')}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => void onStartDm(user.peerUserId)}
                  disabled={Boolean(openingPeerId)}
                  style={({ pressed }) => [
                    styles.messageBtnCompact,
                    {
                      borderColor: prefersSameLang ? theme.accent : theme.borderSubtle,
                      backgroundColor: pressed ? theme.listRowPressed : 'transparent',
                      opacity: Boolean(openingPeerId) && !isOpening ? 0.55 : 1,
                    },
                  ]}
                >
                  <MessageCircle size={15} color={theme.accent} strokeWidth={2.2} />
                  <Text style={[styles.messageBtnCompactText, { color: theme.accent }]}>
                    {isOpening ? t('discoverUsers.messageOpening') : t('discoverUsers.message')}
                  </Text>
                </Pressable>
              </View>
              {hasExtras ? (
                <View style={styles.cardExtras}>
                  {displayInterests.length > 0 ? (
                    <View style={styles.tagsWrap}>
                      {displayInterests.map((interest, idx) => {
                        const lighten = prefersSameLang && idx < 3;
                        return (
                          <View
                            key={`${user.peerUserId}-${interest}`}
                            style={[
                              styles.tagPill,
                              {
                                borderColor: lighten ? theme.accent : theme.borderSubtle,
                                backgroundColor: pillBg,
                              },
                            ]}
                          >
                            <Text
                              style={[styles.tagText, { color: theme.accent }, lighten ? styles.tagTextEmph : null]}
                              numberOfLines={1}
                            >
                              {interest.charAt(0).toUpperCase() + interest.slice(1)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                  {prefersSameLang ? (
                    <View style={styles.sameLangHintRow}>
                      <Sparkles size={13} color={theme.accent} strokeWidth={2.2} style={styles.fttRibbonIcon} />
                      <Text style={[styles.sameLangHintText, { color: theme.textMuted }]}>{sameLangLabel}</Text>
                    </View>
                  ) : null}
                  {shortBio ? (
                    <Text style={[styles.bioText, { color: theme.textSecondary }]} numberOfLines={2}>
                      {shortBio}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      </ScrollView>

      <Modal
        visible={Boolean(userId) && filtersOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={styles.filterModalRoot}>
          <Pressable
            style={styles.filterModalBackdrop}
            onPress={() => setFiltersOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('discoverUsers.a11y.closeFilters')}
          />
          <View
            pointerEvents="box-none"
            style={[
              styles.filterModalChrome,
              isWeb ? styles.filterModalChromeWeb : styles.filterModalChromeNative,
            ]}
          >
            <View
              style={[
                styles.filterSheetCard,
                sheetShadow,
                {
                  backgroundColor: theme.mode === 'dark' ? theme.elevated : theme.surface,
                  borderColor: theme.borderSubtle,
                  maxHeight: sheetMaxH,
                  paddingBottom: Math.max(insets.bottom, 12) + (isWeb ? 8 : 2),
                  borderRadius: isWeb ? 18 : 0,
                  borderTopLeftRadius: 18,
                  borderTopRightRadius: 18,
                },
                isWeb ? styles.filterSheetCardWeb : null,
              ]}
            >
              {!isWeb ? (
                <View style={styles.sheetGrabTouch}>
                  <View style={[styles.sheetGrabBar, { backgroundColor: theme.borderSubtle }]} />
                </View>
              ) : (
                <View style={styles.sheetGrabWebSpacer} />
              )}
              <View style={styles.sheetHeaderRow}>
                <Text style={[styles.sheetTitleText, { color: theme.text }]}>{t('discoverUsers.filters.sheetTitle')}</Text>
                <Pressable
                  onPress={() => setFiltersOpen(false)}
                  style={({ pressed }) => [styles.sheetDoneBtn, pressed && { opacity: 0.72 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('discoverUsers.filters.done')}
                >
                  <Text style={[styles.sheetDoneLabel, { color: theme.accent }]}>{t('discoverUsers.filters.done')}</Text>
                </Pressable>
              </View>
              <Text style={[styles.sheetSubtitle, { color: theme.textMuted }]} numberOfLines={3}>
                {t('discoverUsers.subtitle')}
              </Text>
              <ScrollView
                style={[styles.filterSheetScroll, { maxHeight: filterSheetScrollMaxH }]}
                contentContainerStyle={styles.filterSheetScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
                nestedScrollEnabled
              >
                <View style={styles.filterSheetBody}>
                  <View style={styles.filterGroup}>
                    <Text style={[styles.filterGroupTitle, { color: theme.textMuted }]}>
                      {t('discoverUsers.section.country')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      contentContainerStyle={styles.filterChipScroll}
                    >
                      {countryChips.map((c) =>
                        renderStripChip(
                          c.label,
                          c.filterValue === ''
                            ? !filterCountry.trim()
                            : filterCountry.trim().toLowerCase() === c.filterValue,
                          () => setFilterCountry(c.filterValue === '' ? '' : c.filterValue),
                          `c-${c.label}`
                        )
                      )}
                    </ScrollView>
                  </View>

                  <View style={styles.filterGroup}>
                    <Text style={[styles.filterGroupTitle, { color: theme.textMuted }]}>
                      {t('discoverUsers.section.gender')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      contentContainerStyle={styles.filterChipScroll}
                    >
                      {genderChips.map((c) =>
                        renderStripChip(
                          c.label,
                          c.value === '' ? !filterGender.trim() : filterGender.trim().toLowerCase() === c.value,
                          () => setFilterGender(c.value),
                          `g-${c.label}`
                        )
                      )}
                    </ScrollView>
                  </View>

                  <View style={styles.filterGroup}>
                    <Text style={[styles.filterGroupTitle, { color: theme.textMuted }]}>
                      {t('discoverUsers.section.accountAge')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      contentContainerStyle={styles.filterChipScroll}
                    >
                      {tenureChips.map(({ label, key }) =>
                        renderStripChip(label, filterTenure === key, () => setFilterTenure(key), `t-${key || 'any'}`)
                      )}
                    </ScrollView>
                  </View>

                  <View style={styles.filterGroup}>
                    <Text style={[styles.filterGroupTitle, { color: theme.textMuted }]}>
                      {t('discoverUsers.section.language')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      contentContainerStyle={styles.filterChipScroll}
                    >
                      {langChips.map((c) =>
                        renderStripChip(
                          c.label,
                          c.value === '' ? !filterLanguage.trim() : filterLanguage.trim().toLowerCase() === c.value,
                          () => setFilterLanguage(c.value),
                          `l-${c.label}`
                        )
                      )}
                    </ScrollView>
                  </View>

                  <View style={styles.filterGroup}>
                    <Text style={[styles.filterGroupTitle, { color: theme.textMuted }]}>
                      {t('discoverUsers.section.activity')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      nestedScrollEnabled
                      contentContainerStyle={styles.filterChipScroll}
                    >
                      {renderStripChip(
                        t('discoverUsers.activity.today'),
                        filterActiveToday,
                        () => setFilterActiveToday((v) => !v),
                        'active-today'
                      )}
                    </ScrollView>
                  </View>

                  <View
                    style={[styles.filterFootnoteBox, styles.filterFootnoteBoxSheet, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
                  >
                    <Text style={[styles.stripFootnote, styles.stripFootnoteSheet, { color: theme.textSecondary }]} numberOfLines={5}>
                      {t('discoverUsers.footnote')}
                    </Text>
                  </View>

                  <View style={[styles.sheetSectionRule, { backgroundColor: theme.borderSubtle }]} />

                  <Text style={[styles.filtersSectionLabel, { color: theme.textMuted }]}>{t('discoverUsers.filters.sort')}</Text>
                  <View style={styles.filterChipsRow}>
                    {sortOptions.map(({ key, label }) => {
                      const on = sortBy === key;
                      return (
                        <Pressable
                          key={key}
                          onPress={() => setSortBy(key)}
                          style={[
                            styles.filterChip,
                            styles.filterChipSheet,
                            {
                              borderColor: on ? theme.accent : theme.inputBorder,
                              backgroundColor: on ? theme.accentSoft : theme.inputBg,
                            },
                          ]}
                        >
                          <Text style={[styles.filterChipText, styles.filterChipTextSheet, { color: on ? theme.accent : theme.text }]}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={[styles.filterDivider, { backgroundColor: theme.borderSubtle }]} />

                  <Text style={[styles.filtersSectionLabel, { color: theme.textMuted }]}>{t('discoverUsers.filters.show')}</Text>
                  <View style={styles.filterChipsRow}>
                    <Pressable
                      onPress={() => setRequireCircleId((v) => !v)}
                      style={[
                        styles.filterChip,
                        styles.filterChipSheet,
                        {
                          borderColor: requireCircleId ? theme.accent : theme.inputBorder,
                          backgroundColor: requireCircleId ? theme.accentSoft : theme.inputBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          styles.filterChipTextSheet,
                          { color: requireCircleId ? theme.accent : theme.text },
                        ]}
                      >
                        {t('discoverUsers.show.hasCircleId')}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setRequireAvatar((v) => !v)}
                      style={[
                        styles.filterChip,
                        styles.filterChipSheet,
                        {
                          borderColor: requireAvatar ? theme.accent : theme.inputBorder,
                          backgroundColor: requireAvatar ? theme.accentSoft : theme.inputBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          styles.filterChipTextSheet,
                          { color: requireAvatar ? theme.accent : theme.text },
                        ]}
                      >
                        {t('discoverUsers.show.hasPhoto')}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={[styles.filterDivider, { backgroundColor: theme.borderSubtle }]} />

                  <Text style={[styles.filtersSectionLabel, { color: theme.textMuted }]}>
                    {t('discoverUsers.filters.matchProfile')}
                  </Text>
                  <Text style={[styles.filterExplain, { color: theme.textMuted }]} numberOfLines={4}>
                    {t('discoverUsers.filters.matchHint')}
                  </Text>

                  <View style={styles.fieldStack}>
                    <Text style={[styles.fieldLabelAbove, { color: theme.textSecondary }]}>
                      {t('discoverUsers.field.country')}
                    </Text>
                    <TextInput
                      value={filterCountry}
                      onChangeText={setFilterCountry}
                      placeholder={t('discoverUsers.field.countryPlaceholder')}
                      placeholderTextColor={theme.placeholder}
                      autoCorrect={false}
                      autoCapitalize="none"
                      style={[
                        styles.demoFilterInput,
                        styles.searchInputWeb,
                        {
                          borderColor: theme.inputBorder,
                          backgroundColor: theme.inputBg,
                          color: theme.text,
                        },
                      ]}
                    />
                  </View>

                  <View style={[styles.fieldStack, styles.fieldStackSpaced]}>
                    <Text style={[styles.fieldLabelAbove, { color: theme.textSecondary }]}>
                      {t('discoverUsers.field.languageCode')}
                    </Text>
                    <View style={styles.langInputRow}>
                      <TextInput
                        value={filterLanguage}
                        onChangeText={setFilterLanguage}
                        placeholder={t('discoverUsers.field.languagePlaceholder')}
                        placeholderTextColor={theme.placeholder}
                        autoCorrect={false}
                        autoCapitalize="none"
                        style={[
                          styles.demoFilterInput,
                          styles.langCodeInput,
                          styles.searchInputWeb,
                          {
                            borderColor: theme.inputBorder,
                            backgroundColor: theme.inputBg,
                            color: theme.text,
                          },
                        ]}
                      />
                      <Pressable
                        disabled={!selfPreferredLang}
                        onPress={() => selfPreferredLang && setFilterLanguage(selfPreferredLang)}
                        style={[
                          styles.fillFromProfileBtn,
                          {
                            borderColor: selfPreferredLang ? theme.accent : theme.inputBorder,
                            backgroundColor: selfPreferredLang ? theme.accentSoft : theme.inputBg,
                            opacity: selfPreferredLang ? 1 : 0.5,
                          },
                        ]}
                      >
                        <Globe size={15} color={selfPreferredLang ? theme.accent : theme.icon} strokeWidth={2.2} />
                        <Text style={[styles.fillFromProfileText, { color: selfPreferredLang ? theme.accent : theme.text }]}>
                          {t('discoverUsers.applyAppLang')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {selfGender || selfPreferredLang ? (
                    <Pressable onPress={applySelfDemographics} style={styles.quickSelfRow}>
                      <Sparkles size={15} color={theme.accent} strokeWidth={2.2} />
                      <Text style={[styles.quickSelfText, { color: theme.accent }]}>{t('discoverUsers.quickSelf')}</Text>
                    </Pressable>
                  ) : null}

                  {filtersActive ? (
                    <Pressable onPress={clearFilters} style={styles.clearFiltersBtn}>
                      <Text style={[styles.clearFiltersText, { color: theme.accent }]}>{t('discoverUsers.clearFilters')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollBody: { flex: 1 },
  screenScrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 4,
  },
  iconBtn: { padding: 10, borderRadius: 8 },
  headerSearchRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  headerEndBtn: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  spacer: { width: 42 },
  filterDeck: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  exploreIntro: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 2,
  },
  exploreIntroText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: -0.06,
  },
  filterGroup: {
    gap: 7,
  },
  filterGroupTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.72,
    textTransform: 'uppercase',
    opacity: 0.88,
  },
  filterChipScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  stripChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  stripChipCompact: {
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  stripChipText: {
    fontSize: 13,
    fontWeight: '700',
    maxWidth: 140,
  },
  stripChipTextCompact: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 120,
  },
  filterFootnoteBox: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  filterFootnoteBoxSheet: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  stripFootnote: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  stripFootnoteSheet: {
    fontSize: 11,
    lineHeight: 15.5,
  },
  sheetSectionRule: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  filterModalRoot: { flex: 1 },
  filterModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.52)',
  },
  filterModalChrome: {
    ...StyleSheet.absoluteFillObject,
  },
  filterModalChromeNative: {
    justifyContent: 'flex-end',
  },
  filterModalChromeWeb: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  filterSheetCard: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterSheetCardWeb: {
    maxWidth: 400,
  },
  sheetGrabTouch: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
  },
  sheetGrabBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    opacity: 0.9,
  },
  sheetGrabWebSpacer: { height: 6 },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    gap: 12,
  },
  sheetTitleText: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
    flex: 1,
  },
  sheetDoneBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 48,
  },
  sheetDoneLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  sheetSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 12,
  },
  filterSheetScroll: {},
  filterSheetScrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 6,
    flexGrow: 1,
  },
  filterSheetBody: {
    gap: 13,
    paddingBottom: 10,
  },
  filterChipSheet: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  filterChipTextSheet: {
    fontSize: 12,
    fontWeight: '600',
  },
  noSessionBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  noSessionText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  searchField: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDivider: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
  },
  filtersSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    marginTop: 4,
    opacity: 0.92,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearFiltersBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginTop: 4,
  },
  clearFiltersText: {
    fontSize: 14,
    fontWeight: '700',
  },
  /** `minWidth: 0` so flex layout does not clip the placeholder on web / small headers. */
  searchInput: { flex: 1, flexGrow: 1, minWidth: 0, fontSize: 15, fontWeight: '400', paddingVertical: 0 },
  searchInputWeb: Platform.select({
    web: { outlineStyle: 'none', outlineWidth: 0, minWidth: 0 } as const,
    default: {},
  }),
  errorBox: {
    marginTop: 10,
    marginHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 10,
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  listContent: {
    paddingHorizontal: 0,
    paddingTop: 4,
    paddingBottom: 32,
    /** Single continuous list — rows bring their own horizontal padding. */
  },
  loadingWrap: {
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingLabel: { fontSize: 13, fontWeight: '600' },
  emptyBox: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  emptyText: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  rowWrap: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  rowWrapLast: {
    borderBottomWidth: 0,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  nameCol: { flex: 1, minWidth: 0, paddingTop: 1 },
  cardExtras: { marginTop: 11, gap: 7, alignSelf: 'stretch' },
  avatarRing: {
    borderWidth: 1,
    padding: 2,
    borderRadius: 28,
    backgroundColor: 'transparent',
  },
  avatarWrapInner: {
    width: 48,
    height: 48,
    position: 'relative',
    borderRadius: 24,
    overflow: 'hidden',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  avatarText: { fontSize: 16, fontWeight: '600' },
  rowTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.28,
    lineHeight: 22,
  },
  circleIdLine: {
    marginTop: 3,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.45,
    opacity: 0.48,
  },
  metaRow: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaInline: { flex: 1, fontSize: 12.5, fontWeight: '400', lineHeight: 16 },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  tagText: { fontSize: 11, fontWeight: '500' },
  tagTextEmph: { letterSpacing: 0.15 },
  sameLangHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'stretch',
    paddingTop: 1,
  },
  fttRibbonIcon: { marginTop: 0 },
  sameLangHintText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  bioText: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  messageBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
    marginTop: 0,
  },
  messageBtnCompactText: { fontSize: 12.5, fontWeight: '700' },
  filterExplain: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 17,
    marginTop: 2,
  },
  fieldStack: {
    alignSelf: 'stretch',
    gap: 6,
    marginTop: 4,
  },
  fieldStackSpaced: {
    marginTop: 14,
  },
  fieldLabelAbove: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  langInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'stretch',
    minWidth: 0,
  },
  demoFilterInput: {
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '500',
    borderWidth: StyleSheet.hairlineWidth,
  },
  langCodeInput: {
    flex: 1,
    minWidth: 0,
  },
  fillFromProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  fillFromProfileText: { fontSize: 12, fontWeight: '700' },
  quickSelfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    marginTop: 4,
  },
  quickSelfText: { fontSize: 13, fontWeight: '700' },
});
