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
  /** Settings section kicker (Telegram-style uppercase label). */
  settingsSectionKicker: string;
  settingsCardBg: string;
  settingsCardBorder: string;
  settingsRowPressed: string;
  settingsDestructive: string;
  /** Chat bubbles */
  chatIncomingBg: string;
  chatIncomingBorder: string;
  chatOutgoingBg: string;
  chatOutgoingBorder: string;
  chatBubbleText: string;
  chatBubbleTextOutgoing: string;
  chatMetaIncoming: string;
  chatMetaOutgoing: string;
  chatMentionIncoming: string;
  chatMentionOutgoing: string;
  chatReadTick: string;
  chatTranslationBg: string;
  chatTranslationBorder: string;
  chatTranslationText: string;
  chatReplyAccent: string;
  /** Nav badge dot (live / you dot) */
  navLiveDot: string;
};

const BRAND = '#229ED9';
/** Translucent layers derived from `BRAND` (#229ED9 → 34,158,217). */
const brandTint = (a: number) => `rgba(34, 158, 217, ${a})`;
/** Text on light surfaces tinted by the brand (chips, hero labels). */
const BRAND_TEXT_ON_LIGHT = '#075985';
const BRAND_TEXT_ON_LIGHT_MUTED = '#0369a1';

/** Neutral charcoal dark surfaces (no slate/navy blue cast). */
const DARK = {
  bg: '#000000',
  surface: '#121212',
  surface2: '#1a1a1a',
  elevated: '#0d0d0d',
  press: '#242424',
  inkRgb: '18, 18, 18',
  ink2Rgb: '26, 26, 26',
  voidRgb: '0, 0, 0',
  chatIn: '#1a2332',
  chatOut: '#2a6289',
} as const;

function light(): ShellTheme {
  return {
    mode: 'light',
    /** App canvas (tabs, chats list, drops, rooms, etc.). */
    bg: '#ffffff',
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
    inputBg: '#ffffff',
    inputBorder: 'rgba(148, 163, 184, 0.38)',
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
    settingsSectionKicker: BRAND_TEXT_ON_LIGHT_MUTED,
    settingsCardBg: '#ffffff',
    settingsCardBorder: 'rgba(15, 23, 42, 0.1)',
    settingsRowPressed: '#f1f5f9',
    settingsDestructive: '#dc2626',
    chatIncomingBg: '#ffffff',
    chatIncomingBorder: 'transparent',
    chatOutgoingBg: '#d4edfa',
    chatOutgoingBorder: 'transparent',
    chatBubbleText: '#0f172a',
    chatBubbleTextOutgoing: '#0f172a',
    chatMetaIncoming: '#94a3b8',
    chatMetaOutgoing: '#0369a1',
    chatMentionIncoming: '#2563eb',
    chatMentionOutgoing: '#0369a1',
    chatReadTick: '#0284c7',
    chatTranslationBg: '#f1f5f9',
    chatTranslationBorder: 'rgba(148, 163, 184, 0.35)',
    chatTranslationText: '#475569',
    chatReplyAccent: BRAND,
    navLiveDot: '#22c55e',
  };
}

function dark(): ShellTheme {
  return {
    mode: 'dark',
    bg: DARK.bg,
    text: '#f8fafc',
    textSecondary: '#c8cad0',
    textMuted: '#94969e',
    accent: BRAND,
    accentSoft: brandTint(0.22),
    accentFg: '#ffffff',
    securityPositive: '#34d399',
    border: 'rgba(255, 255, 255, 0.12)',
    borderSubtle: 'rgba(148, 163, 184, 0.2)',
    surface: DARK.surface,
    surface2: DARK.surface2,
    elevated: DARK.elevated,
    inputBg: `rgba(${DARK.inkRgb}, 0.88)`,
    inputBorder: 'rgba(148, 163, 184, 0.35)',
    placeholder: '#94969e',
    icon: '#e4e4e7',
    segmentTrack: `rgba(${DARK.ink2Rgb}, 0.92)`,
    segmentThumb: DARK.surface2,
    segmentThumbBorder: 'rgba(148, 163, 184, 0.35)',
    segmentLabel: '#94969e',
    segmentLabelActive: '#f8fafc',
    listRowBg: DARK.surface,
    listRowPressed: DARK.press,
    listRowBorder: 'rgba(148, 163, 184, 0.18)',
    listAvatarBorder: 'rgba(255, 255, 255, 0.92)',
    avatarFallbackBg: 'rgba(38, 38, 42, 0.95)',
    avatarFallbackText: '#b4b4bc',
    errorBg: 'rgba(127, 29, 29, 0.35)',
    errorBorder: 'rgba(248, 113, 113, 0.45)',
    errorText: '#fecaca',
    emptyBg: DARK.surface,
    emptyBorder: 'rgba(148, 163, 184, 0.28)',
    emptyText: '#94969e',
    skeletonLine: `rgba(${DARK.ink2Rgb}, 0.95)`,
    skeletonLine2: `rgba(${DARK.inkRgb}, 0.85)`,
    navBg: `rgba(${DARK.voidRgb}, 0.94)`,
    navBorder: 'rgba(255, 255, 255, 0.14)',
    navTint: 'dark',
    navBlurIntensity: 60,
    navIconMuted: '#94969e',
    unreadBadge: '#22c55e',
    dropsChipBg: `rgba(${DARK.inkRgb}, 0.65)`,
    dropsChipBorder: 'rgba(148, 163, 184, 0.36)',
    dropsChipBgActive: brandTint(0.28),
    dropsChipBorderActive: '#38bdf8',
    dropsChipText: '#c8cad0',
    dropsChipTextActive: '#f4f4f5',
    dropsErrorBg: '#450a0a',
    dropsErrorText: '#fecaca',
    dropsLoadingMore: '#94969e',
    dropsTabInactiveBg: `rgba(${DARK.inkRgb}, 0.5)`,
    dropsTabBorder: 'rgba(148, 163, 184, 0.4)',
    dropsTabActiveBg: brandTint(0.22),
    dropsTabBorderActive: brandTint(0.55),
    dropsTabText: '#c8cad0',
    dropsTabTextActive: '#f4f4f5',
    dropCardBg: DARK.surface,
    dropCardBorder: 'rgba(148, 163, 184, 0.3)',
    dropCardAvatarBg: DARK.surface2,
    dropCardAvatarText: '#e4e4e7',
    dropCardName: '#f8fafc',
    dropCardSub: '#94969e',
    dropCardBody: '#e4e4e7',
    dropCardActionIcon: '#c8cad0',
    dropCardActionText: '#c8cad0',
    dropCardReplyBg: `rgba(${DARK.inkRgb}, 0.82)`,
    dropCardReplyBorder: 'rgba(148, 163, 184, 0.45)',
    dropCardReplyInput: '#e4e4e7',
    dropCardReplySend: '#3f3f46',
    dropCardReplySendText: '#e4e4e7',
    suggestedCardBg: `rgba(${DARK.inkRgb}, 0.75)`,
    suggestedCardBorder: 'rgba(148, 163, 184, 0.34)',
    suggestedKicker: '#94969e',
    suggestedTitle: '#f8fafc',
    suggestedMeta: '#c8cad0',
    profileTitle: '#f8fafc',
    profileSub: '#94969e',
    profileNote: '#94969e',
    profileRowBg: DARK.surface,
    profileRowBorder: 'rgba(255, 255, 255, 0.14)',
    profileRowText: '#e4e4e7',
    profileRowSub: '#94969e',
    profileChevron: '#94969e',
    profileErrorBg: '#450a0a',
    profileErrorBorder: '#7f1d1d',
    profileErrorText: '#fecaca',
    profileHeaderCardBg: DARK.surface,
    profileHeaderCardBorder: 'rgba(255, 255, 255, 0.14)',
    profileHeaderAvatarFallback: DARK.surface2,
    profileHeaderAvatarText: '#e4e4e7',
    profileHeaderName: '#f8fafc',
    profileHeaderMeta: '#c8cad0',
    profileHeaderEmail: '#94969e',
    profileHeaderBio: '#c8cad0',
    profileHeaderEditBg: 'rgba(248, 250, 252, 0.08)',
    profileHeaderEditBorder: 'rgba(255, 255, 255, 0.12)',
    profileHeaderEditText: '#f1f5f9',
    profileHeaderEditIcon: '#c8cad0',
    profileHeaderChevron: '#94969e',
    roomsTitle: '#f8fafc',
    roomsSub: '#a1a1aa',
    roomsMuted: '#9ca3af',
    roomsHeroBorder: 'rgba(255, 255, 255, 0.12)',
    roomsHeroBg: 'rgba(255, 255, 255, 0.06)',
    roomsHeroText: '#d4d4d8',
    roomsErrorBg: 'rgba(127, 29, 29, 0.28)',
    roomsErrorBorder: 'rgba(248, 113, 113, 0.45)',
    roomsErrorText: '#fecaca',
    roomsCardBg: DARK.surface,
    roomsCardBorder: 'rgba(255, 255, 255, 0.12)',
    roomsEmptyTitle: '#f4f4f5',
    roomsLiveText: '#7dd3fc',
    roomsListeners: '#a1a1aa',
    roomsCardTitle: '#f4f4f5',
    roomsCardSub: '#9ca3af',
    roomsChatBtnBorder: 'rgba(148, 163, 184, 0.45)',
    roomsChatBtnText: '#e5e7eb',
    settingsSectionKicker: '#94969e',
    settingsCardBg: `rgba(${DARK.inkRgb}, 0.9)`,
    settingsCardBorder: 'rgba(148, 163, 184, 0.22)',
    settingsRowPressed: DARK.press,
    settingsDestructive: '#f87171',
    chatIncomingBg: DARK.chatIn,
    chatIncomingBorder: 'transparent',
    chatOutgoingBg: DARK.chatOut,
    chatOutgoingBorder: 'transparent',
    chatBubbleText: '#f8fafc',
    chatBubbleTextOutgoing: '#f8fafc',
    chatMetaIncoming: '#94969e',
    chatMetaOutgoing: '#93d4f5',
    chatMentionIncoming: '#60a5fa',
    chatMentionOutgoing: '#6AB3F3',
    chatReadTick: '#8BAFD0',
    chatTranslationBg: `rgba(${DARK.inkRgb}, 0.88)`,
    chatTranslationBorder: 'rgba(148, 163, 184, 0.35)',
    chatTranslationText: '#c8cad0',
    chatReplyAccent: '#6AB3F3',
    navLiveDot: '#4ade80',
  };
}

export function getShellTheme(mode: ShellMode): ShellTheme {
  return mode === 'dark' ? dark() : light();
}
