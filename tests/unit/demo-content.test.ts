import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Block, DayContent } from '../../src/content/types';
import { validateDay } from '../../src/content/validate';

const DAYS = [1, 2, 3, 4, 5, 6];
const file = (day: number): string => `content/demo/day-${String(day).padStart(2, '0')}.json`;
const load = (day: number): unknown => JSON.parse(readFileSync(file(day), 'utf8'));

/** Relative media paths referenced by a block (nested letter blocks included). */
function mediaOf(block: Block): string[] {
  switch (block.type) {
    case 'image': return [block.src];
    case 'gallery': return block.images.map((i) => i.src);
    case 'audio': return [block.src];
    case 'video': return [block.src, ...(block.poster ? [block.poster] : [])];
    case 'letter': return (block.blocks ?? []).flatMap(mediaOf);
    default: return [];
  }
}

function allMedia(day: DayContent): string[] {
  return [...(day.cover ? [day.cover] : []), ...day.blocks.flatMap(mediaOf)].filter((p) => !/^https?:/i.test(p));
}

describe('content/demo', () => {
  for (const day of DAYS) {
    describe(`day-${String(day).padStart(2, '0')}.json`, () => {
      it('passes validateDay with expectedDay', () => {
        const r = validateDay(load(day), { expectedDay: day });
        expect(r.errors).toEqual([]);
        expect(r.ok).toBe(true);
      });

      it('is published and its title starts with "[Demo] "', () => {
        const d = load(day) as DayContent;
        expect(d.published).toBe(true);
        expect(d.title.startsWith('[Demo] ')).toBe(true);
      });

      it('references only media that exists under content/demo/media', () => {
        const d = load(day) as DayContent;
        for (const p of allMedia(d)) {
          expect(p.startsWith(`media/day-${String(day).padStart(2, '0')}/`), p).toBe(true);
          expect(existsSync(`content/demo/${p}`), p).toBe(true);
        }
      });
    });
  }

  it('covers the planned block types', () => {
    const types = (day: number): string[] => (load(day) as DayContent).blocks.map((b) => b.type);
    expect(types(1)).toEqual(['letter']);
    expect(types(2)).toEqual(['image', 'text']);
    expect(types(3)).toEqual(['youtube', 'text']);
    expect(types(4)).toEqual(['gallery', 'quote']);
    expect(types(5)).toEqual(['text']);
    expect(types(6)).toEqual(['audio', 'text']);
  });

  it('demo SVGs are lightweight (< 3 KB) and 800x600', () => {
    const svgs = ['day-01/portada', 'day-02/foto-ejemplo', 'day-04/recuerdo-1', 'day-04/recuerdo-2', 'day-04/recuerdo-3', 'day-04/recuerdo-4'];
    for (const s of svgs) {
      const p = `content/demo/media/${s}.svg`;
      expect(existsSync(p), p).toBe(true);
      expect(statSync(p).size, p).toBeLessThan(3072);
      expect(readFileSync(p, 'utf8')).toContain('viewBox="0 0 800 600"');
    }
  });

  it('demo voice note is a mono 8 kHz 16-bit PCM WAV of about 4 s', () => {
    const buf = readFileSync('content/demo/media/day-06/nota-de-voz-demo.wav');
    expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
    expect(buf.toString('ascii', 8, 12)).toBe('WAVE');
    expect(buf.readUInt16LE(20)).toBe(1); // PCM
    expect(buf.readUInt16LE(22)).toBe(1); // mono
    expect(buf.readUInt32LE(24)).toBe(8000);
    expect(buf.readUInt16LE(34)).toBe(16);
    const seconds = buf.readUInt32LE(40) / (8000 * 2);
    expect(seconds).toBeGreaterThan(3.5);
    expect(seconds).toBeLessThan(4.5);
  });
});
