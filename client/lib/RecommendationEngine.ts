import type { DropFeedMode, DropPost } from './dropsApi';

export type RecommendationReason =
  | 'joined_circle_match'
  | 'interest_match'
  | 'trending'
  | 'fresh'
  | 'following_author';

export function reasonLabel(r: RecommendationReason): string {
  if (r === 'joined_circle_match') return 'From your circles';
  if (r === 'interest_match') return 'Matches your interests';
  if (r === 'following_author') return 'From people you circled';
  if (r === 'fresh') return 'New in your feed';
  return 'Trending now';
}

type ScoreInput = {
  mode: DropFeedMode;
  post: DropPost;
  joinedCircleSlugs: Set<string>;
  likedTopics: Set<string>;
  followingUsers: Set<string>;
};

export function rankScore({ mode, post, joinedCircleSlugs, likedTopics, followingUsers }: ScoreInput): {
  score: number;
  reason: RecommendationReason;
} {
  const ageHours = Math.max(0, (Date.now() - post.createdAt) / 3_600_000);
  const freshness = Math.max(0.05, 1 - ageHours / 72);
  const engagement = Math.min(1.8, (post.likeCount + post.replyCount * 1.3 + post.redropCount * 1.6) / 12);
  const circleAffinity = joinedCircleSlugs.has(post.circleSlug) ? 1.1 : 0.2;
  const interestAffinity = likedTopics.has(post.topic) ? 1.0 : 0.25;
  const followAffinity = followingUsers.has(post.authorUserId) ? 1.2 : 0.18;

  if (mode === 'latest') {
    return { score: post.createdAt, reason: 'fresh' };
  }
  if (mode === 'following' || mode === 'circling') {
    const score = followAffinity * 0.55 + freshness * 0.25 + engagement * 0.2;
    return { score, reason: followAffinity > 0.8 ? 'following_author' : 'fresh' };
  }

  const score =
    freshness * 0.23 +
    engagement * 0.25 +
    circleAffinity * 0.17 +
    interestAffinity * 0.2 +
    followAffinity * 0.15;
  const reason = circleAffinity > 0.8 ? 'joined_circle_match' : interestAffinity > 0.8 ? 'interest_match' : 'trending';
  return { score, reason };
}
