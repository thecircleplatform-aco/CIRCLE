import { StyleSheet } from 'react-native';

import { resolveShadow } from '../../../lib/platformShadow';

/** Subset of admin dashboard styles used by Web Control sub-screens. */
export const webStyles = StyleSheet.create({
  stack: { gap: 12 },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: 0.1 },
  panelLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  quickActionBar: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minWidth: 220,
    flexGrow: 1,
    ...resolveShadow({
      shadowColor: '#0f172a',
      shadowOpacity: 0.05,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    }),
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  inputHalf: { flex: 1, marginBottom: 8 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%' },
  searchInput: { flex: 1, marginBottom: 0 },
  listRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  smallAction: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10 },
  actionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
