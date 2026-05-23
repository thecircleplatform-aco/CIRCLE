import { setCircleCreatorApi } from './dropsApi';

/** Toggle follow ("Circle" / "Circling") for a discoverable peer. Returns the new following state. */
export async function toggleDiscoverUserCircle(
  sessionUserId: string,
  peerUserId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  const next = !currentlyFollowing;
  await setCircleCreatorApi(sessionUserId, peerUserId, next);
  return next;
}
