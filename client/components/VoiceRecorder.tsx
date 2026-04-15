/**
 * Circle voice capture surface. Primary UI lives in {@link RecordingComposer};
 * this entry exists for a clear module boundary (“VoiceRecorder” vs composer chrome).
 */
export { RecordingComposer as VoiceRecorder } from './RecordingComposer';
export type { VoiceRecorderControls } from '../hooks/useVoiceRecorder';
