/** Node-side content pipeline: load, validate, select and emit content. No DOM. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { findPlaceholders, validateCalendar, validateDay } from '../../src/content/validate';
import type { Block, CalendarConfig, DayContent, Manifest, ManifestEntry } from '../../src/content/types';
import { calendarDays, lastDay, unlockInstant } from '../../src/core/time';

export type IncludeMode = 'unlocked' | 'all';

const DAY_MS = 24 * 3_600_000;
const DAY_FILE = /^day-(\d+)\.json$/;

export class ContentValidationError extends Error {
  readonly errors: string[];
  constructor(errors: string[], context = 'El contenido no es válido') {
    super(`${context}:\n - ${errors.join('\n - ')}`);
    this.name = 'ContentValidationError';
    this.errors = errors;
  }
}

const dayFileName = (day: number): string => `day-${String(day).padStart(2, '0')}.json`;

/* ------------------------------- Loading ------------------------------- */

function readJson(file: string): { value: unknown; error: null } | { value: null; error: string } {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return { value: null, error: `no se pudo leer el archivo (${(e as Error).message})` };
  }
  try {
    return { value: JSON.parse(text.replace(/^﻿/, '')) as unknown, error: null };
  } catch (e) {
    return { value: null, error: `JSON mal formado (${(e as Error).message})` };
  }
}

export function loadCalendarConfig(contentDir: string): CalendarConfig {
  const parsed = readJson(path.join(contentDir, 'calendar.json'));
  if (parsed.error !== null) throw new ContentValidationError([`calendar.json: ${parsed.error}`]);
  const result = validateCalendar(parsed.value);
  if (!result.ok) throw new ContentValidationError(result.errors.map((e) => `calendar.json: ${e}`));
  return result.value;
}

/** Reads every `day-XX.json` in `dir` (sorted by file name). Missing folder -> []. */
export function loadDayFiles(
  dir: string,
  opts: { maxDay?: number } = {},
): Array<{ file: string; day: DayContent | null; errors: string[] }> {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => DAY_FILE.test(n))
    .sort()
    .map((file) => {
      const parsed = readJson(path.join(dir, file));
      if (parsed.error !== null) return { file, day: null, errors: [`${file}: ${parsed.error}`] };
      const r = validateDay(parsed.value, { maxDay: opts.maxDay });
      if (!r.ok) return { file, day: null, errors: r.errors.map((e) => `${file}: ${e}`) };
      return { file, day: r.value, errors: [] };
    });
}

/* ------------------------------ Selection ------------------------------ */

export function selectDaysForBuild(
  days: DayContent[],
  config: CalendarConfig,
  now: Date,
  include: IncludeMode,
): DayContent[] {
  const limit = now.getTime() + config.buildLookaheadDays * DAY_MS;
  return days
    .filter((d) => d.published === true && (include === 'all' || unlockInstant(d.day, config).getTime() <= limit))
    .sort((a, b) => a.day - b.day);
}

/* ------------------------------- Media -------------------------------- */

function collectFromBlocks(blocks: Block[], out: Set<string>): void {
  const add = (src: string | undefined | null): void => {
    if (typeof src === 'string' && src.startsWith('media/')) out.add(src);
  };
  for (const b of blocks) {
    switch (b.type) {
      case 'image':
      case 'audio':
        add(b.src);
        break;
      case 'video':
        add(b.src);
        add(b.poster);
        break;
      case 'gallery':
        b.images.forEach((i) => add(i.src));
        break;
      case 'letter':
      case 'cake':
        if (b.blocks) collectFromBlocks(b.blocks, out);
        break;
      case 'flipcards':
        b.cards.forEach((c) => add(c.image));
        break;
      default:
        break;
    }
  }
}

/** Local `media/…` paths a day depends on (cover, blocks, nested letter blocks), without duplicates. */
export function collectMediaPaths(day: DayContent): string[] {
  const out = new Set<string>();
  if (typeof day.cover === 'string' && day.cover.startsWith('media/')) out.add(day.cover);
  collectFromBlocks(day.blocks, out);
  return [...out];
}

/* ------------------------------ Manifest ------------------------------- */

export function buildManifest(days: DayContent[], config: CalendarConfig, now: Date): Manifest {
  const entries: ManifestEntry[] = [...days]
    .sort((a, b) => a.day - b.day)
    .map((d) => {
      const entry: ManifestEntry = {
        day: d.day,
        file: `days/${dayFileName(d.day)}`,
        version: createHash('sha1').update(JSON.stringify(d)).digest('hex').slice(0, 10),
        title: d.title,
      };
      if (d.subtitle !== undefined) entry.subtitle = d.subtitle;
      if (d.cover !== undefined) entry.cover = d.cover;
      if (d.preview !== undefined) entry.preview = d.preview;
      return entry;
    });
  return { calendarId: config.id, generatedAt: now.toISOString(), days: entries };
}

/* ----------------------------- Validation ------------------------------ */

function mediaExists(mediaPath: string, roots: string[]): boolean {
  const rel = mediaPath.replace(/^media\//, '');
  return roots.some((root) => {
    const full = path.resolve(root, rel);
    if (!full.startsWith(path.resolve(root) + path.sep)) return false;
    try {
      return fs.statSync(full).isFile();
    } catch {
      return false;
    }
  });
}

/**
 * Validates `<contentDir>/calendar.json` and `<contentDir>/days/day-XX.json`.
 * A `media/x` reference exists when `<contentDir>/media/x` does, or `<dir>/x` for any extra `mediaDirs`.
 * Missing media is an error for published days and a warning for drafts.
 */
export function validateContentDir(
  contentDir: string,
  opts: { mediaDirs?: string[] } = {},
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const mediaRoots = [path.join(contentDir, 'media'), ...(opts.mediaDirs ?? [])];

  let config: CalendarConfig | null = null;
  let calPlaceholders: string[] = [];
  const calRaw = readJson(path.join(contentDir, 'calendar.json'));
  if (calRaw.error !== null) {
    errors.push(`calendar.json: ${calRaw.error}`);
  } else {
    const r = validateCalendar(calRaw.value);
    if (!r.ok) errors.push(...r.errors.map((e) => `calendar.json: ${e}`));
    else config = r.value;
    calPlaceholders = findPlaceholders(calRaw.value);
    warnings.push(
      ...calPlaceholders.map((p) => `calendar.json: ${p} todavía tiene un texto provisional entre corchetes`),
    );
    if (config?.music.src && config.music.src.startsWith('media/') && !mediaExists(config.music.src, mediaRoots)) {
      errors.push(`${config.music.src} no existe`);
    }
  }

  const dayDir = path.join(contentDir, 'days');
  const maxDay = config ? lastDay(config) : 25;
  const validDays = new Set(config ? calendarDays(config) : []);
  const seen = new Map<number, string>();
  let anyPublished = false;
  for (const { file, day, errors: dayErrors } of loadDayFiles(dayDir, { maxDay })) {
    errors.push(...dayErrors);
    if (!day) continue;
    if (day.published) anyPublished = true;
    const n = Number(DAY_FILE.exec(file)![1]);
    if (day.day !== n) errors.push(`${file}: el campo day (${day.day}) no coincide con el nombre del archivo`);
    if (config && !validDays.has(day.day)) errors.push(`${file}: el día ${day.day} no forma parte del calendario`);
    const prev = seen.get(day.day);
    if (prev !== undefined) errors.push(`${file}: día ${day.day} duplicado (también en ${prev})`);
    else seen.set(day.day, file);

    // Placeholders in a draft are expected while writing; warn anyway so nothing slips through.
    const raw = readJson(path.join(dayDir, file));
    if (raw.error === null) {
      warnings.push(...findPlaceholders(raw.value).map((p) => `${file}: ${p} todavía tiene un texto provisional entre corchetes`));
    }
    for (const m of collectMediaPaths(day)) {
      if (mediaExists(m, mediaRoots)) continue;
      if (day.published) errors.push(`${m} no existe`);
      else warnings.push(`${m} no existe (${file} es un borrador)`);
    }
  }
  // Sin sorpresas publicadas los textos provisionales son solo un aviso; con una publicada, bloquean el despliegue.
  if (anyPublished && calPlaceholders.length > 0) {
    errors.push(`calendar.json tiene textos provisionales (${calPlaceholders.join(', ')}): reemplázalos antes de publicar sorpresas`);
  }
  return { errors: [...new Set(errors)], warnings };
}

/* ------------------------------- Emission ------------------------------ */

export function emitContent(opts: {
  contentDir: string;
  outDir: string;
  include: IncludeMode;
  now: Date;
}): { days: number[]; media: string[] } {
  const { contentDir, outDir, include, now } = opts;
  const config = loadCalendarConfig(contentDir);
  const files = loadDayFiles(path.join(contentDir, 'days'), { maxDay: lastDay(config) });

  const errors: string[] = files.flatMap((f) => f.errors);
  const seen = new Map<number, string>();
  const loaded: DayContent[] = [];
  const validDays = new Set(calendarDays(config));
  for (const { file, day } of files) {
    if (!day) continue;
    if (day.published === true && !validDays.has(day.day)) {
      errors.push(`${file}: el día ${day.day} no forma parte del calendario`);
      continue;
    }
    if (day.day !== Number(DAY_FILE.exec(file)![1])) {
      errors.push(`${file}: el campo day (${day.day}) no coincide con el nombre del archivo`);
      continue;
    }
    const prev = seen.get(day.day);
    if (prev !== undefined) errors.push(`${file}: día ${day.day} duplicado (también en ${prev})`);
    else seen.set(day.day, file);
    loaded.push(day);
  }

  const selected = selectDaysForBuild(loaded, config, now, include);
  const media = new Set<string>();
  for (const d of selected) collectMediaPaths(d).forEach((m) => media.add(m));
  if (config.music.src && config.music.src.startsWith('media/')) media.add(config.music.src);

  const mediaRoot = path.join(contentDir, 'media');
  for (const m of media) {
    if (!mediaExists(m, [mediaRoot])) errors.push(`${m} no existe`);
  }
  if (errors.length > 0) throw new ContentValidationError([...new Set(errors)], 'No se puede generar el contenido');

  const target = path.join(outDir, 'content');
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(path.join(target, 'days'), { recursive: true });
  fs.writeFileSync(path.join(target, 'calendar.json'), JSON.stringify(config));
  for (const d of selected) {
    fs.writeFileSync(path.join(target, 'days', dayFileName(d.day)), JSON.stringify(d));
  }
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(buildManifest(selected, config, now), null, 2));

  const copied = [...media].sort();
  for (const m of copied) {
    const dest = path.join(target, m);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(contentDir, m), dest);
  }
  return { days: selected.map((d) => d.day), media: copied };
}
