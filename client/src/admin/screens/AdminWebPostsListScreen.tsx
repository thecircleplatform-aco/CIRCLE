import React, { useMemo } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Copy, Search } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import type { AdminCmsBlogPost } from '../../../lib/adminApi';
import { webStyles as styles } from '../../../screens/admin/web/adminWebSharedStyles';

type Colors = {
  card: string;
  text: string;
  muted: string;
  border: string;
  infoBtn: string;
};

type Props = {
  colors: Colors;
  webBlogPosts: AdminCmsBlogPost[];
  webBlogSearch: string;
  setWebBlogSearch: (v: string) => void;
  webPostEditorUrl: string;
  onOpenNewPost: () => void;
  onOpenPost: (slug: string) => void;
  onSearchSubmit: () => void;
};

export default function AdminWebPostsListScreen({
  colors,
  webBlogPosts,
  webBlogSearch,
  setWebBlogSearch,
  webPostEditorUrl,
  onOpenNewPost,
  onOpenPost,
  onSearchSubmit,
}: Props) {
  const filtered = useMemo(() => {
    const q = webBlogSearch.trim().toLowerCase();
    if (!q) return webBlogPosts;
    return webBlogPosts.filter(
      (p) =>
        String(p.title || '')
          .toLowerCase()
          .includes(q) ||
        String(p.slug || '')
          .toLowerCase()
          .includes(q) ||
        String(p.category || '')
          .toLowerCase()
          .includes(q)
    );
  }, [webBlogPosts, webBlogSearch]);

  const copyPostEditorUrl = async () => {
    const fallback =
      Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/admin/web/posts/new` : '';
    const u = String(webPostEditorUrl || fallback).trim();
    if (!u) {
      Alert.alert('Copy', 'Open this app in a browser to copy the link.');
      return;
    }
    try {
      await Clipboard.setStringAsync(u);
      Alert.alert('Copied', 'Post editor link copied to clipboard.');
    } catch {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(u);
          Alert.alert('Copied', 'Post editor link copied to clipboard.');
        }
      } catch {
        Alert.alert('Copy failed', u);
      }
    }
  };

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>News & updates (for /blog on port 5173)</Text>
        <View style={styles.searchRow}>
          <Search size={14} color={colors.muted} />
          <TextInput
            placeholder="Search posts by title/slug/category..."
            placeholderTextColor={colors.muted}
            value={webBlogSearch}
            onChangeText={setWebBlogSearch}
            onSubmitEditing={() => onSearchSubmit()}
            style={[styles.input, styles.searchInput, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
          />
        </View>
        <Text style={[styles.small, { color: colors.muted }]}>
          The public site shows posts at /blog (dev: http://localhost:5173/blog). Turn on “App What’s new” on a post to
          surface it in the Circle app (You → Help), or use a release-notes style category (e.g. release-notes, RN,
          “release notes”) so it appears there automatically.
        </Text>
        <View style={[styles.inlineRow, { flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }]}>
          <Text style={[styles.small, { color: colors.text, flex: 1, minWidth: 200 }]}>
            New post URL: <Text style={{ fontWeight: '600' }}>{webPostEditorUrl || '…'}</Text>
          </Text>
          <Pressable
            onPress={() => void copyPostEditorUrl()}
            style={[styles.smallAction, { backgroundColor: colors.infoBtn, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
          >
            <Copy size={14} color="#fff" />
            <Text style={styles.actionText}>Copy link</Text>
          </Pressable>
          <Pressable
            onPress={onOpenNewPost}
            style={[styles.smallAction, { backgroundColor: '#2563eb', flexDirection: 'row', alignItems: 'center', gap: 6 }]}
          >
            <Text style={styles.actionText}>Compose new post</Text>
          </Pressable>
        </View>
      </View>

      {filtered.map((post) => (
        <Pressable
          key={post.slug}
          onPress={() => onOpenPost(post.slug)}
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.listRowTop}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{post.title || post.slug}</Text>
            <Text style={[styles.small, { color: colors.muted }]}>/{post.slug}</Text>
          </View>
          <Text style={[styles.small, { color: colors.muted }]} numberOfLines={2}>
            {post.excerpt || post.category || '—'}
          </Text>
          <Text style={[styles.small, { color: '#2563eb', marginTop: 8, fontWeight: '700' }]}>Tap to edit</Text>
        </Pressable>
      ))}
    </View>
  );
}
