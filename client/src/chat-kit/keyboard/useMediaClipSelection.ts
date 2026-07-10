import { useCallback, useMemo, useState } from 'react';

import type { Asset } from 'expo-media-library';

import type { MediaClipRef, WebMediaPick } from './mediaClipTypes';

export function useMediaClipSelection() {
  const [selected, setSelected] = useState<MediaClipRef[]>([]);

  const selectedIds = useMemo(() => new Set(selected.map((s) => s.id)), [selected]);

  const isSelected = useCallback((id: string) => selectedIds.has(id), [selectedIds]);

  const toggleNative = useCallback((asset: Asset, label: string) => {
    setSelected((prev) => {
      const idx = prev.findIndex((s) => s.id === asset.id);
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      return [...prev, { type: 'native', id: asset.id, asset, label }];
    });
  }, []);

  const toggleWeb = useCallback((pick: WebMediaPick) => {
    setSelected((prev) => {
      const idx = prev.findIndex((s) => s.id === pick.key);
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      return [...prev, { type: 'web', id: pick.key, pick }];
    });
  }, []);

  const addCamera = useCallback((uri: string, width: number, height: number) => {
    const id = `camera-${Date.now()}`;
    setSelected((prev) => [...prev, { type: 'camera', id, uri, width, height }]);
    return id;
  }, []);

  const remove = useCallback((id: string) => {
    setSelected((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const addWeb = useCallback((pick: WebMediaPick) => {
    setSelected((prev) => {
      if (prev.some((s) => s.id === pick.key)) return prev;
      return [...prev, { type: 'web', id: pick.key, pick }];
    });
  }, []);

  const clear = useCallback(() => {
    setSelected([]);
  }, []);

  return {
    selected,
    selectedCount: selected.length,
    selectedIds,
    isSelected,
    toggleNative,
    toggleWeb,
    addWeb,
    addCamera,
    remove,
    clear,
  };
}
