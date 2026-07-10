import React, { useMemo } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';

type Props = {
  title: string;
  dek?: string | null;
  excerpt?: string;
  coverImageUrl?: string | null;
  bodyHtml: string;
  category?: string;
  colors: { text: string; muted: string; border: string; cardSoft: string };
};

function buildPreviewDocument({
  title,
  dek,
  excerpt,
  coverImageUrl,
  bodyHtml,
  category,
}: Omit<Props, 'colors'>) {
  const cover = coverImageUrl
    ? `<img src="${coverImageUrl.replace(/"/g, '&quot;')}" alt="" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;margin-bottom:20px;" />`
    : '';
  const safeBody = String(bodyHtml || '').trim() || '<p style="color:#64748b">Start writing to see a preview…</p>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:24px 20px 32px;background:#fff;color:#0f172a;line-height:1.65;}
    .cat{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-bottom:8px;}
    h1{font-size:28px;line-height:1.2;margin:0 0 10px;font-weight:800;letter-spacing:-.02em;}
    .dek{font-size:17px;color:#334155;margin:0 0 12px;}
    .excerpt{font-size:14px;color:#64748b;margin:0 0 20px;}
    p{margin:0 0 14px;} h2{font-size:20px;margin:22px 0 10px;} h3{font-size:17px;margin:18px 0 8px;}
    ul,ol{margin:0 0 14px;padding-left:22px;} a{color:#2563eb;} blockquote{border-left:3px solid #e2e8f0;margin:0 0 14px;padding-left:14px;color:#475569;}
  </style></head><body>
  ${category ? `<div class="cat">${category.replace(/</g, '')}</div>` : ''}
  <h1>${title.replace(/</g, '&lt;') || 'Untitled post'}</h1>
  ${dek ? `<p class="dek">${dek.replace(/</g, '&lt;')}</p>` : ''}
  ${excerpt && !dek ? `<p class="excerpt">${excerpt.replace(/</g, '&lt;')}</p>` : ''}
  ${cover}
  ${safeBody}
  </body></html>`;
}

export default function AdminWebBlogPreview(props: Props) {
  const doc = useMemo(() => buildPreviewDocument(props), [props]);

  if (Platform.OS === 'web') {
    return (
      <View style={[cmsPreviewStyles.wrap, { borderColor: props.colors.border, backgroundColor: '#fff' }]}>
        <Text style={[cmsPreviewStyles.label, { color: props.colors.muted, borderBottomColor: props.colors.border }]}>
          Live preview
        </Text>
        {/* eslint-disable-next-line react/no-unknown-property */}
        <iframe
          title="Blog post preview"
          srcDoc={doc}
          style={{ flex: 1, width: '100%', minHeight: 360, border: 'none', backgroundColor: '#fff' }}
        />
      </View>
    );
  }

  return (
    <View style={[cmsPreviewStyles.wrap, { borderColor: props.colors.border, backgroundColor: props.colors.cardSoft }]}>
      <Text style={[cmsPreviewStyles.label, { color: props.colors.muted, borderBottomColor: props.colors.border }]}>
        Preview
      </Text>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Text style={{ color: props.colors.text, fontWeight: '800', fontSize: 18 }}>{props.title || 'Untitled'}</Text>
        {props.dek ? <Text style={{ color: props.colors.muted, marginTop: 6 }}>{props.dek}</Text> : null}
        <Text style={{ color: props.colors.muted, marginTop: 10, fontSize: 12 }}>
          Open admin on desktop web for full HTML preview.
        </Text>
      </ScrollView>
    </View>
  );
}

const cmsPreviewStyles = {
  wrap: { flex: 1, borderWidth: 1, borderRadius: 12, overflow: 'hidden' as const, minHeight: 380 },
  label: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    fontSize: 11,
    fontWeight: '800' as const,
    letterSpacing: 0.08,
    textTransform: 'uppercase' as const,
  },
};
