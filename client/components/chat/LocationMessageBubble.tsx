import React from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';

import { openLocationInMaps, staticMapUrl, type SharedLocation } from '@/lib/circleLocation';

type Props = {
  location: SharedLocation;
  darkMode?: boolean;
  compact?: boolean;
};

export function LocationMessageBubble({ location, darkMode = false, compact = false }: Props) {
  const label = location.label || 'Shared location';
  const mapUri = staticMapUrl(location, compact ? 280 : 360, compact ? 140 : 180);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openLocationInMaps(location)}
      style={[styles.wrap, compact && styles.wrapCompact]}
    >
      <Image source={{ uri: mapUri }} style={[styles.map, compact && styles.mapCompact]} resizeMode="cover" />
      <View style={styles.row}>
        <MapPin size={16} color={darkMode ? '#7dd3fc' : '#0284c7'} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: darkMode ? '#f8fafc' : '#0f172a' }]} numberOfLines={2}>
            {label}
          </Text>
          <Text style={[styles.coords, { color: darkMode ? '#94a3b8' : '#64748b' }]}>
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderRadius: 12,
    maxWidth: 320,
  },
  wrapCompact: {
    maxWidth: 260,
  },
  map: {
    width: '100%',
    height: 180,
    backgroundColor: '#e2e8f0',
  },
  mapCompact: {
    height: 140,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  coords: {
    marginTop: 2,
    fontSize: 12,
  },
});
