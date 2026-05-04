/**
 * Circle voice capture surface. Inline recording UI lives in {@link ChatComposer} (`voiceInline`);
 * {@link RecordingComposer} remains as a standalone module for reuse/tests.
 */
export { RecordingComposer as VoiceRecorder } from './RecordingComposer';
export type { VoiceRecorderControls } from '../hooks/useVoiceRecorder';
