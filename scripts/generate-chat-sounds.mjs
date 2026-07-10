/**
 * Circle chat sounds — WhatsApp-like timing (short pop / soft chime), not vocal chirps.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const chatDir = path.join(root, 'chat');
const SAMPLE_RATE = 22050;

function writeWav(filePath, samples) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(v * 32767 * 0.88), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function normalizePeak(samples, target = 0.82) {
  const peak = Math.max(...samples.map((s) => Math.abs(s)), 0.0001);
  return samples.map((s) => (s / peak) * target);
}

/** Soft “message sent” tick — quiet sine blip (Telegram-style), no noise burst. */
function buildSendSamples() {
  const dur = 0.038;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 100);
    const f = 520 - t * 3200;
    out.push(Math.sin((2 * Math.PI * f * t) / 1) * env * 0.55);
  }
  return normalizePeak(out, 0.42);
}

/** Incoming two-note chime — subtle, not harsh. */
function buildReceiveSamples() {
  const dur = 0.14;
  const n = Math.floor(SAMPLE_RATE * dur);
  const f1 = 660;
  const f2 = 880;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const e1 = t < 0.01 ? t / 0.01 : Math.exp(-(t - 0.01) * 34);
    const e2 =
      t < 0.055 ? 0 : t < 0.065 ? (t - 0.055) / 0.01 : Math.exp(-(t - 0.065) * 28);
    out.push(
      Math.sin(2 * Math.PI * f1 * t) * e1 * 0.38 +
        Math.sin(2 * Math.PI * f2 * t) * e2 * 0.34
    );
  }
  return normalizePeak(out, 0.78);
}

function main() {
  fs.mkdirSync(chatDir, { recursive: true });
  writeWav(path.join(chatDir, 'message-send.wav'), buildSendSamples());
  writeWav(path.join(chatDir, 'message-receive.wav'), buildReceiveSamples());
  console.log('generate-chat-sounds — wrote chat/message-send.wav, chat/message-receive.wav');
}

main();
