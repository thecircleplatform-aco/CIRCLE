export type PrivateCircleVisibility = 'private' | 'invite_only' | 'public_discoverable';
export type PrivateCircleKind = 'private' | 'public';

export type PrivateCircleGroupType =
  | 'friend_group'
  | 'study_group'
  | 'gaming_group'
  | 'language_exchange'
  | 'creator_group'
  | 'team_workspace'
  | 'family_group'
  | 'event_group'
  | 'fan_community'
  | 'ai_discussion';

export type PrivateCircleRoleKey =
  | 'owner'
  | 'co_owner'
  | 'admin'
  | 'moderator'
  | 'verified_member'
  | 'vip_member'
  | 'muted_member';

export type PrivateCircleChannelKind =
  | 'general'
  | 'announcements'
  | 'media'
  | 'study'
  | 'voice'
  | 'ai'
  | 'events';

export type PrivateCircleHubTab =
  | 'chat'
  | 'members'
  | 'media'
  | 'voice'
  | 'events'
  | 'ai'
  | 'notes'
  | 'settings';

export type PrivateCircleSummary = {
  id: string;
  communityCircleId: string;
  title: string;
  description: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  groupType: PrivateCircleGroupType;
  category: string;
  primaryLanguage: string;
  languages: string[];
  visibility: PrivateCircleVisibility;
  circleKind: PrivateCircleKind;
  memberCount: number;
  trustScore: number;
  voiceRoomsEnabled: boolean;
  generalChatId: string | null;
  lastActivityAt?: number;
  viewerRole?: PrivateCircleRoleKey | null;
  isMember?: boolean;
};

export type PrivateCircleContext = PrivateCircleSummary & {
  ageRestriction: string;
  aiModerationEnabled: boolean;
  invitePolicy: string;
  messagePermissions: string;
  spamScore: number;
  onboardingCompleted: boolean;
  isMember: boolean;
  canUpgrade: boolean;
  upgradeEligible: boolean;
  channels: PrivateCircleChannel[];
};

export type PrivateCircleChannel = {
  id: string;
  chatId: string;
  channelKind: PrivateCircleChannelKind;
  title: string;
  sortOrder: number;
  isLocked: boolean;
  slowModeSeconds: number;
  postingPermission: string;
};

export type PrivateCircleMember = {
  userId: string;
  displayName: string;
  circleId: string | null;
  avatarUrl: string | null;
  roleKey: PrivateCircleRoleKey;
  joinedAt: number;
  mutedUntil: number | null;
};

export type PrivateCircleEvent = {
  id: string;
  title: string;
  description: string;
  startsAt: number;
  endsAt: number | null;
  channelId: string | null;
};

export type PrivateCircleNote = {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  authorName: string;
  createdAt: number;
};

export type CreatePrivateCircleInput = {
  title: string;
  description?: string;
  iconUrl?: string | null;
  bannerUrl?: string | null;
  groupType?: PrivateCircleGroupType;
  category?: string;
  primaryLanguage?: string;
  languages?: string[];
  visibility?: PrivateCircleVisibility;
  ageRestriction?: 'none' | '13+' | '16+' | '18+';
  aiModerationEnabled?: boolean;
  invitePolicy?: 'open' | 'owner_approval' | 'admins_only' | 'link_only';
  messagePermissions?: 'all_members' | 'verified_up' | 'admins_only';
  voiceRoomsEnabled?: boolean;
};
