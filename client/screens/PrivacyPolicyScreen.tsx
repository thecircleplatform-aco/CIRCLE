import { ArrowLeft } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ShellTheme } from '../lib/shellTheme';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../lib/circlePublicLinks';

type Props = {
  onBack: () => void;
  theme: ShellTheme;
};

function SectionTitle({ children, color }: { children: string; color: string }) {
  return (
    <Text style={[styles.sectionTitle, { color }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Body({ children, color }: { children: string; color: string }) {
  return <Text style={[styles.body, { color }]}>{children}</Text>;
}

function Bullet({ children, color }: { children: string; color: string }) {
  return (
    <Text style={[styles.bullet, { color }]}>
      {'\u2022 '}
      {children}
    </Text>
  );
}

export default function PrivacyPolicyScreen({ onBack, theme }: Props) {
  const dark = theme.mode === 'dark';
  const muted = theme.textMuted;
  const body = theme.text;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={[styles.topBar, { backgroundColor: theme.bg, borderBottomColor: theme.borderSubtle }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={22} color={theme.icon} />
          </Pressable>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            Privacy policy
          </Text>
          <View style={styles.spacer} />
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
        >
          <Text style={[styles.canonical, { color: theme.accent }]} selectable>
            {CIRCLE_PUBLIC_PRIVACY_POLICY_URL}
          </Text>
          <Text style={[styles.lede, { color: muted }]}>
            Last updated: April 22, 2026. This policy describes the Circle client apps (iOS, Android, and web) and the
            Circle API services they connect to. Your deployment may be operated by Circle or by another organization
            that hosts a Circle server; that operator is typically responsible for personal data stored on that server.
            Circle’s service layer runs on platforms built and operated inside the ACO Network; we do not route your
            Circle account, chats, or media through unrelated third-party networks for our own processing.
          </Text>

          <SectionTitle color={muted}>1. Information we collect</SectionTitle>
          <Text style={[styles.subhead, { color: body }]}>1.1 You provide</Text>
          <Body color={body}>
            Account identifiers (email and/or Circle ID), display name, and a password processed into a secure hash on
            the server. Optional profile fields you choose to add (for example bio, banner, location, languages,
            interests, purpose, occupation, relationship, website), avatar and banner images, gender where collected for
            display defaults, and per-field visibility choices stored with your profile.
          </Body>
          <Body color={body}>
            Content you create in the product: chat messages and threads, reactions, files and images you send, voice
            participation in rooms, memberships in Circles, saved Drops, and—if your role allows—moderation or admin
            actions you take.
          </Body>
          <Text style={[styles.subhead, { color: body }]}>1.2 Automatic and device-related</Text>
          <Body color={body}>
            Push notification tokens (via platform notification services), device and app metadata the server needs for
            compatibility, IP address and approximate network location for security and abuse prevention, session and
            authentication tokens, diagnostic logs where enabled, and real-time connection metadata for chat delivery.
            When translation or AI features are enabled on the server, message or post text you submit to those features
            is processed as described below.
          </Body>

          <SectionTitle color={muted}>2. How we use information</SectionTitle>
          <Bullet color={body}>Authenticate you, deliver chats and Circles, sync your profile, and show read receipts when you allow them.</Bullet>
          <Bullet color={body}>
            Operate optional features you turn on or invoke—such as live translation, Rivenn in-chat assistance, and voice
            rooms—using infrastructure that stays within the ACO Network stack described in this policy.
          </Bullet>
          <Bullet color={body}>
            Send transactional and security notices and in-app product notices where permitted. We do not use email as a
            support channel; use Admin contact in the app instead.
          </Bullet>
          <Bullet color={body}>Improve reliability, debug issues, enforce policies, and meet legal obligations.</Bullet>

          <SectionTitle color={muted}>3. ACO Network and sharing</SectionTitle>
          <Body color={body}>
            Circle’s servers, databases, media, translation, voice, and related processing for the Services are
            delivered on platforms built and operated inside the ACO Network. We do not hand your Circle personal data
            to unrelated third-party networks for our own processing. Your device still uses its manufacturer’s operating
            system and notification services (for example Apple or Google push) to show alerts; that path follows your
            device’s policies, not Circle’s network design. We disclose information when required by law or to protect
            users and the service.
          </Body>

          <SectionTitle color={muted}>4. End-to-end encryption and “Ghosts”</SectionTitle>
          <Body color={body}>
            Where the product shows messaging as end-to-end encrypted, that is intended so your conversation content is
            not readable by arbitrary intermediaries in the ordinary course; the precise cryptographic design can vary
            by chat type. “Ghosts” is Circle’s in-product name for privacy-related protections and plumbing—it is not a
            separate legal entity. No system is perfectly secure; use device passcodes and watch for phishing.
          </Body>

          <SectionTitle color={muted}>5. Retention and deletion</SectionTitle>
          <Body color={body}>
            We keep account and message data while your account exists and for a reasonable period afterward for
            disputes, backups, and legal requirements. The Apps expose controls such as clearing local cache, deleting
            sent media you manage from Settings, signing out other devices, and account workflows your operator
            supports.
          </Body>

          <SectionTitle color={muted}>6. Your in-app controls</SectionTitle>
          <Body color={body}>
            Audience controls (who can message or invite you, profile visibility), read receipts, notification toggles,
            active sessions/devices, blocked users, translation language and auto-translate preferences, storage and
            cache tools, and Admin contact under Help for questions (including privacy). Availability depends on your
            account and server version.
          </Body>

          <SectionTitle color={muted}>7. Security</SectionTitle>
          <Body color={body}>
            We use administrative, technical, and transport protections appropriate to a modern web and mobile stack.
            You are responsible for your password and device security.
          </Body>

          <SectionTitle color={muted}>8. International transfers</SectionTitle>
          <Body color={body}>
            ACO Network facilities may span regions. Where required, we or your operator use safeguards consistent with
            applicable law.
          </Body>

          <SectionTitle color={muted}>9. Children</SectionTitle>
          <Body color={body}>
            Circle is not directed to children under the age where parental consent is required. If you believe a
            child’s data was collected improperly, open Admin contact from the You tab (Help) and tell us what happened.
          </Body>

          <SectionTitle color={muted}>10. Changes</SectionTitle>
          <Body color={body}>
            We may update this policy; material changes will be posted here with a new “Last updated” date and, where
            required, additional notice.
          </Body>

          <SectionTitle color={muted}>11. Contact</SectionTitle>
          <Body color={body}>
            We do not use email for privacy or support. Open the Circle app, go to the You tab, open Help, and choose
            Admin contact to reach the team about this policy, your data, or any concern.
          </Body>
          <Body color={body}>
            From chat Settings, use the same Help section when it offers Admin contact, or switch to the You tab when
            the app prompts you to continue there.
          </Body>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8, width: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  spacer: { width: 44 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 36 },
  canonical: { fontSize: 13, fontWeight: '700', marginBottom: 14, lineHeight: 18 },
  lede: { fontSize: 14, fontWeight: '500', lineHeight: 21, marginBottom: 20 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 8,
  },
  subhead: { fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  body: { fontSize: 15, fontWeight: '500', lineHeight: 22, marginBottom: 12 },
  bullet: { fontSize: 15, fontWeight: '500', lineHeight: 22, marginBottom: 8, paddingLeft: 4 },
});
