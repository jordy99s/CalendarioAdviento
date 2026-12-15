/** Validation of content/calendar.json and day files. Pure: no DOM, no Node APIs. */
import { DEFAULT_ANSWER_ID, DEFAULT_CAKE_ID, DEFAULT_COUPON_ID, isAnswerId } from './answer-id';
import { isRecord, validateBlock } from './block-schema';
import type { CalendarConfig, DayContent, ValidationResult } from './types';
import { isSafeMediaPath } from './url';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const UNLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR_KEYS = ['rose', 'blush', 'wine', 'red', 'cream', 'gold'] as const;

function result<T>(value: T, errors: string[], warnings: string[] = []): ValidationResult<T> {
  if (errors.length > 0) return { ok: false, errors, warnings };
  return { ok: true, value, errors: [], warnings };
}

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

/* ----------------------------- Day content ----------------------------- */

/**
 * Dos preguntas, cupones o pasteles del mismo día con el mismo id efectivo compartirían lo guardado.
 * Recorre el nivel superior, las cartas y lo que revela un pastel; los ids con formato inválido ya
 * los señala el esquema. Cada tipo tiene su id por defecto, así que una pregunta y un pastel no chocan.
 */
function duplicateAnswerIds(blocks: unknown[]): string[] {
  const seen = new Map<string, string>();
  const errors: string[] = [];
  const visit = (list: unknown[], base: string): void => {
    list.forEach((b, i) => {
      if (!isRecord(b)) return;
      const path = `${base}[${i}]`;
      if (b.type === 'question' || b.type === 'coupon' || b.type === 'cake') {
        const fallback = b.type === 'coupon' ? DEFAULT_COUPON_ID : b.type === 'cake' ? DEFAULT_CAKE_ID : DEFAULT_ANSWER_ID;
        const id = b.id === undefined || b.id === null ? fallback : b.id;
        if (!isAnswerId(id)) return;
        const prev = seen.get(id);
        if (prev === undefined) seen.set(id, path);
        else errors.push(`${path}.id: dos preguntas, cupones o pasteles del mismo día usan el mismo id "${id}" (también ${prev}); dale a cada uno un id distinto`);
      }
      if ((b.type === 'letter' || b.type === 'cake') && Array.isArray(b.blocks)) {
        visit(b.blocks, `${path}.blocks`);
      }
    });
  };
  visit(blocks, 'blocks');
  return errors;
}

export function validateDay(raw: unknown, opts: { expectedDay?: number; maxDay?: number } = {}): ValidationResult<DayContent> {
  if (!isRecord(raw)) return result(undefined as never, ['el contenido del día debe ser un objeto']);
  const maxDay = opts.maxDay ?? 25;
  const errors: string[] = [];

  if (!isInt(raw.day) || raw.day < 1 || raw.day > maxDay) {
    errors.push(`day: debe ser un número entero entre 1 y ${maxDay}`);
  } else if (opts.expectedDay !== undefined && raw.day !== opts.expectedDay) {
    errors.push(`day: es ${raw.day} pero el archivo corresponde al día ${opts.expectedDay}`);
  }

  if (typeof raw.published !== 'boolean') errors.push('published: debe ser verdadero o falso');

  if (typeof raw.title !== 'string' || raw.title.trim() === '') errors.push('title: no puede estar vacío');

  for (const key of ['subtitle', 'preview', 'signature'] as const) {
    const v = raw[key];
    if (v !== undefined && v !== null && typeof v !== 'string') errors.push(`${key}: debe ser texto`);
  }

  const cover = raw.cover;
  if (cover !== undefined && cover !== null) {
    if (typeof cover !== 'string') errors.push('cover: debe ser texto');
    else if (!isSafeMediaPath(cover)) errors.push('cover: debe ser una ruta que empiece con "media/" (sin "..") o una URL https');
  }

  const blocks = raw.blocks;
  if (!Array.isArray(blocks)) {
    errors.push('blocks: debe ser una lista de bloques');
  } else {
    if (blocks.length === 0 && raw.published === true) {
      errors.push('blocks: un día publicado necesita al menos un bloque');
    }
    blocks.forEach((b, i) => errors.push(...validateBlock(b, `blocks[${i}]`)));
    errors.push(...duplicateAnswerIds(blocks));
  }

  return result(raw as unknown as DayContent, errors);
}

/* ------------------------------ Calendar ------------------------------- */

function str(raw: Record<string, unknown>, key: string, path: string, errors: string[], allowEmpty = false): void {
  const v = raw[key];
  if (typeof v !== 'string') errors.push(`${path}${key}: debe ser texto`);
  else if (!allowEmpty && v.trim() === '') errors.push(`${path}${key}: no puede estar vacío`);
}

function strList(raw: Record<string, unknown>, key: string, path: string, errors: string[], nonEmpty: boolean): void {
  const v = raw[key];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || x.trim() === '')) {
    errors.push(`${path}${key}: debe ser una lista de textos`);
  } else if (nonEmpty && v.length === 0) {
    errors.push(`${path}${key}: necesita al menos un mensaje`);
  }
}

function section(raw: Record<string, unknown>, key: string, errors: string[]): Record<string, unknown> | null {
  const v = raw[key];
  if (!isRecord(v)) {
    errors.push(`${key}: es obligatorio y debe ser un objeto`);
    return null;
  }
  return v;
}

function validTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function validateCalendar(raw: unknown): ValidationResult<CalendarConfig> {
  if (!isRecord(raw)) return result(undefined as never, ['calendar: debe ser un objeto']);
  const errors: string[] = [];

  for (const key of ['id', 'title', 'subtitle', 'herName', 'signature']) str(raw, key, '', errors);

  if (!isInt(raw.year) || raw.year < 2000 || raw.year > 2200) errors.push('year: debe ser un año válido');
  if (!isInt(raw.month) || raw.month < 1 || raw.month > 12) errors.push('month: debe ser un entero entre 1 y 12');

  const startOk = isInt(raw.startDay);
  const endOk = isInt(raw.endDay);
  if (!startOk || !endOk || (raw.startDay as number) < 1 || (raw.startDay as number) > (raw.endDay as number) || (raw.endDay as number) > 24) {
    errors.push('startDay/endDay: deben ser enteros con 1 ≤ startDay ≤ endDay ≤ 24');
  }
  if (typeof raw.enableDay25 !== 'boolean') errors.push('enableDay25: debe ser verdadero o falso');

  if (typeof raw.timezone !== 'string' || !validTimezone(raw.timezone)) {
    errors.push(`timezone: no es una zona horaria válida${typeof raw.timezone === 'string' ? ` ("${raw.timezone}")` : ''}`);
  }
  if (typeof raw.unlockTime !== 'string' || !UNLOCK_TIME.test(raw.unlockTime)) {
    errors.push('unlockTime: debe tener el formato HH:MM (00:00–23:59)');
  }
  if (!isInt(raw.buildLookaheadDays) || raw.buildLookaheadDays < 0) {
    errors.push('buildLookaheadDays: debe ser un entero mayor o igual a 0');
  }

  // birthdayDay (opcional): un día del calendario que no sea el último (ese tiene su caja final).
  if (raw.birthdayDay !== undefined && raw.birthdayDay !== null) {
    const last = raw.enableDay25 === true ? 25 : raw.endDay;
    const b = raw.birthdayDay;
    if (!isInt(b) || !isInt(raw.startDay) || !isInt(last) || b < raw.startDay || b >= last) {
      errors.push(`birthdayDay: debe ser un día del calendario anterior al último${isInt(last) ? ` (${String(raw.startDay)}–${last - 1})` : ''}`);
    }
  }

  // order: "chronological" or an exact permutation of the calendar's days
  if (raw.order !== 'chronological') {
    if (!Array.isArray(raw.order)) {
      errors.push('order: debe ser "chronological" o una lista con todos los días');
    } else if (startOk && endOk && errors.every((e) => !e.startsWith('startDay/endDay'))) {
      const expected: number[] = [];
      for (let d = raw.startDay as number; d <= (raw.endDay as number); d++) expected.push(d);
      if (raw.enableDay25 === true) expected.push(25);
      const given = raw.order as unknown[];
      const sortedGiven = given.every(isInt) ? [...(given as number[])].sort((a, b) => a - b) : null;
      const exact = sortedGiven !== null && sortedGiven.length === expected.length && sortedGiven.every((d, i) => d === expected[i]);
      if (!exact) {
        errors.push(`order: debe contener cada día del calendario exactamente una vez (${expected[0]}–${expected[expected.length - 1]}, ${expected.length} días)`);
      }
    }
  }

  const welcome = section(raw, 'welcome', errors);
  if (welcome) {
    for (const key of ['title', 'subtitle', 'signoff', 'button']) str(welcome, key, 'welcome.', errors);
    strList(welcome, 'paragraphs', 'welcome.', errors, false);
  }

  const messages = section(raw, 'messages', errors);
  if (messages) {
    for (const key of ['locked', 'pending', 'available']) strList(messages, key, 'messages.', errors, true);
    strList(messages, 'secondary', 'messages.', errors, false);
    for (const key of ['beforeStart', 'afterEnd', 'christmas']) str(messages, key, 'messages.', errors);
    const allOpened = messages.allOpened;
    if (!isRecord(allOpened)) errors.push('messages.allOpened: es obligatorio y debe ser un objeto');
    else for (const key of ['title', 'message']) str(allOpened, key, 'messages.allOpened.', errors);
  }

  const music = section(raw, 'music', errors);
  if (music) {
    if (music.src !== null && (typeof music.src !== 'string' || !isSafeMediaPath(music.src))) {
      errors.push('music.src: debe ser null, una ruta que empiece con "media/" (sin "..") o una URL https');
    }
    str(music, 'title', 'music.', errors, true);
  }

  const effects = section(raw, 'effects', errors);
  if (effects) {
    for (const key of ['snow', 'lights', 'particles']) {
      if (typeof effects[key] !== 'boolean') errors.push(`effects.${key}: debe ser verdadero o falso`);
    }
  }

  const theme = section(raw, 'theme', errors);
  if (theme) {
    const colors = theme.colors;
    if (!isRecord(colors)) errors.push('theme.colors: es obligatorio y debe ser un objeto');
    else {
      for (const key of COLOR_KEYS) {
        const c = colors[key];
        if (typeof c !== 'string' || !HEX_COLOR.test(c)) errors.push(`theme.colors.${key}: debe ser un color hexadecimal como #RRGGBB`);
      }
    }
  }

  return result(raw as unknown as CalendarConfig, errors);
}

/* ---------------------------- Placeholders ----------------------------- */

// "[Tu firma]" counts; a markdown link "[texto](url)" does not.
const PLACEHOLDER = /\[[^\]]*\](?!\()/;

/** Dotted paths (arrays as `a[0]`) of every string that still contains a `[...]` placeholder. */
export function findPlaceholders(value: unknown): string[] {
  const found: string[] = [];
  const walk = (v: unknown, path: string): void => {
    if (typeof v === 'string') {
      if (PLACEHOLDER.test(v)) found.push(path);
    } else if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (isRecord(v)) {
      for (const [k, item] of Object.entries(v)) walk(item, path ? `${path}.${k}` : k);
    }
  };
  walk(value, '');
  return found;
}
