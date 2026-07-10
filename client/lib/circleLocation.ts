import { Alert, Linking, Platform } from 'react-native';

export type SharedLocation = {
  latitude: number;
  longitude: number;
  label?: string;
};

let Location: typeof import('expo-location') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Location = require('expo-location');
}

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || !Location) return false;
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}

export async function getCurrentSharedLocation(): Promise<SharedLocation | null> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      Alert.alert('Location', 'Location is not available in this browser.');
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          Alert.alert('Location', 'Could not read your location. Check browser permissions.');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
      );
    });
  }
  if (!Location) return null;
  const ok = await requestLocationPermission();
  if (!ok) {
    Alert.alert('Location', 'Allow location access to share your position.');
    return null;
  }
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    let label: string | undefined;
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const p = places[0];
      if (p) {
        label = [p.name, p.street, p.city].filter(Boolean).join(', ').slice(0, 120) || undefined;
      }
    } catch {
      /* optional */
    }
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      label,
    };
  } catch (e) {
    Alert.alert('Location', e instanceof Error ? e.message : 'Could not read location.');
    return null;
  }
}

export function locationPayloadFromShared(loc: SharedLocation): Record<string, unknown> {
  return {
    type: 'location',
    latitude: loc.latitude,
    longitude: loc.longitude,
    label: loc.label ?? null,
  };
}

export function parseLocationMessageText(text: string): SharedLocation | null {
  const raw = text.trim();
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { latitude?: number; longitude?: number; label?: string };
    if (typeof j.latitude === 'number' && typeof j.longitude === 'number') {
      return {
        latitude: j.latitude,
        longitude: j.longitude,
        label: typeof j.label === 'string' ? j.label : undefined,
      };
    }
  } catch {
    /* not json */
  }
  return null;
}

export function openLocationInMaps(loc: SharedLocation): void {
  const q = encodeURIComponent(loc.label || `${loc.latitude},${loc.longitude}`);
  const url =
    Platform.OS === 'ios'
      ? `maps:0,0?q=${q}`
      : Platform.OS === 'android'
        ? `geo:${loc.latitude},${loc.longitude}?q=${q}`
        : `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`;
  void Linking.openURL(url).catch(() => {});
}

export function staticMapUrl(loc: SharedLocation, width = 400, height = 200): string {
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${loc.latitude},${loc.longitude}&zoom=15&size=${width}x${height}&markers=${loc.latitude},${loc.longitude},red`;
}
