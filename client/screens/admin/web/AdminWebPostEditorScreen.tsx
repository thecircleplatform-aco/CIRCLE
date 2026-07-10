import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { ArrowLeft, ExternalLink, Sparkles, Upload } from 'lucide-react-native';
import type { AdminCmsBlogPost } from '../../../lib/adminApi';
import {
  adminGenerateBlogHtmlFromDraft,
  createAdminCmsBlogPost,
  deleteAdminCmsBlogPost,
  updateAdminCmsBlogPost,
} from '../../../lib/adminApi';
import { circleBlogPostUrl } from '../../../lib/circlePublicLinks';
import AdminWebBlogPreview from './AdminWebBlogPreview';
import { CmsGhostButton, CmsPrimaryButton } from './AdminWebCmsPageHeader';
import { DEFAULT_WEB_BLOG_CATEGORY, WEB_BLOG_CATEGORIES } from './adminWebDefaults';
import { blogPostStatus, cmsStyles } from './adminWebCmsStyles';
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

function ToggleChip({
  label,
  active,
  onPress,
  colors,
  activeBg,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  colors: Colors;
  activeBg: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        cmsStyles.categoryChip,
        {
          borderColor: active ? colors.accent : colors.border,
          backgroundColor: active ? activeBg : colors.cardSoft,
        },
      ]}
    >
      <Text style={[cmsStyles.categoryChipText, { color: active ? colors.accent : colors.muted }]}>{label}</Text>
    </Pressable>
  );
}

export default function AdminWebPostEditorScreen(props: Props) {
  const {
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
  } = props;

  const { width } = useWindowDimensions();
  const showSidePreview = width >= 960;
  const [blogAiDraft, setBlogAiDraft] = useState('');
  const [blogAiBusy, setBlogAiBusy] = useState(false);
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);

  const post = useMemo(() => {
    if (mode !== 'edit' || !editSlug) return null;
    return webBlogPosts.find((p) => p.slug === editSlug) || null;
  }, [mode, editSlug, webBlogPosts]);

  const isNew = mode === 'new';
  const title = isNew ? webNewBlogTitle : post?.title || '';
  const slug = isNew ? webNewBlogSlug : post?.slug || '';
  const category = isNew ? webNewBlogCategory : post?.category || DEFAULT_WEB_BLOG_CATEGORY;
  const dek = isNew ? webNewBlogDek : post?.dek || '';
  const excerpt = isNew ? webNewBlogExcerpt : post?.excerpt || '';
  const coverUrl = isNew ? webNewBlogCoverImageUrl : post?.cover_image_url || '';
  const bodyHtml = isNew ? webNewBlogHtml : post?.body_html || '';
  const featured = isNew ? webNewBlogFeatured : Number(post?.featured || 0) === 1;
  const appWhatsNew = isNew ? webNewBlogAppWhatsNew : Number(post?.app_whats_new || 0) === 1;
  const status = isNew ? 'draft' : blogPostStatus(post || {});

  const previewProps = {
    title,
    dek,
    excerpt,
    coverImageUrl: coverUrl || null,
    bodyHtml,
    category,
    colors,
  };

  const runAiGenerate = () => {
    if (!sessionUserId || !blogAiDraft.trim()) return;
    void (async () => {
      setBlogAiBusy(true);
      try {
        const html = await adminGenerateBlogHtmlFromDraft(sessionUserId, {
          sourceText: blogAiDraft,
          title,
          dek,
          excerpt,
        });
        if (isNew) setWebNewBlogHtml(html);
        else if (post) patchWebBlogPost(post.slug, { body_html: html });
        Alert.alert('Content generated', 'Review the body HTML, then save or publish.');
      } catch (e) {
        Alert.alert('AI failed', e instanceof Error ? e.message : String(e));
      } finally {
        setBlogAiBusy(false);
      }
    })();
  };

  const saveNew = async (publish: boolean) => {
    if (!sessionUserId) return;
    if (!webNewBlogTitle.trim()) {
      Alert.alert('Title required', 'Add a title before saving.');
      return;
    }
    if (!webNewBlogHtml.trim()) {
      Alert.alert('Body required', 'Add post HTML before saving.');
      return;
    }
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
      publish,
      status: publish ? 'published' : 'draft',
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
      Alert.alert(publish ? 'Published' : 'Draft saved', `Slug: ${created.slug}`);
      onBackToList();
    }
  };

  const saveEdit = async (publish: boolean) => {
    if (!sessionUserId || !post) return;
    await updateAdminCmsBlogPost(sessionUserId, editSlug || post.slug, {
      slug: post.slug,
      title: post.title,
      category: post.category,
      dek: post.dek,
      excerpt: post.excerpt,
      bodyHtml: post.body_html,
      coverImageUrl: post.cover_image_url,
      featured: Number(post.featured || 0) === 1,
      appWhatsNew: Number(post.app_whats_new || 0) === 1,
      publish,
      status: publish ? 'published' : 'draft',
    });
    Alert.alert(publish ? 'Published' : 'Draft saved');
  };

  if (mode === 'edit' && editSlug && !post) {
    return (
      <View style={[cmsStyles.emptyState, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.emptyTitle, { color: colors.text }]}>Post not found</Text>
        <Text style={[cmsStyles.emptySubtitle, { color: colors.muted }]}>Slug: {editSlug}</Text>
        <CmsPrimaryButton colors={colors} label="Back to posts" onPress={onBackToList} />
      </View>
    );
  }

  const editorFields = (
    <>
      <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted }]}>Title</Text>
        <TextInput
          placeholder="Post title"
          placeholderTextColor={colors.muted}
          value={title}
          onChangeText={(v) => (isNew ? setWebNewBlogTitle(v) : post && patchWebBlogPost(post.slug, { title: v }))}
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 0 }]}
        />
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted, marginTop: 4 }]}>URL slug</Text>
        <TextInput
          placeholder="auto-from-title"
          placeholderTextColor={colors.muted}
          value={slug}
          onChangeText={(v) => (isNew ? setWebNewBlogSlug(v) : post && patchWebBlogPost(post.slug, { slug: v }))}
          autoCapitalize="none"
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 0 }]}
        />
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted, marginTop: 4 }]}>Category</Text>
        <View style={cmsStyles.categoryRow}>
          {WEB_BLOG_CATEGORIES.map((c) => (
            <Pressable
              key={c.id}
              onPress={() =>
                isNew ? setWebNewBlogCategory(c.id) : post && patchWebBlogPost(post.slug, { category: c.id })
              }
              style={[
                cmsStyles.categoryChip,
                {
                  borderColor: category === c.id ? colors.accent : colors.border,
                  backgroundColor: category === c.id ? 'rgba(37,99,235,0.1)' : colors.cardSoft,
                },
              ]}
            >
              <Text style={[cmsStyles.categoryChipText, { color: category === c.id ? colors.accent : colors.muted }]}>
                {c.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted }]}>Cover image</Text>
        {coverUrl ? (
          <Image source={{ uri: coverUrl }} style={cmsStyles.coverPreview} resizeMode="cover" />
        ) : null}
        <TextInput
          placeholder="Image URL or upload below"
          placeholderTextColor={colors.muted}
          value={coverUrl}
          onChangeText={(v) =>
            isNew ? setWebNewBlogCoverImageUrl(v) : post && patchWebBlogPost(post.slug, { cover_image_url: v })
          }
          autoCapitalize="none"
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 0 }]}
        />
        <Pressable
          disabled={webCoverUploadBusy}
          onPress={() => void handleWebBlogCoverUpload(isNew ? 'new' : { slug: post!.slug })}
          style={[
            styles.smallAction,
            {
              backgroundColor: webCoverUploadBusy ? colors.muted : colors.infoBtn,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              alignSelf: 'flex-start',
              opacity: webCoverUploadBusy ? 0.7 : 1,
            },
          ]}
        >
          <Upload size={14} color="#fff" />
          <Text style={styles.actionText}>{webCoverUploadBusy ? 'Uploading…' : 'Upload cover'}</Text>
        </Pressable>
      </View>

      <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted }]}>Subtitle & excerpt</Text>
        <TextInput
          placeholder="Dek (optional subtitle)"
          placeholderTextColor={colors.muted}
          value={dek}
          onChangeText={(v) => (isNew ? setWebNewBlogDek(v) : post && patchWebBlogPost(post.slug, { dek: v }))}
          style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 0 }]}
        />
        <TextInput
          placeholder="Excerpt (SEO / listing card)"
          placeholderTextColor={colors.muted}
          value={excerpt}
          onChangeText={(v) => (isNew ? setWebNewBlogExcerpt(v) : post && patchWebBlogPost(post.slug, { excerpt: v }))}
          multiline
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.cardSoft,
              borderColor: colors.border,
              minHeight: 72,
              textAlignVertical: 'top',
              marginBottom: 0,
            },
          ]}
        />
      </View>

      <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted }]}>Body (HTML)</Text>
        <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.cardSoft, gap: 8 }]}>
          <Text style={[styles.small, { color: colors.muted }]}>
            Paste HTML or use AI to generate from an outline. Server sanitizes scripts on save.
          </Text>
          <TextInput
            placeholder="Outline for AI…"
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
                minHeight: 72,
                textAlignVertical: 'top',
                marginBottom: 0,
              },
            ]}
          />
          <Pressable
            disabled={!sessionUserId || blogAiBusy || !blogAiDraft.trim()}
            onPress={runAiGenerate}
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
            <Text style={styles.actionText}>Generate with AI</Text>
          </Pressable>
        </View>
        <TextInput
          placeholder="<p>Post content…</p>"
          placeholderTextColor={colors.muted}
          value={bodyHtml}
          onChangeText={(v) =>
            isNew ? setWebNewBlogHtml(v) : post && patchWebBlogPost(post.slug, { body_html: v })
          }
          multiline
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.cardSoft,
              borderColor: colors.border,
              minHeight: 220,
              textAlignVertical: 'top',
              fontFamily: Platform.OS === 'web' ? 'ui-monospace, monospace' : undefined,
              marginBottom: 0,
            },
          ]}
        />
      </View>

      <View style={[cmsStyles.fieldGroup, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={[cmsStyles.fieldLabel, { color: colors.muted }]}>Distribution</Text>
        <View style={cmsStyles.toggleRow}>
          <ToggleChip
            label={featured ? 'Featured: ON' : 'Featured: OFF'}
            active={featured}
            onPress={() =>
              isNew
                ? setWebNewBlogFeatured((p) => !p)
                : post && patchWebBlogPost(post.slug, { featured: featured ? 0 : 1 })
            }
            colors={colors}
            activeBg="rgba(245,158,11,0.15)"
          />
          <ToggleChip
            label={appWhatsNew ? "App What's new: ON" : "App What's new: OFF"}
            active={appWhatsNew}
            onPress={() =>
              isNew
                ? setWebNewBlogAppWhatsNew((p) => !p)
                : post && patchWebBlogPost(post.slug, { app_whats_new: appWhatsNew ? 0 : 1 })
            }
            colors={colors}
            activeBg="rgba(37,99,235,0.12)"
          />
        </View>
      </View>
    </>
  );

  const previewPane = <AdminWebBlogPreview {...previewProps} />;

  return (
    <View style={cmsStyles.editorShell}>
      <View style={[cmsStyles.editorTopBar, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
          <Pressable onPress={onBackToList} hitSlop={8}>
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[cmsStyles.pageTitle, { color: colors.text, fontSize: 18 }]} numberOfLines={1}>
              {isNew ? 'New post' : title || 'Edit post'}
            </Text>
            <Text style={[styles.small, { color: colors.muted }]}>
              {status === 'published' ? 'Published' : 'Draft'}
              {slug ? ` · /${slug}` : ''}
            </Text>
          </View>
        </View>
        <View style={cmsStyles.headerActions}>
          {!showSidePreview ? (
            <CmsGhostButton
              colors={colors}
              label={showPreviewMobile ? 'Hide preview' : 'Preview'}
              onPress={() => setShowPreviewMobile((p) => !p)}
            />
          ) : null}
          {!isNew && status === 'published' && slug ? (
            <Pressable
              onPress={() => void Linking.openURL(circleBlogPostUrl(slug)).catch(() => {})}
              style={[cmsStyles.ghostBtn, { borderColor: colors.border, backgroundColor: colors.cardSoft }]}
            >
              <ExternalLink size={14} color={colors.text} />
              <Text style={[cmsStyles.ghostBtnText, { color: colors.text }]}>Live</Text>
            </Pressable>
          ) : null}
          <CmsGhostButton
            colors={colors}
            label="Save draft"
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    if (isNew) await saveNew(false);
                    else await saveEdit(false);
                  })
                : undefined
            }
          />
          <CmsPrimaryButton
            colors={colors}
            label="Publish"
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    if (isNew) await saveNew(true);
                    else await saveEdit(true);
                  })
                : undefined
            }
          />
          {!isNew && post ? (
            <Pressable
              onPress={() =>
                sessionUserId
                  ? Alert.alert('Delete post?', `Permanently delete “${post.title}”?`, [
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
              style={[styles.smallAction, { backgroundColor: colors.danger }]}
            >
              <Text style={styles.actionText}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {showSidePreview ? (
        <View style={cmsStyles.editorColumns}>
          <View style={cmsStyles.editorMain}>{editorFields}</View>
          <View style={cmsStyles.editorPreviewPane}>{previewPane}</View>
        </View>
      ) : (
        <>
          {showPreviewMobile ? previewPane : null}
          {editorFields}
        </>
      )}
    </View>
  );
}
