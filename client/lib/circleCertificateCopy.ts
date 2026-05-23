import { DEFAULT_CREW_MEMBERS } from './circleCrewDefaults';

export const CIRCLE_CERT_FOUNDER =
  DEFAULT_CREW_MEMBERS.find((m) => m.badge === 'founder')?.name || 'Nikil Nikesh';
export const CIRCLE_CERT_COFOUNDER =
  DEFAULT_CREW_MEMBERS.find((m) => m.badge === 'cofounder')?.name || 'Zhang Jing-Ru';

export const CIRCLE_CERT_ISSUER_DEFAULT = 'ACO Network · Circle Platform';
export const CIRCLE_CERT_MOTHER = 'ACO';
export const CIRCLE_CERT_PLATFORM = 'Circle';
