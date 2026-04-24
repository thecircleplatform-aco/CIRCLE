import AsyncStorage from '@react-native-async-storage/async-storage';

type TopicInterestProfile = {
  topicInterest: Record<string, number>;
  circleInterest: Record<string, number>;
  selectedCircleId: string | null;
};

const STORAGE_PREFIX = 'circle_drops_topic_profile_v1';

function profileKey(userId: string) {
  return `${STORAGE_PREFIX}:${userId}`;
}

export async function loadDropsTopicProfile(userId: string): Promise<TopicInterestProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(profileKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TopicInterestProfile> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const topicInterest =
      parsed.topicInterest && typeof parsed.topicInterest === 'object'
        ? (parsed.topicInterest as Record<string, number>)
        : {};
    const circleInterest =
      parsed.circleInterest && typeof parsed.circleInterest === 'object'
        ? (parsed.circleInterest as Record<string, number>)
        : {};
    const selectedCircleId =
      parsed.selectedCircleId == null ? null : String(parsed.selectedCircleId);
    return { topicInterest, circleInterest, selectedCircleId };
  } catch {
    return null;
  }
}

export async function saveDropsTopicProfile(userId: string, profile: TopicInterestProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(profileKey(userId), JSON.stringify(profile));
  } catch {
    // Ignore persistence failures; feed should continue working.
  }
}
