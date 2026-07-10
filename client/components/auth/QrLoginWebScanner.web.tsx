import React, { useEffect, useId, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

type Props = {
  onScan: (data: string) => void;
  disabled?: boolean;
  accent: string;
  startingLabel: string;
  errorLabel: string;
};

type ScannerHandle = {
  stop: () => Promise<void>;
};

export default function QrLoginWebScanner({
  onScan,
  disabled,
  accent,
  startingLabel,
  errorLabel,
}: Props) {
  const hostRef = useRef<View>(null);
  const scannerRef = useRef<ScannerHandle | null>(null);
  const scannedRef = useRef(false);
  const scannerId = useId().replace(/:/g, '');
  const [starting, setStarting] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    scannedRef.current = false;
  }, [disabled]);

  useEffect(() => {
    if (disabled) return undefined;

    let alive = true;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host) return undefined;

    const mount = document.createElement('div');
    mount.id = scannerId;
    mount.style.width = '100%';
    mount.style.minHeight = '280px';
    mount.style.borderRadius = '14px';
    mount.style.overflow = 'hidden';
    host.appendChild(mount);

    void (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const scanner = new Html5Qrcode(scannerId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 8,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1,
          },
          (decoded) => {
            if (!alive || scannedRef.current || disabled) return;
            scannedRef.current = true;
            onScan(decoded);
          },
          () => {}
        );
        if (alive) {
          setStarting(false);
          setCameraError(null);
        }
      } catch (e) {
        if (!alive) return;
        setStarting(false);
        setCameraError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      alive = false;
      const stop = scannerRef.current?.stop();
      scannerRef.current = null;
      if (stop) void stop.catch(() => {});
      mount.remove();
    };
  }, [disabled, onScan, scannerId]);

  return (
    <View style={styles.wrap}>
      <View ref={hostRef} style={styles.host} collapsable={false} />
      {starting ? (
        <View style={styles.overlay}>
          <ActivityIndicator color={accent} size="large" />
          <Text style={styles.overlayText}>{startingLabel}</Text>
        </View>
      ) : null}
      {cameraError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minHeight: 280,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  host: {
    width: '100%',
    minHeight: 280,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  overlayText: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 13,
  },
  errorBox: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
});
