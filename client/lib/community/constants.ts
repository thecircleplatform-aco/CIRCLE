import type { PrivateCircleGroupType, PrivateCircleHubTab } from './types';

export const PRIVATE_CIRCLE_MEMBER_CAP = 1000;

export const GROUP_TYPE_OPTIONS: { id: PrivateCircleGroupType; label: string; emoji: string }[] = [
  { id: 'friend_group', label: 'Friend Group', emoji: '👋' },
  { id: 'study_group', label: 'Study Group', emoji: '📚' },
  { id: 'gaming_group', label: 'Gaming Group', emoji: '🎮' },
  { id: 'language_exchange', label: 'Language Exchange', emoji: '🌍' },
  { id: 'creator_group', label: 'Creator Group', emoji: '✨' },
  { id: 'team_workspace', label: 'Team Workspace', emoji: '💼' },
  { id: 'family_group', label: 'Family Group', emoji: '🏠' },
  { id: 'event_group', label: 'Event Group', emoji: '📅' },
  { id: 'fan_community', label: 'Fan Community', emoji: '💜' },
  { id: 'ai_discussion', label: 'AI Discussion', emoji: '🤖' },
];

export const CATEGORY_OPTIONS = [
  { id: 'general', label: 'General' },
  { id: 'education', label: 'Education' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'language', label: 'Language' },
  { id: 'creators', label: 'Creators' },
  { id: 'music', label: 'Music' },
  { id: 'tech', label: 'Technology' },
  { id: 'lifestyle', label: 'Lifestyle' },
];

export const LANGUAGE_OPTIONS = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Spanish' },
  { id: 'fr', label: 'French' },
  { id: 'de', label: 'German' },
  { id: 'pt', label: 'Portuguese' },
  { id: 'ja', label: 'Japanese' },
  { id: 'ko', label: 'Korean' },
  { id: 'zh', label: 'Chinese' },
  { id: 'ar', label: 'Arabic' },
  { id: 'hi', label: 'Hindi' },
];

export const HUB_TABS: { id: PrivateCircleHubTab; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'members', label: 'Members' },
  { id: 'media', label: 'Media' },
  { id: 'voice', label: 'Voice' },
  { id: 'events', label: 'Events' },
  { id: 'ai', label: 'AI' },
  { id: 'notes', label: 'Notes' },
  { id: 'settings', label: 'Settings' },
];

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  co_owner: 'Co-Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  verified_member: 'Member',
  vip_member: 'VIP',
  muted_member: 'Muted',
};
