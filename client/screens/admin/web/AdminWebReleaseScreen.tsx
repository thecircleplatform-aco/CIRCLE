import React, { useMemo } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import type { AdminDownloadLink } from '../../../lib/adminApi';
import { updateAdminDownloadLinks } from '../../../lib/adminApi';
import { DEFAULT_WEB_DOWNLOAD_LINKS } from './adminWebDefaults';
import { webStyles as styles } from './adminWebSharedStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  neutralBtn: string;
};

type Props = {
  colors: Colors;
  sessionUserId: string | null;
  /** Route segment: `release` shows every card; otherwise one platform by `link.id`. */
  downloadRouteSlug: string;
  webDownloadLinks: AdminDownloadLink[];
  setWebDownloadLinks: React.Dispatch<React.SetStateAction<AdminDownloadLink[]>>;
  webLinksDirty: boolean;
  setWebLinksDirty: (v: boolean) => void;
  patchWebLink: (index: number, patch: Partial<AdminDownloadLink>) => void;
  patchWebAction: (
    linkIndex: number,
    actionIndex: number,
    patch: Partial<{ label: string; href: string; variant: string }>
  ) => void;
  withRefresh: (fn: () => Promise<void>) => Promise<void>;
  onAppendDefaultPlatform: (platformId: string) => void;
};

function titleForDownloadSlug(slug: string): string {
  const s = String(slug || 'release').toLowerCase();
  if (s === 'release') return 'All download platforms';
  if (s === 'web') return 'Web';
  if (s === 'ios') return 'iOS';
  if (s === 'android') return 'Android';
  if (s === 'windows') return 'Windows';
  if (s === 'macos') return 'macOS';
  if (s === 'apk') return 'Direct APK';
  return s;
}

export default function AdminWebReleaseScreen({
  colors,
  sessionUserId,
  downloadRouteSlug,
  webDownloadLinks,
  setWebDownloadLinks,
  webLinksDirty,
  setWebLinksDirty,
  patchWebLink,
  patchWebAction,
  withRefresh,
  onAppendDefaultPlatform,
}: Props) {
  const slug = String(downloadRouteSlug || 'release').toLowerCase();
  const single = slug !== 'release';

  const visibleRows = useMemo(() => {
    const list = webDownloadLinks || [];
    if (!single) {
      return list.map((link, linkIndex) => ({ link, linkIndex }));
    }
    const idx = list.findIndex((l) => String(l.id || '').toLowerCase() === slug);
    if (idx < 0) return [];
    return [{ link: list[idx], linkIndex: idx }];
  }, [webDownloadLinks, single, slug]);

  const pageTitle = titleForDownloadSlug(slug);

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>
          {single ? `${pageTitle} (homepage / download)` : 'Download pages (homepage / download)'}
        </Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          {single
            ? 'Edit this platform’s name, description, and button URLs. Saving still updates the full download list.'
            : 'Update every platform shown on the public download section, or open a single platform from the sidebar.'}
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
            onPress={() => setWebDownloadLinks(DEFAULT_WEB_DOWNLOAD_LINKS)}
          >
            <Text style={styles.actionText}>Reset defaults</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const payload = webDownloadLinks.map((item) => ({
                      id: String(item.id || '').trim(),
                      name: String(item.name || '').trim(),
                      detail: String(item.detail || '').trim(),
                      actions: (Array.isArray(item.actions) ? item.actions : [])
                        .map((a) => ({
                          label: String(a.label || '').trim(),
                          href: String(a.href || '').trim(),
                          variant: String(a.variant || '').trim() || 'default',
                        }))
                        .filter((a) => a.label && a.href),
                    }));
                    const next = await updateAdminDownloadLinks(sessionUserId, payload);
                    setWebDownloadLinks(next.length ? next : payload);
                    setWebLinksDirty(false);
                    Alert.alert('Saved', 'Download links updated from admin panel.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{webLinksDirty ? 'Save changes' : 'Saved'}</Text>
          </Pressable>
        </View>
      </View>

      {single && !visibleRows.length ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, padding: 16 }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>No “{slug}” row yet</Text>
          <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>
            Your saved download list does not include a card with platform ID “{slug}”. Add the default block for this
            platform, or open “All platforms” and create a row with that ID.
          </Text>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent, alignSelf: 'flex-start', marginTop: 12 }]}
            onPress={() => onAppendDefaultPlatform(slug)}
          >
            <Text style={styles.actionText}>Add default “{pageTitle}” block</Text>
          </Pressable>
        </View>
      ) : null}

      {visibleRows.map(({ link, linkIndex }) => (
        <View key={link.id || `link-${linkIndex}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{link.name || `Platform ${linkIndex + 1}`}</Text>
          <TextInput
            placeholder="Platform ID"
            placeholderTextColor={colors.muted}
            value={link.id}
            onChangeText={(v) => patchWebLink(linkIndex, { id: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Platform name"
            placeholderTextColor={colors.muted}
            value={link.name}
            onChangeText={(v) => patchWebLink(linkIndex, { name: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Platform detail"
            placeholderTextColor={colors.muted}
            value={link.detail}
            onChangeText={(v) => patchWebLink(linkIndex, { detail: v })}
            multiline
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 76, textAlignVertical: 'top' },
            ]}
          />
          {(link.actions || []).map((action, actionIndex) => (
            <View
              key={`${link.id || linkIndex}-action-${actionIndex}`}
              style={[styles.quickActionBar, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            >
              <Text style={[styles.small, { color: colors.muted }]}>Action {actionIndex + 1}</Text>
              <TextInput
                placeholder="Button label"
                placeholderTextColor={colors.muted}
                value={action.label}
                onChangeText={(v) => patchWebAction(linkIndex, actionIndex, { label: v })}
                style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
              />
              <TextInput
                placeholder="URL"
                placeholderTextColor={colors.muted}
                value={action.href}
                onChangeText={(v) => patchWebAction(linkIndex, actionIndex, { href: v })}
                autoCapitalize="none"
                style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
              />
              <TextInput
                placeholder="Variant (default/secondary/outline)"
                placeholderTextColor={colors.muted}
                value={action.variant || ''}
                onChangeText={(v) => patchWebAction(linkIndex, actionIndex, { variant: v })}
                autoCapitalize="none"
                style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
