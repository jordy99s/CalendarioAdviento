/**
 * Generates the demo voice note: content/demo/media/day-06/nota-de-voz-demo.wav
 * PCM mono, 8 kHz, 16-bit, ~4 s: six soft sine notes with an attack/release envelope. No dependencies.
 * Run with `npm run demo:media`; the result is versioned.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 8000;
const NOTE_SECONDS = 2 / 3; // 6 notes -> 4 s
// Gentle ascending-descending phrase (Hz): G4 A4 C5 E5 C5 A4
const NOTES = [392.0, 440.0, 523.25, 659.25, 523.25, 440.0];
const VOLUME = 0.35;

export function buildWav(): Buffer {
  const perNote = Math.round(SAMPLE_RATE * NOTE_SECONDS);
  const total = perNote * NOTES.length;
  const data = Buffer.alloc(total * 2);
  const attack = Math.round(SAMPLE_RATE * 0.04);
  const release = Math.round(perNote * 0.55);
  NOTES.forEach((freq, n) => {
    for (let i = 0; i < perNote; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.min(1, i / attack) * Math.min(1, (perNote - i) / release) ** 1.5;
      const s = (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t)) / 1.25;
      data.writeInt16LE(Math.round(s * env * VOLUME * 32767), (n * perNote + i) * 2);
    }
  });

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '..', 'content', 'demo', 'media', 'day-06', 'nota-de-voz-demo.wav');
fs.mkdirSync(path.dirname(out), { recursive: true });
const wav = buildWav();
fs.writeFileSync(out, wav);
console.log(`[demo:media] ${path.relative(process.cwd(), out)} (${wav.length} bytes)`);
