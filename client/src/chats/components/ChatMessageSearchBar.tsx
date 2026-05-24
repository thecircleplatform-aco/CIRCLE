import React from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
} from 'react-native';
import { ChevronDown, ChevronUp, X } from 'lucide-react-native';

export type ChatMessageSearchBarProps = {
  darkMode: boolean;
  inputRef: React.RefObject<TextInput | null>;
  query: string;
  onChangeQuery: (value: string) => void;
  matchIndex: number;
  matchingCount: number;
  hasNormalizedQuery: boolean;
  onPrevMatch: () => void;
  onNextMatch: () => void;
  onClose: () => void;
};

/** In-chat message search row below the header. */
export function ChatMessageSearchBar({
  darkMode,
  inputRef,
  query,
  onChangeQuery,
  matchIndex,
  matchingCount,
  hasNormalizedQuery,
  onPrevMatch,
  onNextMatch,
  onClose,
}: ChatMessageSearchBarProps) {
  return (
    <View style={[styles.messageSearchRow, darkMode && styles.messageSearchRowDark]}>
      <TextInput
        ref={inputRef}
        value={query}
        onChangeText={onChangeQuery}
        placeholder="Search messages…"
        placeholderTextColor={darkMode ? '#64748b' : '#94a3b8'}
        style={[
          styles.messageSearchInput,
          darkMode && styles.messageSearchInputDark,
          Platform.OS === 'web' &&
            ({
              outlineWidth: 0,
              outlineStyle: 'solid',
              outlineColor: 'transparent',
              boxShadow: 'none',
            } as TextStyle),
        ]}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        returnKeyType="search"
        accessibilityLabel="Message search field"
      />
      <Text style={[styles.messageSearchCount, darkMode && styles.messageSearchCountDark]} numberOfLines={1}>
        {matchingCount ? `${matchIndex + 1}/${matchingCount}` : hasNormalizedQuery ? '0' : '—'}
      </Text>
      <Pressable
        onPress={onPrevMatch}
        disabled={!matchingCount}
        style={({ pressed }) => [
          styles.messageSearchNavBtn,
          !matchingCount && styles.messageSearchNavBtnDisabled,
          pressed && matchingCount > 0 && { opacity: 0.65 },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Previous search result"
      >
        <ChevronUp
          size={22}
          color={matchingCount ? (darkMode ? '#e2e8f0' : '#475569') : darkMode ? '#475569' : '#cbd5e1'}
          strokeWidth={2.2}
        />
      </Pressable>
      <Pressable
        onPress={onNextMatch}
        disabled={!matchingCount}
        style={({ pressed }) => [
          styles.messageSearchNavBtn,
          !matchingCount && styles.messageSearchNavBtnDisabled,
          pressed && matchingCount > 0 && { opacity: 0.65 },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Next search result"
      >
        <ChevronDown
          size={22}
          color={matchingCount ? (darkMode ? '#e2e8f0' : '#475569') : darkMode ? '#475569' : '#cbd5e1'}
          strokeWidth={2.2}
        />
      </Pressable>
      <Pressable
        onPress={() => {
          onClose();
          Keyboard.dismiss();
        }}
        style={({ pressed }) => [styles.messageSearchNavBtn, pressed && { opacity: 0.65 }]}
        accessibilityRole="button"
        accessibilityLabel="Close search"
      >
        <X size={20} color={darkMode ? '#cbd5e1' : '#64748b'} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

/** Highlight style for in-bubble search matches (used by ChatScreen message renderer). */
export const chatMessageSearchHighlightStyle = StyleSheet.create({
  messageSearchHlMatch: {
    backgroundColor: 'rgba(253, 224, 71, 0.95)',
    color: '#0f172a',
    borderRadius: 3,
    overflow: 'hidden',
  },
}).messageSearchHlMatch;

const styles = StyleSheet.create({
  messageSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderWidth: 0,
  },
  messageSearchRowDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderWidth: 0,
  },
  messageSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '500',
    color: '#0f172a',
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 0,
  },
  messageSearchInputDark: {
    color: '#f1f5f9',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 0,
  },
  messageSearchCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    minWidth: 28,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  messageSearchCountDark: {
    color: '#94a3b8',
  },
  messageSearchNavBtn: {
    padding: 6,
    borderRadius: 8,
  },
  messageSearchNavBtnDisabled: {
    opacity: 0.35,
  },
});
