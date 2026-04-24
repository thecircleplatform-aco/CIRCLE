import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { parseInlineRichText } from '../../src/shared/composer/richText';

type Props = {
  title?: string;
  body: string;
  imageUrls?: string[];
  videoUrl?: string | null;
};

export default function DropPreview({ title, body, imageUrls = [], videoUrl }: Props) {
  const { theme } = useShellTheme();
  const lines = body.split(/\r?\n/);
  return (
    <View style={[styles.card, { borderColor: theme.inputBorder, backgroundColor: theme.surface2 }]}>
      {!!title?.trim() && <Text style={[styles.title, { color: theme.text }]}>{title.trim()}</Text>}
      {lines.map((line, idx) => {
        const isHeading = line.startsWith('# ');
        const isQuote = line.startsWith('> ');
        const text = isHeading || isQuote ? line.slice(2) : line;
        return (
          <Text
            key={`${line}-${idx}`}
            style={[
              styles.body,
              isHeading ? styles.heading : null,
              isQuote ? styles.quote : null,
              { color: theme.text },
            ]}
          >
            {parseInlineRichText(text).map((token, tokenIdx) => (
              <Text
                key={`${token.text}-${tokenIdx}`}
                style={[
                  token.bold ? styles.bold : null,
                  token.italic ? styles.italic : null,
                  token.strike ? styles.strike : null,
                  token.mono ? styles.mono : null,
                ]}
              >
                {token.text}
              </Text>
            ))}
          </Text>
        );
      })}
      {imageUrls.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaRow}>
          {imageUrls.map((uri, idx) => (
            <Image key={`${uri}-${idx}`} source={{ uri }} style={styles.thumb} />
          ))}
        </ScrollView>
      ) : null}
      {videoUrl ? <Text style={[styles.videoLabel, { color: theme.textMuted }]}>Video attached (up to 60s)</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, gap: 6 },
  title: { fontSize: 18, fontWeight: '900' },
  body: { fontSize: 15, lineHeight: 21 },
  heading: { fontSize: 17, fontWeight: '800' },
  quote: { paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: '#94a3b8' },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: 'monospace' },
  mediaRow: { paddingTop: 8, gap: 8 },
  thumb: { width: 96, height: 96, borderRadius: 10, backgroundColor: '#cbd5e1' },
  videoLabel: { marginTop: 4, fontSize: 12, fontWeight: '600' },
});
