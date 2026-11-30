/**
 * API de archivos del editor local (`npm run editor`). Solo existe en el servidor de desarrollo
 * (`apply: 'serve'`): nunca entra en el build. Sin tokens ni contraseñas; la protección es
 * que solo atiende peticiones de localhost (Host y Origin), que PUT/POST exigen un
 * Content-Type que obliga a un "preflight" CORS y que toda ruta se resuelve dentro de la raíz.
 */
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { validateDay } from '../src/content/validate';

export const MAX_BODY_BYTES = 25 * 1024 * 1024;
export const MAX_DAY = 25;
const API_PREFIX = '/__editor/api';
const ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'mp4', 'm4a', 'mp3', 'wav', 'ogg']);

export type DayStatus = 'published' | 'draft' | 'empty';
export interface HandlerResult {
  status: number;
  body: unknown;
}

const pad = (day: number): string => String(day).padStart(2, '0');
const validDay = (day: unknown): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= MAX_DAY;
const badDay = (): HandlerResult => ({ status: 400, body: { error: `El día debe estar entre 1 y ${MAX_DAY}` } });

/** `[a-z0-9-_.]` en minúsculas y extensión permitida; null si el nombre no sirve. */
export function sanitizeFileName(name: string): string | null {
  if (typeof name !== 'string') return null;
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return null;
  const ext = base.slice(dot + 1).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return null;
  const stem = base
    .slice(0, dot)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 80);
  if (!stem) return null;
  return `${stem}.${ext}`;
}

export function dayFilePaths(root: string, day: number): { published: string; draft: string; publishedMedia: string; draftMedia: string } {
  const n = pad(day);
  const base = path.resolve(root);
  return {
    published: path.join(base, 'content', 'days', `day-${n}.json`),
    draft: path.join(base, 'drafts', `day-${n}.json`),
    publishedMedia: path.join(base, 'content', 'media', `day-${n}`),
    draftMedia: path.join(base, 'drafts', 'media', `day-${n}`),
  };
}

/** Resuelve `rel` dentro de `dir`; null si se sale de ella. */
function safeJoin(dir: string, rel: string): string | null {
  const base = path.resolve(dir);
  const full = path.resolve(base, rel);
  return full.startsWith(base + path.sep) ? full : null;
}

const isFile = (p: string): boolean => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

function writeJsonFile(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function readJsonFile(file: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(fs.readFileSync(file, 'utf8')) as unknown };
  } catch {
    return { ok: false };
  }
}

function removeFile(file: string): void {
  try {
    fs.unlinkSync(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}

function moveFile(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch {
    fs.copyFileSync(from, to);
    fs.unlinkSync(from);
  }
}

/** Todas las cadenas del contenido que son rutas `media/...` (portada, imágenes, galerías, cartas…). */
function mediaReferences(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (value.startsWith('media/')) out.add(value);
  } else if (Array.isArray(value)) {
    for (const v of value) mediaReferences(v, out);
  } else if (typeof value === 'object' && value !== null) {
    for (const v of Object.values(value)) mediaReferences(v, out);
  }
  return out;
}

/** Mueve de drafts/media/day-XX/ a content/media/day-XX/ lo que el día referencia. */
function promoteMedia(root: string, day: number, content: unknown): string[] {
  const p = dayFilePaths(root, day);
  const prefix = `media/day-${pad(day)}/`;
  const moved: string[] = [];
  for (const ref of mediaReferences(content)) {
    if (!ref.startsWith(prefix)) continue;
    const name = ref.slice(prefix.length);
    const from = safeJoin(p.draftMedia, name);
    const to = safeJoin(p.publishedMedia, name);
    if (!from || !to || !isFile(from)) continue;
    moveFile(from, to);
    moved.push(ref);
  }
  return moved;
}

export function handleListDays(root: string): Array<{ day: number; status: DayStatus; title?: string }> {
  const out: Array<{ day: number; status: DayStatus; title?: string }> = [];
  for (let day = 1; day <= MAX_DAY; day++) {
    const p = dayFilePaths(root, day);
    const status: DayStatus = isFile(p.published) ? 'published' : isFile(p.draft) ? 'draft' : 'empty';
    const entry: { day: number; status: DayStatus; title?: string } = { day, status };
    if (status !== 'empty') {
      const parsed = readJsonFile(status === 'published' ? p.published : p.draft);
      const title = parsed.ok && typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { title?: unknown }).title : undefined;
      if (typeof title === 'string' && title.trim()) entry.title = title;
    }
    out.push(entry);
  }
  return out;
}

export function handleGetDay(root: string, day: number): HandlerResult {
  if (!validDay(day)) return badDay();
  const p = dayFilePaths(root, day);
  const status: DayStatus = isFile(p.published) ? 'published' : isFile(p.draft) ? 'draft' : 'empty';
  if (status === 'empty') return { status: 200, body: { status, content: null } };
  const parsed = readJsonFile(status === 'published' ? p.published : p.draft);
  if (!parsed.ok) return { status: 422, body: { error: `El archivo del día ${day} no es un JSON válido. Revísalo a mano.` } };
  return { status: 200, body: { status, content: parsed.value } };
}

export function handleSaveDay(root: string, day: number, body: unknown): HandlerResult {
  if (!validDay(day)) return badDay();
  const result = validateDay(body, { expectedDay: day, maxDay: MAX_DAY });
  if (!result.ok) return { status: 422, body: { errors: result.errors } };
  const content = result.value;
  const p = dayFilePaths(root, day);
  let moved: string[] = [];
  if (content.published) {
    writeJsonFile(p.published, content);
    removeFile(p.draft);
    moved = promoteMedia(root, day, content);
  } else {
    writeJsonFile(p.draft, content);
    removeFile(p.published);
  }
  return { status: 200, body: { ok: true, status: content.published ? 'published' : 'draft', moved, warnings: result.warnings } };
}

export function handleDeleteDay(root: string, day: number): HandlerResult {
  if (!validDay(day)) return badDay();
  const p = dayFilePaths(root, day);
  removeFile(p.draft);
  removeFile(p.published);
  return { status: 200, body: { ok: true } };
}

function listDir(dir: string): string[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    return [];
  }
}

export function handleListMedia(root: string, day: number): HandlerResult {
  if (!validDay(day)) return badDay();
  const p = dayFilePaths(root, day);
  const names = new Set([...listDir(p.draftMedia), ...listDir(p.publishedMedia)]);
  const files = [...names].sort().map((n) => `media/day-${pad(day)}/${n}`);
  return { status: 200, body: { files } };
}

export function handleUploadMedia(root: string, day: number, rawName: string, data: Buffer): HandlerResult {
  if (!validDay(day)) return badDay();
  const name = sanitizeFileName(rawName);
  if (!name) {
    return { status: 400, body: { error: `Nombre o tipo de archivo no permitido (${[...ALLOWED_EXT].join(', ')})` } };
  }
  if (data.length === 0) return { status: 400, body: { error: 'El archivo está vacío' } };
  const p = dayFilePaths(root, day);
  const dir = isFile(p.published) ? p.publishedMedia : p.draftMedia;
  const dot = name.lastIndexOf('.');
  const stem = name.slice(0, dot);
  const ext = name.slice(dot);
  let candidate = name;
  for (let i = 2; fs.existsSync(path.join(p.draftMedia, candidate)) || fs.existsSync(path.join(p.publishedMedia, candidate)); i++) {
    candidate = `${stem}-${i}${ext}`;
  }
  const target = safeJoin(dir, candidate);
  if (!target) return { status: 400, body: { error: 'Ruta no permitida' } };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(target, data);
  return { status: 200, body: { path: `media/day-${pad(day)}/${candidate}` } };
}

/* ------------------------------------------------------------------ HTTP -- */

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function isLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
}

/** Host sin puerto (admite `[::1]:5173`). */
function hostnameOf(hostHeader: string): string {
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':')[0] ?? '';
}

class TooLarge extends Error {}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      req.resume();
      reject(new TooLarge());
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        chunks.length = 0;
        req.removeAllListeners('data');
        req.resume();
        reject(new TooLarge());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export interface EditorMiddlewareOptions {
  root: string;
  /** Se llama tras cada escritura en disco (el plugin lo usa para no recargar la página del editor). */
  onWrite?: () => void;
}

/** Middleware estilo connect. Exportado para probarlo sin levantar Vite. */
export function createEditorMiddleware(opts: EditorMiddlewareOptions) {
  const root = path.resolve(opts.root);

  return async function editorMiddleware(req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== API_PREFIX && !url.pathname.startsWith(API_PREFIX + '/')) return next();

    // Guardas: solo localhost (anti DNS-rebinding) y solo desde esta misma página (anti CSRF).
    const host = req.headers.host ?? '';
    if (!isLocalHostname(hostnameOf(host))) return sendJson(res, 403, { error: 'Solo localhost' });
    const origin = req.headers.origin;
    if (origin !== undefined) {
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        /* origen ilegible: se rechaza abajo */
      }
      if (!originHost || originHost !== host) return sendJson(res, 403, { error: 'Origen no permitido' });
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return sendJson(res, 403, { error: 'Origen no permitido' });

    const route = url.pathname.slice(API_PREFIX.length).replace(/\/+$/, '');
    const method = req.method ?? 'GET';
    const contentType = (req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
    const reply = (r: HandlerResult, wrote = false): void => {
      if (wrote && r.status < 300) opts.onWrite?.();
      sendJson(res, r.status, r.body);
    };

    try {
      if (route === '/days') {
        if (method !== 'GET') return sendJson(res, 405, { error: 'Método no permitido' });
        return sendJson(res, 200, handleListDays(root));
      }

      const dayMatch = /^\/day\/([^/]+)$/.exec(route);
      if (dayMatch) {
        const raw = dayMatch[1]!;
        const n = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
        if (!validDay(n)) return reply(badDay());
        if (method === 'GET') return reply(handleGetDay(root, n));
        if (method === 'DELETE') return reply(handleDeleteDay(root, n), true);
        if (method === 'PUT') {
          if (contentType !== 'application/json') return sendJson(res, 415, { error: 'Se esperaba application/json' });
          const buf = await readBody(req, MAX_BODY_BYTES);
          let body: unknown;
          try {
            body = JSON.parse(buf.toString('utf8'));
          } catch {
            return sendJson(res, 400, { error: 'El cuerpo no es JSON válido' });
          }
          return reply(handleSaveDay(root, n, body), true);
        }
        return sendJson(res, 405, { error: 'Método no permitido' });
      }

      if (route === '/media') {
        const rawDay = url.searchParams.get('day') ?? '';
        const n = /^\d{1,3}$/.test(rawDay) ? Number(rawDay) : NaN;
        if (!validDay(n)) return reply(badDay());
        if (method === 'GET') return reply(handleListMedia(root, n));
        if (method === 'POST') {
          if (contentType !== 'application/octet-stream') return sendJson(res, 415, { error: 'Se esperaba application/octet-stream' });
          const data = await readBody(req, MAX_BODY_BYTES);
          return reply(handleUploadMedia(root, n, url.searchParams.get('name') ?? '', data), true);
        }
        return sendJson(res, 405, { error: 'Método no permitido' });
      }

      return sendJson(res, 404, { error: 'No encontrado' });
    } catch (e) {
      if (e instanceof TooLarge) return sendJson(res, 413, { error: 'El archivo supera 25 MB' });
      return sendJson(res, 500, { error: `Error del editor: ${(e as Error).message}` });
    }
  };
}

export function editorPlugin(opts: { root?: string } = {}): Plugin {
  return {
    name: 'nd-editor',
    apply: 'serve', // jamás participa en `vite build`

    configureServer(server) {
      const root = path.resolve(opts.root ?? server.config.root);

      // El plugin de contenido recarga toda la página cuando cambia content/**. El editor escribe
      // ahí al publicar o subir media; sin esto perdería el formulario. Se omite la recarga
      // que provoca una escritura propia (la vigilancia de archivos reacciona en unos ms).
      let quietUntil = 0;
      const ws = server.ws as unknown as { send: (...args: unknown[]) => void };
      const send = ws.send.bind(server.ws);
      ws.send = (...args: unknown[]): void => {
        const payload = args[0] as { type?: string } | undefined;
        if (payload?.type === 'full-reload' && Date.now() < quietUntil) return;
        send(...args);
      };

      const middleware = createEditorMiddleware({
        root,
        onWrite: () => {
          quietUntil = Date.now() + 1500;
        },
      });
      server.middlewares.use((req, res, next) => {
        void middleware(req, res, next);
      });
    },
  };
}
