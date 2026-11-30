import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Block, CalendarConfig, DayContent } from '../../src/content/types';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The test fixture calendar (tests/fixtures/content/calendar.json, placeholders included) - decoupled from the live content/calendar.json, as a typed object. */
export function baseConfig(): CalendarConfig {
  return JSON.parse(fs.readFileSync(path.join(REPO, 'tests/fixtures/content/calendar.json'), 'utf8')) as CalendarConfig;
}

export function makeDay(day: number, over: Partial<DayContent> = {}): DayContent {
  return {
    day,
    published: true,
    title: `Día ${day}`,
    blocks: [{ type: 'text', content: `Hola ${day}` }],
    ...over,
  };
}

export function mkTmp(prefix = 'nd-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

export function writeFile(file: string, data: string | Buffer = 'x'): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

/** Creates `<root>/content` with a calendar and the given days (file name day-XX.json from `day`). */
export function makeContentDir(
  root: string,
  days: DayContent[],
  config: CalendarConfig = baseConfig(),
): string {
  const contentDir = path.join(root, 'content');
  writeJson(path.join(contentDir, 'calendar.json'), config);
  fs.mkdirSync(path.join(contentDir, 'days'), { recursive: true });
  for (const d of days) {
    writeJson(path.join(contentDir, 'days', `day-${String(d.day).padStart(2, '0')}.json`), d);
  }
  return contentDir;
}

export const img = (src: string): Block => ({ type: 'image', src });
