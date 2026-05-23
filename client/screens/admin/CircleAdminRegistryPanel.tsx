import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import {
  fetchAdminCircleRegistry,
  postAdminCircleCertificate,
  putAdminCircleCertificate,
  recomputeAdminCircleMetrics,
  updateAdminCircleRegistry,
  type CircleRegistryBundle,
} from '../../lib/adminApi';

type Colors = {
  text: string;
  muted: string;
  border: string;
  card: string;
  cardSoft: string;
  accent: string;
};

type Props = {
  sessionUserId: string | null;
  circleId: string;
  colors: Colors;
  onSaved?: () => void;
};

const AGE_OPTIONS = ['none', '13+', '16+', '18+'] as const;
const SECURITY_OPTIONS = ['standard', 'elevated', 'verified'] as const;

export default function CircleAdminRegistryPanel({ sessionUserId, circleId, colors, onSaved }: Props) {
  const [bundle, setBundle] = useState<CircleRegistryBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [rulesText, setRulesText] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [ageRestriction, setAgeRestriction] = useState<(typeof AGE_OPTIONS)[number]>('none');
  const [securityOverride, setSecurityOverride] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [platPct, setPlatPct] = useState('50');
  const [adminPct, setAdminPct] = useState('50');

  const load = useCallback(async () => {
    if (!sessionUserId || !circleId) return;
    setLoading(true);
    try {
      const b = await fetchAdminCircleRegistry(sessionUserId, circleId);
      setBundle(b);
      setTitle(b.circle.title || '');
      setSlug(b.circle.slug || '');
      setBannerUrl(b.circle.bannerUrl || '');
      setRulesText(b.circle.rulesText || '');
      setOwnerUserId(b.registry.ownerUserId || '');
      setAgeRestriction((b.registry.ageRestriction as (typeof AGE_OPTIONS)[number]) || 'none');
      setSecurityOverride(b.registry.securityLevelOverride || '');
      if (b.certificate) {
        setPlatPct(String(b.certificate.platformLiabilityPct));
        setAdminPct(String(b.certificate.adminLiabilityPct));
      }
    } catch (e) {
      Alert.alert('Registry load failed', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, circleId]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveRegistry = async () => {
    if (!sessionUserId) return;
    try {
      const b = await updateAdminCircleRegistry(sessionUserId, circleId, {
        title: title.trim(),
        slug: slug.trim(),
        bannerUrl: bannerUrl.trim() || null,
        rulesText: rulesText.trim() || null,
        ownerUserId: ownerUserId.trim() || null,
        ageRestriction,
        securityLevelOverride: securityOverride.trim() || null,
      });
      setBundle(b);
      onSaved?.();
      Alert.alert('Saved', 'Circle registry updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    }
  };

  const approveCert = async () => {
    if (!sessionUserId) return;
    try {
      await postAdminCircleCertificate(sessionUserId, circleId, {
        approve: true,
        reviewNotes: reviewNotes.trim() || undefined,
        platformLiabilityPct: Number(platPct) || 50,
        adminLiabilityPct: Number(adminPct) || 50,
      });
      await load();
      Alert.alert('Certificate', 'Circle certificate approved.');
    } catch (e) {
      Alert.alert('Certificate failed', e instanceof Error ? e.message : String(e));
    }
  };

  const revokeCert = async () => {
    if (!sessionUserId) return;
    try {
      await putAdminCircleCertificate(sessionUserId, circleId, {
        status: 'revoked',
        reviewNotes: reviewNotes.trim() || undefined,
      });
      await load();
      Alert.alert('Certificate', 'Certificate revoked.');
    } catch (e) {
      Alert.alert('Revoke failed', e instanceof Error ? e.message : String(e));
    }
  };

  const recompute = async () => {
    if (!sessionUserId) return;
    try {
      const growth = await recomputeAdminCircleMetrics(sessionUserId, circleId);
      setBundle((prev) => (prev ? { ...prev, growth } : prev));
      Alert.alert('Metrics', `Growth: ${growth.label} (+${growth.members30d} / 30d)`);
    } catch (e) {
      Alert.alert('Metrics failed', e instanceof Error ? e.message : String(e));
    }
  };

  if (loading && !bundle) {
    return <Text style={{ color: colors.muted, marginTop: 12 }}>Loading registry…</Text>;
  }

  const cert = bundle?.certificate;

  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Registry & certificate</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        Auto metrics refresh on load. Override security or edit dossier fields below.
      </Text>

      <TextInput
        placeholder="Title"
        placeholderTextColor={colors.muted}
        value={title}
        onChangeText={setTitle}
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
      />
      <TextInput
        placeholder="Slug"
        placeholderTextColor={colors.muted}
        value={slug}
        onChangeText={setSlug}
        autoCapitalize="none"
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
      />
      <TextInput
        placeholder="Banner URL"
        placeholderTextColor={colors.muted}
        value={bannerUrl}
        onChangeText={setBannerUrl}
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
      />
      <TextInput
        placeholder="About / rules text"
        placeholderTextColor={colors.muted}
        value={rulesText}
        onChangeText={setRulesText}
        multiline
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text, minHeight: 72 }}
      />
      <TextInput
        placeholder="Owner user ID"
        placeholderTextColor={colors.muted}
        value={ownerUserId}
        onChangeText={setOwnerUserId}
        autoCapitalize="none"
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {AGE_OPTIONS.map((opt) => (
          <Pressable
            key={opt}
            onPress={() => setAgeRestriction(opt)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: ageRestriction === opt ? colors.accent : colors.border,
              backgroundColor: ageRestriction === opt ? colors.cardSoft : colors.card,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{opt}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: colors.muted, fontSize: 12 }}>Security override (empty = auto: {bundle?.registry.securityComputed})</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Pressable
          onPress={() => setSecurityOverride('')}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}
        >
          <Text style={{ color: colors.text, fontSize: 12 }}>Auto</Text>
        </Pressable>
        {SECURITY_OPTIONS.map((opt) => (
          <Pressable
            key={opt}
            onPress={() => setSecurityOverride(opt)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: securityOverride === opt ? colors.accent : colors.border,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{opt}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => void saveRegistry()} style={{ backgroundColor: colors.accent, padding: 12, borderRadius: 8, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800' }}>Save registry</Text>
      </Pressable>

      {bundle ? (
        <View style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.cardSoft, gap: 6 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Metrics (auto)</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Growth: {bundle.growth.label} · +{bundle.growth.members7d} (7d) · +{bundle.growth.members30d} (30d) · {bundle.growth.pct30d}%
          </Text>
          <Pressable onPress={() => void recompute()} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Recompute now</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.cardSoft, gap: 8 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>ACO · Circle certificate</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          Status: {cert?.status || 'none'} {cert?.licenseNumber ? `· ${cert.licenseNumber}` : ''}
        </Text>
        <TextInput
          placeholder="Review notes"
          placeholderTextColor={colors.muted}
          value={reviewNotes}
          onChangeText={setReviewNotes}
          style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            placeholder="Platform %"
            placeholderTextColor={colors.muted}
            value={platPct}
            onChangeText={setPlatPct}
            keyboardType="number-pad"
            style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
          />
          <TextInput
            placeholder="Admin %"
            placeholderTextColor={colors.muted}
            value={adminPct}
            onChangeText={setAdminPct}
            keyboardType="number-pad"
            style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text }}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pressable onPress={() => void approveCert()} style={{ backgroundColor: colors.accent, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 }}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Approve certificate</Text>
          </Pressable>
          {cert?.status === 'approved' ? (
            <Pressable onPress={() => void revokeCert()} style={{ backgroundColor: '#b91c1c', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>Revoke</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
