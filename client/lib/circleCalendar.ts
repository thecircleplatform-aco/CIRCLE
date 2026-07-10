import { Alert, Platform } from 'react-native';

import type { PrivateCircleEvent } from './community/types';

let Calendar: typeof import('expo-calendar') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Calendar = require('expo-calendar');
}

export async function addPrivateCircleEventToDeviceCalendar(event: PrivateCircleEvent): Promise<boolean> {
  if (Platform.OS === 'web' || !Calendar) {
    Alert.alert('Calendar', 'Add to calendar is available on the mobile app.');
    return false;
  }
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Calendar', 'Allow calendar access to save this event.');
    return false;
  }
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((c) => c.allowsModifications) ?? calendars[0];
  if (!writable?.id) {
    Alert.alert('Calendar', 'No writable calendar found on this device.');
    return false;
  }
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  try {
    await Calendar.createEventAsync(writable.id, {
      title: event.title || 'Circle event',
      startDate: start,
      endDate: end,
      notes: event.description || undefined,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    Alert.alert('Calendar', 'Event added to your device calendar.');
    return true;
  } catch (e) {
    Alert.alert('Calendar', e instanceof Error ? e.message : 'Could not add event.');
    return false;
  }
}
