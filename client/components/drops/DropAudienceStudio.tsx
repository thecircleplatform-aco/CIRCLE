import { ChevronRight, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AudienceAiCopilotCard from '../audience/AudienceAiCopilotCard';
import AudienceModeCards, { audienceModeIcons } from '../audience/AudienceModeCards';
import AudienceReachHero from '../audience/AudienceReachHero';
import CountryPickerScreen from '../register/CountryPickerScreen';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { suggestDropAudienceApi, listDropAudiencePresetsApi, saveDropAudiencePresetApi, type DropAudiencePreset } from '../../lib/dropsApi';
import type { DropAudienceFilters, DropAudienceMode, DropAudiencePool, DropComposerAudienceState } from '../../lib/dropAudienceTypes';
import { uiImpactLight } from '../../lib/haptics';

type Props = {
  visible: boolean;
  userId: string | null;
  circleId: string | null;
  circleTitle: string;
  caption: string;
  audience: DropComposerAudienceState;
  onPatchAudience: (patch: Partial<DropComposerAudienceState>) => void;
  onApply: () => void;
  onClose: () => void;
};

type SheetKey = 'location' | 'demographics' | 'interests' | 'sample' | null;

const GENDERS = ['male', 'female', 'other'] as const;

export default function DropAudienceStudio({
  visible,
  userId,
  circleId,
  circleTitle,
  caption,
  audience,
  onPatchAudience,
  onApply,
  onClose,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const desktopWeb = Platform.OS === 'web' && windowWidth >= 768;
  const [sheet, setSheet] = useState<SheetKey>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [presets, setPresets] = useState<DropAudiencePreset[]>([]);

  useEffect(() => {
    if (!visible || !userId) return;
    void listDropAudiencePresetsApi(userId)
      .then(setPresets)
      .catch(() => setPresets([]));
  }, [visible, userId]);

  const poolOptions: { id: DropAudiencePool; label: string }[] = useMemo(
    () => [
      { id: 'circle_members', label: t('drops.audience.poolCircle') },
      { id: 'followers', label: t('drops.audience.poolFollowers') },
      { id: 'platform', label: t('drops.audience.poolPlatform') },
    ],
    [t]
  );

  const icons = useMemo(() => audienceModeIcons(theme), [theme]);

  const modeOptions = useMemo(
    () => [
      {
        id: 'everyone' as DropAudienceMode,
        title: t('drops.audience.modeEveryone'),
        description: t('drops.audience.modeEveryoneDesc').replace('{circle}', circleTitle),
        icon: icons.everyone,
      },
      {
        id: 'restrict' as DropAudienceMode,
        title: t('drops.audience.modeRestrict'),
        description: t('drops.audience.modeRestrictDesc'),
        icon: icons.restrict,
      },
      {
        id: 'promote' as DropAudienceMode,
        title: t('drops.audience.modePromote'),
        description: t('drops.audience.modePromoteDesc'),
        icon: icons.promote,
      },
    ],
    [circleTitle, icons, t]
  );

  const reachOfLabel = audience.preview
    ? t('drops.audience.reachOfMembers')
        .replace('{count}', String(audience.preview.eligibleCount))
        .replace('{total}', String(audience.preview.totalPool))
    : '—';

  const noMatches =
    audience.mode === 'restrict' && audience.preview != null && audience.preview.eligibleCount === 0;

  const topMatchLabel = audience.preview?.topMatchReason
    ? t('drops.audience.topMatch').replace('{reason}', audience.preview.topMatchReason)
    : null;

  const patchFilters = (patch: Partial<DropAudienceFilters>) => {
    onPatchAudience({ filters: { ...audience.filters, ...patch } });
  };

  const filterSummary = (group: 'location' | 'demographics' | 'interests') => {
    const f = audience.filters;
    if (group === 'location') {
      const parts = [...(f.countries ?? []), ...(f.languages ?? [])];
      return parts.length ? parts.join(', ') : t('drops.audience.any');
    }
    if (group === 'demographics') {
      const parts: string[] = [];
      if (f.genders?.length) parts.push(...f.genders);
      if (f.ageMin != null && f.ageMax != null) parts.push(`${f.ageMin}-${f.ageMax}`);
      return parts.length ? parts.join(', ') : t('drops.audience.any');
    }
    const parts = [...(f.interestTags ?? [])];
    if (f.activity) parts.push(f.activity);
    return parts.length ? parts.join(', ') : t('drops.audience.any');
  };

  const handleAiSuggest = async () => {
    if (!userId || aiBusy) return;
    setAiBusy(true);
    try {
      const out = await suggestDropAudienceApi(userId, { circleId, caption });
      onPatchAudience({
        mode: out.suggestedMode,
        filters: out.audienceFilters,
        aiMeta: {
          suggestedByAi: out.aiSuggested,
          rationale: out.rationale,
          suggestedMode: out.suggestedMode,
        },
        preview: out.preview,
        previewLoading: false,
        previewStale: false,
      });
    } catch {
      /* ignore */
    } finally {
      setAiBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          { backgroundColor: theme.bg, paddingTop: insets.top },
          desktopWeb && { alignItems: 'center' },
        ]}
      >
        <View style={[styles.studioColumn, desktopWeb && { maxWidth: 480, width: '100%' }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Pressable onPress={onClose} style={styles.headerSide}>
            <Text style={[styles.headerAction, { color: theme.text }]}>{t('drops.compose.cancel')}</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.text }]}>{t('drops.audience.studioTitle')}</Text>
          <Pressable
            onPress={() => {
              uiImpactLight();
              onApply();
            }}
            style={[styles.headerSide, styles.headerSideEnd]}
            disabled={noMatches}
          >
            <Text style={[styles.headerAction, { color: noMatches ? theme.textMuted : theme.accent }]}>
              {t('drops.audience.apply')}
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <AudienceModeCards
            value={audience.mode}
            options={modeOptions}
            onChange={(mode) => onPatchAudience({ mode })}
            restrictWarn={t('drops.audience.modeRestrictWarn')}
          />

          <AudienceReachHero
            preview={audience.preview}
            loading={audience.previewLoading}
            noMatches={noMatches}
            reachLabel={t('drops.audience.reachPreview')}
            ofMembersLabel={noMatches ? t('drops.audience.noMatches') : reachOfLabel}
            topMatchLabel={topMatchLabel}
            onPress={() => setSheet('sample')}
          />

          {audience.mode !== 'everyone' ? (
            <View style={styles.filterRows}>
              {(['location', 'demographics', 'interests'] as const).map((group) => (
                <Pressable
                  key={group}
                  onPress={() => setSheet(group)}
                  style={[styles.filterRow, { borderColor: theme.border, backgroundColor: theme.surface }]}
                >
                  <View style={styles.filterRowText}>
                    <Text style={[styles.filterTitle, { color: theme.text }]}>
                      {group === 'location'
                        ? t('drops.audience.locationLanguage')
                        : group === 'demographics'
                          ? t('drops.audience.demographics')
                          : t('drops.audience.interestsActivity')}
                    </Text>
                    <Text style={[styles.filterValue, { color: theme.textMuted }]} numberOfLines={1}>
                      {filterSummary(group)}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={theme.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.poolSection}>
            <Text style={[styles.poolLabel, { color: theme.textMuted }]}>{t('drops.audience.withinPool')}</Text>
            <View style={styles.poolChips}>
              {poolOptions.map((opt) => {
                const active = audience.pool === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => onPatchAudience({ pool: opt.id })}
                    style={[
                      styles.poolChip,
                      {
                        borderColor: active ? theme.accent : theme.border,
                        // Professional active state (subtle outline instead of strong accent fill).
                        backgroundColor: theme.surface,
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={{ color: active ? theme.accent : theme.text, fontWeight: '700', fontSize: 13 }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {presets.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetRow}>
              {presets.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() =>
                    onPatchAudience({
                      mode: p.payload.mode ?? audience.mode,
                      pool: p.payload.pool ?? audience.pool,
                      filters: p.payload.filters ?? audience.filters,
                    })
                  }
                  style={[styles.presetChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{p.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <Pressable
            onPress={() => {
              if (!userId) return;
              void saveDropAudiencePresetApi(userId, {
                label: t('drops.audience.presetDefaultLabel'),
                payload: { mode: audience.mode, pool: audience.pool, filters: audience.filters },
              }).then(() => listDropAudiencePresetsApi(userId).then(setPresets));
            }}
            style={[styles.savePresetBtn, { borderColor: theme.border }]}
          >
            <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13 }}>{t('drops.audience.savePreset')}</Text>
          </Pressable>

          <AudienceAiCopilotCard
            prompt={t('drops.audience.aiCopilotPrompt')}
            suggestLabel={t('drops.audience.aiSuggest')}
            thinkingLabel={t('drops.audience.aiThinking')}
            rationale={audience.aiMeta.rationale}
            aiSuggested={audience.aiMeta.suggestedByAi}
            aiSuggestedLabel={t('drops.audience.aiSuggested')}
            busy={aiBusy}
            onSuggest={() => void handleAiSuggest()}
          />
        </ScrollView>

        {/* Filter sub-sheets */}
        <Modal visible={sheet === 'location'} animationType="slide" transparent onRequestClose={() => setSheet(null)}>
          <View style={styles.sheetBackdrop}>
            <View style={[styles.sheet, { backgroundColor: theme.bg, paddingBottom: insets.bottom + 12 }]}>
              <SheetHeader title={t('drops.audience.locationLanguage')} onClose={() => setSheet(null)} theme={theme} />
              <Pressable
                onPress={() => setCountryPickerOpen(true)}
                style={[styles.sheetField, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.text }}>
                  {audience.filters.countries?.[0] ?? t('drops.audience.country')}
                </Text>
              </Pressable>
              <TextInput
                value={(audience.filters.languages ?? []).join(', ')}
                onChangeText={(v) =>
                  patchFilters({
                    languages: v
                      .split(/[,;\s]+/)
                      .map((s) => s.trim().toLowerCase())
                      .filter(Boolean),
                  })
                }
                placeholder={t('drops.audience.language')}
                placeholderTextColor={theme.placeholder}
                style={[styles.sheetInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
              />
              <SheetFooter
                resetLabel={t('drops.audience.resetGroup')}
                doneLabel={t('drops.audience.done')}
                onReset={() => patchFilters({ countries: [], languages: [] })}
                onDone={() => setSheet(null)}
                theme={theme}
              />
            </View>
          </View>
        </Modal>

        <Modal visible={sheet === 'demographics'} animationType="slide" transparent onRequestClose={() => setSheet(null)}>
          <View style={styles.sheetBackdrop}>
            <View style={[styles.sheet, { backgroundColor: theme.bg, paddingBottom: insets.bottom + 12 }]}>
              <SheetHeader title={t('drops.audience.demographics')} onClose={() => setSheet(null)} theme={theme} />
              <View style={styles.chipRow}>
                {GENDERS.map((g) => {
                  const active = audience.filters.genders?.includes(g);
                  return (
                    <Pressable
                      key={g}
                      onPress={() => {
                        const cur = audience.filters.genders ?? [];
                        patchFilters({
                          genders: active ? cur.filter((x) => x !== g) : [...cur, g],
                        });
                      }}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? theme.accent : theme.border,
                          backgroundColor: theme.surface,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? theme.accent : theme.text, fontWeight: '700' }}>{g}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.ageRow}>
                <TextInput
                  keyboardType="number-pad"
                  value={audience.filters.ageMin != null ? String(audience.filters.ageMin) : ''}
                  onChangeText={(v) => patchFilters({ ageMin: v ? Number(v) : null })}
                  placeholder="Min"
                  placeholderTextColor={theme.placeholder}
                  style={[styles.ageInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
                />
                <Text style={{ color: theme.textMuted }}>–</Text>
                <TextInput
                  keyboardType="number-pad"
                  value={audience.filters.ageMax != null ? String(audience.filters.ageMax) : ''}
                  onChangeText={(v) => patchFilters({ ageMax: v ? Number(v) : null })}
                  placeholder="Max"
                  placeholderTextColor={theme.placeholder}
                  style={[styles.ageInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
                />
              </View>
              <SheetFooter
                resetLabel={t('drops.audience.resetGroup')}
                doneLabel={t('drops.audience.done')}
                onReset={() => patchFilters({ genders: [], ageMin: null, ageMax: null })}
                onDone={() => setSheet(null)}
                theme={theme}
              />
            </View>
          </View>
        </Modal>

        <Modal visible={sheet === 'interests'} animationType="slide" transparent onRequestClose={() => setSheet(null)}>
          <View style={styles.sheetBackdrop}>
            <View style={[styles.sheet, { backgroundColor: theme.bg, paddingBottom: insets.bottom + 12 }]}>
              <SheetHeader title={t('drops.audience.interestsActivity')} onClose={() => setSheet(null)} theme={theme} />
              <TextInput
                value={(audience.filters.interestTags ?? []).join(', ')}
                onChangeText={(v) =>
                  patchFilters({
                    interestTags: v
                      .split(/[,#\s]+/)
                      .map((s) => s.trim().toLowerCase())
                      .filter(Boolean),
                  })
                }
                placeholder={t('drops.audience.interests')}
                placeholderTextColor={theme.placeholder}
                style={[styles.sheetInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
              />
              <View style={[styles.switchRow, { borderColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{t('drops.audience.activeToday')}</Text>
                <Switch
                  value={audience.filters.activity === 'active_today'}
                  onValueChange={(on) => patchFilters({ activity: on ? 'active_today' : null })}
                />
              </View>
              <SheetFooter
                resetLabel={t('drops.audience.resetGroup')}
                doneLabel={t('drops.audience.done')}
                onReset={() => patchFilters({ interestTags: [], activity: null })}
                onDone={() => setSheet(null)}
                theme={theme}
              />
            </View>
          </View>
        </Modal>

        <Modal visible={sheet === 'sample'} animationType="slide" transparent onRequestClose={() => setSheet(null)}>
          <View style={styles.sheetBackdrop}>
            <View style={[styles.sheet, { backgroundColor: theme.bg, paddingBottom: insets.bottom + 12, maxHeight: '70%' }]}>
              <SheetHeader title={t('drops.audience.sampleList')} onClose={() => setSheet(null)} theme={theme} />
              <ScrollView>
                {(audience.preview?.sampleUsers ?? []).map((u) => (
                  <View key={u.userId} style={[styles.sampleRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.sampleName, { color: theme.text }]}>{u.displayName}</Text>
                    <Text style={[styles.sampleMeta, { color: theme.textMuted }]}>
                      {(u.matchReasons ?? []).join(' · ') || '—'}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>

        <CountryPickerScreen
          visible={countryPickerOpen}
          onClose={() => setCountryPickerOpen(false)}
          onPick={(country) => {
            patchFilters({ countries: [String(country.name || country.code).trim().toLowerCase()] });
            setCountryPickerOpen(false);
          }}
        />
        </View>
      </View>
    </Modal>
  );
}

function SheetHeader({
  title,
  onClose,
  theme,
}: {
  title: string;
  onClose: () => void;
  theme: { text: string };
}) {
  return (
    <View style={styles.sheetHeader}>
      <Text style={[styles.sheetTitle, { color: theme.text }]}>{title}</Text>
      <Pressable onPress={onClose} hitSlop={8}>
        <X size={20} color={theme.text} />
      </Pressable>
    </View>
  );
}

function SheetFooter({
  resetLabel,
  doneLabel,
  onReset,
  onDone,
  theme,
}: {
  resetLabel: string;
  doneLabel: string;
  onReset: () => void;
  onDone: () => void;
  theme: { accent: string; textMuted: string };
}) {
  return (
    <View style={styles.sheetFooter}>
      <Pressable onPress={onReset}>
        <Text style={{ color: theme.textMuted, fontWeight: '700' }}>{resetLabel}</Text>
      </Pressable>
      <Pressable onPress={onDone}>
        <Text style={{ color: theme.accent, fontWeight: '800' }}>{doneLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  studioColumn: { flex: 1, width: '100%' },
  root: { flex: 1 },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
  },
  headerSide: { minWidth: 72, paddingVertical: 8 },
  headerSideEnd: { alignItems: 'flex-end' },
  headerAction: { fontSize: 15, fontWeight: '700' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  body: { padding: 16, gap: 16 },
  filterRows: { gap: 8 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  filterRowText: { flex: 1, minWidth: 0 },
  filterTitle: { fontSize: 14, fontWeight: '800' },
  filterValue: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  poolSection: { gap: 8 },
  poolChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  poolChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  presetRow: { gap: 8, paddingVertical: 4 },
  presetChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  savePresetBtn: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  poolLabel: { fontSize: 13, fontWeight: '700' },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    gap: 12,
    maxWidth: Platform.OS === 'web' ? 480 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : 'stretch',
    width: Platform.OS === 'web' ? '100%' : undefined,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 16, fontWeight: '800' },
  sheetField: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
  },
  sheetInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  sheetFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ageInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
  },
  sampleRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  sampleName: { fontSize: 14, fontWeight: '800' },
  sampleMeta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
});
