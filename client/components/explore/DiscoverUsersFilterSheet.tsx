import {
  ArrowUpDown,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Globe,
  Languages,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CountryPickerScreen from '../register/CountryPickerScreen';
import DiscoverLanguagePickerModal from './DiscoverLanguagePickerModal';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { COUNTRY_OPTIONS, countryFlagSource, countryFlagSourceFromStoredCountry } from '../../lib/countries';
import { discoverFilterLanguageLabel } from '../../lib/discoverFilterLanguages';
import type { DiscoverUsersSortKey, TenureFilterKey } from '../../hooks/useDiscoverUsersFilters';
import type { ShellTheme } from '../../lib/shellTheme';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  chipKey: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  sortBy: DiscoverUsersSortKey;
  setSortBy: (v: DiscoverUsersSortKey) => void;
  requireCircleId: boolean;
  setRequireCircleId: (fn: (v: boolean) => boolean) => void;
  requireAvatar: boolean;
  setRequireAvatar: (fn: (v: boolean) => boolean) => void;
  filterCountry: string;
  setFilterCountry: (v: string) => void;
  filterGender: string;
  setFilterGender: (v: string) => void;
  filterLanguage: string;
  setFilterLanguage: (v: string) => void;
  filterTenure: TenureFilterKey;
  setFilterTenure: (v: TenureFilterKey) => void;
  filterActiveToday: boolean;
  setFilterActiveToday: (fn: (v: boolean) => boolean) => void;
  onTimeOnly?: boolean;
  setOnTimeOnly?: (fn: (v: boolean) => boolean) => void;
  activeNowOnly?: boolean;
  setActiveNowOnly?: (fn: (v: boolean) => boolean) => void;
  selfInterestTokens?: string[];
  aiStrongMatchCount?: number;
  selectedCountryLabel?: string | null;
  selfGender: string | null;
  selfPreferredLang: string | null;
  filtersActive: boolean;
  applySelfDemographics: () => void;
  clearFilters: () => void;
  countryChips: { label: string; filterValue: string }[];
  genderChips: { label: string; value: string }[];
  tenureChips: readonly { key: TenureFilterKey; label: string }[];
  sortOptions: readonly { key: DiscoverUsersSortKey; label: string }[];
  aiInterestMatch?: boolean;
  setAiInterestMatch?: (fn: (v: boolean) => boolean) => void;
  canUseAiInterestMatch?: boolean;
  circlingOnly?: boolean;
  setCirclingOnly?: (fn: (v: boolean) => boolean) => void;
};

export default function DiscoverUsersFilterSheet({
  visible,
  onClose,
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
  onTimeOnly = false,
  setOnTimeOnly,
  activeNowOnly = false,
  setActiveNowOnly,
  selfInterestTokens = [],
  aiStrongMatchCount = 0,
  selectedCountryLabel = null,
  selfGender,
  selfPreferredLang,
  filtersActive,
  applySelfDemographics,
  clearFilters,
  countryChips,
  genderChips,
  tenureChips,
  sortOptions,
  aiInterestMatch = false,
  setAiInterestMatch,
  canUseAiInterestMatch = false,
  circlingOnly = false,
  setCirclingOnly,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const sheetMaxH = Math.min(Math.round(winH * 0.84), 640);
  const filterSheetScrollMaxH = Math.max(240, sheetMaxH - 172);
  const isWeb = Platform.OS === 'web';
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);
  const selectedLanguageLabel = useMemo(
    () => discoverFilterLanguageLabel(filterLanguage, t('explore.filters.languageAny')),
    [filterLanguage, t]
  );
  const selectedCountryCode = useMemo(() => {
    const norm = filterCountry.trim().toLowerCase();
    if (!norm) return null;
    return COUNTRY_OPTIONS.find((c) => c.name.trim().toLowerCase() === norm)?.code ?? null;
  }, [filterCountry]);
  const countryFlag = selectedCountryCode
    ? countryFlagSource(selectedCountryCode)
    : countryFlagSourceFromStoredCountry(filterCountry);
  const interestTagsPreview = selfInterestTokens.slice(0, 6).join(', ');

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (aiInterestMatch) n += 1;
    if (onTimeOnly) n += 1;
    if (activeNowOnly) n += 1;
    if (filterActiveToday) n += 1;
    if (circlingOnly) n += 1;
    if (filterCountry.trim()) n += 1;
    if (filterGender.trim()) n += 1;
    if (filterLanguage.trim()) n += 1;
    if (filterTenure) n += 1;
    if (requireCircleId) n += 1;
    if (requireAvatar) n += 1;
    if (sortBy !== 'default') n += 1;
    return n;
  }, [
    aiInterestMatch,
    onTimeOnly,
    activeNowOnly,
    filterActiveToday,
    circlingOnly,
    filterCountry,
    filterGender,
    filterLanguage,
    filterTenure,
    requireCircleId,
    requireAvatar,
    sortBy,
  ]);

  const sheetShadow = useMemo(
    () =>
      Platform.select({
        web: {
          boxShadow:
            theme.mode === 'dark'
              ? '0 28px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(148, 163, 184, 0.12)'
              : '0 20px 44px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(148, 163, 184, 0.2)',
        },
        ios: {
          shadowColor: '#000000',
          shadowOpacity: theme.mode === 'dark' ? 0.5 : 0.16,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 14 },
        },
        android: { elevation: theme.mode === 'dark' ? 18 : 12 },
        default: {},
      }),
    [theme.mode]
  );

  const SectionHeader = ({ Icon, label }: { Icon: LucideIcon; label: string }) => (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionIconWrap}>
        <Icon size={14} color={theme.accent} strokeWidth={2.4} />
      </View>
      <Text style={styles.filterGroupTitle}>{label}</Text>
    </View>
  );

  const FilterToggle = ({
    Icon,
    title,
    hint,
    selected,
    onPress,
    disabled = false,
  }: {
    Icon: LucideIcon;
    title: string;
    hint: string;
    selected: boolean;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.filterToggleRow,
        selected && styles.filterToggleRowOn,
        disabled && styles.filterToggleRowDisabled,
        pressed && !disabled && { opacity: 0.9 },
      ]}
    >
      <Icon size={16} color={selected ? theme.accent : theme.icon} strokeWidth={2.2} />
      <View style={styles.filterToggleCopy}>
        <Text style={[styles.filterToggleTitle, selected && styles.filterToggleTitleOn]}>{title}</Text>
        <Text style={styles.filterToggleHint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
      <View style={[styles.filterCheck, selected && styles.filterCheckOn]}>
        {selected ? <Check size={14} color={theme.accentFg} strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );

  const renderStripChip = ({ label, selected, onPress, chipKey }: ChipProps) => (
    <Pressable
      key={chipKey}
      onPress={onPress}
      style={[styles.stripChip, selected && styles.stripChipOn]}
    >
      <Text style={[styles.stripChipText, selected && styles.stripChipTextOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <>
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.filterModalRoot}>
        <Pressable
          style={styles.filterModalBackdrop}
          onPress={onClose}
        />
        <View
          pointerEvents="box-none"
          style={[styles.filterModalChrome, isWeb ? styles.filterModalChromeWeb : styles.filterModalChromeNative]}
        >
          <View
            style={[
              styles.filterSheetCard,
              sheetShadow,
              {
                maxHeight: sheetMaxH,
                paddingBottom: Math.max(insets.bottom, 12) + (isWeb ? 8 : 2),
                borderRadius: isWeb ? 20 : 0,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
              },
              isWeb ? styles.filterSheetCardWeb : null,
            ]}
          >
            {!isWeb ? (
              <View style={styles.sheetGrabTouch}>
                <View style={styles.sheetGrabBar} />
              </View>
            ) : (
              <View style={styles.sheetGrabWebSpacer} />
            )}
            <View style={styles.sheetHeaderRow}>
              <View style={styles.sheetTitleBlock}>
                <Text style={styles.sheetTitleText}>{t('discoverUsers.filters.sheetTitle')}</Text>
                {activeFilterCount > 0 ? (
                  <Text style={styles.sheetActiveCount}>
                    {t('discoverUsers.filters.activeCount').replace('{count}', String(activeFilterCount))}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.sheetCloseBtn, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.sheetCloseLabel}>{t('discoverUsers.filters.done')}</Text>
              </Pressable>
            </View>
            <Text style={styles.sheetSubtitle} numberOfLines={2}>
              {t('discoverUsers.listHint')}
            </Text>
            <ScrollView
              style={[styles.filterSheetScroll, { maxHeight: filterSheetScrollMaxH }]}
              contentContainerStyle={styles.filterSheetScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={!isWeb}
              nestedScrollEnabled
            >
              <View style={styles.filterSheetBody}>
                {setAiInterestMatch ? (
                  <View style={styles.filterGroup}>
                    <SectionHeader Icon={Sparkles} label={t('explore.filters.section.ai')} />
                    <FilterToggle
                      Icon={Sparkles}
                      title={t('explore.filters.aiMatch')}
                      hint={
                        canUseAiInterestMatch
                          ? interestTagsPreview
                            ? t('explore.filters.aiMatch.matchingOn').replace('{tags}', interestTagsPreview)
                            : t('explore.filters.aiMatch.hint')
                          : t('explore.filters.aiMatch.noProfile')
                      }
                      selected={aiInterestMatch && canUseAiInterestMatch}
                      disabled={!canUseAiInterestMatch}
                      onPress={() => {
                        if (!canUseAiInterestMatch) return;
                        setAiInterestMatch((v) => !v);
                      }}
                    />
                    {aiInterestMatch && canUseAiInterestMatch ? (
                      <Text style={styles.aiMatchStatus}>
                        {t('explore.filters.aiMatch.ranked')}
                        {aiStrongMatchCount > 0
                          ? ` · ${t('explore.filters.aiMatch.strongMatches').replace('{count}', String(aiStrongMatchCount))}`
                          : ''}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {setOnTimeOnly || setActiveNowOnly || setCirclingOnly ? (
                  <View style={styles.filterGroup}>
                    <SectionHeader Icon={Zap} label={t('explore.filters.section.activity')} />
                    {setOnTimeOnly ? (
                      <FilterToggle
                        Icon={Clock}
                        title={t('explore.filters.onTime')}
                        hint={t('explore.filters.onTimeHint')}
                        selected={onTimeOnly}
                        onPress={() => setOnTimeOnly((v) => !v)}
                      />
                    ) : null}
                    {setActiveNowOnly ? (
                      <FilterToggle
                        Icon={Zap}
                        title={t('explore.filters.activeNow')}
                        hint={t('explore.filters.activeNowHint')}
                        selected={activeNowOnly}
                        onPress={() => setActiveNowOnly((v) => !v)}
                      />
                    ) : null}
                    <FilterToggle
                      Icon={Clock}
                      title={t('discoverUsers.activity.today')}
                      hint={t('discoverUsers.activity.todayHint')}
                      selected={filterActiveToday}
                      onPress={() => setFilterActiveToday((v) => !v)}
                      disabled={onTimeOnly}
                    />
                    {setCirclingOnly ? (
                      <FilterToggle
                        Icon={Users}
                        title={t('discoverUsers.filters.circlingOnly')}
                        hint={t('discoverUsers.filters.circlingOnlyHint')}
                        selected={circlingOnly}
                        onPress={() => setCirclingOnly((v) => !v)}
                      />
                    ) : null}
                  </View>
                ) : null}

                <View style={styles.filterGroup}>
                  <SectionHeader Icon={Globe} label={t('explore.filters.section.country')} />
                  <Pressable
                    onPress={() => setCountryPickerOpen(true)}
                    style={({ pressed }) => [styles.countryPickerRow, pressed && { opacity: 0.9 }]}
                  >
                    {countryFlag ? (
                      <Image source={countryFlag} style={styles.countryPickerFlag} resizeMode="cover" />
                    ) : (
                      <View style={styles.countryPickerFlagPlaceholder} />
                    )}
                    <Text style={styles.countryPickerLabel} numberOfLines={1}>
                      {selectedCountryLabel ?? t('explore.filters.countryAny')}
                    </Text>
                    <ChevronRight size={18} color={theme.textMuted} strokeWidth={2.2} />
                  </Pressable>
                  {filterCountry.trim() ? (
                    <Pressable onPress={() => setFilterCountry('')}>
                      <Text style={styles.clearCountryText}>{t('discoverUsers.chip.any')}</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.filterGroup}>
                  <SectionHeader Icon={Users} label={t('explore.filters.section.gender')} />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                    contentContainerStyle={styles.filterChipScroll}
                  >
                    {genderChips.map((c) =>
                      renderStripChip({
                        label: c.label,
                        selected: c.value === '' ? !filterGender.trim() : filterGender.trim().toLowerCase() === c.value,
                        onPress: () => setFilterGender(c.value),
                        chipKey: `g-${c.label}`,
                      })
                    )}
                  </ScrollView>
                </View>

                <View style={styles.filterGroup}>
                  <SectionHeader Icon={Calendar} label={t('explore.filters.section.accountAge')} />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                    contentContainerStyle={styles.filterChipScroll}
                  >
                    {tenureChips.map(({ label, key }) =>
                      renderStripChip({
                        label,
                        selected: filterTenure === key,
                        onPress: () => setFilterTenure(key),
                        chipKey: `t-${key || 'any'}`,
                      })
                    )}
                  </ScrollView>
                </View>

                <View style={styles.filterGroup}>
                  <SectionHeader Icon={Languages} label={t('explore.filters.section.language')} />
                  <Pressable
                    onPress={() => setLanguagePickerOpen(true)}
                    style={({ pressed }) => [styles.countryPickerRow, pressed && { opacity: 0.9 }]}
                  >
                    <View style={styles.languageIconWrap}>
                      <Languages size={16} color={theme.accent} strokeWidth={2.2} />
                    </View>
                    <Text style={styles.countryPickerLabel} numberOfLines={1}>
                      {selectedLanguageLabel}
                    </Text>
                    <ChevronRight size={18} color={theme.textMuted} strokeWidth={2.2} />
                  </Pressable>
                  {filterLanguage.trim() ? (
                    <Pressable onPress={() => setFilterLanguage('')}>
                      <Text style={styles.clearCountryText}>{t('discoverUsers.chip.any')}</Text>
                    </Pressable>
                  ) : null}
                  {selfPreferredLang ? (
                    <Pressable
                      onPress={() => setFilterLanguage(selfPreferredLang)}
                      style={styles.useProfileLangRow}
                    >
                      <Globe size={14} color={theme.accent} strokeWidth={2.2} />
                      <Text style={styles.useProfileLangText}>{t('discoverUsers.applyAppLang')}</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.sheetSectionRule} />

                <View style={styles.sortSectionHeader}>
                  <ArrowUpDown size={15} color={theme.accent} strokeWidth={2.2} />
                  <Text style={styles.filtersSectionLabel}>{t('explore.filters.section.sort')}</Text>
                </View>
                <View style={styles.filterChipsRow}>
                  {sortOptions.map(({ key, label }) => {
                    const on = sortBy === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setSortBy(key)}
                        style={[styles.filterChip, on && styles.filterChipOn]}
                      >
                        <Text style={[styles.filterChipText, on && styles.filterChipTextOn]}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.filterDivider} />

                <View style={styles.sortSectionHeader}>
                  <Users size={15} color={theme.accent} strokeWidth={2.2} />
                  <Text style={styles.filtersSectionLabel}>{t('explore.filters.section.show')}</Text>
                </View>
                <View style={styles.filterChipsRow}>
                  <Pressable
                    onPress={() => setRequireCircleId((v) => !v)}
                    style={[styles.filterChip, requireCircleId && styles.filterChipOn]}
                  >
                    <Text style={[styles.filterChipText, requireCircleId && styles.filterChipTextOn]}>
                      {t('discoverUsers.show.hasCircleId')}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setRequireAvatar((v) => !v)}
                    style={[styles.filterChip, requireAvatar && styles.filterChipOn]}
                  >
                    <Text style={[styles.filterChipText, requireAvatar && styles.filterChipTextOn]}>
                      {t('discoverUsers.show.hasPhoto')}
                    </Text>
                  </Pressable>
                </View>

                {selfGender || selfPreferredLang ? (
                  <Pressable onPress={applySelfDemographics} style={styles.quickSelfRow}>
                    <Sparkles size={15} color={theme.accent} strokeWidth={2.2} />
                    <Text style={styles.quickSelfText}>{t('discoverUsers.quickSelf')}</Text>
                  </Pressable>
                ) : null}

                <Text style={styles.stripFootnote} numberOfLines={3}>
                  {t('discoverUsers.footnote')}
                </Text>
              </View>
            </ScrollView>
            <View style={styles.footerCtaRow}>
              <Pressable
                onPress={clearFilters}
                disabled={!filtersActive}
                style={({ pressed }) => [
                  styles.footerGhostBtn,
                  !filtersActive && styles.footerGhostBtnDisabled,
                  pressed && filtersActive && { opacity: 0.82 },
                ]}
              >
                <Text style={[styles.footerGhostText, !filtersActive && styles.footerGhostTextDisabled]}>
                  {t('discoverUsers.clearFilters')}
                </Text>
              </Pressable>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.footerApplyBtn, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.footerApplyText}>{t('discoverUsers.filters.apply')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
    <CountryPickerScreen
      visible={countryPickerOpen}
      onClose={() => setCountryPickerOpen(false)}
      title={t('explore.filters.countryPicker')}
      onPick={(country) => {
        setFilterCountry(country.name.trim().toLowerCase());
        setCountryPickerOpen(false);
      }}
    />
    <DiscoverLanguagePickerModal
      visible={languagePickerOpen}
      selectedCode={filterLanguage}
      onClose={() => setLanguagePickerOpen(false)}
      title={t('explore.filters.languagePicker')}
      onPick={(code) => {
        setFilterLanguage(code);
        setLanguagePickerOpen(false);
      }}
    />
    </>
  );
}

function createStyles(theme: ShellTheme) {
  const isDark = theme.mode === 'dark';
  const gold = isDark ? '#fbbf24' : '#b45309';
  return StyleSheet.create({
  aiMatchStatus: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    marginLeft: 4,
    color: theme.accent,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  sectionIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accentSoft,
    borderWidth: 1,
    borderColor: theme.inputBorder,
  },
  filterGroupTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: theme.textMuted,
  },
  filterToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    marginBottom: 6,
  },
  filterToggleRowOn: {
    borderColor: theme.accent,
    backgroundColor: theme.accentSoft,
  },
  filterToggleRowDisabled: {
    opacity: 0.45,
  },
  filterToggleCopy: { flex: 1, minWidth: 0, gap: 2 },
  filterToggleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.text,
  },
  filterToggleTitleOn: {
    color: theme.accent,
  },
  filterToggleHint: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 15,
    color: theme.textSecondary,
  },
  filterCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: theme.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  filterCheckOn: {
    borderColor: theme.accent,
    backgroundColor: theme.accent,
  },
  countryPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
  },
  languageIconWrap: {
    width: 28,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accentSoft,
  },
  useProfileLangRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  useProfileLangText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.accent,
  },
  countryPickerFlag: { width: 28, height: 20, borderRadius: 4 },
  countryPickerFlagPlaceholder: {
    width: 28,
    height: 20,
    borderRadius: 4,
    backgroundColor: theme.surface2,
  },
  countryPickerLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: theme.text },
  clearCountryText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    alignSelf: 'flex-start',
    color: theme.accent,
  },
  sortSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    marginBottom: 8,
  },
  filterGroup: { gap: 8 },
  filterChipScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  stripChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    alignSelf: 'center',
  },
  stripChipOn: {
    borderColor: theme.accent,
    backgroundColor: theme.accentSoft,
  },
  stripChipText: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 120,
    color: theme.textMuted,
  },
  stripChipTextOn: {
    color: theme.accent,
    fontWeight: '700',
  },
  stripFootnote: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    color: theme.textSecondary,
    marginTop: 4,
  },
  sheetSectionRule: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
    backgroundColor: theme.borderSubtle,
  },
  filterModalRoot: { flex: 1 },
  filterModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: isDark ? 'rgba(8, 8, 10, 0.72)' : 'rgba(15, 23, 42, 0.45)',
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
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    backgroundColor: isDark ? theme.elevated : theme.surface,
  },
  filterSheetCardWeb: {
    maxWidth: 420,
  },
  sheetGrabTouch: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
  },
  sheetGrabBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.borderSubtle,
  },
  sheetGrabWebSpacer: { height: 8 },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    gap: 12,
    paddingTop: 4,
  },
  sheetTitleBlock: {
    flex: 1,
    gap: 3,
  },
  sheetTitleText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: theme.text,
  },
  sheetActiveCount: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.accent,
  },
  sheetCloseBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
    borderWidth: 1,
    borderColor: theme.inputBorder,
  },
  sheetCloseLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.accent,
  },
  sheetSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 14,
    color: theme.textSecondary,
  },
  filterSheetScroll: {},
  filterSheetScrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 6,
    flexGrow: 1,
  },
  filterSheetBody: {
    gap: 13,
    paddingBottom: 6,
  },
  filterDivider: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
    backgroundColor: theme.borderSubtle,
  },
  filtersSectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: theme.textMuted,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
  },
  filterChipOn: {
    borderColor: theme.accent,
    backgroundColor: theme.accentSoft,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textMuted,
  },
  filterChipTextOn: {
    color: theme.accent,
    fontWeight: '700',
  },
  footerCtaRow: {
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
    paddingTop: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerGhostBtn: {
    borderWidth: 1,
    borderColor: theme.inputBorder,
    borderRadius: 14,
    minHeight: 46,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.inputBg,
  },
  footerGhostBtnDisabled: {
    opacity: 0.4,
  },
  footerGhostText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.textMuted,
  },
  footerGhostTextDisabled: {
    color: theme.textSecondary,
  },
  footerApplyBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    backgroundColor: theme.accent,
    ...Platform.select({
      web: {
        boxShadow: isDark ? '0 0 20px rgba(56, 189, 248, 0.28)' : '0 4px 14px rgba(37, 99, 235, 0.25)',
      } as object,
      default: {
        shadowColor: theme.accent,
        shadowOpacity: 0.35,
        shadowRadius: 10,
        elevation: 6,
      },
    }),
  },
  footerApplyText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
    color: theme.accentFg,
  },
  quickSelfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    marginTop: 2,
  },
  quickSelfText: {
    fontSize: 13,
    fontWeight: '700',
    color: gold,
  },
  });
}
