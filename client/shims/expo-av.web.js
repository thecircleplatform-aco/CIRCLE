/**
 * Web stub for `expo-av` — the real package calls `requireNativeComponent` and crashes the static web bundle.
 * Native builds keep using `node_modules/expo-av` (Metro only applies this file when `platform === 'web'`).
 */
'use strict';

const React = require('react');
const { View, StyleSheet } = require('react-native');

const ResizeMode = {
  CONTAIN: 'contain',
  COVER: 'cover',
  STRETCH: 'stretch',
};

class Recording {
  async prepareToRecordAsync() {}
  setOnRecordingStatusUpdate() {}
  async startAsync() {}
  async stopAndUnloadAsync() {}
  async getStatusAsync() {
    return { isRecording: false };
  }
}

const Sound = {
  createAsync: async (_source, _initial, onPlaybackStatusUpdate) => {
    if (typeof onPlaybackStatusUpdate === 'function') {
      try {
        onPlaybackStatusUpdate({ isLoaded: false, isPlaying: false, positionMillis: 0, didJustFinish: false });
      } catch {
        /* */
      }
    }
    return {
      sound: {
        unloadAsync: async () => {},
        getStatusAsync: async () => ({
          isLoaded: true,
          isPlaying: false,
          positionMillis: 0,
          didJustFinish: false,
        }),
        playAsync: async () => {},
        pauseAsync: async () => {},
        setRateAsync: async () => {},
        setPositionAsync: async () => {},
      },
    };
  },
};

const Audio = {
  setAudioModeAsync: async () => {},
  Recording,
  RecordingOptionsPresets: { HIGH_QUALITY: {} },
  requestPermissionsAsync: async () => ({ status: 'denied', granted: false, canAskAgain: false }),
  Sound,
};

const Video = React.forwardRef(function ExpoAvVideoWeb(props, forwardedRef) {
  const {
    source,
    style,
    resizeMode,
    isLooping,
    shouldPlay,
    isMuted,
    useNativeControls,
    onPlaybackStatusUpdate,
    onError,
    accessibilityLabel,
  } = props;
  const uri = source && source.uri ? String(source.uri) : '';
  const elRef = React.useRef(null);

  React.useImperativeHandle(forwardedRef, () => ({
    setIsMutedAsync: async (m) => {
      if (elRef.current) elRef.current.muted = !!m;
    },
    playAsync: async () => {
      try {
        await elRef.current?.play();
      } catch {
        /* */
      }
    },
    pauseAsync: async () => {
      elRef.current?.pause();
    },
    unloadAsync: async () => {},
    stopAsync: async () => {
      const el = elRef.current;
      if (!el) return;
      el.pause();
      try {
        el.currentTime = 0;
      } catch {
        /* */
      }
    },
    getStatusAsync: async () => ({
      isLoaded: !!uri,
      isPlaying: elRef.current ? !elRef.current.paused : false,
    }),
    setPositionAsync: async () => {},
  }));

  React.useEffect(() => {
    const el = elRef.current;
    if (!el || !onPlaybackStatusUpdate) return;
    const tick = () => {
      try {
        onPlaybackStatusUpdate({
          isLoaded: !!uri,
          isPlaying: !el.paused,
          isMuted: el.muted,
        });
      } catch {
        /* */
      }
    };
    el.addEventListener('play', tick);
    el.addEventListener('pause', tick);
    el.addEventListener('volumechange', tick);
    tick();
    return () => {
      el.removeEventListener('play', tick);
      el.removeEventListener('pause', tick);
      el.removeEventListener('volumechange', tick);
    };
  }, [onPlaybackStatusUpdate, uri]);

  React.useEffect(() => {
    const el = elRef.current;
    if (!el || !uri) return;
    if (shouldPlay) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [shouldPlay, uri]);

  React.useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.muted = !!isMuted;
  }, [isMuted]);

  if (!uri) {
    return React.createElement(View, { style });
  }

  const flat = StyleSheet.flatten(style) || {};
  const objectFit =
    resizeMode === ResizeMode.COVER ? 'cover' : resizeMode === ResizeMode.STRETCH ? 'fill' : 'contain';

  return React.createElement('video', {
    ref: elRef,
    src: uri,
    playsInline: true,
    loop: !!isLooping,
    muted: !!isMuted,
    controls: !!useNativeControls,
    style: {
      ...flat,
      width: flat.width ?? '100%',
      height: flat.height ?? '100%',
      maxHeight: flat.maxHeight,
      objectFit,
      display: 'block',
      backgroundColor: flat.backgroundColor,
    },
    onError: () => {
      if (typeof onError === 'function') onError();
    },
    'aria-label': accessibilityLabel,
  });
});

module.exports = {
  __esModule: true,
  Audio,
  ResizeMode,
  Video,
  default: { Audio, ResizeMode, Video },
};
