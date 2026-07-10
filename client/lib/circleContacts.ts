import { Alert, Platform } from 'react-native';

export type PhoneContactRow = {
  id: string;
  name: string;
  phone: string;
};

let Contacts: typeof import('expo-contacts') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Contacts = require('expo-contacts');
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '').trim();
}

export async function requestContactsPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || !Contacts) return false;
  const { status } = await Contacts.requestPermissionsAsync();
  return status === 'granted';
}

export async function loadDevicePhoneContacts(limit = 500): Promise<PhoneContactRow[]> {
  if (Platform.OS === 'web' || !Contacts) {
    Alert.alert('Contacts', 'Phone contacts are only available on the mobile app.');
    return [];
  }
  const ok = await requestContactsPermission();
  if (!ok) {
    Alert.alert('Contacts', 'Allow contacts access to find friends on Circle.');
    return [];
  }
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
    pageSize: limit,
    sort: Contacts.SortTypes.FirstName,
  });
  const out: PhoneContactRow[] = [];
  for (const c of data) {
    const name = c.name?.trim() || 'Contact';
    const phones = c.phoneNumbers ?? [];
    for (const p of phones) {
      const phone = normalizePhone(p.number || '');
      if (phone.length < 7) continue;
      out.push({ id: `${c.id}:${phone}`, name, phone });
    }
  }
  return out;
}

/** Match normalized phone hashes against server — caller supplies lookup API. */
export function uniquePhones(rows: PhoneContactRow[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const p = normalizePhone(r.phone);
    if (p.length >= 7) set.add(p);
  }
  return [...set];
}
