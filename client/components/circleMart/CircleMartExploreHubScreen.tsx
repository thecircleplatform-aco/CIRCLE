import { ChevronLeft, Compass, Flame, Radio, Users } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { MartDeptId } from '../../lib/circleMartCatalog';
import type { ShellTheme } from '../../lib/shellTheme';

/** Categories shown as large tiles (excludes **All**, which resets from the picker). */
const HUB_GRID_DEPTS: MartDeptId[] = ['flash', 'gadgets', 'fashion', 'home', 'spaces'];

type ChannelDef = { key: string; dept: MartDeptId; titleKey: string; subKey: string };

const CHANNELS: ChannelDef[] = [
  { key: 'ch-flash', dept: 'flash', titleKey: 'mart.hub.channel.flashTitle', subKey: 'mart.hub.channel.flashSub' },
  { key: 'ch-gadgets', dept: 'gadgets', titleKey: 'mart.hub.channel.gadgetsTitle', subKey: 'mart.hub.channel.gadgetsSub' },
  { key: 'ch-spaces', dept: 'spaces', titleKey: 'mart.hub.channel.spacesTitle', subKey: 'mart.hub.channel.spacesSub' },
];

type CollectionDef = { id: string; dept: MartDeptId; titleKey: string };

const COLLECTIONS: CollectionDef[] = [
  { id: 'col-tech', dept: 'gadgets', titleKey: 'mart.hub.brand.nova' },
  { id: 'col-culture', dept: 'fashion', titleKey: 'mart.hub.brand.urban' },
  { id: 'col-local', dept: 'home', titleKey: 'mart.hub.brand.harbor' },
  { id: 'col-creators', dept: 'spaces', titleKey: 'mart.hub.brand.lumen' },
];

type Props = {
  visible: boolean;
  darkMode: boolean;
  activeDept: MartDeptId;
  liveSpaceCount: number;
  onClose: () => void;
  /** Apply topic filter and return to circles home. */
  onPickDepartment: (id: MartDeptId) => void;
  /** Close hub and open the compact department sheet (same chips as FAB used to open alone). */
  onOpenDepartmentPicker: () => void;
  t: (key: string) => string;
};

export default function CircleMartExploreHubScreen({
  visible,
  darkMode,
  activeDept,
  liveSpaceCount,
  onClose,
  onPickDepartment,
  onOpenDepartmentPicker,
  t,
}: Props) {
  const { theme } = useShellTheme();
  const { width } = useWindowDimensions();
  const tileGap = 12;
  const tilePad = 18;
  const gridInner = Math.min(520, width - tilePad * 2);
  const cellW = (gridInner - tileGap) / 2;

  const styles = useMemo(() => themedStyles(theme, darkMode), [theme, darkMode]);

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.backBtn, { borderColor: theme.border }, pressed && { opacity: 0.82 }]}
            accessibilityRole="button"
            accessibilityLabel={t('mart.hub.back')}
          >
            <ChevronLeft size={26} color={theme.text} strokeWidth={2.3} />
          </Pressable>
          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: theme.text }]}>{t('mart.hub.title')}</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>
              {t('mart.hub.sub')}
            </Text>
          </View>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: 36 + tilePad }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.flashStrip}>
            <View style={styles.flashStripTop}>
              <Flame size={20} color="#fff" strokeWidth={2.4} />
              <Text style={styles.flashStripTag}>{t('mart.hub.flashStrip')}</Text>
            </View>
            <Text style={styles.flashStripTitle}>{t('mart.hub.flashStripTitle')}</Text>
            <Text style={styles.flashStripBody}>{t('mart.hub.flashStripBody')}</Text>
            <Pressable
              onPress={() => onPickDepartment('flash')}
              style={({ pressed }) => [styles.flashCta, pressed && { opacity: 0.92 }]}
              accessibilityRole="button"
              accessibilityLabel={t('mart.chip.flash')}
            >
              <Text style={styles.flashCtaText}>{t('mart.hub.jumpFlash')}</Text>
            </Pressable>
          </View>

          <View style={styles.sectionHead}>
            <Compass size={18} color={theme.accent} strokeWidth={2.3} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('mart.hub.shopCategories')}</Text>
          </View>
          <View style={[styles.grid, { paddingHorizontal: tilePad }]}>
            {HUB_GRID_DEPTS.map((id) => {
              const selected = activeDept === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => onPickDepartment(id)}
                  style={({ pressed }) => [
                    styles.gridTile,
                    {
                      width: cellW,
                      borderColor: selected ? theme.accent : theme.border,
                      backgroundColor: selected ? theme.accentSoft : theme.elevated,
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.tileLabel, { color: theme.text }]}>{t(`mart.chip.${id}`)}</Text>
                  {id === 'spaces' && liveSpaceCount > 0 ? (
                    <Text style={[styles.tileMeta, { color: theme.accent }]}>
                      {t('mart.hub.liveSpaces').replace('{count}', String(liveSpaceCount))}
                    </Text>
                  ) : (
                    <Text style={[styles.tileMeta, { color: theme.textMuted }]}>{t('mart.hub.tapShelf')}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.sectionHead}>
            <Users size={18} color={theme.accent} strokeWidth={2.3} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('mart.hub.brandsTitle')}</Text>
          </View>
          <View style={{ paddingHorizontal: tilePad, gap: 10, marginBottom: 18 }}>
            {COLLECTIONS.map((col) => (
              <Pressable
                key={col.id}
                onPress={() => onPickDepartment(col.dept)}
                style={({ pressed }) => [
                  styles.channelCard,
                  { borderColor: theme.border, backgroundColor: theme.elevated },
                  pressed && { opacity: 0.92 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t(col.titleKey)}
              >
                <View style={[styles.channelIcon, { backgroundColor: theme.accentSoft }]}>
                  <Users size={20} color={theme.accent} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.channelTitle, { color: theme.text }]}>{t(col.titleKey)}</Text>
                </View>
                <Text style={{ color: theme.accent, fontWeight: '900', fontSize: 18 }}>›</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.sectionHead}>
            <Radio size={18} color={theme.accent} strokeWidth={2.3} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('mart.hub.channelsTitle')}</Text>
          </View>
          <View style={{ paddingHorizontal: tilePad, gap: 10 }}>
            {CHANNELS.map((ch) => (
              <Pressable
                key={ch.key}
                onPress={() => onPickDepartment(ch.dept)}
                style={({ pressed }) => [
                  styles.channelCard,
                  { borderColor: theme.border, backgroundColor: theme.elevated },
                  pressed && { opacity: 0.92 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t(ch.titleKey)}
              >
                <View style={[styles.channelIcon, { backgroundColor: theme.accentSoft }]}>
                  <Radio size={20} color={theme.accent} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.channelTitle, { color: theme.text }]}>{t(ch.titleKey)}</Text>
                  <Text style={[styles.channelSub, { color: theme.textMuted }]}>{t(ch.subKey)}</Text>
                </View>
                <Text style={{ color: theme.accent, fontWeight: '900', fontSize: 18 }}>›</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={onOpenDepartmentPicker}
            style={({ pressed }) => [
              styles.pickerLink,
              { borderColor: theme.border, backgroundColor: theme.inputBg },
              pressed && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mart.openPicker')}
          >
            <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>{t('mart.openPicker')}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function themedStyles(theme: ShellTheme, darkMode: boolean) {
  return StyleSheet.create({
    root: { flex: 1 },
    topBar: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: 8,
      paddingTop: Platform.OS === 'android' ? 4 : 0,
      paddingBottom: 10,
      gap: 8,
    },
    backBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleBlock: { flex: 1, minWidth: 0 },
    title: { fontSize: 24, fontWeight: '900', letterSpacing: -0.45 },
    sub: { marginTop: 4, fontSize: 13, fontWeight: '600', lineHeight: 19 },
    scroll: { flexGrow: 1 },
    flashStrip: {
      marginHorizontal: 16,
      borderRadius: 18,
      padding: 18,
      backgroundColor: theme.accent,
      gap: 8,
      marginBottom: 20,
      ...Platform.select({
        web: { boxShadow: '0 10px 24px rgba(15, 23, 42, 0.14)' },
        default: {},
      }),
    },
    flashStripTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    flashStripTag: { color: 'rgba(255,255,255,0.9)', fontWeight: '800', fontSize: 12, letterSpacing: 0.8 },
    flashStripTitle: { color: '#fff', fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
    flashStripBody: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '600', lineHeight: 20 },
    flashCta: {
      alignSelf: 'flex-start',
      marginTop: 6,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: 'rgba(0,0,0,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.35)',
    },
    flashCtaText: { color: '#fff', fontWeight: '800', fontSize: 14 },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      marginBottom: 10,
      marginTop: 6,
    },
    sectionTitle: { fontSize: 17, fontWeight: '900', letterSpacing: -0.25 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: 20,
    },
    gridTile: {
      borderRadius: 16,
      borderWidth: 1,
      paddingVertical: 16,
      paddingHorizontal: 13,
      minHeight: 88,
      justifyContent: 'space-between',
    },
    tileLabel: { fontSize: 15, fontWeight: '900' },
    tileMeta: { fontSize: 12, fontWeight: '700', marginTop: 6 },
    channelCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 16,
      borderWidth: 1,
      paddingVertical: 13,
      paddingHorizontal: 14,
    },
    channelIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    channelTitle: { fontSize: 15, fontWeight: '800' },
    channelSub: { marginTop: 3, fontSize: 12, fontWeight: '600', lineHeight: 16 },
    pickerLink: {
      marginHorizontal: 16,
      marginTop: 20,
      paddingVertical: 15,
      borderRadius: 14,
      borderWidth: 1,
      alignItems: 'center',
    },
  });
}
