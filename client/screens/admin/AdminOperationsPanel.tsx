import React, { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  fetchAdminDropsContentLimits,
  fetchAdminMaintenance,
  fetchAdminOpsFlags,
  fetchAdminSystemHealth,
  updateAdminDropsContentLimits,
  updateAdminMaintenance,
  updateAdminOpsFlags,
  type AdminMaintenanceConfig,
  type AdminSystemHealthSummary,
} from '../../lib/adminApi';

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
};

type Props = {
  sessionUserId: string;
  isSuperAdmin: boolean;
  colors: Colors;
  systemHealth: AdminSystemHealthSummary | null;
  maintenance: AdminMaintenanceConfig | null;
  featureFlagsJson: string;
  dropsLimitsJson: string;
  onMaintenanceChange: (m: AdminMaintenanceConfig) => void;
  onFeatureFlagsJsonChange: (v: string) => void;
  onDropsLimitsJsonChange: (v: string) => void;
  onReload: () => Promise<void>;
};

function StatusPill({ ok, label, colors }: { ok: boolean; label: string; colors: Colors }) {
  return (
    <View style={[styles.pill, { backgroundColor: ok ? 'rgba(5,150,105,0.12)' : 'rgba(220,38,38,0.12)' }]}>
      <Text style={[styles.pillText, { color: ok ? colors.ok : colors.danger }]}>{label}</Text>
    </View>
  );
}

export default function AdminOperationsPanel({
  sessionUserId,
  isSuperAdmin,
  colors,
  systemHealth,
  maintenance,
  featureFlagsJson,
  dropsLimitsJson,
  onMaintenanceChange,
  onFeatureFlagsJsonChange,
  onDropsLimitsJsonChange,
  onReload,
}: Props) {
  const [saving, setSaving] = useState(false);

  const saveMaintenance = useCallback(async () => {
    if (!maintenance || !isSuperAdmin) return;
    setSaving(true);
    try {
      const saved = await updateAdminMaintenance(sessionUserId, maintenance);
      onMaintenanceChange(saved);
      Alert.alert('Saved', 'Maintenance mode updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [isSuperAdmin, maintenance, onMaintenanceChange, sessionUserId]);

  const saveFlags = useCallback(async () => {
    if (!isSuperAdmin) return;
    setSaving(true);
    try {
      const parsed = JSON.parse(featureFlagsJson || '{}') as Record<string, unknown>;
      await updateAdminOpsFlags(sessionUserId, parsed);
      Alert.alert('Saved', 'Feature flags updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Invalid JSON');
    } finally {
      setSaving(false);
    }
  }, [featureFlagsJson, isSuperAdmin, sessionUserId]);

  const saveLimits = useCallback(async () => {
    if (!isSuperAdmin) return;
    setSaving(true);
    try {
      const parsed = JSON.parse(dropsLimitsJson || '{}') as Record<string, unknown>;
      await updateAdminDropsContentLimits(sessionUserId, parsed);
      Alert.alert('Saved', 'Drops content limits updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Invalid JSON');
    } finally {
      setSaving(false);
    }
  }, [dropsLimitsJson, isSuperAdmin, sessionUserId]);

  return (
    <View style={styles.root}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowTop}>
          <Text style={[styles.title, { color: colors.text }]}>Server health</Text>
          <Pressable style={[styles.btn, { backgroundColor: colors.neutralBtn }]} onPress={() => void onReload()}>
            <Text style={styles.btnText}>Refresh</Text>
          </Pressable>
        </View>
        {!systemHealth ? (
          <Text style={[styles.muted, { color: colors.muted }]}>Loading server health…</Text>
        ) : (
          <>
            <View style={styles.pillRow}>
              <StatusPill ok={systemHealth.database?.ok} label={`Database ${systemHealth.database?.ok ? 'OK' : 'DOWN'}`} colors={colors} />
              <StatusPill ok={systemHealth.r2?.configured} label={`R2 ${systemHealth.r2?.configured ? 'on' : 'off'}`} colors={colors} />
              <StatusPill ok={systemHealth.companionAi?.configured} label={`AI ${systemHealth.companionAi?.configured ? 'on' : 'off'}`} colors={colors} />
            </View>
            <Text style={[styles.muted, { color: colors.muted, marginTop: 8 }]}>
              Node {systemHealth.nodeVersion} · Uptime {Math.floor((systemHealth.uptimeSeconds || 0) / 60)}m · WS port {systemHealth.websocket?.port ?? '—'} · DB host {systemHealth.database?.host ?? '—'}
            </Text>
          </>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Maintenance mode</Text>
        <Text style={[styles.muted, { color: colors.muted, marginTop: 4 }]}>
          {isSuperAdmin ? 'Superadmin can enable app-wide maintenance banner.' : 'Read-only — superadmin required to edit.'}
        </Text>
        <View style={[styles.switchRow, { marginTop: 10 }]}>
          <Text style={[styles.body, { color: colors.text }]}>Enabled</Text>
          <Switch
            value={Boolean(maintenance?.enabled)}
            disabled={!isSuperAdmin}
            onValueChange={(v) => onMaintenanceChange({ enabled: v, message: maintenance?.message || '' })}
          />
        </View>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardSoft }]}
          editable={isSuperAdmin}
          placeholder="Maintenance message shown to users"
          placeholderTextColor={colors.muted}
          value={maintenance?.message || ''}
          onChangeText={(message) => onMaintenanceChange({ enabled: Boolean(maintenance?.enabled), message })}
        />
        {isSuperAdmin ? (
          <Pressable
            style={[styles.btn, { backgroundColor: colors.accent, marginTop: 10, opacity: saving ? 0.6 : 1 }]}
            disabled={saving}
            onPress={() => void saveMaintenance()}
          >
            <Text style={styles.btnText}>Save maintenance</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Feature flags</Text>
        <Text style={[styles.muted, { color: colors.muted, marginTop: 4 }]}>JSON object stored at ops.featureFlags</Text>
        <TextInput
          style={[styles.jsonInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardSoft }]}
          editable={isSuperAdmin}
          multiline
          value={featureFlagsJson}
          onChangeText={onFeatureFlagsJsonChange}
        />
        {isSuperAdmin ? (
          <Pressable
            style={[styles.btn, { backgroundColor: colors.accent, marginTop: 10, opacity: saving ? 0.6 : 1 }]}
            disabled={saving}
            onPress={() => void saveFlags()}
          >
            <Text style={styles.btnText}>Save flags</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Drops content limits</Text>
        <Text style={[styles.muted, { color: colors.muted, marginTop: 4 }]}>JSON object stored at drops.limits</Text>
        <TextInput
          style={[styles.jsonInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardSoft }]}
          editable={isSuperAdmin}
          multiline
          value={dropsLimitsJson}
          onChangeText={onDropsLimitsJsonChange}
        />
        {isSuperAdmin ? (
          <Pressable
            style={[styles.btn, { backgroundColor: colors.accent, marginTop: 10, opacity: saving ? 0.6 : 1 }]}
            disabled={saving}
            onPress={() => void saveLimits()}
          >
            <Text style={styles.btnText}>Save limits</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export async function loadOperationsData(sessionUserId: string) {
  const [systemHealth, maintenance, flags, limits] = await Promise.all([
    fetchAdminSystemHealth(sessionUserId),
    fetchAdminMaintenance(sessionUserId),
    fetchAdminOpsFlags(sessionUserId),
    fetchAdminDropsContentLimits(sessionUserId),
  ]);
  return {
    systemHealth,
    maintenance,
    featureFlagsJson: JSON.stringify(flags, null, 2),
    dropsLimitsJson: JSON.stringify(limits, null, 2),
  };
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 14 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  muted: { fontSize: 12, lineHeight: 18 },
  body: { fontSize: 14, fontWeight: '600' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11, fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  jsonInput: {
    marginTop: 10,
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    fontFamily: Platform.OS === 'web' ? 'monospace' : undefined,
  },
  btn: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
