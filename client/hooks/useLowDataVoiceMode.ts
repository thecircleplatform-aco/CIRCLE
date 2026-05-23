import React, { useEffect } from 'react';

import { loadLocalCallPrefs } from '../lib/circleCallsPrefs';
import { ensureSession } from '../lib/circleSession';

type MeetingSelf = {
  disableVideo?: () => Promise<void> | void;
  setAudioOnly?: () => Promise<void> | void;
};

/**
 * When user prefs have low_data, prefer audio-only in RTK meetings.
 */
export function useLowDataVoiceMode(meeting: { self?: MeetingSelf } | null, isVideo: boolean) {
  const [lowData, setLowData] = React.useState(false);
  React.useEffect(() => {
    void (async () => {
      try {
        const s = await ensureSession();
        const prefs = await loadLocalCallPrefs(s.userId);
        setLowData(Boolean(prefs.lowData));
      } catch {
        setLowData(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!meeting?.self || !lowData) return;
    void (async () => {
      try {
        await meeting.self?.setAudioOnly?.();
        if (isVideo) await meeting.self?.disableVideo?.();
      } catch {
        /* non-fatal */
      }
    })();
  }, [meeting, lowData, isVideo]);
}
