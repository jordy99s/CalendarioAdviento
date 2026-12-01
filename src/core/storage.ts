/**
 * Progress persistence over LocalStorage. Pure TS (no DOM types needed beyond `Storage`).
 * Never throws: when storage is blocked or full, progress lives in memory (`persistent === false`).
 */
import { isAnswerId } from '../content/answer-id';

export type Answer = 'yes' | 'no';

export interface ProgressData {
  version: 1;
  /** "3" -> ISO instant of discovery */
  opened: Record<string, string>;
  introSeen: boolean;
  celebrated: boolean;
  prefs: { music: boolean; effects: boolean };
  visits: number;
  /** "<día>:<id>" -> respuesta a un bloque `question` (p. ej. "4:pregunta") */
  answers: Record<string, Answer>;
}

export interface ProgressStore {
  /** false when LocalStorage is unavailable or a write failed */
  readonly persistent: boolean;
  get(): Readonly<ProgressData>;
  openedDays(): Set<number>;
  openedAt(day: number): Date | null;
  /** Keeps the first date if the day was already opened. */
  markOpened(day: number, at: Date): void;
  setIntroSeen(v: boolean): void;
  setCelebrated(v: boolean): void;
  setPref(key: 'music' | 'effects', v: boolean): void;
  /** Respuesta guardada a la pregunta `id` del día `day` (null si aún no respondió). */
  answer(day: number, id: string): Answer | null;
  /** `null` borra la respuesta. No hace nada (ni notifica) si no cambia o si el día o el id no son válidos. */
  setAnswer(day: number, id: string, value: Answer | null): void;
  /** Increments and returns `visits`. */
  registerVisit(): number;
  reset(): void;
  subscribe(fn: (d: Readonly<ProgressData>) => void): () => void;
}

const MAX_DAY = 25;
const DAY_KEY = /^(?:[1-9]|1\d|2[0-5])$/;
const ANSWER_KEY = /^((?:[1-9]|1\d|2[0-5])):(.+)$/;

export function storageKey(calendarId: string): string {
  return `nuestro-diciembre:${calendarId}:v1`;
}

function defaults(): ProgressData {
  return {
    version: 1,
    opened: {},
    introSeen: false,
    celebrated: false,
    prefs: { music: false, effects: true },
    visits: 0,
    answers: {},
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidDay(day: number): boolean {
  return Number.isInteger(day) && day >= 1 && day <= MAX_DAY;
}

function isAnswer(v: unknown): v is Answer {
  return v === 'yes' || v === 'no';
}

function answerKey(day: number, id: string): string | null {
  return isValidDay(day) && isAnswerId(id) ? `${day}:${id}` : null;
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

/** Coerces untrusted parsed JSON into a valid ProgressData, dropping anything suspicious. */
function sanitize(raw: Record<string, unknown>): ProgressData {
  const out = defaults();
  if (isRecord(raw.opened)) {
    for (const [key, value] of Object.entries(raw.opened)) {
      if (DAY_KEY.test(key) && isIsoDate(value)) out.opened[key] = value;
    }
  }
  if (typeof raw.introSeen === 'boolean') out.introSeen = raw.introSeen;
  if (typeof raw.celebrated === 'boolean') out.celebrated = raw.celebrated;
  if (isRecord(raw.prefs)) {
    if (typeof raw.prefs.music === 'boolean') out.prefs.music = raw.prefs.music;
    if (typeof raw.prefs.effects === 'boolean') out.prefs.effects = raw.prefs.effects;
  }
  if (typeof raw.visits === 'number' && Number.isInteger(raw.visits) && raw.visits >= 0) out.visits = raw.visits;
  if (isRecord(raw.answers)) {
    for (const [key, value] of Object.entries(raw.answers)) {
      const m = ANSWER_KEY.exec(key);
      if (m && isAnswerId(m[2]) && isAnswer(value)) out.answers[key] = value;
    }
  }
  return out;
}

/** Reading `globalThis.localStorage` can itself throw (SecurityError) or be undefined (Node). */
function defaultStorage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

function snapshotOf(data: ProgressData): Readonly<ProgressData> {
  return Object.freeze({
    version: data.version,
    opened: Object.freeze({ ...data.opened }),
    introSeen: data.introSeen,
    celebrated: data.celebrated,
    prefs: Object.freeze({ ...data.prefs }),
    visits: data.visits,
    answers: Object.freeze({ ...data.answers }),
  });
}

export function createProgressStore(calendarId: string, storage?: Storage | null): ProgressStore {
  const store: Storage | null = storage === undefined ? defaultStorage() : storage;
  const key = storageKey(calendarId);
  let persistent = store !== null;
  let data = defaults();
  let snapshot: Readonly<ProgressData> | null = null;
  const listeners = new Set<(d: Readonly<ProgressData>) => void>();

  // --- load ---
  if (store) {
    let text: string | null = null;
    try {
      text = store.getItem(key);
    } catch {
      persistent = false;
    }
    if (text !== null) {
      let parsed: unknown;
      let ok = true;
      try {
        parsed = JSON.parse(text);
      } catch {
        ok = false;
      }
      if (ok && isRecord(parsed)) {
        data = sanitize(parsed);
      } else {
        // Keep the original text so nothing is lost; the next save overwrites the main key.
        try {
          store.setItem(key + ':corrupt', text);
        } catch {
          /* ignore: backup is best-effort */
        }
      }
    }
  }

  function save(): void {
    if (!store || !persistent) return;
    try {
      store.setItem(key, JSON.stringify(data));
    } catch {
      persistent = false;
    }
  }

  function commit(): void {
    snapshot = null;
    save();
    notify();
  }

  function notify(): void {
    const snap = get();
    for (const fn of [...listeners]) {
      try {
        fn(snap);
      } catch {
        /* a failing listener must not break the others or the mutation */
      }
    }
  }

  function get(): Readonly<ProgressData> {
    snapshot ??= snapshotOf(data);
    return snapshot;
  }

  return {
    get persistent() {
      return persistent;
    },
    get,
    openedDays() {
      return new Set(Object.keys(data.opened).map(Number));
    },
    openedAt(day) {
      const iso = data.opened[String(day)];
      return iso === undefined ? null : new Date(iso);
    },
    markOpened(day, at) {
      if (!isValidDay(day) || Number.isNaN(at.getTime())) return;
      const k = String(day);
      if (data.opened[k] !== undefined) return;
      data.opened[k] = at.toISOString();
      commit();
    },
    setIntroSeen(v) {
      if (data.introSeen === v) return;
      data.introSeen = v;
      commit();
    },
    setCelebrated(v) {
      if (data.celebrated === v) return;
      data.celebrated = v;
      commit();
    },
    setPref(prefKey, v) {
      if (data.prefs[prefKey] === v) return;
      data.prefs[prefKey] = v;
      commit();
    },
    answer(day, id) {
      const k = answerKey(day, id);
      return k === null ? null : (data.answers[k] ?? null);
    },
    setAnswer(day, id, value) {
      const k = answerKey(day, id);
      if (k === null || (value !== null && !isAnswer(value))) return;
      if ((data.answers[k] ?? null) === value) return;
      if (value === null) delete data.answers[k];
      else data.answers[k] = value;
      commit();
    },
    registerVisit() {
      data.visits += 1;
      commit();
      return data.visits;
    },
    reset() {
      data = defaults();
      snapshot = null;
      if (store && persistent) {
        try {
          store.removeItem(key);
        } catch {
          persistent = false;
        }
      }
      notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
