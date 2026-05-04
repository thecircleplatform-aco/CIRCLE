export type ShellMode = 'light' | 'dark';

export type ShellTheme = {
  mode: ShellMode;
  bg: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentFg: string;
  /** Security / trust accents (e.g. lock + E2EE badge); WhatsApp-adjacent green, distinct from brand blue. */
  securityPositive: string;
  border: string;
  borderSubtle: string;
  surface: string;
  surface2: string;
  elevated: string;
  inputBg: string;
  inputBorder: string;
  placeholder: string;
  icon: string;
  segmentTrack: string;
  segmentThumb: string;
  segmentThumbBorder: string;
  segmentLabel: string;
  segmentLabelActive: string;
  listRowBg: string;
  listRowPressed: string;
  listRowBorder: string;
  /** Ring around row / header chat avatars: light = dark edge, dark = light edge. */
  listAvatarBorder: string;
  avatarFallbackBg: string;
  avatarFallbackText: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  emptyBg: string;
  emptyBorder: string;
  emptyText: string;
  skeletonLine: string;
  skeletonLine2: string;
  navBg: string;
  navBorder: string;
  navTint: 'light' | 'dark' | 'default';
  navBlurIntensity: number;
  navIconMuted: string;
  unreadBadge: string;
  dropsChipBg: string;
  dropsChipBorder: string;
  dropsChipBgActive: string;
  dropsChipBorderActive: string;
  dropsChipText: string;
  dropsChipTextActive: string;
  dropsErrorBg: string;
  dropsErrorText: string;
  dropsLoadingMore: string;
  dropsTabInactiveBg: string;
  dropsTabBorder: string;
  dropsTabActiveBg: string;
  dropsTabBorderActive: string;
  dropsTabText: string;
  dropsTabTextActive: string;
  dropCardBg: string;
  dropCardBorder: string;
  dropCardAvatarBg: string;
  dropCardAvatarText: string;
  dropCardName: string;
  dropCardSub: string;
  dropCardBody: string;
  dropCardActionIcon: string;
  dropCardActionText: string;
  dropCardReplyBg: string;
  dropCardReplyBorder: string;
  dropCardReplyInput: string;
  dropCardReplySend: string;
  dropCardReplySendText: string;
  suggestedCardBg: string;
  suggestedCardBorder: string;
  suggestedKicker: string;
  suggestedTitle: string;
  suggestedMeta: string;
  profileTitle: string;
  profileSub: string;
  profileNote: string;
  profileRowBg: string;
  profileRowBorder: string;
  profileRowText: string;
  profileRowSub: string;
  profileChevron: string;
  profileErrorBg: string;
  profileErrorBorder: string;
  profileErrorText: string;
  profileHeaderCardBg: string;
  profileHeaderCardBorder: string;
  profileHeaderAvatarFallback: string;
  profileHeaderAvatarText: string;
  profileHeaderName: string;
  profileHeaderMeta: string;
  profileHeaderEmail: string;
  profileHeaderBio: string;
  profileHeaderEditBg: string;
  profileHeaderEditBorder: string;
  profileHeaderEditText: string;
  profileHeaderEditIcon: string;
  profileHeaderChevron: string;
  roomsTitle: string;
  roomsSub: string;
  roomsMuted: string;
  roomsHeroBorder: string;
  roomsHeroBg: string;
  roomsHeroText: string;
  roomsErrorBg: string;
  roomsErrorBorder: string;
  roomsErrorText: string;
  roomsCardBg: string;
  roomsCardBorder: string;
  roomsEmptyTitle: string;
  roomsLiveText: string;
  roomsListeners: string;
  roomsCardTitle: string;
  roomsCardSub: string;
  roomsChatBtnBorder: string;
  roomsChatBtnText: string;
};

const BRAND = '#229ED9';
/** Translucent layers derived from `BRAND` (#229ED9 → 34,158,217). */
const brandTint = (a: number) => `rgba(34, 158, 217, ${a})`;
/** Text on light surfaces tinted by the brand (chips, hero labels). */
const BRAND_TEXT_ON_LIGHT = '#075985';
const BRAND_TEXT_ON_LIGHT_MUTED = '#0369a1';

function light(): ShellTheme {
  return {
    mode: 'light',
    bg: '#eef2f7',
    text: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#64748b',
    accent: BRAND,
    accentSoft: brandTint(0.14),
    accentFg: '#ffffff',
    securityPositive: '#1a9f52',
    border: 'rgba(15, 23, 42, 0.12)',
    borderSubtle: 'rgba(15, 23, 42, 0.08)',
    surface: '#ffffff',
    surface2: '#f8fafc',
    elevated: '#ffffff',
    inputBg: '#f1f5f9',
    inputBorder: 'rgba(148, 163, 184, 0.45)',
    placeholder: '#94a3b8',
    icon: '#334155',
    segmentTrack: '#e2e8f0',
    segmentThumb: '#ffffff',
    segmentThumbBorder: 'rgba(148, 163, 184, 0.5)',
    segmentLabel: '#64748b',
    segmentLabelActive: '#0f172a',
    listRowBg: '#ffffff',
    listRowPressed: '#f1f5f9',
    listRowBorder: 'rgba(15, 23, 42, 0.08)',
    listAvatarBorder: 'rgba(15, 23, 42, 0.42)',
    avatarFallbackBg: brandTint(0.12),
    avatarFallbackText: BRAND_TEXT_ON_LIGHT,
    errorBg: '#fef2f2',
    errorBorder: '#fecaca',
    errorText: '#991b1b',
    emptyBg: '#ffffff',
    emptyBorder: 'rgba(148, 163, 184, 0.55)',
    emptyText: '#64748b',
    skeletonLine: '#e2e8f0',
    skeletonLine2: '#f1f5f9',
    navBg: 'rgba(255, 255, 255, 0.92)',
    navBorder: 'rgba(15, 23, 42, 0.1)',
    navTint: 'light',
    navBlurIntensity: 72,
    navIconMuted: '#64748b',
    unreadBadge: BRAND,
    dropsChipBg: '#ffffff',
    dropsChipBorder: 'rgba(15, 23, 42, 0.12)',
    dropsChipBgActive: brandTint(0.12),
    dropsChipBorderActive: brandTint(0.42),
    dropsChipText: '#475569',
    dropsChipTextActive: BRAND_TEXT_ON_LIGHT,
    dropsErrorBg: '#fef2f2',
    dropsErrorText: '#991b1b',
    dropsLoadingMore: '#64748b',
    dropsTabInactiveBg: '#ffffff',
    dropsTabBorder: 'rgba(15, 23, 42, 0.12)',
    dropsTabActiveBg: brandTint(0.12),
    dropsTabBorderActive: brandTint(0.42),
    dropsTabText: '#475569',
    dropsTabTextActive: BRAND_TEXT_ON_LIGHT,
    dropCardBg: '#ffffff',
    dropCardBorder: 'rgba(15, 23, 42, 0.1)',
    dropCardAvatarBg: '#e2e8f0',
    dropCardAvatarText: '#334155',
    dropCardName: '#0f172a',
    dropCardSub: '#64748b',
    dropCardBody: '#1e293b',
    dropCardActionIcon: '#64748b',
    dropCardActionText: '#475569',
    dropCardReplyBg: '#f8fafc',
    dropCardReplyBorder: 'rgba(148, 163, 184, 0.45)',
    dropCardReplyInput: '#0f172a',
    dropCardReplySend: '#e2e8f0',
    dropCardReplySendText: '#0f172a',
    suggestedCardBg: '#f8fafc',
    suggestedCardBorder: 'rgba(15, 23, 42, 0.1)',
    suggestedKicker: '#64748b',
    suggestedTitle: '#0f172a',
    suggestedMeta: '#475569',
    profileTitle: '#0f172a',
    profileSub: '#64748b',
    profileNote: '#64748b',
    profileRowBg: '#ffffff',
    profileRowBorder: 'rgba(15, 23, 42, 0.1)',
    profileRowText: '#0f172a',
    profileRowSub: '#64748b',
    profileChevron: '#94a3b8',
    profileErrorBg: '#fef2f2',
    profileErrorBorder: '#fecaca',
    profileErrorText: '#991b1b',
    profileHeaderCardBg: '#ffffff',
    profileHeaderCardBorder: 'rgba(15, 23, 42, 0.1)',
    profileHeaderAvatarFallback: '#e2e8f0',
    profileHeaderAvatarText: '#334155',
    profileHeaderName: '#0f172a',
    profileHeaderMeta: '#475569',
    profileHeaderEmail: '#64748b',
    profileHeaderBio: '#334155',
    profileHeaderEditBg: '#f1f5f9',
    profileHeaderEditBorder: 'rgba(15, 23, 42, 0.08)',
    profileHeaderEditText: '#0f172a',
    profileHeaderEditIcon: '#475569',
    profileHeaderChevron: '#64748b',
    roomsTitle: '#0f172a',
    roomsSub: '#475569',
    roomsMuted: '#64748b',
    roomsHeroBorder: brandTint(0.35),
    roomsHeroBg: brandTint(0.1),
    roomsHeroText: BRAND_TEXT_ON_LIGHT_MUTED,
    roomsErrorBg: '#fef2f2',
    roomsErrorBorder: '#fecaca',
    roomsErrorText: '#991b1b',
    roomsCardBg: '#ffffff',
    roomsCardBorder: 'rgba(15, 23, 42, 0.1)',
    roomsEmptyTitle: '#0f172a',
    roomsLiveText: BRAND_TEXT_ON_LIGHT_MUTED,
    roomsListeners: '#64748b',
    roomsCardTitle: '#0f172a',
    roomsCardSub: '#475569',
    roomsChatBtnBorder: 'rgba(15, 23, 42, 0.18)',
    roomsChatBtnText: '#334155',
  };
}

function dark(): ShellTheme {
  return {
    mode: 'dark',
    bg: '#000000',
    text: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    accent: BRAND,
    accentSoft: brandTint(0.22),
    accentFg: '#ffffff',
    securityPositive: '#34d399',
    border: 'rgba(255, 255, 255, 0.12)',
    borderSubtle: 'rgba(148, 163, 184, 0.2)',
    /** Match `bg` so list/chat canvases are not a separate blue-gray slab (#0b1220). */
    surface: '#000000',
    surface2: '#0f172a',
    elevated: '#111827',
    inputBg: 'rgba(15, 23, 42, 0.85)',
    inputBorder: 'rgba(148, 163, 184, 0.35)',
    placeholder: '#94a3b8',
    icon: '#e2e8f0',
    segmentTrack: 'rgba(30, 41, 59, 0.9)',
    segmentThumb: '#1e293b',
    segmentThumbBorder: 'rgba(148, 163, 184, 0.35)',
    segmentLabel: '#94a3b8',
    segmentLabelActive: '#f8fafc',
    listRowBg: '#000000',
    listRowPressed: '#111827',
    listRowBorder: 'rgba(148, 163, 184, 0.18)',
    listAvatarBorder: 'rgba(255, 255, 255, 0.92)',
    avatarFallbackBg: brandTint(0.22),
    avatarFallbackText: '#bae6fd',
    errorBg: 'rgba(127, 29, 29, 0.35)',
    errorBorder: 'rgba(248, 113, 113, 0.45)',
    errorText: '#fecaca',
    emptyBg: '#000000',
    emptyBorder: 'rgba(148, 163, 184, 0.28)',
    emptyText: '#94a3b8',
    skeletonLine: 'rgba(30, 41, 59, 0.95)',
    skeletonLine2: 'rgba(15, 23, 42, 0.85)',
    navBg: '#000000',
    navBorder: 'rgba(255, 255, 255, 0.14)',
    navTint: 'dark',
    navBlurIntensity: 60,
    navIconMuted: '#94a3b8',
    unreadBadge: '#22c55e',
    dropsChipBg: 'rgba(15, 23, 42, 0.6)',
    dropsChipBorder: 'rgba(148, 163, 184, 0.36)',
    dropsChipBgActive: brandTint(0.28),
    dropsChipBorderActive: '#38bdf8',
    dropsChipText: '#cbd5e1',
    dropsChipTextActive: '#eef2ff',
    dropsErrorBg: '#450a0a',
    dropsErrorText: '#fecaca',
    dropsLoadingMore: '#94a3b8',
    dropsTabInactiveBg: 'rgba(15, 23, 42, 0.45)',
    dropsTabBorder: 'rgba(148, 163, 184, 0.4)',
    dropsTabActiveBg: brandTint(0.22),
    dropsTabBorderActive: brandTint(0.55),
    dropsTabText: '#cbd5e1',
    dropsTabTextActive: '#eef2ff',
    dropCardBg: '#000000',
    dropCardBorder: 'rgba(148, 163, 184, 0.3)',
    dropCardAvatarBg: '#1e293b',
    dropCardAvatarText: '#e2e8f0',
    dropCardName: '#f8fafc',
    dropCardSub: '#94a3b8',
    dropCardBody: '#e2e8f0',
    dropCardActionIcon: '#cbd5e1',
    dropCardActionText: '#cbd5e1',
    dropCardReplyBg: 'rgba(15, 23, 42, 0.8)',
    dropCardReplyBorder: 'rgba(148, 163, 184, 0.45)',
    dropCardReplyInput: '#e2e8f0',
    dropCardReplySend: '#334155',
    dropCardReplySendText: '#e2e8f0',
    suggestedCardBg: 'rgba(15, 23, 42, 0.72)',
    suggestedCardBorder: 'rgba(148, 163, 184, 0.34)',
    suggestedKicker: '#94a3b8',
    suggestedTitle: '#f8fafc',
    suggestedMeta: '#cbd5e1',
    profileTitle: '#f8fafc',
    profileSub: '#94a3b8',
    profileNote: '#94a3b8',
    profileRowBg: '#000000',
    profileRowBorder: 'rgba(255, 255, 255, 0.14)',
    profileRowText: '#e2e8f0',
    profileRowSub: '#94a3b8',
    profileChevron: '#94a3b8',
    profileErrorBg: '#450a0a',
    profileErrorBorder: '#7f1d1d',
    profileErrorText: '#fecaca',
    profileHeaderCardBg: '#000000',
    profileHeaderCardBorder: 'rgba(255, 255, 255, 0.14)',
    profileHeaderAvatarFallback: '#1e293b',
    profileHeaderAvatarText: '#e2e8f0',
    profileHeaderName: '#f8fafc',
    profileHeaderMeta: '#cbd5e1',
    profileHeaderEmail: '#94a3b8',
    profileHeaderBio: '#dbeafe',
    profileHeaderEditBg: 'rgba(248, 250, 252, 0.08)',
    profileHeaderEditBorder: 'rgba(255, 255, 255, 0.12)',
    profileHeaderEditText: '#f1f5f9',
    profileHeaderEditIcon: '#cbd5e1',
    profileHeaderChevron: '#94a3b8',
    roomsTitle: '#f8fafc',
    roomsSub: '#a1a1aa',
    roomsMuted: '#9ca3af',
    roomsHeroBorder: brandTint(0.34),
    roomsHeroBg: brandTint(0.11),
    roomsHeroText: '#d4d4d8',
    roomsErrorBg: 'rgba(127, 29, 29, 0.28)',
    roomsErrorBorder: 'rgba(248, 113, 113, 0.45)',
    roomsErrorText: '#fecaca',
    roomsCardBg: '#000000',
    roomsCardBorder: 'rgba(255, 255, 255, 0.12)',
    roomsEmptyTitle: '#f4f4f5',
    roomsLiveText: '#7dd3fc',
    roomsListeners: '#a1a1aa',
    roomsCardTitle: '#f4f4f5',
    roomsCardSub: '#9ca3af',
    roomsChatBtnBorder: 'rgba(148, 163, 184, 0.45)',
    roomsChatBtnText: '#e5e7eb',
  };
}

export function getShellTheme(mode: ShellMode): ShellTheme {
  return mode === 'dark' ? dark() : light();
}
