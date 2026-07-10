import { StyleSheet } from 'react-native';

import { resolveShadow } from '../../../lib/platformShadow';

export const cmsStyles = StyleSheet.create({
  page: { gap: 16 },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  pageHeaderText: { flex: 1, minWidth: 200, gap: 4 },
  pageTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.2 },
  pageSubtitle: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  ghostBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ghostBtnText: { fontSize: 13, fontWeight: '700' },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: {
    flexGrow: 1,
    flexBasis: 140,
    minWidth: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    gap: 4,
    ...resolveShadow({
      shadowColor: '#0f172a',
      shadowOpacity: 0.04,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    }),
  },
  metricValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  metricLabel: { fontSize: 12, fontWeight: '600' },
  hubGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  hubCard: {
    flexGrow: 1,
    flexBasis: 200,
    minWidth: 180,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  hubCardTitle: { fontSize: 15, fontWeight: '800' },
  hubCardDesc: { fontSize: 12, lineHeight: 17, fontWeight: '500' },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontWeight: '700' },
  tableShell: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  tableHeadCell: { fontSize: 11, fontWeight: '800', letterSpacing: 0.06, textTransform: 'uppercase' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  tableRowPressable: { cursor: 'pointer' as const },
  colTitle: { flex: 3, minWidth: 0 },
  colCategory: { flex: 1.2, minWidth: 72 },
  colStatus: { width: 88 },
  colDate: { width: 100 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowMeta: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.04, textTransform: 'uppercase' },
  editorShell: { gap: 12 },
  editorTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  editorColumns: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  editorMain: { flex: 1, minWidth: 0, gap: 12 },
  editorAside: { width: 300, minWidth: 260, gap: 10 },
  editorPreviewPane: {
    flex: 1,
    minWidth: 280,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
    minHeight: 420,
  },
  previewLabel: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.08,
    textTransform: 'uppercase',
  },
  fieldGroup: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  fieldLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.06, textTransform: 'uppercase' },
  coverPreview: { width: '100%', height: 140, borderRadius: 10, backgroundColor: '#f1f5f9' },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryChipText: { fontSize: 12, fontWeight: '700' },
  toggleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emptyState: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptySubtitle: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
});

export function fmtCmsDate(ts: number | null | undefined): string {
  const n = Number(ts || 0);
  if (!n) return '—';
  try {
    return new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '—';
  }
}

export function blogPostStatus(post: { status?: string; published_at?: number }): 'draft' | 'published' {
  if (post.status === 'draft') return 'draft';
  if (Number(post.published_at || 0) <= 0) return 'draft';
  return 'published';
}
