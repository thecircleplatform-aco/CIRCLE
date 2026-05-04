import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Sparkles, Upload } from 'lucide-react-native';
import type { AdminCmsBlogPost } from '../../../lib/adminApi';
import {
  adminGenerateBlogHtmlFromDraft,
  createAdminCmsBlogPost,
  deleteAdminCmsBlogPost,
  updateAdminCmsBlogPost,
} from '../../../lib/adminApi';
import { DEFAULT_WEB_BLOG_CATEGORY } from './adminWebDefaults';
import { webStyles as styles } from './adminWebSharedStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  infoBtn: string;
  neutralBtnAlt: string;
  amberBtn: string;
  danger: string;
};

type Props = {
  colors: Colors;
  mode: 'new' | 'edit';
  editSlug: string | null;
  webBlogPosts: AdminCmsBlogPost[];
  sessionUserId: string | null;
  webNewBlogSlug: string;
  setWebNewBlogSlug: (v: string) => void;
  webNewBlogTitle: string;
  setWebNewBlogTitle: (v: string) => void;
  webNewBlogCategory: string;
  setWebNewBlogCategory: (v: string) => void;
  webNewBlogDek: string;
  setWebNewBlogDek: (v: string) => void;
  webNewBlogExcerpt: string;
  setWebNewBlogExcerpt: (v: string) => void;
  webNewBlogCoverImageUrl: string;
  setWebNewBlogCoverImageUrl: (v: string) => void;
  webNewBlogHtml: string;
  setWebNewBlogHtml: (v: string) => void;
  webNewBlogFeatured: boolean;
  setWebNewBlogFeatured: (v: boolean | ((p: boolean) => boolean)) => void;
  webNewBlogAppWhatsNew: boolean;
  setWebNewBlogAppWhatsNew: (v: boolean | ((p: boolean) => boolean)) => void;
  webCoverUploadBusy: boolean;
  patchWebBlogPost: (slug: string, patch: Partial<AdminCmsBlogPost>) => void;
  handleWebBlogCoverUpload: (target: 'new' | { slug: string }) => Promise<void>;
  withRefresh: (fn: () => Promise<void>) => Promise<void>;
  onBackToList: () => void;
};

export default function AdminWebPostEditorScreen({
  colors,
  mode,
  editSlug,
  webBlogPosts,
  sessionUserId,
  webNewBlogSlug,
  setWebNewBlogSlug,
  webNewBlogTitle,
  setWebNewBlogTitle,
  webNewBlogCategory,
  setWebNewBlogCategory,
  webNewBlogDek,
  setWebNewBlogDek,
  webNewBlogExcerpt,
  setWebNewBlogExcerpt,
  webNewBlogCoverImageUrl,
  setWebNewBlogCoverImageUrl,
  webNewBlogHtml,
  setWebNewBlogHtml,
  webNewBlogFeatured,
  setWebNewBlogFeatured,
  webNewBlogAppWhatsNew,
  setWebNewBlogAppWhatsNew,
  webCoverUploadBusy,
  patchWebBlogPost,
  handleWebBlogCoverUpload,
  withRefresh,
  onBackToList,
}: Props) {
  const [blogAiDraft, setBlogAiDraft] = useState('');
  const [blogAiBusy, setBlogAiBusy] = useState(false);

  const post = useMemo(() => {
    if (mode !== 'edit' || !editSlug) return null;
    return webBlogPosts.find((p) => p.slug === editSlug) || null;
  }, [mode, editSlug, webBlogPosts]);

  if (mode === 'edit' && editSlug && !post) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Post not found</Text>
        <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>Slug: {editSlug}</Text>
        <Pressable onPress={onBackToList} style={[styles.smallAction, { backgroundColor: colors.accent, marginTop: 12, alignSelf: 'flex-start' }]}>
          <Text style={styles.actionText}>Back to list</Text>
        </Pressable>
      </View>
    );
  }

  if (mode === 'new') {
    return (
      <View style={styles.stack}>
        <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.panelLabel, { color: colors.muted }]}>Create new post</Text>
          <Pressable onPress={onBackToList} style={[styles.smallAction, { backgroundColor: colors.muted, alignSelf: 'flex-start' }]}>
            <Text style={styles.actionText}>Back to list</Text>
          </Pressable>
        </View>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TextInput
            placeholder="Title"
            placeholderTextColor={colors.muted}
            value={webNewBlogTitle}
            onChangeText={setWebNewBlogTitle}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Slug (optional; auto-generated from title)"
            placeholderTextColor={colors.muted}
            value={webNewBlogSlug}
            onChangeText={setWebNewBlogSlug}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Category (company, release-notes, RN, security…)"
            placeholderTextColor={colors.muted}
            value={webNewBlogCategory}
            onChangeText={setWebNewBlogCategory}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Cover image URL (optional; or upload from your computer below)"
            placeholderTextColor={colors.muted}
            value={webNewBlogCoverImageUrl}
            onChangeText={setWebNewBlogCoverImageUrl}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <View style={[styles.inlineRow, { flexWrap: 'wrap' }]}>
            <Pressable
              disabled={webCoverUploadBusy}
              onPress={() => void handleWebBlogCoverUpload('new')}
              style={[
                styles.smallAction,
                {
                  backgroundColor: webCoverUploadBusy ? colors.muted : colors.infoBtn,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  opacity: webCoverUploadBusy ? 0.7 : 1,
                },
              ]}
            >
              <Upload size={14} color="#fff" />
              <Text style={styles.actionText}>Upload cover to R2</Text>
            </Pressable>
            {webCoverUploadBusy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
          </View>
          <TextInput
            placeholder="Dek (optional short subtitle)"
            placeholderTextColor={colors.muted}
            value={webNewBlogDek}
            onChangeText={setWebNewBlogDek}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Excerpt (optional; auto-generated from HTML if blank)"
            placeholderTextColor={colors.muted}
            value={webNewBlogExcerpt}
            onChangeText={setWebNewBlogExcerpt}
            multiline
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 64, textAlignVertical: 'top' }]}
          />
          <View
            style={[
              styles.quickActionBar,
              { backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 8, gap: 8 },
            ]}
          >
            <Text style={[styles.small, { color: colors.muted }]}>
              AI (DeepSeek): add notes, bullets, or a rough draft, then generate HTML into the field below.
            </Text>
            <TextInput
              placeholder="Draft for AI — outline, bullets, or paste rough copy…"
              placeholderTextColor={colors.muted}
              value={blogAiDraft}
              onChangeText={setBlogAiDraft}
              multiline
              editable={!blogAiBusy}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  minHeight: 88,
                  textAlignVertical: 'top',
                },
              ]}
            />
            <Pressable
              disabled={!sessionUserId || blogAiBusy || !blogAiDraft.trim()}
              onPress={() =>
                sessionUserId && blogAiDraft.trim()
                  ? void (async () => {
                      setBlogAiBusy(true);
                      try {
                        const html = await adminGenerateBlogHtmlFromDraft(sessionUserId, {
                          sourceText: blogAiDraft,
                          title: webNewBlogTitle,
                          dek: webNewBlogDek,
                          excerpt: webNewBlogExcerpt,
                        });
                        setWebNewBlogHtml(html);
                        Alert.alert('HTML ready', 'Review and edit the generated HTML before publishing.');
                      } catch (e) {
                        Alert.alert('AI failed', e instanceof Error ? e.message : String(e));
                      } finally {
                        setBlogAiBusy(false);
                      }
                    })()
                  : undefined
              }
              style={[
                styles.smallAction,
                {
                  backgroundColor: !sessionUserId || !blogAiDraft.trim() ? colors.muted : colors.infoBtn,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  alignSelf: 'flex-start',
                  opacity: blogAiBusy ? 0.75 : 1,
                },
              ]}
            >
              {blogAiBusy ? <ActivityIndicator size="small" color="#fff" /> : <Sparkles size={16} color="#fff" />}
              <Text style={styles.actionText}>Generate HTML with DeepSeek</Text>
            </Pressable>
          </View>
          <TextInput
            placeholder="Post HTML (required)"
            placeholderTextColor={colors.muted}
            value={webNewBlogHtml}
            onChangeText={setWebNewBlogHtml}
            multiline
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 180, textAlignVertical: 'top' }]}
          />
          <View style={styles.actionsWrap}>
            <Pressable
              style={[styles.smallAction, { backgroundColor: webNewBlogFeatured ? colors.amberBtn : colors.neutralBtnAlt }]}
              onPress={() => setWebNewBlogFeatured((prev) => !prev)}
            >
              <Text style={styles.actionText}>{webNewBlogFeatured ? 'Featured: ON' : 'Featured: OFF'}</Text>
            </Pressable>
            <Pressable
              style={[styles.smallAction, { backgroundColor: webNewBlogAppWhatsNew ? colors.accent : colors.neutralBtnAlt }]}
              onPress={() => setWebNewBlogAppWhatsNew((prev) => !prev)}
            >
              <Text style={styles.actionText}>
                {webNewBlogAppWhatsNew ? "App What's new: ON" : "App What's new: OFF"}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.smallAction, { backgroundColor: colors.accent }]}
              onPress={() =>
                sessionUserId
                  ? void withRefresh(async () => {
                      const created = await createAdminCmsBlogPost(sessionUserId, {
                        slug: webNewBlogSlug || undefined,
                        title: webNewBlogTitle,
                        category: webNewBlogCategory || DEFAULT_WEB_BLOG_CATEGORY,
                        dek: webNewBlogDek || null,
                        excerpt: webNewBlogExcerpt,
                        bodyHtml: webNewBlogHtml,
                        coverImageUrl: webNewBlogCoverImageUrl || null,
                        featured: webNewBlogFeatured,
                        appWhatsNew: webNewBlogAppWhatsNew,
                      });
                      if (created) {
                        setWebNewBlogSlug('');
                        setWebNewBlogTitle('');
                        setWebNewBlogCategory(DEFAULT_WEB_BLOG_CATEGORY);
                        setWebNewBlogDek('');
                        setWebNewBlogExcerpt('');
                        setWebNewBlogCoverImageUrl('');
                        setWebNewBlogHtml('');
                        setWebNewBlogFeatured(false);
                        setWebNewBlogAppWhatsNew(false);
                        Alert.alert('Post created', `Slug: ${created.slug}`);
                        onBackToList();
                      }
                    })
                  : undefined
              }
            >
              <Text style={styles.actionText}>Publish post</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (!post) return null;

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>Edit post</Text>
        <Pressable onPress={onBackToList} style={[styles.smallAction, { backgroundColor: colors.muted, alignSelf: 'flex-start' }]}>
          <Text style={styles.actionText}>Back to list</Text>
        </Pressable>
      </View>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.listRowTop}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{post.title || post.slug}</Text>
          <Text style={[styles.small, { color: colors.muted }]}>/{post.slug}</Text>
        </View>
        <TextInput
          placeholder="Title"
          placeholderTextColor={colors.muted}
          value={post.title || ''}
          onChangeText={(v) => patchWebBlogPost(post.slug, { title: v })}
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
        />
        <TextInput
          placeholder="Slug"
          placeholderTextColor={colors.muted}
          value={post.slug || ''}
          onChangeText={(v) => patchWebBlogPost(post.slug, { slug: v })}
          autoCapitalize="none"
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
        />
        <View style={styles.inputRow}>
          <TextInput
            placeholder="Category"
            placeholderTextColor={colors.muted}
            value={post.category || ''}
            onChangeText={(v) => patchWebBlogPost(post.slug, { category: v })}
            style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Cover image URL"
            placeholderTextColor={colors.muted}
            value={post.cover_image_url || ''}
            onChangeText={(v) => patchWebBlogPost(post.slug, { cover_image_url: v })}
            autoCapitalize="none"
            style={[styles.input, styles.inputHalf, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
        </View>
        <View style={[styles.inlineRow, { flexWrap: 'wrap', marginBottom: 4 }]}>
          <Pressable
            disabled={webCoverUploadBusy}
            onPress={() => void handleWebBlogCoverUpload({ slug: post.slug })}
            style={[
              styles.smallAction,
              {
                backgroundColor: webCoverUploadBusy ? colors.muted : colors.infoBtn,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                opacity: webCoverUploadBusy ? 0.7 : 1,
              },
            ]}
          >
            <Upload size={14} color="#fff" />
            <Text style={styles.actionText}>Upload cover to R2</Text>
          </Pressable>
        </View>
        <TextInput
          placeholder="Dek"
          placeholderTextColor={colors.muted}
          value={post.dek || ''}
          onChangeText={(v) => patchWebBlogPost(post.slug, { dek: v })}
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
        />
        <TextInput
          placeholder="Excerpt"
          placeholderTextColor={colors.muted}
          value={post.excerpt || ''}
          onChangeText={(v) => patchWebBlogPost(post.slug, { excerpt: v })}
          multiline
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 64, textAlignVertical: 'top' }]}
        />
        <View
          style={[
            styles.quickActionBar,
            { backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 8, gap: 8 },
          ]}
        >
          <Text style={[styles.small, { color: colors.muted }]}>
            AI (DeepSeek): draft notes below, then generate HTML (replaces the Post HTML field; save when satisfied).
          </Text>
          <TextInput
            placeholder="Draft for AI — outline, bullets, or paste rough copy…"
            placeholderTextColor={colors.muted}
            value={blogAiDraft}
            onChangeText={setBlogAiDraft}
            multiline
            editable={!blogAiBusy}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.card,
                borderColor: colors.border,
                minHeight: 88,
                textAlignVertical: 'top',
              },
            ]}
          />
          <Pressable
            disabled={!sessionUserId || blogAiBusy || !blogAiDraft.trim()}
            onPress={() =>
              sessionUserId && blogAiDraft.trim()
                ? void (async () => {
                    setBlogAiBusy(true);
                    try {
                      const html = await adminGenerateBlogHtmlFromDraft(sessionUserId, {
                        sourceText: blogAiDraft,
                        title: post.title || '',
                        dek: post.dek || '',
                        excerpt: post.excerpt || '',
                      });
                      patchWebBlogPost(post.slug, { body_html: html });
                      Alert.alert('HTML ready', 'Review the body, then tap Save post.');
                    } catch (e) {
                      Alert.alert('AI failed', e instanceof Error ? e.message : String(e));
                    } finally {
                      setBlogAiBusy(false);
                    }
                  })()
                : undefined
            }
            style={[
              styles.smallAction,
              {
                backgroundColor: !sessionUserId || !blogAiDraft.trim() ? colors.muted : colors.infoBtn,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                alignSelf: 'flex-start',
                opacity: blogAiBusy ? 0.75 : 1,
              },
            ]}
          >
            {blogAiBusy ? <ActivityIndicator size="small" color="#fff" /> : <Sparkles size={16} color="#fff" />}
            <Text style={styles.actionText}>Generate HTML with DeepSeek</Text>
          </Pressable>
        </View>
        <TextInput
          placeholder="Post HTML"
          placeholderTextColor={colors.muted}
          value={post.body_html || ''}
          onChangeText={(v) => patchWebBlogPost(post.slug, { body_html: v })}
          multiline
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 180, textAlignVertical: 'top' }]}
        />
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: Number(post.featured || 0) === 1 ? colors.amberBtn : colors.neutralBtnAlt }]}
            onPress={() => patchWebBlogPost(post.slug, { featured: Number(post.featured || 0) === 1 ? 0 : 1 })}
          >
            <Text style={styles.actionText}>{Number(post.featured || 0) === 1 ? 'Featured: ON' : 'Featured: OFF'}</Text>
          </Pressable>
          <Pressable
            style={[
              styles.smallAction,
              {
                backgroundColor: Number(post.app_whats_new || 0) === 1 ? colors.accent : colors.neutralBtnAlt,
              },
            ]}
            onPress={() =>
              patchWebBlogPost(post.slug, { app_whats_new: Number(post.app_whats_new || 0) === 1 ? 0 : 1 })
            }
          >
            <Text style={styles.actionText}>
              {Number(post.app_whats_new || 0) === 1 ? "App What's new: ON" : "App What's new: OFF"}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    await updateAdminCmsBlogPost(sessionUserId, post.slug, {
                      slug: post.slug,
                      title: post.title,
                      category: post.category,
                      dek: post.dek,
                      excerpt: post.excerpt,
                      bodyHtml: post.body_html,
                      coverImageUrl: post.cover_image_url,
                      featured: Number(post.featured || 0) === 1,
                      appWhatsNew: Number(post.app_whats_new || 0) === 1,
                    });
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>Save post</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.danger }]}
            onPress={() =>
              sessionUserId
                ? Alert.alert('Delete post?', `Delete ${post.slug}?`, [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () =>
                        void withRefresh(async () => {
                          await deleteAdminCmsBlogPost(sessionUserId, post.slug);
                          onBackToList();
                        }),
                    },
                  ])
                : undefined
            }
          >
            <Text style={styles.actionText}>Delete</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
