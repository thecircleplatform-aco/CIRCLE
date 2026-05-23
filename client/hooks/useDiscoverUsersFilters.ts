import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { COUNTRY_OPTIONS } from '../lib/countries';
import { fetchUserPublicProfileApi, type DiscoverableDmUser } from '../lib/circleSpacesApi';
import { discoverFilterLanguageLabel } from '../lib/discoverFilterLanguages';
import {
  countStrongInterestMatches,
  profileInterestTokens,
  sortUsersByInterestMatch,
} from '../lib/exploreInterestMatch';

export const ACTIVE_NOW_MS = 15 * 60 * 1000;

export const QUICK_COUNTRY_CHIPS = COUNTRY_OPTIONS.slice(0, 14).map((o) => ({
  label: o.code,
  filterValue: o.name.trim().toLowerCase(),
}));

export type TenureFilterKey = '' | 'lt1' | 'y1to3' | 'gt3';
export type DiscoverUsersSortKey = 'default' | 'nameAsc' | 'nameDesc';

export type ActiveFilterSummary = {
  key: string;
  label: string;
  onClear: () => void;
};

/** Years since account `createdAt` (ms), or null if unknown. */
export function accountTenureYears(createdAt?: number): number | null {
  if (createdAt == null || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  return (Date.now() - createdAt) / (86400000 * 365.25);
}

export function isUserActiveNow(user: DiscoverableDmUser, now = Date.now()): boolean {
  const last = Number(user.lastActiveAt || 0);
  if (last > 0 && now - last < ACTIVE_NOW_MS) return true;
  return false;
}

export function filterDiscoverUsersClient(
  users: DiscoverableDmUser[],
  opts: {
    requireCircleId: boolean;
    requireAvatar: boolean;
    filterActiveToday: boolean;
    activeNowOnly: boolean;
    filterTenure: TenureFilterKey;
    onTimeOnly: boolean;
    circlingOnly: boolean;
    sortBy: DiscoverUsersSortKey;
  }
): DiscoverableDmUser[] {
  let rows = [...users];
  if (opts.requireCircleId) {
    rows = rows.filter((u) => Boolean(u.circleId?.trim()));
  }
  if (opts.requireAvatar) {
    rows = rows.filter((u) => Boolean(u.avatarUrl?.trim()));
  }
  if (opts.onTimeOnly || opts.filterActiveToday) {
    rows = rows.filter((u) => Boolean(u.activeToday));
  }
  if (opts.circlingOnly) {
    rows = rows.filter((u) => Boolean(u.isFollowing));
  }
  if (opts.activeNowOnly) {
    const now = Date.now();
    rows = rows.filter((u) => {
      const last = Number(u.lastActiveAt || 0);
      if (last > 0) return now - last < ACTIVE_NOW_MS;
      return Boolean(u.activeToday);
    });
  }
  if (opts.filterTenure) {
    rows = rows.filter((u) => {
      const y = accountTenureYears(u.createdAt);
      if (y == null) return false;
      if (opts.filterTenure === 'lt1') return y < 1;
      if (opts.filterTenure === 'y1to3') return y >= 1 && y < 3;
      if (opts.filterTenure === 'gt3') return y >= 3;
      return true;
    });
  }
  if (opts.sortBy === 'nameAsc') {
    rows.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));
  } else if (opts.sortBy === 'nameDesc') {
    rows.sort((a, b) => b.displayName.localeCompare(a.displayName, undefined, { sensitivity: 'base' }));
  }
  return rows;
}

export function useDiscoverUsersFilters(userId: string | null) {
  const { t } = useAppUiLocale();

  const [sortBy, setSortBy] = useState<DiscoverUsersSortKey>('default');
  const [requireCircleId, setRequireCircleId] = useState(false);
  const [requireAvatar, setRequireAvatar] = useState(false);
  const [filterCountry, setFilterCountry] = useState('');
  const [filterGender, setFilterGender] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('');
  const [filterTenure, setFilterTenure] = useState<TenureFilterKey>('');
  const [filterActiveToday, setFilterActiveToday] = useState(false);
  const [activeNowOnly, setActiveNowOnly] = useState(false);
  const [onTimeOnly, setOnTimeOnly] = useState(false);
  const [aiInterestMatch, setAiInterestMatch] = useState(false);
  const [circlingOnly, setCirclingOnly] = useState(false);
  const [selfGender, setSelfGender] = useState<string | null>(null);
  const [selfPreferredLang, setSelfPreferredLang] = useState<string | null>(null);
  const [selfInterestTokens, setSelfInterestTokens] = useState<string[]>([]);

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
        setSelfInterestTokens(
          profileInterestTokens(me.about?.interests ?? null, undefined).slice(0, 48)
        );
      } catch {
        setSelfGender(null);
        setSelfPreferredLang(null);
        setSelfInterestTokens([]);
      }
    })();
  }, [userId]);

  const apiQuery = useMemo(
    () => ({
      country: filterCountry.trim(),
      gender: filterGender.trim(),
      language: filterLanguage.trim(),
    }),
    [filterCountry, filterGender, filterLanguage]
  );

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
    filterActiveToday ||
    activeNowOnly ||
    onTimeOnly ||
    aiInterestMatch ||
    circlingOnly;

  const selectedCountryLabel = useMemo(() => {
    const norm = filterCountry.trim().toLowerCase();
    if (!norm) return null;
    const hit = COUNTRY_OPTIONS.find((c) => c.name.trim().toLowerCase() === norm);
    return hit?.name ?? filterCountry.trim();
  }, [filterCountry]);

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
    setActiveNowOnly(false);
    setOnTimeOnly(false);
    setAiInterestMatch(false);
    setCirclingOnly(false);
  }, []);

  const filterUsers = useCallback(
    (users: DiscoverableDmUser[]) => {
      const base = filterDiscoverUsersClient(users, {
        requireCircleId,
        requireAvatar,
        filterActiveToday,
        activeNowOnly,
        filterTenure,
        onTimeOnly,
        circlingOnly,
        sortBy,
      });
      if (!aiInterestMatch || !selfInterestTokens.length) return base;
      return sortUsersByInterestMatch(base, selfInterestTokens);
    },
    [
      requireCircleId,
      requireAvatar,
      filterActiveToday,
      activeNowOnly,
      filterTenure,
      onTimeOnly,
      circlingOnly,
      sortBy,
      aiInterestMatch,
      selfInterestTokens,
    ]
  );

  const countAiStrongMatches = useCallback(
    (users: DiscoverableDmUser[]) => countStrongInterestMatches(users, selfInterestTokens),
    [selfInterestTokens]
  );

  const canUseAiInterestMatch = selfInterestTokens.length > 0;

  const activeFilterSummaries = useMemo((): ActiveFilterSummary[] => {
    const chips: ActiveFilterSummary[] = [];
    if (aiInterestMatch) {
      chips.push({
        key: 'ai',
        label: t('explore.filters.aiMatch'),
        onClear: () => setAiInterestMatch(false),
      });
    }
    if (onTimeOnly) {
      chips.push({
        key: 'on-time',
        label: t('explore.filters.onTime'),
        onClear: () => setOnTimeOnly(false),
      });
    }
    if (activeNowOnly) {
      chips.push({
        key: 'active-now',
        label: t('explore.filters.activeNow'),
        onClear: () => setActiveNowOnly(false),
      });
    }
    if (filterActiveToday && !onTimeOnly) {
      chips.push({
        key: 'active-today',
        label: t('discoverUsers.activity.today'),
        onClear: () => setFilterActiveToday(false),
      });
    }
    if (selectedCountryLabel) {
      chips.push({
        key: 'country',
        label: selectedCountryLabel,
        onClear: () => setFilterCountry(''),
      });
    }
    if (filterGender.trim()) {
      const g = filterGender.trim().toLowerCase();
      const label =
        g === 'female'
          ? t('discoverUsers.gender.women')
          : g === 'male'
            ? t('discoverUsers.gender.men')
            : t('discoverUsers.gender.other');
      chips.push({ key: 'gender', label, onClear: () => setFilterGender('') });
    }
    if (filterLanguage.trim()) {
      chips.push({
        key: 'lang',
        label: discoverFilterLanguageLabel(filterLanguage, t('explore.filters.languageAny')),
        onClear: () => setFilterLanguage(''),
      });
    }
    return chips;
  }, [
    activeNowOnly,
    aiInterestMatch,
    filterActiveToday,
    filterGender,
    filterLanguage,
    onTimeOnly,
    selectedCountryLabel,
    t,
  ]);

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

  return {
    sortBy,
    setSortBy,
    requireCircleId,
    setRequireCircleId,
    requireAvatar,
    setRequireAvatar,
    filterCountry,
    setFilterCountry,
    filterGender,
    setFilterGender,
    filterLanguage,
    setFilterLanguage,
    filterTenure,
    setFilterTenure,
    filterActiveToday,
    setFilterActiveToday,
    activeNowOnly,
    setActiveNowOnly,
    onTimeOnly,
    setOnTimeOnly,
    aiInterestMatch,
    setAiInterestMatch,
    circlingOnly,
    setCirclingOnly,
    canUseAiInterestMatch,
    selfInterestTokens,
    countAiStrongMatches,
    selectedCountryLabel,
    activeFilterSummaries,
    selfGender,
    selfPreferredLang,
    apiQuery,
    demographicFiltersActive,
    filtersActive,
    applySelfDemographics,
    clearFilters,
    filterUsers,
    countryChips,
    genderChips,
    tenureChips,
    sortOptions,
  };
}
