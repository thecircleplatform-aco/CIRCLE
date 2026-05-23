import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Camera } from 'expo-camera';
import * as Audio from 'expo-av';

export type MediaPermissionState = 'unknown' | 'granted' | 'denied' | 'prompt';

export function useMediaPermissions(wantVideo: boolean) {
  const [mic, setMic] = useState<MediaPermissionState>('unknown');
  const [camera, setCamera] = useState<MediaPermissionState>('unknown');
  const [checking, setChecking] = useState(false);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          const micPerm = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          setMic(micPerm.state === 'granted' ? 'granted' : micPerm.state === 'denied' ? 'denied' : 'prompt');
        } catch {
          setMic('prompt');
        }
        if (wantVideo) {
          try {
            const camPerm = await navigator.permissions.query({ name: 'camera' as PermissionName });
            setCamera(camPerm.state === 'granted' ? 'granted' : camPerm.state === 'denied' ? 'denied' : 'prompt');
          } catch {
            setCamera('prompt');
          }
        } else {
          setCamera('granted');
        }
        return;
      }
      const audio = await Audio.requestPermissionsAsync();
      setMic(audio.granted ? 'granted' : audio.canAskAgain ? 'prompt' : 'denied');
      if (wantVideo) {
        const cam = await Camera.requestCameraPermissionsAsync();
        setCamera(cam.granted ? 'granted' : cam.canAskAgain ? 'prompt' : 'denied');
      } else {
        setCamera('granted');
      }
    } finally {
      setChecking(false);
    }
  }, [wantVideo]);

  const request = useCallback(async (): Promise<boolean> => {
    setChecking(true);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: wantVideo,
        });
        stream.getTracks().forEach((t) => t.stop());
        setMic('granted');
        setCamera(wantVideo ? 'granted' : 'granted');
        return true;
      }
      const audio = await Audio.requestPermissionsAsync();
      if (!audio.granted) {
        setMic('denied');
        return false;
      }
      setMic('granted');
      if (wantVideo) {
        const cam = await Camera.requestCameraPermissionsAsync();
        setCamera(cam.granted ? 'granted' : 'denied');
        return cam.granted;
      }
      setCamera('granted');
      return true;
    } catch {
      setMic('denied');
      if (wantVideo) setCamera('denied');
      return false;
    } finally {
      setChecking(false);
    }
  }, [wantVideo]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const ready = mic === 'granted' && (!wantVideo || camera === 'granted');

  return { mic, camera, checking, ready, refresh, request };
}
