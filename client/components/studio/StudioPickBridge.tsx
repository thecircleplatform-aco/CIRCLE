import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { isStudioPreview } from '../../lib/studioPreviewRuntime';
import type { CirclePickTarget } from '../../lib/studioPick';

function findPickTarget(node: EventTarget | null): CirclePickTarget | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  let el = node as HTMLElement | null;
  while (el) {
    const ds = el.dataset;
    if (ds.circleSection && ds.circleId) {
      return {
        section: ds.circleSection,
        id: ds.circleId,
        part: ds.circlePart || undefined,
        label: ds.circleLabel || undefined,
      };
    }
    el = el.parentElement;
  }
  return null;
}

/** Click-to-select inspector for Circle Studio contributor preview (web only). */
export function StudioPickBridge({ children }: { children: React.ReactNode }) {
  const [pickMode, setPickMode] = useState(false);
  const [highlight, setHighlight] = useState<{ top: number; left: number; width: number; height: number } | null>(
    null
  );

  useEffect(() => {
    if (!isStudioPreview() || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onMessage = (e: MessageEvent) => {
      const data = e.data || {};
      if (data.type === 'studio:pick:mode') setPickMode(Boolean(data.enabled));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!isStudioPreview() || Platform.OS !== 'web' || typeof document === 'undefined' || !pickMode) {
      setHighlight(null);
      return undefined;
    }

    const onMove = (e: MouseEvent) => {
      const pick = findPickTarget(e.target);
      if (!pick) {
        setHighlight(null);
        return;
      }
      const el = (e.target as HTMLElement).closest('[data-circle-section]') as HTMLElement | null;
      if (!el) {
        setHighlight(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      setHighlight({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    };

    const onClick = (e: MouseEvent) => {
      const pick = findPickTarget(e.target);
      if (!pick) return;
      e.preventDefault();
      e.stopPropagation();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'studio:pick', ...pick }, '*');
      }
    };

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.body.style.cursor = 'crosshair';

    return () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.body.style.cursor = '';
      setHighlight(null);
    };
  }, [pickMode]);

  if (!isStudioPreview() || Platform.OS !== 'web') return <>{children}</>;

  return (
    <>
      {pickMode && highlight ? (
        <View
          pointerEvents="none"
          style={[
            styles.highlight,
            {
              top: highlight.top,
              left: highlight.left,
              width: highlight.width,
              height: highlight.height,
            },
          ]}
        />
      ) : null}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  highlight: {
    position: 'fixed' as 'absolute',
    zIndex: 99999,
    borderWidth: 2,
    borderColor: '#2563eb',
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    borderRadius: 6,
    pointerEvents: 'none',
  },
});
