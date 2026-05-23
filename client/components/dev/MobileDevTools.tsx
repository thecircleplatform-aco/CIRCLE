import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circleApiBaseUrl, showCircleApiDevHintsInUi } from '../../lib/circleApiEnv';
import { reloadJsBundle } from '../../lib/devReload';

function devEnabled(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS !== 'web';
}

function metroUrl(): string {
  const hostUri = Constants.expoConfig?.hostUri || (Constants as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } }).manifest2?.extra?.expoClient?.hostUri;
  if (hostUri) return `http://${hostUri}`;
  const host = Constants.expoGoConfig?.debuggerHost;
  if (host) return `http://${host}`;
  return 'http://localhost:8005';
}

type Action = {
  id: string;
  label: string;
  hint?: string;
  onPress: () => void;
  primary?: boolean;
};

export function MobileDevTools() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const apiUrl = useMemo(() => {
    try {
      return circleApiBaseUrl();
    } catch {
      return '(unknown)';
    }
  }, [open]);

  const openExpoMenu = useCallback(() => {
    try {
      const { openMenu } = require('expo-dev-client') as { openMenu: () => void };
      openMenu();
    } catch {
      /* release build */
    }
    setOpen(false);
  }, []);

  const actions: Action[] = useMemo(
    () => [
      {
        id: 'reload',
        label: 'Reload JS',
        hint: 'Same as Metro refresh — use after code changes',
        primary: true,
        onPress: () => {
          setOpen(false);
          reloadJsBundle();
        },
      },
      {
        id: 'menu',
        label: 'Expo dev menu',
        hint: 'Element inspector, performance, more',
        onPress: openExpoMenu,
      },
      {
        id: 'menu2',
        label: 'Toggle this panel',
        hint: 'Hide until you tap DEV again',
        onPress: () => setExpanded((v) => !v),
      },
    ],
    [openExpoMenu]
  );

  useEffect(() => {
    if (!devEnabled()) return undefined;
    try {
      const { registerDevMenuItems } = require('expo-dev-client') as {
        registerDevMenuItems: (items: { name: string; callback: () => void; shouldCollapse?: boolean }[]) => Promise<void>;
      };
      void registerDevMenuItems([
        {
          name: 'Circle: Reload JS',
          shouldCollapse: true,
          callback: () => reloadJsBundle(),
        },
        {
          name: 'Circle: Dev tools panel',
          shouldCollapse: true,
          callback: () => setOpen(true),
        },
      ]);
    } catch {
      /* not a dev client build */
    }
    return undefined;
  }, []);

  if (!devEnabled()) return null;

  const fabBottom = Math.max(insets.bottom, 12) + 72;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open developer tools"
        onPress={() => setOpen(true)}
        style={[styles.fab, { bottom: fabBottom }]}
      >
        <Text style={styles.fabText}>DEV</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Developer tools</Text>
            <Text style={styles.sheetSub}>
              USB dev — run <Text style={styles.mono}>npm run android:refresh</Text> on your PC if Metro times out.
            </Text>

            <ScrollView style={styles.infoBlock} nestedScrollEnabled>
              <InfoRow label="Metro" value={metroUrl()} />
              <InfoRow label="API" value={apiUrl} />
              <InfoRow label="Dev hints in UI" value={showCircleApiDevHintsInUi() ? 'yes' : 'no'} />
              <InfoRow label="Platform" value={`${Platform.OS} ${String(Platform.Version)}`} />
            </ScrollView>

            {expanded ? (
              <View style={styles.actions}>
                {actions.map((a) => (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    onPress={a.onPress}
                    style={[styles.actionBtn, a.primary && styles.actionBtnPrimary]}
                  >
                    <Text style={[styles.actionLabel, a.primary && styles.actionLabelPrimary]}>{a.label}</Text>
                    {a.hint ? <Text style={[styles.actionHint, a.primary && styles.actionHintPrimary]}>{a.hint}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text selectable style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 14,
    zIndex: 99999,
    elevation: 24,
    backgroundColor: '#4f46e5',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: 'rgba(199, 210, 254, 0.55)',
    shadowColor: '#312e81',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.08,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
    marginBottom: 12,
  },
  sheetTitle: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.03,
  },
  sheetSub: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 6,
    marginBottom: 14,
    lineHeight: 18,
  },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    color: '#c7d2fe',
  },
  infoBlock: {
    maxHeight: 140,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(51, 65, 85, 0.65)',
  },
  infoRow: {
    marginBottom: 8,
  },
  infoLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.06,
    marginBottom: 2,
  },
  infoValue: {
    color: '#e2e8f0',
    fontSize: 12,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  actions: {
    gap: 8,
    marginBottom: 10,
  },
  actionBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(30, 41, 59, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(71, 85, 105, 0.6)',
  },
  actionBtnPrimary: {
    backgroundColor: '#4f46e5',
    borderColor: '#818cf8',
  },
  actionLabel: {
    color: '#f1f5f9',
    fontWeight: '700',
    fontSize: 15,
  },
  actionLabelPrimary: {
    color: '#fff',
  },
  actionHint: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
  },
  actionHintPrimary: {
    color: 'rgba(226, 232, 240, 0.85)',
  },
  closeBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  closeBtnText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 15,
  },
});
