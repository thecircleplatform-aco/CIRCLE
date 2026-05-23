/** Thrown when the realtime-voice worker returns `{ ok: false, error: "..." }`. */
export class VoiceWorkerError extends Error {
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'VoiceWorkerError';
    this.code = code;
  }
}

export function throwIfWorkerError(
  res: Response,
  data: Record<string, unknown>,
  fallback: string
): void {
  if (res.ok && data.ok) return;
  const code = typeof data.error === 'string' ? data.error.trim() : '';
  if (code) throw new VoiceWorkerError(code, code);
  throw new Error(fallback);
}
