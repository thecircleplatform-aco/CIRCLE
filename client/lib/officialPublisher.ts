/** Circle Official — publisher for all Mart mini-circles. */
export const CIRCLE_OFFICIAL_USER_ID = 'circle-official';
export const CIRCLE_OFFICIAL_DISPLAY = 'Circle Official';
export const CIRCLE_OFFICIAL_EMAIL = 'official@circle.app';
export const CIRCLE_OFFICIAL_PASSWORD = 'CircleOfficial#2026';
export const CIRCLE_OFFICIAL_AVATAR_KEY = 'mart:circle-official-logo';

export const OFFICIAL_PUBLISHER_FALLBACK = {
  publisherUserId: CIRCLE_OFFICIAL_USER_ID,
  publisherDisplayName: CIRCLE_OFFICIAL_DISPLAY,
  publisherAvatarUrl: CIRCLE_OFFICIAL_AVATAR_KEY,
  verificationVariant: 'company' as const,
};
