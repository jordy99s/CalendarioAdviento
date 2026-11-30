/** Ayudantes puros del contenido que se edita (sin DOM): día vacío, limpieza de vacíos y agrupación de errores. */
import { blockSchemas } from '../content/block-schema';
import type { Block, BlockType, DayContent } from '../content/types';

export function emptyDay(day: number): DayContent {
  return { day, published: false, title: '', blocks: [] };
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Cadena opcional vacía → se omite; las demás se conservan tal cual. */
function dropEmpty(obj: Rec, keys: readonly string[]): void {
  for (const key of keys) {
    const v = obj[key];
    if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) delete obj[key];
  }
}

function cleanImage(raw: unknown): unknown {
  if (!isRec(raw)) return raw;
  const out: Rec = { ...raw };
  dropEmpty(out, ['alt', 'caption']);
  return out;
}

/** Copia del bloque sin los campos opcionales vacíos (los obligatorios se conservan para que la validación los señale). */
export function cleanBlock(block: Block): Block {
  const raw = block as unknown as Rec;
  const schema = Object.prototype.hasOwnProperty.call(blockSchemas, String(raw.type)) ? blockSchemas[raw.type as BlockType] : null;
  const out: Rec = { ...raw };
  if (schema) {
    const optional = schema.fields
      .filter((f) => !f.required && f.kind !== 'select' && f.kind !== 'blocks' && f.kind !== 'image-list')
      .map((f) => f.key);
    dropEmpty(out, optional);
  }
  if (Array.isArray(out.images)) out.images = out.images.map(cleanImage);
  if (Array.isArray(out.blocks)) {
    if (out.blocks.length === 0) delete out.blocks;
    else out.blocks = (out.blocks as Block[]).map(cleanBlock);
  }
  return out as unknown as Block;
}

const DAY_KEY_ORDER = ['day', 'published', 'title', 'subtitle', 'cover', 'preview', 'blocks', 'signature'];

export function cleanDay(day: DayContent): DayContent {
  const raw: Rec = { ...(day as unknown as Rec) };
  if (typeof raw.title === 'string') raw.title = raw.title.trim();
  dropEmpty(raw, ['subtitle', 'cover', 'preview', 'signature']);
  raw.blocks = day.blocks.map(cleanBlock);
  // Orden estable de claves: el JSON guardado se lee igual que el escrito a mano.
  const out: Rec = {};
  for (const key of DAY_KEY_ORDER) if (key in raw) out[key] = raw[key];
  for (const key of Object.keys(raw)) if (!(key in out)) out[key] = raw[key];
  return out as unknown as DayContent;
}

/** `["blocks[2].url: es obligatorio"]` → `Map { "blocks[2].url" → ["es obligatorio"] }` (ruta "" si no hay). */
export function groupErrors(errors: readonly string[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const e of errors) {
    const i = e.indexOf(': ');
    const hasPath = i > 0 && /^[A-Za-z0-9_.[\]]+$/.test(e.slice(0, i));
    const key = hasPath ? e.slice(0, i) : '';
    const msg = hasPath ? e.slice(i + 2) : e;
    const list = map.get(key) ?? [];
    list.push(msg);
    map.set(key, list);
  }
  return map;
}
