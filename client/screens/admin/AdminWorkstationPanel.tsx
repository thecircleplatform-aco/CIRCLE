import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  fetchWorkstationSnapshot,
  runNativeDefenderQuickScan,
  runNativeNetworkSpeedTest,
  type WorkstationSnapshot,
} from '../../lib/adminNativeBridge';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentStrong: string;
  neutralBtn: string;
  ok: string;
  danger: string;
  warnBtn: string;
};

type Props = {
  colors: Colors;
};

function StatusLine({ label, value, ok, colors }: { label: string; value: string; ok?: boolean; colors: Colors }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, { color: colors.muted }]}>{label}</Text>
      <Text
        style={[
          styles.lineValue,
          { color: ok === undefined ? colors.text : ok ? colors.ok : colors.danger },
        ]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export default function AdminWorkstationPanel({ colors }: Props) {
  const [snapshot, setSnapshot] = useState<WorkstationSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const data = await fetchWorkstationSnapshot();
      setSnapshot(data);
    } catch (e) {
      Alert.alert('Workstation check failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const runSpeedTest = useCallback(async () => {
    setBusy(true);
    try {
      const network = await runNativeNetworkSpeedTest();
      setSnapshot((prev) =>
        prev
          ? { ...prev, timestamp: Date.now(), network }
          : ({
              timestamp: Date.now(),
              network,
              defender: {
                available: false,
                realTimeProtection: false,
                antivirusEnabled: false,
                signatureAgeDays: null,
                quickScanAgeHours: null,
                computerState: 'unknown',
              },
              firewall: { domain: 'unknown', private: 'unknown', public: 'unknown' },
              threats: { count: 0, items: [] },
              uac: { enabled: false },
            } as WorkstationSnapshot)
      );
    } catch (e) {
      Alert.alert('Network test failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const runQuickScan = useCallback(async () => {
    setScanBusy(true);
    try {
      const result = await runNativeDefenderQuickScan();
      Alert.alert('Defender', result.message || (result.started ? 'Quick scan started.' : 'Scan could not start.'));
      await refresh();
    } catch (e) {
      Alert.alert('Scan failed', e instanceof Error ? e.message : String(e));
    } finally {
      setScanBusy(false);
    }
  }, [refresh]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <View style={styles.root}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Workstation security</Text>
        <Text style={[styles.note, { color: colors.muted }]}>
          Native Windows checks via CircleAdmin desktop shell. Uses Windows Defender on this PC — not a custom antivirus engine.
        </Text>
        <View style={styles.actions}>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.accent, opacity: busy ? 0.6 : 1 }]}
            disabled={busy}
            onPress={() => void refresh()}
          >
            {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}>Refresh status</Text>}
          </Pressable>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.neutralBtn, opacity: busy ? 0.6 : 1 }]}
            disabled={busy}
            onPress={() => void runSpeedTest()}
          >
            <Text style={styles.btnText}>Run network test</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.warnBtn, opacity: scanBusy ? 0.6 : 1 }]}
            disabled={scanBusy}
            onPress={() => void runQuickScan()}
          >
            <Text style={styles.btnText}>{scanBusy ? 'Starting…' : 'Defender quick scan'}</Text>
          </Pressable>
        </View>
      </View>

      {snapshot ? (
        <>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Network</Text>
            <StatusLine label="Adapter" value={snapshot.network.adapterName || '—'} colors={colors} />
            <StatusLine label="Status" value={snapshot.network.adapterStatus || '—'} colors={colors} />
            <StatusLine label="Test host" value={snapshot.network.testHost || '—'} colors={colors} />
            <StatusLine
              label="Latency"
              value={snapshot.network.latencyMs != null ? `${snapshot.network.latencyMs} ms` : '—'}
              colors={colors}
            />
            <StatusLine
              label="Download speed"
              value={snapshot.network.downloadMbps != null ? `${snapshot.network.downloadMbps.toFixed(2)} Mbps` : '—'}
              colors={colors}
            />
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Windows Defender</Text>
            <StatusLine
              label="Available"
              value={snapshot.defender.available ? 'Yes' : 'No'}
              ok={snapshot.defender.available}
              colors={colors}
            />
            <StatusLine
              label="Real-time protection"
              value={snapshot.defender.realTimeProtection ? 'On' : 'Off'}
              ok={snapshot.defender.realTimeProtection}
              colors={colors}
            />
            <StatusLine
              label="Antivirus"
              value={snapshot.defender.antivirusEnabled ? 'Enabled' : 'Disabled'}
              ok={snapshot.defender.antivirusEnabled}
              colors={colors}
            />
            <StatusLine
              label="Signature age"
              value={snapshot.defender.signatureAgeDays != null ? `${snapshot.defender.signatureAgeDays} days` : '—'}
              colors={colors}
            />
            <StatusLine
              label="Last quick scan"
              value={
                snapshot.defender.quickScanAgeHours != null
                  ? `${snapshot.defender.quickScanAgeHours} hours ago`
                  : '—'
              }
              colors={colors}
            />
            <StatusLine label="Computer state" value={snapshot.defender.computerState || '—'} colors={colors} />
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Firewall & UAC</Text>
            <StatusLine label="Domain profile" value={snapshot.firewall.domain} ok={snapshot.firewall.domain === 'ON'} colors={colors} />
            <StatusLine label="Private profile" value={snapshot.firewall.private} ok={snapshot.firewall.private === 'ON'} colors={colors} />
            <StatusLine label="Public profile" value={snapshot.firewall.public} ok={snapshot.firewall.public === 'ON'} colors={colors} />
            <StatusLine label="UAC enabled" value={snapshot.uac.enabled ? 'Yes' : 'No'} ok={snapshot.uac.enabled} colors={colors} />
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Threats ({snapshot.threats.count})</Text>
            {!snapshot.threats.items.length ? (
              <Text style={[styles.note, { color: colors.muted }]}>No recent Defender threat detections reported.</Text>
            ) : (
              snapshot.threats.items.map((t, i) => (
                <View key={`${t.name}-${i}`} style={[styles.threatRow, { borderColor: colors.border }]}>
                  <Text style={[styles.threatName, { color: colors.text }]}>{t.name}</Text>
                  <Text style={[styles.note, { color: colors.muted }]}>
                    Severity {t.severity} · {t.detectedAt}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : busy ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 14 },
  title: { fontSize: 16, fontWeight: '800' },
  sectionTitle: { fontSize: 14, fontWeight: '800', marginBottom: 6 },
  note: { fontSize: 12, lineHeight: 18, marginTop: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  btn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  lineLabel: { fontSize: 12, flex: 1 },
  lineValue: { fontSize: 12, fontWeight: '700', flex: 1, textAlign: 'right' },
  threatRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, marginTop: 8 },
  threatName: { fontSize: 13, fontWeight: '700' },
});
