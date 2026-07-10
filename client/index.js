import registerRootComponent from 'expo/src/launch/registerRootComponent';
import { getAdminRuntimeHost } from './lib/adminRuntimeHost';
import { patchDevReloadForExpoAv } from './lib/safeExpoAudio';

patchDevReloadForExpoAv();

if (typeof window !== 'undefined' && window.circleAdminBoot?.mark) {
  window.circleAdminBoot.mark('react');
}

/** Runtime host is unknown at bundle time — keep all admin roots in the graph. */
function pickRootComponent() {
  const runtimeHost = getAdminRuntimeHost();

  const isStudioApp =
    process.env.EXPO_PUBLIC_STUDIO_APP === '1' || process.env.EXPO_PUBLIC_STUDIO_APP === 'true';
  if (isStudioApp) {
    return require('./StudioApp').default;
  }

  const isAdminSecureApp =
    process.env.EXPO_PUBLIC_ADMIN_SECURE_APP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_SECURE_APP === 'true' ||
    runtimeHost === 'circle-admin-secure';
  if (isAdminSecureApp) {
    return require('./AdminSecureApp').default;
  }

  const isAdminApp =
    process.env.EXPO_PUBLIC_ADMIN_APP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_APP === 'true' ||
    process.env.EXPO_PUBLIC_ADMIN_DESKTOP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_DESKTOP === 'true' ||
    runtimeHost === 'circle-admin';
  if (isAdminApp) {
    return require('./AdminApp').default;
  }

  return require('./App').default;
}

registerRootComponent(pickRootComponent());
