import React, { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { DESKTOP_COLUMN_RESIZE_HANDLE_WIDTH } from '../../lib/desktopColumnLayout';

type Props = {
  onDrag: (deltaX: number) => void;
  onDragEnd?: () => void;
};

/** Draggable vertical splitter between desktop columns (web pointer drag). */
export default function DesktopColumnResizeHandle({ onDrag, onDragEnd }: Props) {
  const { theme } = useShellTheme();
  const dragRef = useRef<{ pointerId: number; lastX: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    setDragging(false);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    onDragEnd?.();
  }, [onDragEnd]);

  const onPointerDown = useCallback(
    (e: { nativeEvent: { pointerId: number; clientX: number }; preventDefault?: () => void }) => {
      if (Platform.OS !== 'web') return;
      e.preventDefault?.();
      const { pointerId, clientX } = e.nativeEvent;
      dragRef.current = { pointerId, lastX: clientX };
      setDragging(true);
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
      }

      const onMove = (ev: PointerEvent) => {
        if (!dragRef.current || ev.pointerId !== dragRef.current.pointerId) return;
        const delta = ev.clientX - dragRef.current.lastX;
        dragRef.current.lastX = ev.clientX;
        if (delta !== 0) onDrag(delta);
      };

      const onUp = (ev: PointerEvent) => {
        if (!dragRef.current || ev.pointerId !== dragRef.current.pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        endDrag();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [endDrag, onDrag]
  );

  if (Platform.OS !== 'web') return null;

  const active = hovered || dragging;
  const lineColor = active ? theme.accent : theme.border;

  return (
    <View
      style={[
        styles.hit,
        {
          width: DESKTOP_COLUMN_RESIZE_HANDLE_WIDTH,
          backgroundColor: active ? `${theme.accent}22` : 'transparent',
        },
      ]}
      // @ts-expect-error RN-web pointer events
      onPointerDown={onPointerDown}
      // @ts-expect-error RN-web hover
      onMouseEnter={() => setHovered(true)}
      // @ts-expect-error RN-web hover
      onMouseLeave={() => {
        if (!dragging) setHovered(false);
      }}
      accessibilityRole="separator"
      accessibilityLabel="Resize column"
      accessibilityHint="Drag left or right to change column width"
    >
      <View style={[styles.line, { backgroundColor: lineColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: {
    flexShrink: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    cursor: 'col-resize',
    zIndex: 4,
    ...(Platform.OS === 'web'
      ? ({
          touchAction: 'none',
        } as object)
      : {}),
  },
  line: {
    width: 1,
    height: '100%',
    opacity: 0.85,
  },
});
