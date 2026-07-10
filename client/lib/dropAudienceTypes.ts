export type DropAudienceMode = 'everyone' | 'restrict' | 'promote';
export type DropAudiencePool = 'circle_members' | 'followers' | 'platform';
export type DropAudienceActivity = 'active_today' | 'active_now' | null;

export type DropAudienceFilters = {
  countries?: string[];
  genders?: Array<'male' | 'female' | 'other'>;
  languages?: string[];
  interestTags?: string[];
  ageMin?: number | null;
  ageMax?: number | null;
  activity?: DropAudienceActivity;
};

export type DropAudienceSampleUser = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  country: string | null;
  gender: string | null;
  age: number | null;
  score: number;
  matchReasons: string[];
};

export type DropAudiencePreview = {
  eligibleCount: number;
  totalPool: number;
  sampleUsers: DropAudienceSampleUser[];
  topMatchReason: string | null;
  mode: DropAudienceMode;
  pool: DropAudiencePool;
};

export type DropAudienceAiMeta = {
  suggestedByAi?: boolean;
  rationale?: string;
  suggestedMode?: DropAudienceMode;
};

export type DropComposerAudienceState = {
  mode: DropAudienceMode;
  pool: DropAudiencePool;
  filters: DropAudienceFilters;
  aiMeta: DropAudienceAiMeta;
  preview: DropAudiencePreview | null;
  previewLoading: boolean;
  previewStale: boolean;
};

export const DEFAULT_AUDIENCE_FILTERS: DropAudienceFilters = {
  countries: [],
  genders: [],
  languages: [],
  interestTags: [],
  ageMin: null,
  ageMax: null,
  activity: null,
};

export function defaultAudienceState(): DropComposerAudienceState {
  return {
    mode: 'everyone',
    pool: 'circle_members',
    filters: { ...DEFAULT_AUDIENCE_FILTERS },
    aiMeta: {},
    preview: null,
    previewLoading: false,
    previewStale: false,
  };
}

export function extractHashtagsFromCaption(text: string): string[] {
  const tags: string[] = [];
  const re = /#([\p{L}\p{N}_]{2,40})/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    tags.push(m[1]!.toLowerCase());
  }
  return [...new Set(tags)];
}

export function hasActiveAudienceFilters(filters: DropAudienceFilters): boolean {
  return Boolean(
    filters.countries?.length ||
      filters.genders?.length ||
      filters.languages?.length ||
      filters.interestTags?.length ||
      (filters.ageMin != null && filters.ageMax != null) ||
      filters.activity
  );
}

export function audienceSummaryLabel(
  state: DropComposerAudienceState,
  circleTitle: string,
  t: (key: string) => string
): string {
  if (state.mode === 'everyone') {
    return t('drops.audience.everyoneIn').replace('{circle}', circleTitle);
  }
  const parts: string[] = [];
  if (state.mode === 'restrict') parts.push(t('drops.audience.modeRestrictShort'));
  if (state.mode === 'promote') parts.push(t('drops.audience.modePromoteShort'));
  if (state.filters.countries?.length) parts.push(state.filters.countries[0]!.toUpperCase());
  if (state.filters.ageMin != null && state.filters.ageMax != null) {
    parts.push(`${state.filters.ageMin}–${state.filters.ageMax}`);
  }
  if (state.preview?.eligibleCount != null) parts.push(`~${state.preview.eligibleCount}`);
  return parts.length ? parts.join(' · ') : t('drops.audience.customAudience');
}
