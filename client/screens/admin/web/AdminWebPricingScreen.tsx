import React from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import type { AdminPricingPlan } from '../../../lib/adminApi';
import { updateAdminPricingPlans } from '../../../lib/adminApi';
import { DEFAULT_WEB_PRICING_PLANS } from './adminWebDefaults';
import { webStyles as styles } from './adminWebSharedStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  neutralBtn: string;
  neutralBtnAlt: string;
  amberBtn: string;
  danger: string;
};

type Props = {
  colors: Colors;
  sessionUserId: string | null;
  webPricingPlans: AdminPricingPlan[];
  setWebPricingPlans: React.Dispatch<React.SetStateAction<AdminPricingPlan[]>>;
  webPricingDirty: boolean;
  setWebPricingDirty: (v: boolean) => void;
  patchWebPricingPlan: (index: number, patch: Partial<AdminPricingPlan>) => void;
  appendWebPricingPlan: () => void;
  withRefresh: (fn: () => Promise<void>) => Promise<void>;
};

export default function AdminWebPricingScreen({
  colors,
  sessionUserId,
  webPricingPlans,
  setWebPricingPlans,
  webPricingDirty,
  setWebPricingDirty,
  patchWebPricingPlan,
  appendWebPricingPlan,
  withRefresh,
}: Props) {
  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>Pricing control (for Pricing page and footer)</Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          Edit plan prices, CTA links, and optional &quot;Coming Soon&quot; badge visibility.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
            onPress={() => {
              setWebPricingPlans(DEFAULT_WEB_PRICING_PLANS);
              setWebPricingDirty(true);
            }}
          >
            <Text style={styles.actionText}>Reset pricing defaults</Text>
          </Pressable>
          <Pressable style={[styles.smallAction, { backgroundColor: colors.accent }]} onPress={appendWebPricingPlan}>
            <Plus size={14} color="#fff" />
            <Text style={styles.actionText}>Add plan</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const payload = webPricingPlans
                      .map((plan) => ({
                        id: String(plan.id || '').trim(),
                        name: String(plan.name || '').trim(),
                        priceText: String(plan.priceText || '').trim(),
                        periodText: String(plan.periodText || '').trim(),
                        description: String(plan.description || '').trim(),
                        ctaLabel: String(plan.ctaLabel || '').trim(),
                        ctaUrl: String(plan.ctaUrl || '').trim(),
                        comingSoon: Boolean(plan.comingSoon),
                        comingSoonBadge: String(plan.comingSoonBadge || '').trim() || 'Coming Soon',
                      }))
                      .filter((plan) => plan.id && plan.name);
                    const next = await updateAdminPricingPlans(sessionUserId, payload);
                    setWebPricingPlans(next.length ? next : payload);
                    setWebPricingDirty(false);
                    Alert.alert('Saved', 'Pricing plans updated from admin panel.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{webPricingDirty ? 'Save pricing' : 'Pricing saved'}</Text>
          </Pressable>
        </View>
      </View>

      {(webPricingPlans || []).map((plan, planIndex) => (
        <View key={plan.id || `plan-${planIndex}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{plan.name || `Pricing plan ${planIndex + 1}`}</Text>
          <TextInput
            placeholder="Plan ID"
            placeholderTextColor={colors.muted}
            value={plan.id}
            onChangeText={(v) => patchWebPricingPlan(planIndex, { id: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Plan name"
            placeholderTextColor={colors.muted}
            value={plan.name}
            onChangeText={(v) => patchWebPricingPlan(planIndex, { name: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <View style={styles.inputRow}>
            <TextInput
              placeholder="Price (e.g. LKR 2,900)"
              placeholderTextColor={colors.muted}
              value={plan.priceText}
              onChangeText={(v) => patchWebPricingPlan(planIndex, { priceText: v })}
              style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
            <TextInput
              placeholder="Period (e.g. /month)"
              placeholderTextColor={colors.muted}
              value={plan.periodText}
              onChangeText={(v) => patchWebPricingPlan(planIndex, { periodText: v })}
              style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
          </View>
          <TextInput
            placeholder="Description"
            placeholderTextColor={colors.muted}
            value={plan.description}
            onChangeText={(v) => patchWebPricingPlan(planIndex, { description: v })}
            multiline
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 76, textAlignVertical: 'top' }]}
          />
          <View style={styles.inputRow}>
            <TextInput
              placeholder="CTA Label"
              placeholderTextColor={colors.muted}
              value={plan.ctaLabel}
              onChangeText={(v) => patchWebPricingPlan(planIndex, { ctaLabel: v })}
              style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
            <TextInput
              placeholder="CTA URL"
              placeholderTextColor={colors.muted}
              value={plan.ctaUrl}
              onChangeText={(v) => patchWebPricingPlan(planIndex, { ctaUrl: v })}
              style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
          </View>
          <View style={styles.actionsWrap}>
            <Pressable
              style={[styles.smallAction, { backgroundColor: plan.comingSoon ? colors.amberBtn : colors.neutralBtnAlt }]}
              onPress={() => patchWebPricingPlan(planIndex, { comingSoon: !plan.comingSoon })}
            >
              <Text style={styles.actionText}>{plan.comingSoon ? 'Coming Soon: ON' : 'Coming Soon: OFF'}</Text>
            </Pressable>
            <TextInput
              placeholder="Badge label (Coming Soon)"
              placeholderTextColor={colors.muted}
              value={plan.comingSoonBadge || ''}
              onChangeText={(v) => patchWebPricingPlan(planIndex, { comingSoonBadge: v })}
              style={[styles.input, { flex: 1, color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
            <Pressable
              style={[styles.smallAction, { backgroundColor: colors.danger }]}
              onPress={() => {
                setWebPricingPlans((prev) => prev.filter((_, i) => i !== planIndex));
                setWebPricingDirty(true);
              }}
            >
              <Text style={styles.actionText}>Remove</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}
