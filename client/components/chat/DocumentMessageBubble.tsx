import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { FileText } from 'lucide-react-native';

import type { DocumentMeta } from '@/lib/fileSend';

type Props = {
  doc: DocumentMeta;
  darkMode?: boolean;
};

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentMessageBubble({ doc, darkMode = false }: Props) {
  const sizeLabel = formatSize(doc.sizeBytes);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => void Linking.openURL(doc.mediaUrl).catch(() => {})}
      style={[styles.card, { backgroundColor: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)' }]}
    >
      <View style={[styles.iconWrap, { backgroundColor: darkMode ? '#1e3a5f' : '#dbeafe' }]}>
        <FileText size={22} color={darkMode ? '#7dd3fc' : '#0369a1'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: darkMode ? '#f8fafc' : '#0f172a' }]} numberOfLines={2}>
          {doc.fileName}
        </Text>
        <Text style={[styles.meta, { color: darkMode ? '#94a3b8' : '#64748b' }]}>
          {[doc.mimeType, sizeLabel].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    maxWidth: 300,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
  },
});
