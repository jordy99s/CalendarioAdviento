/**
 * Vite plugin for content/.
 *  - dev:   serves /content/** straight from the source folders (simulator decides what is "open").
 *  - build: emits only the published, due days and the media they reference into <outDir>/content.
 */
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import {
  buildManifest,
  emitContent,
  loadCalendarConfig,
  loadDayFiles,
  selectDaysForBuild,
  type IncludeMode,
} from './content/pipeline';
import { lastDay } from '../src/core/time';

const MIME: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const DAY_URL = /^days\/(day-\d+\.json)$/;

function send(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

/** Resolves `rel` under `root`; null when it escapes the root. */
function safeJoin(root: string, rel: string): string | null {
  const base = path.resolve(root);
  const full = path.resolve(base, rel);
  return full.startsWith(base + path.sep) ? full : null;
}

function isFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function serveFile(req: IncomingMessage, res: ServerResponse, file: string): void {
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const size = fs.statSync(file).size;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${size}`);
      res.end();
      return;
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Length', String(size));
  fs.createReadStream(file).pipe(res);
}

export interface DevContentOptions {
  contentDir: string;
  /** Extra media root searched after content/media. Defaults to `<contentDir>/../drafts/media`. */
  draftsMediaDir?: string;
  now?: () => Date;
}

/** Connect-style middleware serving /content/** in development. Exported for tests. */
export function createContentMiddleware(opts: DevContentOptions) {
  const contentDir = path.resolve(opts.contentDir);
  const mediaRoots = [
    path.join(contentDir, 'media'),
    opts.draftsMediaDir ?? path.resolve(contentDir, '..', 'drafts', 'media'),
    path.join(contentDir, 'demo', 'media'),
  ];
  const now = opts.now ?? (() => new Date());
  // Archivos inválidos ya avisados (archivo -> mtime): se avisa una vez por cambio de archivo.
  const warned = new Map<string, number>();

  function warnInvalid(daysDir: string, files: Array<{ file: string; day: unknown; errors: string[] }>): void {
    for (const { file, day, errors } of files) {
      const key = path.join(daysDir, file);
      if (day !== null || errors.length === 0) {
        warned.delete(key);
        continue;
      }
      let mtime = 0;
      try {
        mtime = fs.statSync(key).mtimeMs;
      } catch {
        /* el archivo desapareció entre la lectura y el aviso */
      }
      if (warned.get(key) === mtime) continue;
      warned.set(key, mtime);
      console.warn(`[content] ${file} se omite del manifiesto:\n - ${errors.join('\n - ')}`);
    }
  }

  return function contentMiddleware(req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void): void {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/content/')) return next();
    if (req.method !== 'GET') return send(res, 405, 'Method Not Allowed');

    let rel: string;
    try {
      rel = decodeURIComponent(url.pathname.slice('/content/'.length));
    } catch {
      return send(res, 400, 'Bad Request');
    }
    if (rel.includes('\0')) return send(res, 400, 'Bad Request');

    const demo = url.searchParams.get('source') === 'demo';
    const daysDir = demo ? path.join(contentDir, 'demo') : path.join(contentDir, 'days');

    try {
      if (rel === 'calendar.json') {
        const file = path.join(contentDir, 'calendar.json');
        return isFile(file) ? serveFile(req, res, file) : send(res, 404, 'Not Found');
      }

      if (rel === 'manifest.json') {
        const config = loadCalendarConfig(contentDir);
        const files = loadDayFiles(daysDir, { maxDay: lastDay(config) });
        warnInvalid(daysDir, files);
        const days = files
          .map((f) => f.day)
          .filter((d): d is NonNullable<typeof d> => d !== null);
        const selected = selectDaysForBuild(days, config, now(), 'all');
        return send(res, 200, JSON.stringify(buildManifest(selected, config, now())), MIME['.json']);
      }

      const dayMatch = DAY_URL.exec(rel);
      if (dayMatch) {
        const file = safeJoin(daysDir, dayMatch[1]!);
        return file && isFile(file) ? serveFile(req, res, file) : send(res, 404, 'Not Found');
      }

      if (rel.startsWith('media/') && rel.length > 'media/'.length) {
        const sub = rel.slice('media/'.length);
        for (const root of mediaRoots) {
          const file = safeJoin(root, sub);
          if (file && isFile(file)) return serveFile(req, res, file);
        }
      }
    } catch (e) {
      return send(res, 500, `Error de contenido: ${(e as Error).message}`);
    }
    return send(res, 404, 'Not Found');
  };
}

export function contentPlugin(opts: { contentDir?: string } = {}): Plugin {
  let resolved: ResolvedConfig | undefined;
  const resolveContentDir = (root: string): string => path.resolve(root, opts.contentDir ?? 'content');

  return {
    name: 'nd-content',

    configResolved(config) {
      resolved = config;
    },

    configureServer(server) {
      const contentDir = resolveContentDir(server.config.root);
      server.middlewares.use(createContentMiddleware({ contentDir }));

      server.watcher.add(contentDir);
      const inside = (file: string): boolean => path.resolve(file).startsWith(contentDir + path.sep);
      const reload = (file: string): void => {
        if (inside(file)) server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', reload);
      server.watcher.on('change', reload);
      server.watcher.on('unlink', reload);
    },

    closeBundle: {
      sequential: true,
      handler() {
        // Only during `vite build` (the dev server never bundles).
        if (!resolved || resolved.command !== 'build') return;
        const root = resolved.root;
        const contentDir = path.resolve(root, process.env.CONTENT_DIR ?? opts.contentDir ?? 'content');
        const include = (process.env.CONTENT_INCLUDE ?? 'unlocked') as IncludeMode;
        if (include !== 'unlocked' && include !== 'all') {
          throw new Error(`CONTENT_INCLUDE debe ser "unlocked" o "all" (recibido "${include}")`);
        }
        const now = process.env.CONTENT_NOW ? new Date(process.env.CONTENT_NOW) : new Date();
        if (Number.isNaN(now.getTime())) throw new Error(`CONTENT_NOW no es una fecha válida: ${process.env.CONTENT_NOW}`);
        const outDir = path.resolve(root, resolved.build.outDir);

        const { days, media } = emitContent({ contentDir, outDir, include, now });
        console.log(
          `[content] ${days.length ? `días incluidos: ${days.join(', ')}` : 'ningún día incluido'} (${media.length} archivo(s) multimedia, modo "${include}")`,
        );
      },
    },
  };
}
