import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import {
  CIRCLE_STUDIO_CERTIFICATE_FOOTER,
  CIRCLE_STUDIO_CERTIFICATE_INTRO,
  CIRCLE_STUDIO_CERTIFICATE_SECTIONS,
} from '../../lib/circleStudioCircleCertificate';

type Props = {
  darkMode?: boolean;
};

export function CircleStudioCircleCertificatePanel({ darkMode = false }: Props) {
  const parchment = darkMode ? '#2a2418' : '#f7f0e4';
  const frame = darkMode ? '#c9a227' : '#b8860b';
  const ink = darkMode ? '#f5ead8' : '#3d2f1f';
  const muted = darkMode ? '#c4b59a' : '#6b5b45';
  const rule = darkMode ? 'rgba(201,162,39,0.35)' : 'rgba(184,134,11,0.28)';

  return (
    <View style={[styles.shell, { borderColor: frame, backgroundColor: parchment }]}>
      <View style={[styles.sealRow, { borderBottomColor: rule }]}>
        <AnimatedNotoEmoji emoji="📜" size={36} compact animated />
        <Text style={[styles.sealLabel, { color: frame }]}>Circle Studio</Text>
      </View>

      <Text style={[styles.intro, { color: ink }]}>{CIRCLE_STUDIO_CERTIFICATE_INTRO}</Text>

      {CIRCLE_STUDIO_CERTIFICATE_SECTIONS.map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text style={[styles.heading, { color: ink }]}>{section.heading}</Text>
          <Text style={[styles.body, { color: muted }]}>{section.body}</Text>
        </View>
      ))}

      <View style={[styles.footerRule, { backgroundColor: rule }]} />
      <Text style={[styles.footer, { color: ink }]}>{CIRCLE_STUDIO_CERTIFICATE_FOOTER}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginTop: 4,
    marginBottom: 4,
    gap: 10,
    alignSelf: 'stretch',
  },
  sealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sealLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  intro: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  section: {
    gap: 4,
  },
  heading: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  body: {
    fontSize: 12.5,
    lineHeight: 18.5,
    fontWeight: '500',
  },
  footerRule: {
    height: StyleSheet.hairlineWidth,
    marginTop: 2,
  },
  footer: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.15,
  },
});
