import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export type ProfileCinematicUi = {
  pageBg: string;
  coverPlaceholder: string;
  scrimStops: readonly (readonly [string, number])[];
  topIcon: string;
  topBtnBg: string;
  topBtnBorder: string;
  grabber: string;
  blurTint: 'dark' | 'light';
  glassBg: string;
  glassBorder: string;
  name: string;
  handle: string;
  copyDone: string;
  copyIdle: string;
  followValue: string;
  followLabel: string;
  followDivider: string;
  onlinePillBg: string;
  onlineText: string;
  interestChipBg: string;
  interestChipBorder: string;
  interestText: string;
  interestIcon: string;
  tabLabel: string;
  tabLabelActive: string;
  tabBarBorder: string;
  tabUnderline: string;
  aboutTitle: string;
  aboutBody: string;
  sayHiBg: string;
  sayHiBorder: string;
  sayHiText: string;
  sayHiSpinner: string;
  dropCardBg: string;
  dropCardBorder: string;
  dropCaption: string;
  dropTime: string;
  dropThumbPh: string;
};

export type GamifyCardUi = {
  auraBg: string;
  auraShadow: string;
  gridBorder: string;
  gridOverlay: ViewStyle;
  inner: ViewStyle;
  idBadge: ViewStyle;
  idBadgeText: TextStyle;
  iconRing: ViewStyle;
  title: TextStyle;
  subtitle: TextStyle;
  xpLabel: TextStyle;
  xpValue: TextStyle;
  xpTrack: ViewStyle;
  sectionLabel: TextStyle;
  dossierLog: ViewStyle;
  dossierTitle: TextStyle;
  dossierRowHookable: ViewStyle;
  fieldValue: TextStyle;
  fieldValueSet: TextStyle;
  fieldHook: ViewStyle;
  personaChip: ViewStyle;
  personaChipText: TextStyle;
  statOrb: ViewStyle;
  statValue: TextStyle;
  statLabel: TextStyle;
  matchBadge?: ViewStyle;
  matchBadgeText?: TextStyle;
  reviewAuthor?: TextStyle;
};

const DARK_CINEMATIC: ProfileCinematicUi = {
  pageBg: '#070b14',
  coverPlaceholder: '#1e293b',
  scrimStops: [
    ['#070b14', 0.04],
    ['#070b14', 0.12],
    ['#070b14', 0.42],
    ['#070b14', 0.72],
    ['#070b14', 0.94],
  ],
  topIcon: '#f8fafc',
  topBtnBg: 'rgba(15, 23, 42, 0.42)',
  topBtnBorder: 'rgba(255,255,255,0.18)',
  grabber: 'rgba(248, 250, 252, 0.38)',
  blurTint: 'dark',
  glassBg: 'rgba(15, 23, 42, 0.55)',
  glassBorder: 'rgba(148, 163, 184, 0.32)',
  name: '#f8fafc',
  handle: '#94a3b8',
  copyDone: '#7dd3fc',
  copyIdle: '#94a3b8',
  followValue: '#f8fafc',
  followLabel: '#94a3b8',
  followDivider: 'rgba(148, 163, 184, 0.35)',
  onlinePillBg: 'rgba(34, 197, 94, 0.18)',
  onlineText: '#86efac',
  interestChipBg: 'rgba(51, 65, 85, 0.72)',
  interestChipBorder: 'rgba(148, 163, 184, 0.25)',
  interestText: '#e2e8f0',
  interestIcon: '#cbd5e1',
  tabLabel: '#64748b',
  tabLabelActive: '#f8fafc',
  tabBarBorder: 'rgba(148, 163, 184, 0.2)',
  tabUnderline: '#38bdf8',
  aboutTitle: '#f8fafc',
  aboutBody: '#cbd5e1',
  sayHiBg: 'rgba(15, 23, 42, 0.92)',
  sayHiBorder: 'rgba(148, 163, 184, 0.42)',
  sayHiText: '#e0f2fe',
  sayHiSpinner: '#e2e8f0',
  dropCardBg: 'rgba(15, 23, 42, 0.88)',
  dropCardBorder: 'rgba(148, 163, 184, 0.22)',
  dropCaption: '#f8fafc',
  dropTime: '#64748b',
  dropThumbPh: 'rgba(51, 65, 85, 0.9)',
};

const LIGHT_CINEMATIC: ProfileCinematicUi = {
  pageBg: '#ffffff',
  coverPlaceholder: '#e2e8f0',
  scrimStops: [
    ['#ffffff', 0],
    ['#ffffff', 0.08],
    ['#ffffff', 0.35],
    ['#ffffff', 0.65],
    ['#ffffff', 0.92],
  ],
  topIcon: '#0f172a',
  topBtnBg: 'rgba(255, 255, 255, 0.82)',
  topBtnBorder: 'rgba(0, 0, 0, 0.08)',
  grabber: 'rgba(15, 23, 42, 0.22)',
  blurTint: 'light',
  glassBg: 'rgba(255, 255, 255, 0.88)',
  glassBorder: 'rgba(0, 0, 0, 0.08)',
  name: '#0f172a',
  handle: '#64748b',
  copyDone: '#059669',
  copyIdle: '#64748b',
  followValue: '#0f172a',
  followLabel: '#64748b',
  followDivider: 'rgba(0, 0, 0, 0.1)',
  onlinePillBg: 'rgba(34, 197, 94, 0.12)',
  onlineText: '#15803d',
  interestChipBg: 'rgba(241, 245, 249, 0.95)',
  interestChipBorder: 'rgba(0, 0, 0, 0.06)',
  interestText: '#475569',
  interestIcon: '#64748b',
  tabLabel: '#64748b',
  tabLabelActive: '#0369a1',
  tabBarBorder: 'rgba(0, 0, 0, 0.08)',
  tabUnderline: '#2563eb',
  aboutTitle: '#0f172a',
  aboutBody: '#475569',
  sayHiBg: '#ffffff',
  sayHiBorder: 'rgba(37, 99, 235, 0.28)',
  sayHiText: '#0369a1',
  sayHiSpinner: '#0369a1',
  dropCardBg: '#ffffff',
  dropCardBorder: 'rgba(0, 0, 0, 0.08)',
  dropCaption: '#0f172a',
  dropTime: '#64748b',
  dropThumbPh: '#e2e8f0',
};

const DARK_GRID_OVERLAY: ViewStyle = Platform.select({
  web: {
    backgroundImage:
      'repeating-linear-gradient(0deg, rgba(56,189,248,0.06) 0px, rgba(56,189,248,0.06) 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, rgba(99,102,241,0.06) 0px, rgba(99,102,241,0.06) 1px, transparent 1px, transparent 14px), radial-gradient(ellipse at 15% 0%, rgba(56,189,248,0.3) 0%, transparent 55%), radial-gradient(ellipse at 95% 100%, rgba(99,102,241,0.32) 0%, transparent 50%)',
  } as object,
  default: { backgroundColor: 'rgba(30, 27, 75, 0.15)' },
})!;

const LIGHT_GRID_OVERLAY: ViewStyle = Platform.select({
  web: {
    backgroundImage:
      'repeating-linear-gradient(0deg, rgba(37,99,235,0.04) 0px, rgba(37,99,235,0.04) 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, rgba(99,102,241,0.04) 0px, rgba(99,102,241,0.04) 1px, transparent 1px, transparent 14px), radial-gradient(ellipse at 15% 0%, rgba(37,99,235,0.12) 0%, transparent 55%), radial-gradient(ellipse at 95% 100%, rgba(224,242,254,0.65) 0%, transparent 50%)',
  } as object,
  default: { backgroundColor: 'rgba(241, 245, 249, 0.5)' },
})!;

const DARK_ABOUT: GamifyCardUi = {
  auraBg: 'rgba(56, 189, 248, 0.2)',
  auraShadow: '0 0 32px rgba(56, 189, 248, 0.5), 0 0 56px rgba(99, 102, 241, 0.28)',
  gridBorder: 'rgba(125, 211, 252, 0.22)',
  gridOverlay: DARK_GRID_OVERLAY,
  idBadge: {
    backgroundColor: 'rgba(49, 46, 129, 0.8)',
    borderColor: 'rgba(167, 139, 250, 0.55)',
  },
  idBadgeText: { color: '#e9d5ff' },
  iconRing: {
    backgroundColor: 'rgba(30, 58, 138, 0.75)',
    borderColor: '#38bdf8',
  },
  inner: {
    borderColor: 'rgba(56, 189, 248, 0.5)',
    backgroundColor: 'rgba(8, 15, 35, 0.94)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(145deg, rgba(30, 27, 75, 0.95) 0%, rgba(15, 23, 42, 0.98) 45%, rgba(12, 74, 110, 0.45) 100%)',
        } as object)
      : {}),
  },
  title: { color: '#e0f2fe' },
  subtitle: { color: '#7dd3fc' },
  xpLabel: { color: '#38bdf8' },
  xpValue: { color: '#bae6fd' },
  xpTrack: { backgroundColor: 'rgba(15, 23, 42, 0.88)', borderColor: 'rgba(56, 189, 248, 0.35)' },
  sectionLabel: { color: '#38bdf8' },
  dossierLog: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  dossierTitle: { color: '#bae6fd' },
  dossierRowHookable: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  fieldValue: { color: '#64748b' },
  fieldValueSet: { color: '#f0f9ff' },
  fieldHook: { backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  personaChip: {
    backgroundColor: 'rgba(30, 58, 138, 0.55)',
    borderColor: 'rgba(125, 211, 252, 0.4)',
  },
  personaChipText: { color: '#bae6fd' },
  statOrb: {
    backgroundColor: 'rgba(30, 58, 138, 0.55)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(180deg, rgba(56,189,248,0.18) 0%, rgba(15,23,42,0.9) 100%)',
        } as object)
      : {}),
  },
  statValue: { color: '#f8fafc' },
  statLabel: { color: '#94a3b8' },
};

const LIGHT_ABOUT: GamifyCardUi = {
  auraBg: 'rgba(37, 99, 235, 0.12)',
  auraShadow: '0 0 20px rgba(37, 99, 235, 0.18), 0 0 40px rgba(99, 102, 241, 0.1)',
  gridBorder: 'rgba(37, 99, 235, 0.12)',
  gridOverlay: LIGHT_GRID_OVERLAY,
  idBadge: {
    backgroundColor: 'rgba(224, 242, 254, 0.95)',
    borderColor: 'rgba(37, 99, 235, 0.22)',
  },
  idBadgeText: { color: '#1d4ed8' },
  iconRing: {
    backgroundColor: 'rgba(224, 242, 254, 0.95)',
    borderColor: '#2563eb',
  },
  inner: {
    borderColor: 'rgba(37, 99, 235, 0.22)',
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(145deg, rgba(255,255,255,0.98) 0%, rgba(241,245,249,0.98) 50%, rgba(224,242,254,0.85) 100%)',
        } as object)
      : {}),
  },
  title: { color: '#0f172a' },
  subtitle: { color: '#0369a1' },
  xpLabel: { color: '#2563eb' },
  xpValue: { color: '#1d4ed8' },
  xpTrack: { backgroundColor: '#e2e8f0', borderColor: 'rgba(37, 99, 235, 0.2)' },
  sectionLabel: { color: '#2563eb' },
  dossierLog: {
    backgroundColor: 'rgba(241, 245, 249, 0.95)',
    borderColor: 'rgba(37, 99, 235, 0.15)',
  },
  dossierTitle: { color: '#1e40af' },
  dossierRowHookable: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: 'rgba(37, 99, 235, 0.12)',
  },
  fieldValue: { color: '#64748b' },
  fieldValueSet: { color: '#0f172a' },
  fieldHook: { backgroundColor: 'rgba(241, 245, 249, 0.95)' },
  personaChip: {
    backgroundColor: 'rgba(224, 242, 254, 0.95)',
    borderColor: 'rgba(37, 99, 235, 0.2)',
  },
  personaChipText: { color: '#1d4ed8' },
  statOrb: {
    backgroundColor: 'rgba(241, 245, 249, 0.95)',
    borderColor: 'rgba(37, 99, 235, 0.18)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(180deg, rgba(224,242,254,0.9) 0%, rgba(255,255,255,0.98) 100%)',
        } as object)
      : {}),
  },
  statValue: { color: '#0f172a' },
  statLabel: { color: '#64748b' },
};

const DARK_GHOST: GamifyCardUi = {
  ...DARK_ABOUT,
  auraBg: 'rgba(251, 191, 36, 0.22)',
  auraShadow: '0 0 32px rgba(251, 191, 36, 0.55), 0 0 64px rgba(245, 158, 11, 0.28)',
  gridBorder: 'rgba(253, 224, 71, 0.2)',
  inner: {
    borderColor: 'rgba(251, 191, 36, 0.55)',
    backgroundColor: 'rgba(15, 10, 2, 0.92)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(145deg, rgba(69, 26, 3, 0.95) 0%, rgba(15, 23, 42, 0.98) 42%, rgba(120, 53, 15, 0.55) 100%)',
        } as object)
      : {}),
  },
  title: { color: '#fde68a' },
  subtitle: { color: '#fcd34d' },
  xpLabel: { color: '#fbbf24' },
  xpValue: { color: '#fde68a' },
  sectionLabel: { color: '#fbbf24' },
  dossierLog: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderColor: 'rgba(251, 191, 36, 0.28)',
  },
  dossierTitle: { color: '#fde68a' },
  personaChip: {
    backgroundColor: 'rgba(120, 53, 15, 0.55)',
    borderColor: 'rgba(253, 224, 71, 0.45)',
  },
  personaChipText: { color: '#fde68a' },
  matchBadge: {
    backgroundColor: 'rgba(120, 53, 15, 0.85)',
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  matchBadgeText: { color: '#fde68a' },
  reviewAuthor: { color: '#fcd34d' },
  statOrb: {
    backgroundColor: 'rgba(69, 26, 3, 0.65)',
    borderColor: 'rgba(251, 191, 36, 0.4)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(180deg, rgba(251,191,36,0.18) 0%, rgba(15,23,42,0.9) 100%)',
        } as object)
      : {}),
  },
  statLabel: { color: '#fcd34d' },
};

const LIGHT_GHOST: GamifyCardUi = {
  ...LIGHT_ABOUT,
  auraBg: 'rgba(245, 158, 11, 0.14)',
  auraShadow: '0 0 18px rgba(245, 158, 11, 0.2)',
  gridBorder: 'rgba(245, 158, 11, 0.18)',
  inner: {
    borderColor: 'rgba(245, 158, 11, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(145deg, rgba(255,251,235,0.98) 0%, rgba(255,255,255,0.98) 50%, rgba(254,243,199,0.75) 100%)',
        } as object)
      : {}),
  },
  title: { color: '#78350f' },
  subtitle: { color: '#b45309' },
  xpLabel: { color: '#d97706' },
  xpValue: { color: '#92400e' },
  sectionLabel: { color: '#d97706' },
  dossierLog: {
    backgroundColor: 'rgba(255, 251, 235, 0.95)',
    borderColor: 'rgba(245, 158, 11, 0.22)',
  },
  dossierTitle: { color: '#b45309' },
  personaChip: {
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  personaChipText: { color: '#92400e' },
  gridOverlay: Platform.select({
    web: {
      backgroundImage:
        'repeating-linear-gradient(0deg, rgba(245,158,11,0.05) 0px, rgba(245,158,11,0.05) 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, rgba(245,158,11,0.04) 0px, rgba(245,158,11,0.04) 1px, transparent 1px, transparent 14px), radial-gradient(ellipse at 20% 0%, rgba(254,243,199,0.85) 0%, transparent 55%), radial-gradient(ellipse at 90% 100%, rgba(254,243,199,0.5) 0%, transparent 50%)',
    } as object,
    default: { backgroundColor: 'rgba(255, 251, 235, 0.45)' },
  })!,
  iconRing: {
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    borderColor: '#d97706',
  },
  matchBadge: {
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  matchBadgeText: { color: '#92400e' },
  reviewAuthor: { color: '#b45309' },
  statOrb: {
    backgroundColor: 'rgba(255, 251, 235, 0.95)',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(180deg, rgba(254,243,199,0.85) 0%, rgba(255,255,255,0.98) 100%)',
        } as object)
      : {}),
  },
  statLabel: { color: '#b45309' },
};

export type ModalStatusTabUi = {
  panel: ViewStyle;
  accentCyan: string;
  accentViolet: string;
  accentGold: string;
  title: TextStyle;
  label: TextStyle;
  value: TextStyle;
  valueOnline: string;
  muted: TextStyle;
  subtle: TextStyle;
  bullet: TextStyle;
  aiTitle: string;
  aiSparkle: string;
  personaChip: ViewStyle;
  personaChipText: TextStyle;
  statOrb: ViewStyle;
  statOrbValue: TextStyle;
  statOrbLabel: TextStyle;
  statOrbHint: TextStyle;
  barActive: string;
  barInactive: string;
  reviewInput: ViewStyle;
  inputPlaceholder: string;
  starMuted: string;
};

const DARK_STATUS_TAB: ModalStatusTabUi = {
  panel: {
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  accentCyan: '#38bdf8',
  accentViolet: '#a78bfa',
  accentGold: '#fbbf24',
  title: { color: '#f0f9ff' },
  label: { color: '#38bdf8' },
  value: { color: '#e2e8f0' },
  valueOnline: '#86efac',
  muted: { color: '#94a3b8' },
  subtle: { color: '#94a3b8' },
  bullet: { color: '#e2e8f0' },
  aiTitle: '#fde68a',
  aiSparkle: '#fbbf24',
  personaChip: {
    backgroundColor: 'rgba(76, 29, 149, 0.35)',
    borderColor: 'rgba(167, 139, 250, 0.4)',
  },
  personaChipText: { color: '#e9d5ff' },
  statOrb: {
    backgroundColor: 'rgba(30, 27, 75, 0.5)',
    borderColor: 'rgba(167, 139, 250, 0.35)',
  },
  statOrbValue: { color: '#f8fafc' },
  statOrbLabel: { color: '#c4b5fd' },
  statOrbHint: { color: '#94a3b8' },
  barActive: '#38bdf8',
  barInactive: 'rgba(51, 65, 85, 0.85)',
  reviewInput: {
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    color: '#f0f9ff',
  },
  inputPlaceholder: '#64748b',
  starMuted: '#475569',
};

const LIGHT_STATUS_TAB: ModalStatusTabUi = {
  panel: {
    backgroundColor: '#ffffff',
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  accentCyan: '#2563eb',
  accentViolet: '#7c3aed',
  accentGold: '#d97706',
  title: { color: '#0f172a' },
  label: { color: '#2563eb' },
  value: { color: '#334155' },
  valueOnline: '#15803d',
  muted: { color: '#64748b' },
  subtle: { color: '#64748b' },
  bullet: { color: '#334155' },
  aiTitle: '#92400e',
  aiSparkle: '#d97706',
  personaChip: {
    backgroundColor: 'rgba(237, 233, 254, 0.95)',
    borderColor: 'rgba(124, 58, 237, 0.22)',
  },
  personaChipText: { color: '#5b21b6' },
  statOrb: {
    backgroundColor: 'rgba(248, 250, 252, 0.98)',
    borderColor: 'rgba(124, 58, 237, 0.18)',
  },
  statOrbValue: { color: '#0f172a' },
  statOrbLabel: { color: '#6d28d9' },
  statOrbHint: { color: '#64748b' },
  barActive: '#2563eb',
  barInactive: '#e2e8f0',
  reviewInput: {
    borderColor: 'rgba(37, 99, 235, 0.22)',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  inputPlaceholder: '#94a3b8',
  starMuted: '#94a3b8',
};

export function getProfileCinematicUi(isDark: boolean): ProfileCinematicUi {
  return isDark ? DARK_CINEMATIC : LIGHT_CINEMATIC;
}

export function getModalStatusTabUi(isDark: boolean): ModalStatusTabUi {
  return isDark ? DARK_STATUS_TAB : LIGHT_STATUS_TAB;
}

export function getAboutGamifyUi(isDark: boolean): GamifyCardUi {
  return isDark ? DARK_ABOUT : LIGHT_ABOUT;
}

export function getGhostGamifyUi(isDark: boolean): GamifyCardUi {
  return isDark ? DARK_GHOST : LIGHT_GHOST;
}
