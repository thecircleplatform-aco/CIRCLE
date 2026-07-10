import { useEffect, useRef } from 'react';
import type { Socket } from 'socket.io-client';
import { attachChatSocket } from '../services/chatSocket';
import type { ServerMessage } from '@/lib/circleMessagesApi';

export type UseChatThreadSocketOptions = {
  userId: string | null;
  chatId: string | null;
  chatMode: string;
  routeTargetUserId: string | null;
  localDraftNonEmptyRef: React.MutableRefObject<boolean>;
  onConnected: () => void;
  onDisconnected: () => void;
  onConnectError: (message: string) => void;
  onReceiveMessage: (msg: ServerMessage) => void;
  onMessageDeleted: (messageId: string, message: ServerMessage) => void;
  onMessagePurged?: (payload: { chatId: string; messageId: string }) => void;
  onMessageHiddenForUsers?: (payload: {
    chatId: string;
    messageId: string;
    hiddenUserIds: string[];
  }) => void;
  onDmReadState: (readAt: number) => void;
  onPeerTyping: (typing: boolean) => void;
};

export type UseChatThreadSocketResult = {
  socketRef: React.MutableRefObject<Socket | null>;
  emitTyping: (typing: boolean) => void;
};

/**
 * Socket.IO lifecycle for one chat thread (identify, receive, typing, DM read state).
 */
export function useChatThreadSocket(options: UseChatThreadSocketOptions): UseChatThreadSocketResult {
  const {
    userId,
    chatId,
    chatMode,
    routeTargetUserId,
    localDraftNonEmptyRef,
    onConnected,
    onDisconnected,
    onConnectError,
    onReceiveMessage,
    onMessageDeleted,
    onMessagePurged,
    onMessageHiddenForUsers,
    onDmReadState,
    onPeerTyping,
  } = options;

  const socketRef = useRef<Socket | null>(null);
  const peerRemoteTypingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeTargetRef = useRef(routeTargetUserId);
  routeTargetRef.current = routeTargetUserId;
  const chatModeRef = useRef(chatMode);
  chatModeRef.current = chatMode;

  /** Stable socket session — handler props change every render; refs avoid disconnect/reconnect loops. */
  const handlersRef = useRef({
    onConnected,
    onDisconnected,
    onConnectError,
    onReceiveMessage,
    onMessageDeleted,
    onMessagePurged,
    onMessageHiddenForUsers,
    onDmReadState,
    onPeerTyping,
  });
  handlersRef.current = {
    onConnected,
    onDisconnected,
    onConnectError,
    onReceiveMessage,
    onMessageDeleted,
    onMessagePurged,
    onMessageHiddenForUsers,
    onDmReadState,
    onPeerTyping,
  };

  const emitTypingRef = useRef<(typing: boolean) => void>(() => {});

  useEffect(() => {
    if (!userId || !chatId) return;

    const session = attachChatSocket({
      userId,
      chatId,
      handlers: {
        onConnected: () => handlersRef.current.onConnected?.(),
        onDisconnected: () => handlersRef.current.onDisconnected?.(),
        onConnectError: (message) => handlersRef.current.onConnectError?.(message),
        onReceiveMessage: (msg) => handlersRef.current.onReceiveMessage?.(msg),
        onMessageDeleted: (messageId, message) =>
          handlersRef.current.onMessageDeleted?.(messageId, message),
        onMessagePurged: (payload) => handlersRef.current.onMessagePurged?.(payload),
        onMessageHiddenForUsers: (payload) =>
          handlersRef.current.onMessageHiddenForUsers?.(payload),
        onDmReadState: (payload) => {
          if (chatModeRef.current !== 'dm') return;
          if (payload.chatId !== chatId) return;
          if (payload.readerUserId !== routeTargetRef.current) return;
          handlersRef.current.onDmReadState?.(payload.readAt);
        },
        onPeerTyping: (payload) => {
          if (payload.chatId !== chatId) return;
          if (payload.userId && userId && payload.userId === userId) return;
          if (payload.typing) {
            handlersRef.current.onPeerTyping?.(true);
            if (peerRemoteTypingClearRef.current) clearTimeout(peerRemoteTypingClearRef.current);
            peerRemoteTypingClearRef.current = setTimeout(() => {
              handlersRef.current.onPeerTyping?.(false);
              peerRemoteTypingClearRef.current = null;
            }, 3600);
          } else {
            if (peerRemoteTypingClearRef.current) {
              clearTimeout(peerRemoteTypingClearRef.current);
              peerRemoteTypingClearRef.current = null;
            }
            handlersRef.current.onPeerTyping?.(false);
          }
        },
      },
    });

    socketRef.current = session.socket;
    emitTypingRef.current = session.emitTyping;

    return () => {
      if (peerRemoteTypingClearRef.current) {
        clearTimeout(peerRemoteTypingClearRef.current);
        peerRemoteTypingClearRef.current = null;
      }
      if (session.socket.connected && localDraftNonEmptyRef.current) {
        session.emitTyping(false);
        localDraftNonEmptyRef.current = false;
      }
      handlersRef.current.onPeerTyping?.(false);
      session.disconnect();
      socketRef.current = null;
      emitTypingRef.current = () => {};
    };
  }, [userId, chatId, localDraftNonEmptyRef]);

  return {
    socketRef,
    emitTyping: (typing: boolean) => emitTypingRef.current(typing),
  };
}
