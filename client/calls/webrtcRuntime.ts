import { Platform } from 'react-native';

import { isExpoGo } from '../lib/webVisualSafe';

/** Lazy-load native WebRTC; web uses globals. Unavailable in Expo Go. */
export async function loadWebRtcModule(): Promise<{
  RTCPeerConnection: any;
  RTCSessionDescription: any;
  RTCIceCandidate: any;
  mediaDevices: MediaDevices;
}> {
  if (isExpoGo()) {
    throw new Error(
      'Voice and video calls need a development build (expo run:android / expo run:ios), not Expo Go.'
    );
  }
  if (Platform.OS === 'web') {
    const g = globalThis as unknown as {
      RTCPeerConnection: typeof RTCPeerConnection;
      RTCSessionDescription: typeof RTCSessionDescription;
      RTCIceCandidate: typeof RTCIceCandidate;
    };
    if (!g.RTCPeerConnection) {
      throw new Error('WebRTC is not available in this browser.');
    }
    return {
      RTCPeerConnection: g.RTCPeerConnection,
      RTCSessionDescription: g.RTCSessionDescription,
      RTCIceCandidate: g.RTCIceCandidate,
      mediaDevices: navigator.mediaDevices,
    };
  }
  const w = await import('@cloudflare/react-native-webrtc');
  return {
    RTCPeerConnection: w.RTCPeerConnection,
    RTCSessionDescription: w.RTCSessionDescription,
    RTCIceCandidate: w.RTCIceCandidate,
    mediaDevices: w.mediaDevices,
  };
}
