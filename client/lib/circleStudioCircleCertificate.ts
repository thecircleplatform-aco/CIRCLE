import { STUDIO_CIRCLE_LIMIT } from './circleStudioConstants';

/** Copy shown in the per-Circle release certificate (New Circle → Info). */
export const CIRCLE_STUDIO_CERTIFICATE_TITLE = 'Circle Release Certificate';

export const CIRCLE_STUDIO_CERTIFICATE_INTRO =
  `Each Circle you create receives its own release certificate. You may own up to ${STUDIO_CIRCLE_LIMIT} Circles per account.`;

export const CIRCLE_STUDIO_CERTIFICATE_SECTIONS: readonly { heading: string; body: string }[] = [
  {
    heading: 'Your responsibility',
    body:
      'Circle is the platform. The platform does not own, operate, or take responsibility for the content, members, or conduct inside your Circle. You are the owner and are accountable for what happens there.',
  },
  {
    heading: 'Ghost security still applies',
    body:
      'Circle’s Ghost safety system remains active inside every Circle — public or private. Ghost monitors for policy violations even when members cannot see it working.',
  },
  {
    heading: 'Declare content honestly',
    body:
      'You must accurately set your Circle status: 18+, mature themes, strong language, or other sensitive content must be declared before members join. Undisclosed racism, hate, harassment, or illegal material can trigger Ghost action immediately — often before anyone else knows.',
  },
  {
    heading: '18+ and mature Circles',
    body:
      'You may host 18+ or mature content only in private Circles, and only when it is clearly labeled in Circle info. Public Circles cannot be 18+ or mature. Creating an 18+ Circle without disclosure is a rule violation and can result in a ban.',
  },
  {
    heading: 'Prohibited content — always enforced',
    body:
      'Declaring a Circle does not grant immunity. Content that promotes killing, terrorism, exploitation, or other prohibited material is banned in all Circles. Ghost will act regardless of privacy settings.',
  },
  {
    heading: 'Government & law enforcement',
    body:
      'The platform cooperates with lawful requests from government cyber-crime and law-enforcement units. If serious harm occurs because required disclosures were omitted, we will provide account and Circle details as required by law.',
  },
  {
    heading: 'Keep Ghost silent',
    body:
      'Be honest in your Circle description and content labels. Transparent disclosure keeps Ghost quiet; hiding sensitive nature is what triggers enforcement.',
  },
];

export const CIRCLE_STUDIO_CERTIFICATE_FOOTER =
  'Circle · Platform only — not responsible for user Circles.';
