/** Cliente de la API local del editor (/__editor/api). Solo existe con `npm run editor`. */
import type { DayContent } from '../content/types';

export type DayStatus = 'published' | 'draft' | 'empty';
export interface DaySummary {
  day: number;
  status: DayStatus;
  title?: string;
}
export type SaveResult =
  | { ok: true; status: 'published' | 'draft'; moved: string[]; warnings: string[] }
  | { ok: false; errors: string[]; message?: string };

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface EditorApi {
  listDays(): Promise<DaySummary[]>;
  getDay(day: number): Promise<{ status: DayStatus; content: DayContent | null }>;
  saveDay(day: number, content: DayContent): Promise<SaveResult>;
  deleteDay(day: number): Promise<void>;
  listMedia(day: number): Promise<string[]>;
  uploadMedia(day: number, name: string, data: Blob): Promise<string>;
}

const BASE = '/__editor/api';
const KEY_STORAGE = 'nd-editor-clave';

/**
 * Clave del modo celular (`npm run editor:celular`): llega una vez en `?clave=…` y se recuerda en la pestaña.
 * En el PC (localhost) no hace falta y no se envía nada.
 */
export function lanKey(loc: Pick<Location, 'search'> = location, store: Pick<Storage, 'getItem' | 'setItem'> | null = safeSession()): string | null {
  const fromUrl = new URLSearchParams(loc.search).get('clave');
  if (fromUrl) {
    try {
      store?.setItem(KEY_STORAGE, fromUrl);
    } catch {
      /* almacenamiento bloqueado: basta con la URL */
    }
    return fromUrl;
  }
  try {
    return store?.getItem(KEY_STORAGE) ?? null;
  } catch {
    return null;
  }
}

function safeSession(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

async function parse(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function messageOf(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null && typeof (body as { error?: unknown }).error === 'string') {
    return (body as { error: string }).error;
  }
  return fallback;
}

async function request(method: string, url: string, init: { body?: BodyInit; type?: string } = {}): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = {};
  if (init.type) headers['Content-Type'] = init.type;
  const key = lanKey();
  if (key) headers['X-Editor-Clave'] = key;
  const res = await fetch(BASE + url, { method, body: init.body, headers, cache: 'no-store' });
  return { status: res.status, body: await parse(res) };
}

function ensureOk(r: { status: number; body: unknown }, fallback: string): unknown {
  if (r.status >= 200 && r.status < 300) return r.body;
  throw new ApiError(r.status, messageOf(r.body, fallback));
}

export function createApi(): EditorApi {
  return {
    async listDays() {
      return ensureOk(await request('GET', '/days'), 'No se pudo leer la lista de días') as DaySummary[];
    },
    async getDay(day) {
      return ensureOk(await request('GET', `/day/${day}`), 'No se pudo abrir el día') as { status: DayStatus; content: DayContent | null };
    },
    async saveDay(day, content) {
      const r = await request('PUT', `/day/${day}`, { body: JSON.stringify(content), type: 'application/json' });
      if (r.status === 200) {
        const b = r.body as { status: 'published' | 'draft'; moved?: string[]; warnings?: unknown[] };
        return { ok: true, status: b.status, moved: b.moved ?? [], warnings: (b.warnings ?? []).map(String) };
      }
      const errors = (r.body as { errors?: unknown } | null)?.errors;
      if (r.status === 422 && Array.isArray(errors)) return { ok: false, errors: errors.map(String) };
      throw new ApiError(r.status, messageOf(r.body, 'No se pudo guardar'));
    },
    async deleteDay(day) {
      ensureOk(await request('DELETE', `/day/${day}`), 'No se pudo eliminar el día');
    },
    async listMedia(day) {
      const b = ensureOk(await request('GET', `/media?day=${day}`), 'No se pudo listar la multimedia') as { files: string[] };
      return b.files;
    },
    async uploadMedia(day, name, data) {
      const r = await request('POST', `/media?day=${day}&name=${encodeURIComponent(name)}`, { body: data, type: 'application/octet-stream' });
      const b = ensureOk(r, 'No se pudo subir el archivo') as { path: string };
      return b.path;
    },
  };
}
