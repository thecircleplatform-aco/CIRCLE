import AsyncStorage from '@react-native-async-storage/async-storage';

const kAuto = (peerId: string) => `dm_autodelete:${peerId}`;
const kShare = (peerId: string) => `dm_disable_sharing:${peerId}`;
const kNote = (peerId: string) => `contact_note:${peerId}`;

export type DmAutoDeletePref = 'off' | '1d' | '7d';

export async function getDmAutoDeletePref(peerUserId: string): Promise<DmAutoDeletePref> {
  const v = await AsyncStorage.getItem(kAuto(peerUserId));
  if (v === '1d' || v === '7d') return v;
  return 'off';
}

export async function setDmAutoDeletePref(peerUserId: string, pref: DmAutoDeletePref): Promise<void> {
  await AsyncStorage.setItem(kAuto(peerUserId), pref);
}

export async function getDisableSharingPref(peerUserId: string): Promise<boolean> {
  const v = await AsyncStorage.getItem(kShare(peerUserId));
  return v === '1';
}

export async function setDisableSharingPref(peerUserId: string, disabled: boolean): Promise<void> {
  await AsyncStorage.setItem(kShare(peerUserId), disabled ? '1' : '0');
}

export async function getContactNote(peerUserId: string): Promise<string> {
  const v = await AsyncStorage.getItem(kNote(peerUserId));
  return v ? String(v).slice(0, 500) : '';
}

export async function setContactNote(peerUserId: string, note: string): Promise<void> {
  await AsyncStorage.setItem(kNote(peerUserId), note.trim().slice(0, 500));
}
