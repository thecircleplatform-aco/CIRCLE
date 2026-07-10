import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Plus, Sparkles, X } from 'lucide-react-native';
import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../../contexts/ShellThemeContext';
import {
  MAX_INTERESTS_TOTAL,
  MIN_REGISTER_INTERESTS,
  MIN_SELF_DESCRIPTION_CHARS,
  REGISTER_INTEREST_PRESETS,
  normalizeCustomInterest,
} from '../../../lib/registerInterests';
import { RegisterStepCard } from '../RegisterStepCard';

type Props = {
  data: { interests?: string[]; selfDescription?: string };
  onUpdate: (data: { interests?: string[]; selfDescription?: string }) => void;
  busy: boolean;
};

export function RegisterStepInterests({ data, onUpdate, busy }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = makeStyles(theme);
  const selected = data.interests ?? [];
  const [customDraft, setCustomDraft] = useState('');
  const count = selected.length;
  const descLen = (data.selfDescription ?? '').trim().length;

  const toggle = (interest: string) => {
    if (busy) return;
    if (selected.includes(interest)) {
      onUpdate({ interests: selected.filter((x) => x !== interest) });
      return;
    }
    if (selected.length >= MAX_INTERESTS_TOTAL) return;
    onUpdate({ interests: [...selected, interest] });
  };

  const addCustom = () => {
    const tag = normalizeCustomInterest(customDraft);
    if (!tag || busy) return;
    const exists = selected.some((x) => x.toLowerCase() === tag.toLowerCase());
    if (exists || selected.length >= MAX_INTERESTS_TOTAL) {
      setCustomDraft('');
      return;
    }
    onUpdate({ interests: [...selected, tag] });
    setCustomDraft('');
  };

  const removeCustom = (tag: string) => {
    onUpdate({ interests: selected.filter((x) => x !== tag) });
  };

  const customTags = selected.filter((x) => !REGISTER_INTEREST_PRESETS.includes(x));
  const descOk = descLen >= MIN_SELF_DESCRIPTION_CHARS;
  const interestsOk = count >= MIN_REGISTER_INTERESTS;

  return (
    <View style={styles.container}>
      <RegisterStepCard>
        <ScrollView style={styles.cardContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Sparkles size={20} color={theme.accent} />
            <Text style={styles.introText}>{t('auth.register.interests.intro')}</Text>
          </View>

          <Text style={styles.sectionLabel}>{t('auth.register.interests.aboutYou')}</Text>
          <TextInput
            style={styles.descInput}
            placeholder={t('auth.register.interests.descPlaceholder')}
            placeholderTextColor={theme.placeholder}
            value={data.selfDescription ?? ''}
            onChangeText={(selfDescription) => onUpdate({ selfDescription })}
            multiline
            numberOfLines={4}
            maxLength={280}
            editable={!busy}
            textAlignVertical="top"
          />
          <Text style={[styles.counter, descOk && styles.counterOk]}>
            {descOk
              ? t('auth.register.interests.descGreat')
              : t('auth.register.interests.descCounter')
                  .replace('{current}', String(descLen))
                  .replace('{min}', String(MIN_SELF_DESCRIPTION_CHARS))}
          </Text>

          <Text style={[styles.sectionLabel, { marginTop: 16 }]}>{t('auth.register.interests.whatInto')}</Text>
          <View style={styles.chipGrid}>
            {REGISTER_INTEREST_PRESETS.map((interest) => {
              const isOn = selected.includes(interest);
              return (
                <Pressable
                  key={interest}
                  style={[styles.chip, isOn && styles.chipOn]}
                  onPress={() => toggle(interest)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isOn }}
                >
                  <Text style={[styles.chipText, isOn && styles.chipTextOn]}>{interest}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 14 }]}>{t('auth.register.interests.addOwn')}</Text>
          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              placeholder={t('auth.register.interests.customPlaceholder')}
              placeholderTextColor={theme.placeholder}
              value={customDraft}
              onChangeText={setCustomDraft}
              onSubmitEditing={addCustom}
              editable={!busy}
              maxLength={24}
              returnKeyType="done"
            />
            <Pressable
              style={[styles.addBtn, !customDraft.trim() && styles.addBtnDisabled]}
              onPress={addCustom}
              disabled={busy || !customDraft.trim()}
            >
              <Plus size={20} color={theme.accentFg} />
            </Pressable>
          </View>

          {customTags.length > 0 ? (
            <View style={styles.customWrap}>
              {customTags.map((tag) => (
                <Pressable key={tag} style={styles.customChip} onPress={() => removeCustom(tag)} disabled={busy}>
                  <Text style={styles.customChipText}>{tag}</Text>
                  <X size={14} color={theme.accent} />
                </Pressable>
              ))}
            </View>
          ) : null}

          <Text style={[styles.counter, interestsOk && styles.counterOk, { marginTop: 12 }]}>
            {interestsOk
              ? t('auth.register.interests.selected').replace('{count}', String(count))
              : t('auth.register.interests.pickMore')
                  .replace('{count}', String(count))
                  .replace('{min}', String(MIN_REGISTER_INTERESTS))}
          </Text>
        </ScrollView>
      </RegisterStepCard>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, width: '100%' },
    cardContent: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 16,
    },
    intro: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 16,
      padding: 14,
      borderRadius: 12,
      backgroundColor: theme.accentSoft,
      borderWidth: 1,
      borderColor: theme.border,
    },
    introText: {
      flex: 1,
      fontSize: 14,
      lineHeight: 20,
      color: theme.textSecondary,
      fontWeight: '500',
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 10,
    },
    descInput: {
      minHeight: 110,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: theme.text,
      lineHeight: 22,
      fontWeight: '500',
    },
    chipGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      minHeight: 44,
      justifyContent: 'center',
    },
    chipOn: {
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
    },
    chipText: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.text,
    },
    chipTextOn: {
      color: theme.accent,
    },
    addRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    addInput: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      paddingHorizontal: 14,
      fontSize: 15,
      color: theme.text,
      fontWeight: '500',
    },
    addBtn: {
      width: 48,
      height: 48,
      borderRadius: 12,
      backgroundColor: theme.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtnDisabled: { opacity: 0.45 },
    customWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 10,
    },
    customChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.accent,
      backgroundColor: theme.accentSoft,
    },
    customChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.accent,
    },
    counter: {
      marginTop: 8,
      fontSize: 12,
      fontWeight: '600',
      color: theme.textMuted,
    },
    counterOk: {
      color: theme.securityPositive ?? theme.accent,
    },
  });
}
