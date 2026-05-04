import {
  Download,
  Forward,
  Layers,
  MapPin,
  MessageCircleReply,
  Pin,
  SmilePlus,
  Star,
} from 'lucide-react-native';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

export type ViewerActionId =
  | 'goTo'
  | 'reply'
  | 'react'
  | 'star'
  | 'edit'
  | 'pin'
  | 'forward'
  | 'download';

type Props = {
  variant: 'mobile' | 'web';
  onAction: (id: ViewerActionId) => void;
  /** Filled star for the Star action (favourites). */
  starFilled?: boolean;
  /** Hide studio edit (e.g. stickers or multi-image albums). */
  showEdit?: boolean;
};

const ACTIONS: { id: ViewerActionId; label: string; Icon: typeof MapPin }[] = [
  { id: 'goTo', label: 'In chat', Icon: MapPin },
  { id: 'reply', label: 'Reply', Icon: MessageCircleReply },
  { id: 'react', label: 'React', Icon: SmilePlus },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'edit', label: 'Edit', Icon: Layers },
  { id: 'pin', label: 'Pin', Icon: Pin },
  { id: 'forward', label: 'Forward', Icon: Forward },
  { id: 'download', label: 'Save', Icon: Download },
];

function IconGlyph({ children }: { children: React.ReactNode }) {
  return <View style={styles.glyph}>{children}</View>;
}

export function ViewerActions({ variant, onAction, starFilled, showEdit = true }: Props) {
  const isWeb = variant === 'web';
  const content = ACTIONS.filter((a) => a.id !== 'edit' || showEdit).map(({ id, label, Icon }) => {
    const isStar = id === 'star';
    const starColor = isStar && starFilled ? '#fbbf24' : '#f1f5f9';
    const starFill = isStar && starFilled ? '#fbbf24' : 'transparent';
    return (
      <Pressable
        key={id}
        onPress={() => onAction(id)}
        style={({ pressed }) => [
          isWeb ? styles.chipWeb : styles.chipMobile,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={isStar && starFilled ? 'Remove from favourites' : label}
      >
        <IconGlyph>
          {isStar ? (
            <Star color={starColor} size={isWeb ? 20 : 22} strokeWidth={2} fill={starFill} />
          ) : (
            <Icon color="#f1f5f9" size={isWeb ? 20 : 22} strokeWidth={2} />
          )}
        </IconGlyph>
        <Text style={isWeb ? styles.labelWeb : styles.labelMobile}>
          {isStar && starFilled ? 'Favourited' : label}
        </Text>
      </Pressable>
    );
  });

  if (isWeb) {
    return (
      <View style={styles.webWrap}>
        <View style={styles.webRow}>{content}</View>
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.mobileScroll}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  mobileScroll: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    alignItems: 'center',
  },
  chipMobile: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    minWidth: 72,
    marginRight: 10,
  },
  webWrap: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  webRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  chipWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  labelMobile: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(248,250,252,0.85)',
  },
  labelWeb: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(248,250,252,0.9)',
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  glyph: {
    pointerEvents: 'none',
  },
});
