import { io, type Socket } from 'socket.io-client';
import { circleApiBaseUrl } from '@/lib/circleApiEnv';
import type { ServerMessage } from '@/lib/circleMessagesApi';

export type ChatSocketHandlers = {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onConnectError?: (message: string) => void;
  onReceiveMessage?: (msg: ServerMessage) => void;
  onMessageDeleted?: (messageId: string, message: ServerMessage) => void;
  onMessagePurged?: (payload: { chatId: string; messageId: string }) => void;
  onMessageHiddenForUsers?: (payload: {
    chatId: string;
    messageId: string;
    hiddenUserIds: string[];
  }) => void;
  onDmReadState?: (payload: { chatId: string; readerUserId: string; readAt: number }) => void;
  onPeerTyping?: (payload: { chatId: string; userId?: string; typing: boolean }) => void;
};

export type ChatSocketSession = {
  socket: Socket;
  emitIdentify: () => void;
  emitTyping: (typing: boolean) => void;
  disconnect: () => void;
};

/**
 * Opens a Socket.IO connection for a single chat thread room.
 * I/O only — handlers wire into React state from useChatThreadSocket.
 */
export function attachChatSocket(options: {
  userId: string;
  chatId: string;
  handlers: ChatSocketHandlers;
}): ChatSocketSession {
  const { userId, chatId, handlers } = options;
  const url = circleApiBaseUrl();
  const socket = io(url, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    timeout: 20000,
  });

  const emitIdentify = () => {
    socket.emit('identify', { userId, chatId });
  };

  const onConnect = () => {
    handlers.onConnected?.();
    emitIdentify();
  };
  const onReconnect = () => {
    emitIdentify();
  };
  const onDisconnect = () => handlers.onDisconnected?.();
  const onConnectError = (err: Error) => {
    handlers.onConnectError?.(err?.message || 'Connection error');
  };
  const onReceive = (msg: unknown) => {
    if (!msg || typeof msg !== 'object') return;
    handlers.onReceiveMessage?.(msg as ServerMessage);
  };
  const onMessageDeleted = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as { messageId?: string; message?: ServerMessage };
    if (typeof p.messageId !== 'string' || !p.message) return;
    handlers.onMessageDeleted?.(p.messageId, p.message);
  };
  const onMessagePurged = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as { chatId?: string; messageId?: string };
    if (typeof p.chatId !== 'string' || typeof p.messageId !== 'string') return;
    handlers.onMessagePurged?.({ chatId: p.chatId, messageId: p.messageId });
  };
  const onMessageHiddenForUsers = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as { chatId?: string; messageId?: string; hiddenUserIds?: string[] };
    if (typeof p.chatId !== 'string' || typeof p.messageId !== 'string') return;
    if (!Array.isArray(p.hiddenUserIds)) return;
    handlers.onMessageHiddenForUsers?.({
      chatId: p.chatId,
      messageId: p.messageId,
      hiddenUserIds: p.hiddenUserIds.map(String),
    });
  };
  const onDmReadState = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as { chatId?: string; readerUserId?: string; readAt?: number };
    if (typeof p.chatId !== 'string' || typeof p.readerUserId !== 'string') return;
    if (typeof p.readAt !== 'number' || !Number.isFinite(p.readAt)) return;
    handlers.onDmReadState?.({
      chatId: p.chatId,
      readerUserId: p.readerUserId,
      readAt: p.readAt,
    });
  };
  const onPeerTyping = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as { chatId?: string; userId?: string; typing?: boolean };
    if (typeof p.chatId !== 'string') return;
    handlers.onPeerTyping?.({
      chatId: p.chatId,
      userId: p.userId,
      typing: Boolean(p.typing),
    });
  };

  socket.on('connect', onConnect);
  socket.io.on('reconnect', onReconnect);
  socket.on('disconnect', onDisconnect);
  socket.on('connect_error', onConnectError);
  socket.on('receive_message', onReceive);
  socket.on('message_deleted', onMessageDeleted);
  socket.on('message_purged', onMessagePurged);
  socket.on('message_hidden_for_users', onMessageHiddenForUsers);
  socket.on('message_hidden_for_user', onMessageHiddenForUsers);
  socket.on('identified', () => {});
  socket.on('identify_error', (err: unknown) => {
    console.warn('[socket] identify_error', err);
  });
  socket.on('dm_read_state', onDmReadState);
  socket.on('peer_typing', onPeerTyping);

  const disconnect = () => {
    socket.off('connect', onConnect);
    socket.io.off('reconnect', onReconnect);
    socket.off('disconnect', onDisconnect);
    socket.off('connect_error', onConnectError);
    socket.off('receive_message', onReceive);
    socket.off('message_deleted', onMessageDeleted);
    socket.off('message_purged', onMessagePurged);
    socket.off('message_hidden_for_users', onMessageHiddenForUsers);
    socket.off('message_hidden_for_user', onMessageHiddenForUsers);
    socket.off('identified');
    socket.off('identify_error');
    socket.off('dm_read_state', onDmReadState);
    socket.off('peer_typing', onPeerTyping);
    socket.disconnect();
  };

  return {
    socket,
    emitIdentify,
    emitTyping: (typing: boolean) => {
      socket.emit('chat_typing', { chatId, typing });
    },
    disconnect,
  };
}
