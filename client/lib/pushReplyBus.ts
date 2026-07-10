export type PushReplyPayload = {
  chatId: string;
  text: string;
};

type Listener = (payload: PushReplyPayload) => void;

let listener: Listener | null = null;

export function setPushReplyListener(fn: Listener | null): void {
  listener = fn;
}

export function emitPushReply(payload: PushReplyPayload): void {
  listener?.(payload);
}
