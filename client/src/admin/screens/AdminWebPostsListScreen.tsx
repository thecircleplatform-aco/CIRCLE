import React, { useMemo } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { PenLine, Search } from 'lucide-react-native';
import type { AdminCmsBlogPost } from '../../../lib/adminApi';
import { AdminWebCmsPageHeader, CmsPrimaryButton } from '../../../screens/admin/web/AdminWebCmsPageHeader';
import { blogPostStatus, cmsStyles, fmtCmsDate } from '../../../screens/admin/web/adminWebCmsStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
};

type StatusFilter = 'all' | 'published' | 'draft';

type Props = {
  colors: Colors;
  webBlogPosts: AdminCmsBlogPost[];
  webBlogSearch: string;
  setWebBlogSearch: (v: string) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (v: StatusFilter) => void;
  onOpenNewPost: () => void;
  onOpenPost: (slug: string) => void;
  onSearchSubmit: () => void;
};

export default function AdminWebPostsListScreen({
  colors,
  webBlogPosts,
  webBlogSearch,
  setWebBlogSearch,
  statusFilter,
  setStatusFilter,
  onOpenNewPost,
  onOpenPost,
  onSearchSubmit,
}: Props) {
  const filtered = useMemo(() => {
    const q = webBlogSearch.trim().toLowerCase();
    return webBlogPosts.filter((p) => {
      const st = blogPostStatus(p);
      if (statusFilter === 'draft' && st !== 'draft') return false;
      if (statusFilter === 'published' && st !== 'published') return false;
      if (!q) return true;
      return (
        String(p.title || '').toLowerCase().includes(q) ||
        String(p.slug || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
      );
    });
  }, [webBlogPosts, webBlogSearch, statusFilter]);

  const filters: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'published', label: 'Published' },
    { id: 'draft', label: 'Drafts' },
  ];

  return (
    <View style={cmsStyles.page}>
      <AdminWebCmsPageHeader
        colors={colors}
        title="Blog posts"
        subtitle="Posts appear on home.thecircleplatform.org/blog. Pin release notes or toggle App What's new for in-app updates."
        actions={
          <CmsPrimaryButton
            colors={colors}
            label="Compose"
            onPress={onOpenNewPost}
            icon={<PenLine size={14} color="#fff" />}
          />
        }
      />

      <View style={[cmsStyles.toolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 200 }}>
          <Search size={15} color={colors.muted} />
          <TextInput
            placeholder="Search title, slug, category…"
            placeholderTextColor={colors.muted}
            value={webBlogSearch}
            onChangeText={setWebBlogSearch}
            onSubmitEditing={() => onSearchSubmit()}
            style={{
              flex: 1,
              fontSize: 14,
              color: colors.text,
              paddingVertical: 6,
            }}
          />
        </View>
        {filters.map((f) => {
          const active = statusFilter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setStatusFilter(f.id)}
              style={[
                cmsStyles.filterChip,
                {
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? 'rgba(37,99,235,0.1)' : colors.cardSoft,
                },
              ]}
            >
              <Text style={[cmsStyles.filterChipText, { color: active ? colors.accent : colors.muted }]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!filtered.length ? (
        <View style={[cmsStyles.emptyState, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[cmsStyles.emptyTitle, { color: colors.text }]}>No posts yet</Text>
          <Text style={[cmsStyles.emptySubtitle, { color: colors.muted }]}>
            Create your first post to publish on the public blog and optionally surface it in the app.
          </Text>
          <CmsPrimaryButton colors={colors} label="Compose first post" onPress={onOpenNewPost} />
        </View>
      ) : (
        <View style={[cmsStyles.tableShell, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <View style={[cmsStyles.tableHead, { borderBottomColor: colors.border, backgroundColor: colors.cardSoft }]}>
            <Text style={[cmsStyles.tableHeadCell, cmsStyles.colTitle, { color: colors.muted }]}>Title</Text>
            <Text style={[cmsStyles.tableHeadCell, cmsStyles.colCategory, { color: colors.muted }]}>Category</Text>
            <Text style={[cmsStyles.tableHeadCell, cmsStyles.colStatus, { color: colors.muted }]}>Status</Text>
            <Text style={[cmsStyles.tableHeadCell, cmsStyles.colDate, { color: colors.muted }]}>Updated</Text>
          </View>
          {filtered.map((post) => {
            const st = blogPostStatus(post);
            return (
              <Pressable
                key={post.slug}
                onPress={() => onOpenPost(post.slug)}
                style={[
                  cmsStyles.tableRow,
                  cmsStyles.tableRowPressable,
                  { borderBottomColor: colors.border },
                ]}
              >
                <View style={cmsStyles.colTitle}>
                  <Text style={[cmsStyles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                    {post.title || post.slug}
                  </Text>
                  <Text style={[cmsStyles.rowMeta, { color: colors.muted }]} numberOfLines={1}>
                    /{post.slug}
                    {Number(post.featured || 0) === 1 ? ' · Featured' : ''}
                    {Number(post.app_whats_new || 0) === 1 ? " · App" : ''}
                  </Text>
                </View>
                <Text style={[cmsStyles.rowMeta, cmsStyles.colCategory, { color: colors.muted }]} numberOfLines={1}>
                  {post.category || '—'}
                </Text>
                <View style={cmsStyles.colStatus}>
                  <View
                    style={[
                      cmsStyles.statusPill,
                      { backgroundColor: st === 'published' ? 'rgba(34,197,94,0.12)' : 'rgba(148,163,184,0.15)' },
                    ]}
                  >
                    <Text
                      style={[cmsStyles.statusPillText, { color: st === 'published' ? '#15803d' : colors.muted }]}
                    >
                      {st}
                    </Text>
                  </View>
                </View>
                <Text style={[cmsStyles.rowMeta, cmsStyles.colDate, { color: colors.muted }]}>
                  {fmtCmsDate(post.updated_at || post.published_at)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
