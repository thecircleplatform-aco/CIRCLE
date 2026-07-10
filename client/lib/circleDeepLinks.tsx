import React, { useCallback, useEffect } from 'react';
import { Linking } from 'react-native';

import { parseChatRoute, parsePrivateCircleHubRoute, parseShellTabFromAnyPath, type ParsedChatRoute } from './chatRoute';
import { parseQrChallengeId } from './qrLoginPayload';

export type CircleDeepLinkHandlers = {
  onOpenChat: (route: ParsedChatRoute) => void;
  onOpenPrivateCircleHub: (id: string) => void;
  onOpenShellTab: (tab: ReturnType<typeof parseShellTabFromAnyPath>) => void;
  onQrChallenge: (challengeId: string) => void;
};

function pathFromUrl(url: string): string {
  try {
    if (url.startsWith('circle://')) {
      const rest = url.slice('circle://'.length);
      return rest.startsWith('/') ? rest : `/${rest}`;
    }
    const u = new URL(url);
    return u.pathname || '/';
  } catch {
    return url;
  }
}

export function parseCircleDeepLink(url: string | null): {
  kind: 'chat' | 'privateCircle' | 'shellTab' | 'qr' | null;
  route?: ParsedChatRoute;
  privateCircleId?: string;
  shellTab?: ReturnType<typeof parseShellTabFromAnyPath>;
  qrChallengeId?: string;
} {
  if (!url?.trim()) return { kind: null };
  const qr = parseQrChallengeId(url);
  if (qr) return { kind: 'qr', qrChallengeId: qr };

  const pathname = pathFromUrl(url);
  const chat = parseChatRoute(pathname);
  if (chat) return { kind: 'chat', route: chat };

  const pc = parsePrivateCircleHubRoute(pathname);
  if (pc) return { kind: 'privateCircle', privateCircleId: pc };

  const tab = parseShellTabFromAnyPath(pathname);
  if (tab) return { kind: 'shellTab', shellTab: tab };

  // Quick-action shortcuts: circle://open/chats, circle://open/drops, etc.
  const shortcut = pathname.replace(/^\//, '').toLowerCase();
  if (shortcut.startsWith('open/')) {
    const seg = shortcut.slice('open/'.length);
    const tabFromShortcut = parseShellTabFromAnyPath(`/${seg}`);
    if (tabFromShortcut) return { kind: 'shellTab', shellTab: tabFromShortcut };
  }

  return { kind: null };
}

type Props = CircleDeepLinkHandlers;

/** Native + web: universal / app links → in-app navigation (QR login handled separately in QrLoginDeepLinkListener). */
export function CircleDeepLinkListener({ onOpenChat, onOpenPrivateCircleHub, onOpenShellTab, onQrChallenge }: Props) {
  const handleUrl = useCallback(
    (url: string | null) => {
      const parsed = parseCircleDeepLink(url);
      if (parsed.kind === 'chat' && parsed.route) onOpenChat(parsed.route);
      else if (parsed.kind === 'privateCircle' && parsed.privateCircleId) onOpenPrivateCircleHub(parsed.privateCircleId);
      else if (parsed.kind === 'shellTab' && parsed.shellTab) onOpenShellTab(parsed.shellTab);
      else if (parsed.kind === 'qr' && parsed.qrChallengeId) onQrChallenge(parsed.qrChallengeId);
    },
    [onOpenChat, onOpenPrivateCircleHub, onOpenShellTab, onQrChallenge]
  );

  useEffect(() => {
    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', (e) => handleUrl(e.url));
    return () => sub.remove();
  }, [handleUrl]);

  return null;
}
