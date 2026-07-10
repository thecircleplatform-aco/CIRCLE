import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, Circle, X } from 'lucide-react-native';

import { CircleStudioWizardCountdownPanel } from './CircleStudioWizardCountdownPanel';
import { CircleStudioWizardProgressPanel } from './CircleStudioWizardProgressPanel';
import {
  getWizardProgressFields,
  publicWizardCountdownMs,
  type PublicCircleWizardState,
} from '../../lib/circleStudioPublicWizard';

type Props = {
  visible: boolean;
  state: PublicCircleWizardState;
  darkMode?: boolean;
  onClose: () => void;
};

type ProcessStep = {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  active: boolean;
};

function buildProcessSteps(state: PublicCircleWizardState, remainingMs: number): ProcessStep[] {
  const approved = state.step === 'approved' || state.step === 'dashboard';
  const pending = state.step === 'pending';
  const m = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(m / 60);
  const secs = m % 60;
  const timer = `${mins}:${secs.toString().padStart(2, '0')}`;

  return [
    {
      id: 'submit',
      label: 'Application submitted',
      detail: state.submittedAt
        ? new Date(state.submittedAt).toLocaleString()
        : 'Your public Circle details were sent to review.',
      done: true,
      active: false,
    },
    {
      id: 'review',
      label: 'Circle review',
      detail: pending
        ? `Ghost + policy checks running · ${timer} remaining`
        : approved
          ? 'Review completed successfully.'
          : 'Waiting to start review.',
      done: approved,
      active: pending,
    },
    {
      id: 'cert',
      label: 'Release certificate',
      detail: approved
        ? `Certificate issued for @${state.slug}.circle`
        : 'Issued after review passes.',
      done: approved,
      active: false,
    },
    {
      id: 'dash',
      label: 'Founder dashboard',
      detail:
        state.step === 'dashboard'
          ? 'Dashboard is live — manage members and settings.'
          : 'Opens when you accept the certificate.',
      done: state.step === 'dashboard',
      active: state.step === 'approved',
    },
  ];
}

export function CircleStudioApplicationSheet({ visible, state, darkMode = false, onClose }: Props) {
  const [remaining, setRemaining] = useState(() => publicWizardCountdownMs(state));
  const sheet = darkMode ? '#1c1c1e' : '#ffffff';
  const ink = darkMode ? '#f1f5f9' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)';
  const doneColor = '#22c55e';
  const fields = getWizardProgressFields(state);
  const steps = buildProcessSteps(state, remaining);

  useEffect(() => {
    if (!visible) return undefined;
    const tick = () => setRemaining(publicWizardCountdownMs(state));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [visible, state.acceptAt, state.submittedAt, state]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: sheet, borderColor: border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: ink }]}>Public Circle application</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} color={muted} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {state.step === 'pending' ? (
              <CircleStudioWizardCountdownPanel state={state} darkMode={darkMode} />
            ) : null}

            <Text style={[styles.section, { color: ink }]}>What you applied with</Text>
            <CircleStudioWizardProgressPanel
              fields={fields.map((f) => ({ ...f, current: false, done: true }))}
              darkMode={darkMode}
              showHeaderPfp
              pfpUrl={state.iconUrl}
              circleName={state.name}
            />

            <Text style={[styles.section, { color: ink }]}>Process</Text>
            <View style={styles.timeline}>
              {steps.map((step) => (
                <View key={step.id} style={styles.stepRow}>
                  <View style={styles.stepTick}>
                    {step.done ? (
                      <View style={[styles.tickDone, { backgroundColor: `${doneColor}22` }]}>
                        <Check size={14} color={doneColor} strokeWidth={3} />
                      </View>
                    ) : (
                      <Circle size={16} color={step.active ? '#2481CC' : muted} strokeWidth={2} />
                    )}
                  </View>
                  <View style={styles.stepMeta}>
                    <Text style={[styles.stepLabel, { color: step.active ? ink : muted }]}>{step.label}</Text>
                    <Text style={[styles.stepDetail, { color: muted }]}>{step.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 14,
  },
  section: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  timeline: {
    gap: 10,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  stepTick: {
    width: 24,
    paddingTop: 2,
    alignItems: 'center',
  },
  tickDone: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepMeta: {
    flex: 1,
    gap: 2,
  },
  stepLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  stepDetail: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
});
