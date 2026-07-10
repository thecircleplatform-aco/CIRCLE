import * as ImagePicker from 'expo-image-picker';
import { Briefcase, User } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { ShellTheme } from '../../lib/shellTheme';
import {
  createCreatorStudioCircle,
  deleteCreatorStudioApplication,
  fetchCreatorStudioCircles,
  fetchCreatorStudioPortal,
  saveCreatorStudioDraft,
  submitCreatorStudioFinal,
  type CreatorStudioPayload,
  type CreatorStudioApplication,
  type CreatorStudioCircle,
} from '../../lib/creatorStudioApi';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { compressAndUploadPickedImage } from '../../lib/imageSend';

type Props = {
  userId: string;
  theme: ShellTheme;
  onBack: () => void;
  /** When true, hides back row (used inside You profile shell). */
  embedded?: boolean;
};

const PURPOSE_USE_OPTIONS = [
  { value: 'personal', label: 'Personal Use', blurb: 'Creator, hobby, or friend communities.' },
  { value: 'business', label: 'Business Use', blurb: 'Company, startup, agency, school, or nonprofit.' },
] as const;

const ORG_STAGE_OPTIONS = [
  { value: 'idea', label: 'Idea' },
  { value: 'early', label: 'Early' },
  { value: 'growth', label: 'Growth' },
  { value: 'established', label: 'Established' },
  { value: 'n_a', label: 'N/A' },
] as const;

const CADENCE_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom' },
] as const;

const MODERATION_STYLE_OPTIONS = [
  { value: 'strict', label: 'Strict' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'light', label: 'Light' },
] as const;

const COUNTRY_OPTIONS = [
  'Sri Lanka',
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'United Arab Emirates',
  'Singapore',
  'Germany',
  'France',
  'Other',
] as const;

export default function CreatorStudioScreen({ userId, theme, onBack, embedded = false }: Props) {
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [canOpen, setCanOpen] = useState(false);
  const [application, setApplication] = useState<CreatorStudioApplication | null>(null);
  const [circles, setCircles] = useState<CreatorStudioCircle[]>([]);
  const [wizardStep, setWizardStep] = useState(1);
  const [statusTimeline, setStatusTimeline] = useState<Array<{ at: number; status: string; action: string }>>([]);
  const [editingTimelineKey, setEditingTimelineKey] = useState<string | null>(null);
  const [editingTimelineAction, setEditingTimelineAction] = useState('');
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [showSubmitCelebration, setShowSubmitCelebration] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [payload, setPayload] = useState<CreatorStudioPayload>({
    purpose: { useType: '' },
    identity: { fullName: '', email: '', creatorTagline: '' },
    portfolio: { portfolioUrl: '', motivation: '', experience: '' },
    branding: { logoUrl: '', bannerUrl: '', pitchDeckUrl: '' },
    circlePlan: { plannedCircleName: '', plannedCircleNiche: '', plannedMemberRange: '', growthPlan: '' },
    teamPlan: { expectedAdminCount: 1, rolesExpectation: '' },
    monetization: { revenueModels: [], adRevenuePreference: '', notes: '' },
    classification: { circleType: '', country: 'Sri Lanka', operatingRegion: '', primaryLanguage: '' },
    intent: { purposeStatement: '', primaryOutcomes: [], targetAudience: '', memberExclusions: '' },
    organizationProfile: {
      orgName: '',
      websiteUrl: '',
      linkedinUrl: '',
      industryTags: [],
      orgStage: '',
      orgSize: '',
    },
    programPlan: { contentFormats: [], cadence: '', launchPlan30d: '' },
    governance: { adminStructure: '', moderationStyle: '', escalationPolicy: '' },
    growthMetrics: { goal30d: '', goal90d: '', activationPlan: '', qualitySignals: [] },
    verification: { proofLinks: [], approvalJustification: '' },
  });
  const [newCircleTitle, setNewCircleTitle] = useState('');
  const stepTransition = useRef(new Animated.Value(1)).current;
  const celebrationScale = useRef(new Animated.Value(0.82)).current;
  const celebrationOpacity = useRef(new Animated.Value(0)).current;
  const celebrationRingScale = useRef(new Animated.Value(0.4)).current;
  const celebrationRingOpacity = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const portal = await fetchCreatorStudioPortal(userId);
      setApplication(portal.application);
      setCanOpen(portal.canOpenStudio);
      setWizardStep(Math.max(1, Math.min(6, Number(portal.portal?.onboardingStep || 1))));
      setStatusTimeline(Array.isArray(portal.portal?.timeline) ? portal.portal.timeline : []);
      if (portal.portal?.latestPayload) setPayload(portal.portal.latestPayload);
      if (portal.canOpenStudio) {
        setCircles(await fetchCreatorStudioCircles(userId));
      } else {
        setCircles([]);
      }
    } catch (e) {
      Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Could not load Creator Studio.'));
    } finally {
      setBusy(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const validateStep = useCallback(
    (step: number): boolean => {
      const useType = payload.purpose.useType;
      if (step === 1 && !useType) return false;
      if (step === 2 && (!payload.identity.fullName.trim() || !payload.identity.email.trim() || !payload.intent.purposeStatement.trim()))
        return false;
      if (step === 3 && useType === 'business' && (!payload.organizationProfile.orgName?.trim() || (!payload.organizationProfile.websiteUrl?.trim() && !payload.organizationProfile.linkedinUrl?.trim()) || !payload.organizationProfile.orgStage?.trim()))
        return false;
      if (step === 4 && (!payload.intent.targetAudience.trim() || !payload.programPlan.cadence?.trim())) return false;
      if (step === 4 && useType === 'business' && !payload.growthMetrics.goal30d?.trim()) return false;
      if (step === 5 && !payload.governance.moderationStyle?.trim()) return false;
      if (step === 5 && useType === 'business' && !payload.governance.adminStructure?.trim()) return false;
      if (step === 6 && useType === 'business' && !payload.verification.approvalJustification?.trim()) return false;
      return true;
    },
    [payload]
  );

  const saveStep = useCallback(
    async (step: number) => {
      if (!validateStep(step)) {
        Alert.alert('Creator Studio', 'Please complete required fields before continuing.');
        return false;
      }
      setSaving(true);
      try {
        const next = await saveCreatorStudioDraft(userId, { step, payload });
        setApplication(next);
        return true;
      } catch (e) {
        Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Could not save draft.'));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [payload, userId, validateStep]
  );

  const submitForm = useCallback(async () => {
    const ok = await saveStep(6);
    if (!ok) {
      return;
    }
    setSaving(true);
    try {
      const next = await submitCreatorStudioFinal(userId);
      setApplication(next);
      Alert.alert('Creator Studio', 'Application submitted.');
      setShowSubmitCelebration(true);
      celebrationScale.setValue(0.82);
      celebrationOpacity.setValue(0);
      celebrationRingScale.setValue(0.4);
      celebrationRingOpacity.setValue(0);
      Animated.sequence([
        Animated.parallel([
          Animated.timing(celebrationRingScale, {
            toValue: 1.35,
            duration: 520,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.timing(celebrationRingOpacity, {
              toValue: 0.32,
              duration: 150,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(celebrationRingOpacity, {
              toValue: 0,
              duration: 360,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
        Animated.parallel([
          Animated.timing(celebrationScale, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: true,
          }),
          Animated.timing(celebrationOpacity, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(900),
        Animated.timing(celebrationOpacity, {
          toValue: 0,
          duration: 260,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => setShowSubmitCelebration(false));
    } catch (e) {
      Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Could not submit application.'));
    } finally {
      setSaving(false);
    }
  }, [celebrationOpacity, celebrationRingOpacity, celebrationRingScale, celebrationScale, saveStep, userId]);

  const pickAndUpload = useCallback(
    async (target: 'logoUrl' | 'bannerUrl') => {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const aspect: [number, number] = target === 'bannerUrl' ? [16, 9] : [1, 1];
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect,
        quality: 0.92,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setSaving(true);
      try {
        const uploaded = await compressAndUploadPickedImage(
          asset.uri,
          asset.width || (target === 'bannerUrl' ? 1600 : 800),
          asset.height || (target === 'bannerUrl' ? 900 : 800)
        );
        setPayload((prev) => ({ ...prev, branding: { ...prev.branding, [target]: uploaded.publicUrl } }));
      } catch (e) {
        Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Could not upload image.'));
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const createCircle = useCallback(async () => {
    if (!newCircleTitle.trim()) return;
    setSaving(true);
    try {
      await createCreatorStudioCircle(userId, { title: newCircleTitle.trim() });
      setNewCircleTitle('');
      setCircles(await fetchCreatorStudioCircles(userId));
    } catch (e) {
      Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Could not create circle.'));
    } finally {
      setSaving(false);
    }
  }, [newCircleTitle, userId]);

  const deleteTimelineItem = useCallback((key: string) => {
    void key;
  }, []);

  const startEditTimelineItem = useCallback((key: string, action: string) => {
    void key;
    void action;
    setWizardStep(1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    Alert.alert('Creator Studio', 'You can now edit the full form from Step 1.');
  }, []);

  const saveEditTimelineItem = useCallback((key: string) => {
    const nextAction = editingTimelineAction.trim();
    if (!nextAction) return;
    setStatusTimeline((prev) =>
      prev.map((ev) => (`${ev.at}-${ev.action}` === key ? { ...ev, action: nextAction } : ev))
    );
    setEditingTimelineKey(null);
    setEditingTimelineAction('');
  }, [editingTimelineAction]);

  const deleteWholeApplication = useCallback(() => {
    setConfirmDeleteOpen(true);
  }, []);

  const confirmDeleteApplication = useCallback(async () => {
    try {
      await deleteCreatorStudioApplication(userId);
      setConfirmDeleteOpen(false);
      await load();
      Alert.alert('Creator Studio', 'Application deleted.');
    } catch (e) {
      setConfirmDeleteOpen(false);
      Alert.alert('Creator Studio', humanizeCircleFetchError(e, () => 'Delete not allowed. 6-hour window may have passed.'));
    }
  }, [load, userId]);

  const stepTitle = useMemo(
    () =>
      ({
        1: 'Intended Circle Use',
        2: 'Identity + Purpose',
        3: 'Organization Profile',
        4: 'Program & Growth Plan',
        5: 'Governance & Safety',
        6: 'Community Launch + Verification',
      }[wizardStep] || 'Identity'),
    [wizardStep]
  );
  const stepSubtitle = useMemo(
    () =>
      ({
        1: 'Choose intended circle use. This is required.',
        2: 'Provide your profile and formal purpose statement.',
        3: 'Add organization credibility and profile links.',
        4: 'Explain content cadence and measurable goals.',
        5: 'Describe moderation and governance readiness.',
        6: 'Describe how your circle chat community will launch and be trusted.',
      }[wizardStep] || ''),
    [wizardStep]
  );
  const progressPct = useMemo(() => Math.round((wizardStep / 6) * 100), [wizardStep]);
  const statusTone = useMemo(() => {
    const status = application?.status || 'pending';
    if (status === 'approved') return { bg: 'rgba(16,185,129,0.16)', fg: '#059669' };
    if (status === 'rejected') return { bg: 'rgba(239,68,68,0.14)', fg: '#dc2626' };
    return { bg: 'rgba(59,130,246,0.14)', fg: '#2563eb' };
  }, [application?.status]);

  useEffect(() => {
    stepTransition.setValue(0);
    Animated.timing(stepTransition, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [stepTransition, wizardStep]);

  if (busy) {
    return (
      <View style={[styles.center, { backgroundColor: settingsPageBackground(theme.mode) }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: settingsPageBackground(theme.mode) }}>
    <ScrollView ref={scrollRef} style={{ flex: 1, backgroundColor: settingsPageBackground(theme.mode) }} contentContainerStyle={styles.wrap}>
      {!embedded ? (
        <View style={styles.topRow}>
          <Pressable onPress={onBack} style={({ pressed }) => [styles.backBtn, styles.sideSlot, pressed && { opacity: 0.8 }]}>
            <Text style={{ color: theme.accent, fontWeight: '700' }}>{'< Back'}</Text>
          </Pressable>
          <View style={styles.topTitleWrap}>
            <Text style={styles.topTitle}>
              <Text style={{ color: theme.text }}>Creator </Text>
              <Text style={{ color: theme.accent }}>Studio</Text>
            </Text>
          </View>
          {!canOpen ? (
            <View style={styles.sideSlot}>
              <Text style={[styles.topStep, { color: theme.textMuted }]}>{`Step ${wizardStep} · ${progressPct}%`}</Text>
            </View>
          ) : (
            <View style={styles.sideSlot} />
          )}
        </View>
      ) : (
        <View style={styles.topRow}>
          <View style={styles.topTitleWrap}>
            <Text style={styles.topTitle}>
              <Text style={{ color: theme.text }}>Creator </Text>
              <Text style={{ color: theme.accent }}>Studio</Text>
            </Text>
          </View>
          {!canOpen ? (
            <View style={styles.sideSlot}>
              <Text style={[styles.topStep, { color: theme.textMuted }]}>{`Step ${wizardStep} · ${progressPct}%`}</Text>
            </View>
          ) : (
            <View style={styles.sideSlot} />
          )}
        </View>
      )}
      {!canOpen ? (
        <View style={[styles.topProgressTrack, { backgroundColor: theme.borderSubtle }]}>
          <View style={[styles.progressFill, { backgroundColor: theme.accent, width: `${progressPct}%` }]} />
        </View>
      ) : null}
      <View style={styles.hero}>
        <View style={[styles.statusChip, { backgroundColor: statusTone.bg }]}>
          <Text style={[styles.statusText, { color: statusTone.fg }]}>
            {(application?.status || 'pending').toUpperCase()}
          </Text>
        </View>
      </View>

      {!canOpen ? (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle, shadowColor: '#000' }]}>
          <View style={styles.progressWrap}>
            <Text style={[styles.stepTitle, { color: theme.text }]}>{stepTitle}</Text>
            {wizardStep !== 1 ? <Text style={[styles.stepSub, { color: theme.textMuted }]}>{stepSubtitle}</Text> : null}
          </View>
          <Animated.View
            style={{
              opacity: stepTransition,
              transform: [
                {
                  translateY: stepTransition.interpolate({
                    inputRange: [0, 1],
                    outputRange: [8, 0],
                  }),
                },
              ],
            }}
          >
          {wizardStep === 1 ? (
            <>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Required</Text>
              <View style={styles.choiceColumn}>
                {PURPOSE_USE_OPTIONS.map((opt) => {
                  const selected = payload.purpose.useType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        setPayload((p) => ({
                          ...p,
                          purpose: { useType: opt.value },
                          classification: {
                            ...p.classification,
                            circleType: opt.value === 'business' ? 'business' : 'personal',
                          },
                        }))
                      }
                      style={[
                        styles.mainChoiceBtn,
                        { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
                        selected && { borderColor: theme.accent, backgroundColor: `${theme.accent}22` },
                      ]}
                    >
                      <View style={[styles.mainChoiceIconWrap, { backgroundColor: selected ? `${theme.accent}22` : 'rgba(15,23,42,0.06)' }]}>
                        {opt.value === 'personal' ? (
                          <User size={18} color={selected ? theme.accent : theme.textMuted} strokeWidth={2.1} />
                        ) : (
                          <Briefcase size={18} color={selected ? theme.accent : theme.textMuted} strokeWidth={2.1} />
                        )}
                      </View>
                      <View style={styles.mainChoiceTextWrap}>
                        <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: '800', fontSize: 16 }}>
                          {opt.label}
                        </Text>
                        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 1 }}>{opt.blurb}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
          {wizardStep === 2 ? (
            <>
              <TextInput value={payload.identity.fullName} onChangeText={(v) => setPayload((p) => ({ ...p, identity: { ...p.identity, fullName: v } }))} placeholder="Full name" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <TextInput value={payload.identity.email} onChangeText={(v) => setPayload((p) => ({ ...p, identity: { ...p.identity, email: v } }))} placeholder="Email" autoCapitalize="none" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <TextInput value={payload.identity.creatorTagline || ''} onChangeText={(v) => setPayload((p) => ({ ...p, identity: { ...p.identity, creatorTagline: v } }))} placeholder="Creator tagline (optional)" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Country</Text>
              <View style={styles.countryDropdownWrap}>
                <Pressable
                  onPress={() => setCountryDropdownOpen((v) => !v)}
                  style={[styles.countryTrigger, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{payload.classification.country || 'Sri Lanka'}</Text>
                  <Text style={{ color: theme.textMuted, fontWeight: '700' }}>{countryDropdownOpen ? '▲' : '▼'}</Text>
                </Pressable>
                {countryDropdownOpen ? (
                  <View style={[styles.countryMenu, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
                    {COUNTRY_OPTIONS.map((opt) => {
                      const selected = (payload.classification.country || '') === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() => {
                            setPayload((p) => ({
                              ...p,
                              classification: { ...p.classification, country: opt },
                            }));
                            setCountryDropdownOpen(false);
                          }}
                          style={[
                            styles.countryItem,
                            selected && { backgroundColor: `${theme.accent}14` },
                          ]}
                        >
                          <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: selected ? '800' : '600' }}>
                            {opt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
              {payload.classification.country === 'Other' ? (
                <TextInput
                  value={payload.classification.country === 'Other' ? payload.classification.operatingRegion : ''}
                  onChangeText={(v) =>
                    setPayload((p) => ({
                      ...p,
                      classification: { ...p.classification, country: 'Other', operatingRegion: v },
                    }))
                  }
                  placeholder="Enter country"
                  style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]}
                  placeholderTextColor={theme.textMuted}
                />
              ) : null}
              <TextInput value={payload.intent.purposeStatement} onChangeText={(v) => setPayload((p) => ({ ...p, intent: { ...p.intent, purposeStatement: v }, portfolio: { ...p.portfolio, motivation: v } }))} placeholder="Purpose statement: what is this circle for?" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <TextInput value={payload.classification.operatingRegion || ''} onChangeText={(v) => setPayload((p) => ({ ...p, classification: { ...p.classification, operatingRegion: v } }))} placeholder="Operating region" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
            </>
          ) : null}
          {wizardStep === 3 ? (
            <>
              {payload.purpose.useType === 'business' ? (
                <>
                  <TextInput value={payload.organizationProfile.orgName || ''} onChangeText={(v) => setPayload((p) => ({ ...p, organizationProfile: { ...p.organizationProfile, orgName: v } }))} placeholder="Organization / company name (required)" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
                  <TextInput value={payload.organizationProfile.websiteUrl || ''} onChangeText={(v) => setPayload((p) => ({ ...p, organizationProfile: { ...p.organizationProfile, websiteUrl: v } }))} placeholder="Website URL (required for business if no LinkedIn)" autoCapitalize="none" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
                  <TextInput value={payload.organizationProfile.linkedinUrl || ''} onChangeText={(v) => setPayload((p) => ({ ...p, organizationProfile: { ...p.organizationProfile, linkedinUrl: v } }))} placeholder="LinkedIn / official social URL" autoCapitalize="none" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
                  <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Organization Stage (Required)</Text>
                  <View style={styles.choiceWrap}>
                    {ORG_STAGE_OPTIONS.map((opt) => {
                      const selected = payload.organizationProfile.orgStage === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() =>
                            setPayload((p) => ({
                              ...p,
                              organizationProfile: { ...p.organizationProfile, orgStage: opt.value },
                            }))
                          }
                          style={[
                            styles.choiceChip,
                            { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
                            selected && { borderColor: theme.accent, backgroundColor: `${theme.accent}22` },
                          ]}
                        >
                          <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: '700', fontSize: 12 }}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <Text style={[styles.sub, { color: theme.textMuted, marginBottom: 8 }]}>
                  Personal use selected: organization details are optional.
                </Text>
              )}
              <View style={[styles.mediaCard, { borderColor: theme.borderSubtle }]}>
                <Text style={[styles.mediaTitle, { color: theme.text }]}>Logo (1:1)</Text>
                <Text style={[styles.mediaSub, { color: theme.textMuted }]}>Used in compact list and card previews.</Text>
                <Pressable
                  onPress={() => void pickAndUpload('logoUrl')}
                  style={[styles.ghostBtn, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {payload.branding.logoUrl ? 'Replace logo' : 'Upload logo'}
                  </Text>
                </Pressable>
                {payload.branding.logoUrl ? <Image source={{ uri: payload.branding.logoUrl }} style={styles.logoPreview} /> : null}
              </View>

              <View style={[styles.mediaCard, { borderColor: theme.borderSubtle }]}>
                <Text style={[styles.mediaTitle, { color: theme.text }]}>Banner (16:9)</Text>
                <Text style={[styles.mediaSub, { color: theme.textMuted }]}>Used in discover and profile hero placements.</Text>
                <Pressable
                  onPress={() => void pickAndUpload('bannerUrl')}
                  style={[styles.ghostBtn, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {payload.branding.bannerUrl ? 'Replace banner' : 'Upload banner'}
                  </Text>
                </Pressable>
                {payload.branding.bannerUrl ? <Image source={{ uri: payload.branding.bannerUrl }} style={styles.bannerPreview} /> : null}
              </View>

              <TextInput value={payload.branding.pitchDeckUrl || ''} onChangeText={(v) => setPayload((p) => ({ ...p, branding: { ...p.branding, pitchDeckUrl: v } }))} placeholder="Pitch deck URL (optional)" autoCapitalize="none" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
            </>
          ) : null}
          {wizardStep === 4 ? (
            <>
              <TextInput value={payload.intent.targetAudience} onChangeText={(v) => setPayload((p) => ({ ...p, intent: { ...p.intent, targetAudience: v } }))} placeholder="Target audience / ideal member profile (required)" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Content Cadence</Text>
              <View style={styles.choiceWrap}>
                {CADENCE_OPTIONS.map((opt) => {
                  const selected = payload.programPlan.cadence === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        setPayload((p) => ({
                          ...p,
                          programPlan: { ...p.programPlan, cadence: opt.value },
                        }))
                      }
                      style={[
                        styles.choiceChip,
                        { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
                        selected && { borderColor: theme.accent, backgroundColor: `${theme.accent}22` },
                      ]}
                    >
                      <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: '700', fontSize: 12 }}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {payload.purpose.useType === 'business' ? (
                <>
                  <TextInput value={payload.growthMetrics.goal30d || ''} onChangeText={(v) => setPayload((p) => ({ ...p, growthMetrics: { ...p.growthMetrics, goal30d: v } }))} placeholder="First 30-day success goal (required for business)" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
                  <TextInput value={payload.growthMetrics.goal90d || ''} onChangeText={(v) => setPayload((p) => ({ ...p, growthMetrics: { ...p.growthMetrics, goal90d: v } }))} placeholder="First 90-day success goal" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
                </>
              ) : null}
            </>
          ) : null}
          {wizardStep === 5 ? (
            <>
              <TextInput value={String(payload.teamPlan.expectedAdminCount || 1)} onChangeText={(v) => setPayload((p) => ({ ...p, teamPlan: { ...p.teamPlan, expectedAdminCount: Math.max(1, Number(v) || 1) } }))} placeholder="Expected admin count" keyboardType="number-pad" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              {payload.purpose.useType === 'business' ? (
                <TextInput value={payload.governance.adminStructure || ''} onChangeText={(v) => setPayload((p) => ({ ...p, governance: { ...p.governance, adminStructure: v }, teamPlan: { ...p.teamPlan, rolesExpectation: v } }))} placeholder="Admin structure and role expectations (required for business)" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              ) : null}
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Moderation Style</Text>
              <View style={styles.choiceWrap}>
                {MODERATION_STYLE_OPTIONS.map((opt) => {
                  const selected = payload.governance.moderationStyle === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        setPayload((p) => ({
                          ...p,
                          governance: { ...p.governance, moderationStyle: opt.value },
                        }))
                      }
                      style={[
                        styles.choiceChip,
                        { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
                        selected && { borderColor: theme.accent, backgroundColor: `${theme.accent}22` },
                      ]}
                    >
                      <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: '700', fontSize: 12 }}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput value={payload.governance.escalationPolicy || ''} onChangeText={(v) => setPayload((p) => ({ ...p, governance: { ...p.governance, escalationPolicy: v } }))} placeholder="Trust & safety escalation policy" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
            </>
          ) : null}
          {wizardStep === 6 ? (
            <>
              <TextInput value={(payload.monetization.revenueModels || []).join(', ')} onChangeText={(v) => setPayload((p) => ({ ...p, monetization: { ...p.monetization, revenueModels: v.split(',').map((s) => s.trim()).filter(Boolean) } }))} placeholder="Revenue models (comma separated)" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <TextInput value={payload.monetization.adRevenuePreference || ''} onChangeText={(v) => setPayload((p) => ({ ...p, monetization: { ...p.monetization, adRevenuePreference: v } }))} placeholder="Community style (e.g. Hatchcore, study chat, fandom)" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              <TextInput value={(payload.verification.proofLinks || []).join(', ')} onChangeText={(v) => setPayload((p) => ({ ...p, verification: { ...p.verification, proofLinks: v.split(',').map((s) => s.trim()).filter(Boolean) } }))} placeholder="Reference links for your circle chat concept (optional)" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              {payload.purpose.useType === 'business' ? (
                <TextInput value={payload.verification.approvalJustification || ''} onChangeText={(v) => setPayload((p) => ({ ...p, verification: { ...p.verification, approvalJustification: v } }))} placeholder="Business justification for approval (required)" multiline style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
              ) : null}
            </>
          ) : null}
          </Animated.View>
          <View style={styles.rowBtns}>
            <Pressable onPress={() => setWizardStep((s) => Math.max(1, s - 1))} disabled={wizardStep <= 1} style={({ pressed }) => [styles.secondaryBtn, { borderColor: theme.borderSubtle }, pressed && { opacity: 0.9 }, wizardStep <= 1 && { opacity: 0.5 }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>Back</Text>
            </Pressable>
            {wizardStep < 6 ? (
              <Pressable onPress={() => void (async () => { const ok = await saveStep(wizardStep); if (ok) setWizardStep((s) => Math.min(6, s + 1)); })()} disabled={saving} style={({ pressed }) => [styles.primaryBtn, { backgroundColor: theme.accent }, pressed && { opacity: 0.9 }, saving && { opacity: 0.6 }]}>
                <Text style={{ color: theme.accentFg, fontWeight: '700' }}>{saving ? 'Saving...' : 'Save & Next'}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => void submitForm()} disabled={saving} style={({ pressed }) => [styles.primaryBtn, { backgroundColor: theme.accent }, pressed && { opacity: 0.9 }, saving && { opacity: 0.6 }]}>
                <Text style={{ color: theme.accentFg, fontWeight: '700' }}>{saving ? 'Submitting...' : 'Submit application'}</Text>
              </Pressable>
            )}
          </View>
          {!!statusTimeline.length ? (
            <View style={styles.timelineWrap}>
              <Text style={[styles.timelineTitle, { color: theme.text }]}>Application Timeline</Text>
              {statusTimeline.slice(0, 4).map((ev) => (
                <View key={`${ev.at}-${ev.action}`} style={[styles.timelineRow, { borderColor: theme.borderSubtle }]}>
                  {editingTimelineKey === `${ev.at}-${ev.action}` ? (
                    <>
                      <TextInput
                        value={editingTimelineAction}
                        onChangeText={setEditingTimelineAction}
                        placeholder="Edit timeline action"
                        style={[styles.timelineInput, { color: theme.text, borderColor: theme.borderSubtle }]}
                        placeholderTextColor={theme.textMuted}
                      />
                      <View style={styles.timelineActions}>
                        <Pressable
                          onPress={() => saveEditTimelineItem(`${ev.at}-${ev.action}`)}
                          style={[styles.timelineBtn, { borderColor: theme.borderSubtle }]}
                        >
                          <Text style={{ color: theme.accent, fontWeight: '700' }}>Save</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setEditingTimelineKey(null);
                            setEditingTimelineAction('');
                          }}
                          style={[styles.timelineBtn, { borderColor: theme.borderSubtle }]}
                        >
                          <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text>
                        </Pressable>
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={styles.timelineHeaderRow}>
                        <View style={styles.timelineHeaderMeta}>
                          <Text style={[styles.timelineMain, { color: theme.text }]}>{`${ev.status.toUpperCase()} • ${ev.action}`}</Text>
                          <Text style={[styles.timelineAt, { color: theme.textMuted }]}>{new Date(ev.at).toLocaleString()}</Text>
                        </View>
                        <View style={styles.timelineActionsInline}>
                          <Pressable
                            onPress={() => startEditTimelineItem(`${ev.at}-${ev.action}`, ev.action)}
                            style={[styles.timelineBtn, { borderColor: theme.borderSubtle }]}
                          >
                            <Text style={{ color: theme.accent, fontWeight: '700' }}>Edit Form</Text>
                          </Pressable>
                          <Pressable
                            onPress={deleteWholeApplication}
                            style={[styles.timelineBtn, { borderColor: theme.borderSubtle }]}
                          >
                            <Text style={{ color: '#dc2626', fontWeight: '700' }}>Delete (6h)</Text>
                          </Pressable>
                        </View>
                      </View>
                    </>
                  )}
                </View>
              ))}
            </View>
          ) : null}
          {application?.status === 'rejected' && application?.reviewNote ? (
            <View style={[styles.reviewBox, { borderColor: '#fecaca', backgroundColor: '#fff1f2' }]}>
              <Text style={styles.reviewTitle}>Reviewer note</Text>
              <Text style={styles.reviewBody}>{application.reviewNote}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle, shadowColor: '#000' }]}>
          <View style={[styles.approvedBadge, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>APPROVED CREATOR</Text>
          </View>
          <Text style={[styles.sub, { color: theme.textMuted }]}>Create circles and manage your assigned circles.</Text>
          <TextInput value={newCircleTitle} onChangeText={setNewCircleTitle} placeholder="New circle title" style={[styles.input, { color: theme.text, borderColor: theme.borderSubtle }]} placeholderTextColor={theme.textMuted} />
          <Pressable onPress={() => void createCircle()} disabled={saving || !newCircleTitle.trim()} style={({ pressed }) => [styles.primaryBtn, { backgroundColor: theme.accent }, pressed && { opacity: 0.9 }, (saving || !newCircleTitle.trim()) && { opacity: 0.6 }]}>
            <Text style={{ color: theme.accentFg, fontWeight: '700' }}>{saving ? 'Creating...' : 'Create circle'}</Text>
          </Pressable>
          <View style={styles.listWrap}>
            {!circles.length ? (
              <View style={[styles.emptyState, { borderColor: theme.borderSubtle }]}>
                <Text style={{ color: theme.textMuted }}>No assigned circles yet.</Text>
              </View>
            ) : (
              circles.map((c) => (
                <View key={c.id} style={[styles.circleRow, { borderColor: theme.borderSubtle }]}>
                  <View style={styles.circleMeta}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{c.title}</Text>
                    <Text style={{ color: theme.textMuted }}>{`/${c.slug}`}</Text>
                  </View>
                  <Text style={[styles.circleBadge, { color: theme.accent }]}>Assigned</Text>
                </View>
              ))
            )}
          </View>
          <Text style={[styles.sub, { color: theme.textMuted, marginTop: 12 }]}>
            Publish games, tools, and assets to Creator Mart when the Mart tab launches — coming soon.
          </Text>
        </View>
      )}
    </ScrollView>
    {showSubmitCelebration ? (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.celebrationOverlay,
          {
            opacity: celebrationOpacity,
            transform: [{ scale: celebrationScale }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.celebrationRing,
            {
              borderColor: theme.accent,
              opacity: celebrationRingOpacity,
              transform: [{ scale: celebrationRingScale }],
            },
          ]}
        />
        <View style={[styles.celebrationCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
          <Text style={[styles.celebrationTitle, { color: theme.accent }]}>Application Sent</Text>
          <Text style={[styles.celebrationBody, { color: theme.text }]}>Your circle community proposal is now in review.</Text>
        </View>
      </Animated.View>
    ) : null}
    {confirmDeleteOpen ? (
      <View style={styles.confirmOverlay}>
        <View style={[styles.confirmCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
          <Text style={[styles.confirmTitle, { color: theme.text }]}>Delete application?</Text>
          <Text style={[styles.confirmBody, { color: theme.textMuted }]}>
            This is permanent and only allowed within 6 hours from creation.
          </Text>
          <View style={styles.confirmActions}>
            <Pressable
              onPress={() => setConfirmDeleteOpen(false)}
              style={[styles.confirmBtn, { borderColor: theme.borderSubtle }]}
            >
              <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void confirmDeleteApplication()}
              style={[styles.confirmBtn, { borderColor: '#fecaca', backgroundColor: '#fff1f2' }]}
            >
              <Text style={{ color: '#dc2626', fontWeight: '800' }}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </View>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 12, gap: 10, paddingBottom: 92 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sideSlot: { width: 92 },
  topTitleWrap: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.2 },
  backBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  topStep: { fontSize: 12, fontWeight: '700', textAlign: 'right' },
  topProgressTrack: { height: 5, borderRadius: 999, overflow: 'hidden', marginTop: 0 },
  hero: { marginBottom: 2, minHeight: 20, justifyContent: 'center' },
  sectionLabel: { fontSize: 12, fontWeight: '800', marginBottom: 4, marginTop: 1 },
  choiceColumn: { gap: 8, marginBottom: 8 },
  choiceCard: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  mainChoiceBtn: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 72,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  mainChoiceIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  mainChoiceTextWrap: { flex: 1 },
  countryDropdownWrap: { marginBottom: 8 },
  countryTrigger: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 42,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countryMenu: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  countryItem: {
    minHeight: 38,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  choiceChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sub: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 2,
  },
  statusChip: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: '900' },
  progressWrap: { marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 999 },
  stepTitle: { marginTop: 8, fontSize: 18, fontWeight: '900', letterSpacing: -0.15 },
  stepSub: { marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8, fontSize: 15 },
  textArea: { minHeight: 86, textAlignVertical: 'top' },
  rowBtns: { flexDirection: 'row', gap: 8, marginTop: 2 },
  primaryBtn: { minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4, flex: 1 },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    borderWidth: 1,
    paddingHorizontal: 12,
    flex: 1,
  },
  ghostBtn: {
    minHeight: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginTop: 8,
    marginBottom: 8,
  },
  mediaCard: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 10 },
  mediaTitle: { fontSize: 14, fontWeight: '800' },
  mediaSub: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  logoPreview: { width: 84, height: 84, borderRadius: 14, marginTop: 6, marginBottom: 2 },
  bannerPreview: { width: '100%', height: 140, borderRadius: 12, marginTop: 6, marginBottom: 2 },
  listWrap: { marginTop: 12, gap: 8 },
  timelineWrap: { marginTop: 14, gap: 8 },
  timelineTitle: { fontSize: 13, fontWeight: '800' },
  timelineRow: { borderWidth: 1, borderRadius: 10, padding: 10 },
  timelineHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  timelineHeaderMeta: { flex: 1 },
  timelineMain: { fontSize: 12, fontWeight: '800' },
  timelineAt: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  timelineActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  timelineActionsInline: { flexDirection: 'row', gap: 8 },
  timelineBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  timelineInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  reviewBox: { marginTop: 10, borderWidth: 1, borderRadius: 10, padding: 10 },
  reviewTitle: { fontSize: 13, fontWeight: '900', color: '#be123c' },
  reviewBody: { marginTop: 4, fontSize: 13, lineHeight: 18, color: '#881337', fontWeight: '600' },
  approvedBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginBottom: 8 },
  emptyState: { borderWidth: 1, borderRadius: 10, padding: 12, alignItems: 'center' },
  circleRow: { borderWidth: 1, borderRadius: 10, padding: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  circleMeta: { flex: 1, gap: 1 },
  circleBadge: { fontSize: 12, fontWeight: '800', marginLeft: 8 },
  celebrationOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  celebrationCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  celebrationRing: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 999,
    borderWidth: 8,
  },
  celebrationTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.2 },
  celebrationBody: { marginTop: 4, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  confirmOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2,6,23,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  confirmTitle: { fontSize: 17, fontWeight: '900' },
  confirmBody: { marginTop: 4, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  confirmBtn: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
