import { useCallback, useEffect, useRef, useState } from 'react';

import { previewDropAudienceApi } from '../lib/dropsApi';
import {
  defaultAudienceState,
  extractHashtagsFromCaption,
  type DropComposerAudienceState,
} from '../lib/dropAudienceTypes';

type LocalImage = { uri: string; width: number; height: number };
type PickedVideo = {
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  mimeType: string;
  ext: string;
};

export function useDropComposerDraft(userId: string | null) {
  const [caption, setCaption] = useState('');
  const [title, setTitle] = useState('');
  const [localImages, setLocalImages] = useState<LocalImage[]>([]);
  const [localVideo, setLocalVideo] = useState<PickedVideo | null>(null);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [audience, setAudience] = useState<DropComposerAudienceState>(defaultAudienceState());
  const [studioOpen, setStudioOpen] = useState(false);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewSeqRef = useRef(0);
  const audienceRef = useRef(audience);
  const captionRef = useRef(caption);
  const selectedCircleIdRef = useRef(selectedCircleId);

  audienceRef.current = audience;
  captionRef.current = caption;
  selectedCircleIdRef.current = selectedCircleId;

  const reset = useCallback(() => {
    setCaption('');
    setTitle('');
    setLocalImages([]);
    setLocalVideo(null);
    setSelectedCircleId(null);
    setAudience(defaultAudienceState());
    setStudioOpen(false);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
  }, []);

  const refreshPreview = useCallback(
    async (nextAudience?: DropComposerAudienceState, circleId?: string | null, captionText?: string) => {
      if (!userId) return;
      const aud = nextAudience ?? audienceRef.current;
      const circle = circleId ?? selectedCircleIdRef.current;
      if (!circle) {
        setAudience((prev) => ({ ...prev, preview: null, previewLoading: false, previewStale: false }));
        return;
      }
      const seq = ++previewSeqRef.current;
      setAudience((prev) => ({ ...prev, previewLoading: true, previewStale: false }));
      try {
        const preview = await previewDropAudienceApi(userId, {
          circleId: circle,
          audienceMode: aud.mode,
          audiencePool: aud.pool,
          audienceFilters: aud.filters,
          caption: captionText ?? captionRef.current,
          composerTags: extractHashtagsFromCaption(captionText ?? captionRef.current),
        });
        if (seq !== previewSeqRef.current) return;
        setAudience((prev) => ({ ...prev, preview, previewLoading: false, previewStale: false }));
      } catch {
        if (seq !== previewSeqRef.current) return;
        setAudience((prev) => ({ ...prev, previewLoading: false }));
      }
    },
    [userId]
  );

  const schedulePreviewRef = useRef<(nextAudience?: DropComposerAudienceState) => void>(() => {});

  schedulePreviewRef.current = (nextAudience?: DropComposerAudienceState) => {
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      void refreshPreview(nextAudience);
    }, 320);
  };

  const schedulePreview = useCallback((nextAudience?: DropComposerAudienceState) => {
    schedulePreviewRef.current(nextAudience);
  }, []);

  const patchAudience = useCallback((patch: Partial<DropComposerAudienceState>) => {
    const next = { ...audienceRef.current, ...patch, previewStale: true };
    setAudience(next);
    schedulePreviewRef.current(next);
  }, []);

  useEffect(() => {
    if (!studioOpen || !selectedCircleId) return;
    schedulePreviewRef.current();
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, [studioOpen, selectedCircleId]);

  return {
    caption,
    setCaption,
    title,
    setTitle,
    localImages,
    setLocalImages,
    localVideo,
    setLocalVideo,
    selectedCircleId,
    setSelectedCircleId,
    audience,
    setAudience,
    patchAudience,
    studioOpen,
    setStudioOpen,
    refreshPreview,
    reset,
    schedulePreview,
  };
}
