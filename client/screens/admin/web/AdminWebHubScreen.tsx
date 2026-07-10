import React, { useMemo } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { ExternalLink, FileText, HelpCircle, PenLine, Smartphone, Users } from 'lucide-react-native';
import type { AdminCmsBlogPost } from '../../../lib/adminApi';
import { CIRCLE_PUBLIC_SITE_ORIGIN } from './adminWebDefaults';
import { AdminWebCmsPageHeader, CmsPrimaryButton } from './AdminWebCmsPageHeader';
import { blogPostStatus, cmsStyles } from './adminWebCmsStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
};

type Props = {
  colors: Colors;
  webBlogPosts: AdminCmsBlogPost[];
  onOpenPosts: () => void;
  onOpenNewPost: () => void;
  onOpenSection: (section: string) => void;
};

export default function AdminWebHubScreen({
  colors,
  webBlogPosts,
  onOpenPosts,
  onOpenNewPost,
  onOpenSection,
}: Props) {
  const stats = useMemo(() => {
    let published = 0;
    let drafts = 0;
    for (const p of webBlogPosts) {
      if (blogPostStatus(p) === 'draft') drafts += 1;
      else published += 1;
    }
    return { total: webBlogPosts.length, published, drafts };
  }, [webBlogPosts]);

  const recent = useMemo(
    () =>
      [...webBlogPosts]
        .sort((a, b) => Number(b.updated_at || b.published_at || 0) - Number(a.updated_at || a.published_at || 0))
        .slice(0, 5),
    [webBlogPosts]
  );

  const openPublicSite = () => {
    void Linking.openURL(CIRCLE_PUBLIC_SITE_ORIGIN).catch(() => {});
  };

  return (
    <View style={cmsStyles.page}>
      <AdminWebCmsPageHeader
        colors={colors}
        title="Website"
        subtitle="Manage the public Circle site — blog, pricing, downloads, team, and in-app What's new."
        actions={
          <>
            <CmsPrimaryButton colors={colors} label="New post" onPress={onOpenNewPost} icon={<PenLine size={14} color="#fff" />} />
            <Pressable
              onPress={openPublicSite}
              style={[cmsStyles.ghostBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <ExternalLink size={14} color={colors.text} />
              <Text style={[cmsStyles.ghostBtnText, { color: colors.text }]}>View live site</Text>
            </Pressable>
          </>
        }
      />

      <View style={cmsStyles.metricsRow}>
        {[
          { label: 'Total posts', value: stats.total },
          { label: 'Published', value: stats.published },
          { label: 'Drafts', value: stats.drafts },
        ].map(({ label, value }) => (
          <View key={label} style={[cmsStyles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[cmsStyles.metricValue, { color: colors.text }]}>{value}</Text>
            <Text style={[cmsStyles.metricLabel, { color: colors.muted }]}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={cmsStyles.hubGrid}>
        {[
          {
            id: 'posts',
            title: 'Blog posts',
            desc: 'Write and update news, release notes, and company updates.',
            Icon: FileText,
            onPress: onOpenPosts,
          },
          {
            id: 'release',
            title: 'Downloads',
            desc: 'App Store, Play, desktop, and web download links.',
            Icon: Smartphone,
            onPress: () => onOpenSection('release'),
          },
          {
            id: 'pricing',
            title: 'Pricing',
            desc: 'Plans shown on the marketing pricing page.',
            Icon: FileText,
            onPress: () => onOpenSection('pricing'),
          },
          {
            id: 'faq',
            title: 'FAQ',
            desc: 'Questions and answers on the public site.',
            Icon: HelpCircle,
            onPress: () => onOpenSection('faq'),
          },
          {
            id: 'team',
            title: 'Team',
            desc: 'Team roster photos and bios.',
            Icon: Users,
            onPress: () => onOpenSection('team'),
          },
        ].map(({ id, title, desc, Icon, onPress }) => (
          <Pressable
            key={id}
            onPress={onPress}
            style={[cmsStyles.hubCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Icon size={18} color={colors.accent} />
            <Text style={[cmsStyles.hubCardTitle, { color: colors.text }]}>{title}</Text>
            <Text style={[cmsStyles.hubCardDesc, { color: colors.muted }]}>{desc}</Text>
          </Pressable>
        ))}
      </View>

      {recent.length ? (
        <View style={[cmsStyles.tableShell, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <View style={[cmsStyles.tableHead, { borderBottomColor: colors.border, backgroundColor: colors.cardSoft }]}>
            <Text style={[cmsStyles.tableHeadCell, { color: colors.muted, flex: 1 }]}>Recent activity</Text>
            <Pressable onPress={onOpenPosts}>
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>All posts</Text>
            </Pressable>
          </View>
          {recent.map((post) => {
            const st = blogPostStatus(post);
            return (
              <View key={post.slug} style={[cmsStyles.tableRow, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[cmsStyles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                    {post.title || post.slug}
                  </Text>
                  <Text style={[cmsStyles.rowMeta, { color: colors.muted }]}>/{post.slug}</Text>
                </View>
                <View
                  style={[
                    cmsStyles.statusPill,
                    { backgroundColor: st === 'published' ? 'rgba(34,197,94,0.12)' : 'rgba(148,163,184,0.15)' },
                  ]}
                >
                  <Text style={[cmsStyles.statusPillText, { color: st === 'published' ? '#15803d' : colors.muted }]}>
                    {st}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
