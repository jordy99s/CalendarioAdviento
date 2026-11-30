/** Browser-side content loader: fetch + validate + cache. */
import type { CalendarConfig, DayContent, Manifest, ManifestEntry } from './types';
import { validateCalendar, validateDay } from './validate';

export type ContentErrorKind = 'network' | 'not-found' | 'invalid';

export class ContentError extends Error {
  readonly kind: ContentErrorKind;
  constructor(kind: ContentErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ContentError';
    this.kind = kind;
  }
}

const dayCache = new Map<string, DayContent>();

/** DEV only: the simulator can switch to the demo content. Dead-code-eliminated in production. */
function devSourceQuery(): string {
  if (import.meta.env.DEV) {
    try {
      if (globalThis.localStorage?.getItem('nd:dev:source') === 'demo') return 'source=demo';
    } catch {
      /* storage blocked: ignore */
    }
  }
  return '';
}

function contentUrl(relative: string): string {
  const [pathPart = '', query = ''] = relative.split('?');
  const parts = [query, devSourceQuery()].filter(Boolean);
  return `${import.meta.env.BASE_URL}content/${pathPart}${parts.length ? `?${parts.join('&')}` : ''}`;
}

async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (cause) {
    throw new ContentError('network', 'No se pudo conectar', { cause });
  }
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new ContentError('network', `Respuesta inesperada (${res.status})`);
  try {
    return { status: res.status, body: await res.json() };
  } catch (cause) {
    throw new ContentError('invalid', 'El contenido no es JSON válido', { cause });
  }
}

export async function loadCalendar(): Promise<CalendarConfig> {
  const { status, body } = await fetchJson(contentUrl('calendar.json'), { cache: 'no-store' });
  if (status === 404) throw new ContentError('not-found', 'No se encontró calendar.json');
  const r = validateCalendar(body);
  if (!r.ok) throw new ContentError('invalid', `calendar.json no es válido: ${r.errors.join('; ')}`);
  return r.value;
}

export async function loadManifest(): Promise<Manifest> {
  const { status, body } = await fetchJson(contentUrl('manifest.json'), { cache: 'no-store' });
  if (status === 404) return { calendarId: '', generatedAt: '', days: [] };
  const m = body as Partial<Manifest> | null;
  if (!m || typeof m !== 'object' || !Array.isArray(m.days)) {
    throw new ContentError('invalid', 'manifest.json no es válido');
  }
  return { calendarId: String(m.calendarId ?? ''), generatedAt: String(m.generatedAt ?? ''), days: m.days };
}

export async function loadDay(entry: ManifestEntry): Promise<DayContent> {
  const key = `${entry.file}?v=${entry.version}`;
  const cached = dayCache.get(key);
  if (cached) return cached;
  const { status, body } = await fetchJson(contentUrl(key));
  if (status === 404) throw new ContentError('not-found', `No se encontró ${entry.file}`);
  const r = validateDay(body, { expectedDay: entry.day });
  if (!r.ok) throw new ContentError('invalid', `${entry.file} no es válido: ${r.errors.join('; ')}`);
  dayCache.set(key, r.value);
  return r.value;
}

export function resolveMediaUrl(src: string): string {
  if (/^https:/i.test(src)) return src;
  return `${import.meta.env.BASE_URL}content/${src}`;
}
