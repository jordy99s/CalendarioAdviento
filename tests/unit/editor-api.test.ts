import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  createEditorMiddleware,
  dayFilePaths,
  handleDeleteDay,
  handleGetDay,
  handleListDays,
  handleListMedia,
  handleSaveDay,
  handleUploadMedia,
  LAN_KEY_FILE,
  loadOrCreateLanKey,
  sanitizeFileName,
} from '../../tools/vite-editor-plugin';
import { lanKey } from '../../src/editor/api';
import { cleanDay, emptyDay, groupErrors } from '../../src/editor/content';
import { applyMarkdownAction } from '../../src/editor/markdown-tools';
import type { DayContent } from '../../src/content/types';
import type { CalendarConfig } from '../../src/content/types';
import { mkTmp as rawTmp, writeFile, writeJson } from '../helpers/content-fixture';

const baseConfig = (): CalendarConfig => JSON.parse(fs.readFileSync('tests/fixtures/content/calendar.json', 'utf8')) as CalendarConfig;

/** Carpeta temporal con un content/calendar.json válido (la API de publicación lo consulta). */
const mkTmp = (): string => {
  const root = rawTmp();
  writeJson(path.join(root, 'content', 'calendar.json'), baseConfig());
  return root;
};

const day = (n: number, over: Partial<DayContent> = {}): DayContent => ({
  day: n,
  published: false,
  title: `Día ${n}`,
  blocks: [{ type: 'text', content: 'Hola' }],
  ...over,
});

describe('sanitizeFileName', () => {
  test('normaliza nombres', () => {
    expect(sanitizeFileName('Mi Foto (1).JPG')).toBe('mi-foto-1.jpg');
    expect(sanitizeFileName('Canción de amor.MP3')).toBe('cancion-de-amor.mp3');
  });
  test('descarta rutas', () => {
    expect(sanitizeFileName('../../x.jpg')).toBe('x.jpg');
    expect(sanitizeFileName('C:\\fotos\\y.png')).toBe('y.png');
  });
  test('rechaza extensiones no permitidas o ausentes', () => {
    expect(sanitizeFileName('x.exe')).toBeNull();
    expect(sanitizeFileName('x')).toBeNull();
    expect(sanitizeFileName('.jpg')).toBeNull();
    expect(sanitizeFileName('x.jpg.php')).toBeNull();
  });
});

describe('dayFilePaths', () => {
  test('rutas por día', () => {
    const r = path.resolve('/r');
    const p = dayFilePaths(r, 3);
    expect(p.published).toBe(path.join(r, 'content', 'days', 'day-03.json'));
    expect(p.draft).toBe(path.join(r, 'drafts', 'day-03.json'));
    expect(p.publishedMedia).toBe(path.join(r, 'content', 'media', 'day-03'));
    expect(p.draftMedia).toBe(path.join(r, 'drafts', 'media', 'day-03'));
  });
});

describe('handleSaveDay', () => {
  test('publicar un día fuera del calendario → 422; como borrador sí se guarda; con enableDay25 el 25 se publica', () => {
    const root = mkTmp();
    const r = handleSaveDay(root, 25, day(25, { published: true }));
    expect(r.status).toBe(422);
    expect((r.body as { errors: string[] }).errors).toContain('day: el día 25 no forma parte del calendario');
    expect(fs.existsSync(dayFilePaths(root, 25).published)).toBe(false);
    expect(handleSaveDay(root, 25, day(25, { published: false })).status).toBe(200);
    writeJson(path.join(root, 'content', 'calendar.json'), { ...baseConfig(), enableDay25: true });
    expect(handleSaveDay(root, 25, day(25, { published: true })).status).toBe(200);
    writeJson(path.join(root, 'content', 'calendar.json'), { ...baseConfig(), endDay: 10 });
    expect(handleSaveDay(root, 11, day(11, { published: true })).status).toBe(422);
  });

  test('publicar con un body inválido → 422 con errors y no escribe nada', () => {
    const root = mkTmp();
    const r = handleSaveDay(root, 3, { day: 3, published: true, title: '', blocks: [] });
    expect(r.status).toBe(422);
    expect((r.body as { errors: string[] }).errors.join('\n')).toContain('title');
    expect(fs.existsSync(dayFilePaths(root, 3).draft)).toBe(false);
    expect(fs.existsSync(dayFilePaths(root, 3).published)).toBe(false);
  });

  test('borrador relajado: título vacío y YouTube inválido → 200 con warnings y se escribe en drafts/', () => {
    const root = mkTmp();
    const body = { day: 3, published: false, title: '', blocks: [{ type: 'youtube', url: 'no-es-youtube' }] };
    const r = handleSaveDay(root, 3, body);
    expect(r.status).toBe(200);
    const warnings = (r.body as { warnings: string[] }).warnings.join('\n');
    expect(warnings).toContain('title');
    expect(warnings).toContain('blocks[0].url');
    const p = dayFilePaths(root, 3);
    expect(JSON.parse(fs.readFileSync(p.draft, 'utf8'))).toEqual(body);
    expect(fs.existsSync(p.published)).toBe(false);
    // el mismo cuerpo, publicado, sigue siendo estricto
    const strict = handleSaveDay(root, 3, { ...body, published: true });
    expect(strict.status).toBe(422);
    expect(fs.existsSync(p.published)).toBe(false);
    expect(fs.existsSync(p.draft)).toBe(true);
  });

  test('borrador con dos preguntas del mismo id: se guarda con aviso; publicado, se rechaza', () => {
    const root = mkTmp();
    const blocks = [
      { type: 'question', question: 'A' },
      { type: 'question', question: 'B' },
    ];
    const draft = handleSaveDay(root, 3, { day: 3, published: false, title: 'x', blocks });
    expect(draft.status).toBe(200);
    expect((draft.body as { warnings: string[] }).warnings.join(' ')).toContain('mismo id');
    expect(handleSaveDay(root, 3, { day: 3, published: true, title: 'x', blocks }).status).toBe(422);
  });

  test('borrador: aun relajado exige día coincidente y blocks como lista', () => {
    const root = mkTmp();
    expect(handleSaveDay(root, 3, { day: 4, published: false, title: 'x', blocks: [] }).status).toBe(422);
    expect(handleSaveDay(root, 3, { day: 3, published: false, title: 'x' }).status).toBe(422);
    expect(handleSaveDay(root, 3, { day: 3, published: false, title: 'x', blocks: 'no' }).status).toBe(422);
    expect(handleSaveDay(root, 3, [1, 2]).status).toBe(422);
    expect(fs.existsSync(dayFilePaths(root, 3).draft)).toBe(false);
  });

  test('si falla el movimiento de la media: 500, el borrador queda intacto y no se escribe el publicado', () => {
    const root = mkTmp();
    const p = dayFilePaths(root, 3);
    const draft = day(3, { cover: 'media/day-03/a.jpg' });
    expect(handleSaveDay(root, 3, draft).status).toBe(200);
    writeFile(path.join(p.draftMedia, 'a.jpg'), 'AAA');
    // el destino es un directorio: ni renombrar ni copiar encima puede funcionar
    fs.mkdirSync(path.join(p.publishedMedia, 'a.jpg'), { recursive: true });
    const r = handleSaveDay(root, 3, { ...draft, published: true });
    expect(r.status).toBe(500);
    expect(fs.existsSync(p.published)).toBe(false);
    expect(fs.existsSync(p.draft)).toBe(true);
    expect(fs.readFileSync(path.join(p.draftMedia, 'a.jpg'), 'utf8')).toBe('AAA');
  });

  test('publicar con media referenciada que no existe en ningún sitio → 200 con aviso', () => {
    const root = mkTmp();
    const r = handleSaveDay(root, 3, day(3, { published: true, cover: 'media/day-03/falta.jpg' }));
    expect(r.status).toBe(200);
    const warnings = (r.body as { warnings: string[] }).warnings;
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('media/day-03/falta.jpg');
    expect(fs.existsSync(dayFilePaths(root, 3).published)).toBe(true);
  });

  test('publicar sin problemas de media → warnings vacío (también si ya está en content/media)', () => {
    const root = mkTmp();
    const p = dayFilePaths(root, 3);
    writeFile(path.join(p.publishedMedia, 'a.jpg'));
    const r = handleSaveDay(root, 3, day(3, { published: true, cover: 'media/day-03/a.jpg' }));
    expect((r.body as { warnings: string[] }).warnings).toEqual([]);
  });

  test('day del body distinto del de la URL → 422', () => {
    const root = mkTmp();
    const r = handleSaveDay(root, 3, day(4));
    expect(r.status).toBe(422);
    expect(fs.existsSync(dayFilePaths(root, 4).draft)).toBe(false);
  });

  test('día fuera de 1..25 → 400', () => {
    const root = mkTmp();
    expect(handleSaveDay(root, 0, day(0)).status).toBe(400);
    expect(handleSaveDay(root, 26, day(26)).status).toBe(400);
  });

  test('borrador: escribe en drafts/ con 2 espacios y salto final', () => {
    const root = mkTmp();
    const r = handleSaveDay(root, 3, day(3));
    expect(r.status).toBe(200);
    const p = dayFilePaths(root, 3);
    expect(fs.existsSync(p.published)).toBe(false);
    const text = fs.readFileSync(p.draft, 'utf8');
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toBe(JSON.stringify(day(3), null, 2) + '\n');
  });

  test('publicar mueve el JSON, borra el borrador y mueve la media referenciada', () => {
    const root = mkTmp();
    const p = dayFilePaths(root, 3);
    handleSaveDay(root, 3, day(3, { cover: 'media/day-03/a.jpg' }));
    writeFile(path.join(p.draftMedia, 'a.jpg'), 'AAA');
    writeFile(path.join(p.draftMedia, 'sin-usar.jpg'), 'ZZZ');
    const content = day(3, {
      published: true,
      cover: 'media/day-03/a.jpg',
      blocks: [{ type: 'image', src: 'media/day-03/a.jpg' }, { type: 'link', url: 'https://example.com', label: 'x' }],
    });
    const r = handleSaveDay(root, 3, content);
    expect(r.status).toBe(200);
    expect(fs.existsSync(p.draft)).toBe(false);
    expect(JSON.parse(fs.readFileSync(p.published, 'utf8'))).toEqual(content);
    expect(fs.readFileSync(path.join(p.publishedMedia, 'a.jpg'), 'utf8')).toBe('AAA');
    expect(fs.existsSync(path.join(p.draftMedia, 'a.jpg'))).toBe(false);
    // lo que no se referencia se queda donde está
    expect(fs.existsSync(path.join(p.draftMedia, 'sin-usar.jpg'))).toBe(true);
  });

  test('publicar mueve también la media de galerías y de cartas', () => {
    const root = mkTmp();
    const p = dayFilePaths(root, 5);
    writeFile(path.join(p.draftMedia, 'g1.jpg'));
    writeFile(path.join(p.draftMedia, 'g2.jpg'));
    writeFile(path.join(p.draftMedia, 'c.jpg'));
    handleSaveDay(root, 5, day(5, {
      published: true,
      blocks: [
        { type: 'gallery', images: [{ src: 'media/day-05/g1.jpg' }, { src: 'media/day-05/g2.jpg' }] },
        { type: 'letter', content: 'x', blocks: [{ type: 'image', src: 'media/day-05/c.jpg' }] },
      ],
    }));
    for (const n of ['g1.jpg', 'g2.jpg', 'c.jpg']) expect(fs.existsSync(path.join(p.publishedMedia, n))).toBe(true);
  });

  test('volver a borrador borra el publicado y deja la media donde está', () => {
    const root = mkTmp();
    const p = dayFilePaths(root, 3);
    writeFile(path.join(p.publishedMedia, 'a.jpg'));
    handleSaveDay(root, 3, day(3, { published: true, cover: 'media/day-03/a.jpg' }));
    const r = handleSaveDay(root, 3, day(3, { published: false, cover: 'media/day-03/a.jpg' }));
    expect(r.status).toBe(200);
    expect(fs.existsSync(p.published)).toBe(false);
    expect(fs.existsSync(p.draft)).toBe(true);
    expect(fs.existsSync(path.join(p.publishedMedia, 'a.jpg'))).toBe(true);
  });

  test('un día publicado sin bloques → 422', () => {
    const root = mkTmp();
    expect(handleSaveDay(root, 2, day(2, { published: true, blocks: [] })).status).toBe(422);
  });
});

describe('listar, leer y borrar', () => {
  test('list/get/delete', () => {
    const root = mkTmp();
    handleSaveDay(root, 1, day(1, { published: true, title: 'Uno' }));
    handleSaveDay(root, 2, day(2, { title: 'Dos' }));
    const list = handleListDays(root);
    expect(list).toHaveLength(25);
    expect(list[0]).toEqual({ day: 1, status: 'published', title: 'Uno' });
    expect(list[1]).toEqual({ day: 2, status: 'draft', title: 'Dos' });
    expect(list[2]).toEqual({ day: 3, status: 'empty' });

    expect((handleGetDay(root, 2).body as { status: string }).status).toBe('draft');
    expect(handleGetDay(root, 9).body).toEqual({ status: 'empty', content: null });
    expect(handleGetDay(root, 30).status).toBe(400);

    writeFile(path.join(dayFilePaths(root, 1).publishedMedia, 'a.jpg'));
    expect(handleDeleteDay(root, 1).status).toBe(200);
    expect(handleDeleteDay(root, 2).status).toBe(200);
    expect(handleListDays(root).every((d) => d.status === 'empty')).toBe(true);
    // la media no se toca
    expect(fs.existsSync(path.join(dayFilePaths(root, 1).publishedMedia, 'a.jpg'))).toBe(true);
  });

  test('JSON dañado no rompe la lista', () => {
    const root = mkTmp();
    writeFile(dayFilePaths(root, 4).draft, '{ no es json');
    expect(handleListDays(root)[3]).toEqual({ day: 4, status: 'draft' });
    expect(handleGetDay(root, 4).status).toBe(422);
  });
});

describe('media', () => {
  test('sube a drafts/media y evita colisiones con -2, -3', () => {
    const root = mkTmp();
    const r1 = handleUploadMedia(root, 7, 'Mi Foto.JPG', Buffer.from('1'));
    expect(r1).toEqual({ status: 200, body: { path: 'media/day-07/mi-foto.jpg' } });
    const r2 = handleUploadMedia(root, 7, 'mi-foto.jpg', Buffer.from('2'));
    expect((r2.body as { path: string }).path).toBe('media/day-07/mi-foto-2.jpg');
    const r3 = handleUploadMedia(root, 7, 'mi-foto.jpg', Buffer.from('3'));
    expect((r3.body as { path: string }).path).toBe('media/day-07/mi-foto-3.jpg');
    expect(fs.existsSync(path.join(root, 'drafts/media/day-07/mi-foto.jpg'))).toBe(true);
  });

  test('si el día ya está publicado, sube a content/media', () => {
    const root = mkTmp();
    handleSaveDay(root, 7, day(7, { published: true }));
    handleUploadMedia(root, 7, 'a.png', Buffer.from('1'));
    expect(fs.existsSync(path.join(root, 'content/media/day-07/a.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'drafts/media/day-07/a.png'))).toBe(false);
  });

  test('rechaza nombres no válidos y días fuera de rango', () => {
    const root = mkTmp();
    expect(handleUploadMedia(root, 7, 'virus.exe', Buffer.from('x')).status).toBe(400);
    expect(handleUploadMedia(root, 0, 'a.jpg', Buffer.from('x')).status).toBe(400);
  });

  test('lista la media de ambas ubicaciones', () => {
    const root = mkTmp();
    writeFile(path.join(root, 'drafts/media/day-07/b.jpg'));
    writeFile(path.join(root, 'content/media/day-07/a.jpg'));
    expect(handleListMedia(root, 7).body).toEqual({ files: ['media/day-07/a.jpg', 'media/day-07/b.jpg'] });
    expect(handleListMedia(root, 8).body).toEqual({ files: [] });
  });
});

describe('middleware HTTP', () => {
  const root = mkTmp();
  let server: http.Server;
  let port = 0;

  beforeAll(async () => {
    const mw = createEditorMiddleware({ root });
    server = http.createServer((req, res) => mw(req, res, () => { res.statusCode = 418; res.end('next'); }));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  const call = (method: string, url: string, opts: { headers?: Record<string, string>; body?: Buffer | string } = {}) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { Host: `localhost:${port}`, ...opts.headers } }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.end(opts.body);
    });

  test('lista y guarda', async () => {
    const list = await call('GET', '/__editor/api/days');
    expect(list.status).toBe(200);
    expect(JSON.parse(list.text)).toHaveLength(25);
    const put = await call('PUT', '/__editor/api/day/3', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(day(3)) });
    expect(put.status).toBe(200);
    expect(fs.existsSync(dayFilePaths(root, 3).draft)).toBe(true);
    const bad = await call('PUT', '/__editor/api/day/3', { headers: { 'Content-Type': 'application/json' }, body: '{nope' });
    expect(bad.status).toBe(400);
  });

  test('rechaza Host no local (DNS rebinding)', async () => {
    const r = await call('GET', '/__editor/api/days', { headers: { Host: 'evil.example.com' } });
    expect(r.status).toBe(403);
  });

  test('rechaza Origin de otro sitio', async () => {
    const r = await call('PUT', '/__editor/api/day/3', {
      headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example.com' },
      body: JSON.stringify(day(3)),
    });
    expect(r.status).toBe(403);
  });

  test('PUT exige JSON; n fuera de rango → 400', async () => {
    const r = await call('PUT', '/__editor/api/day/3', { headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(day(3)) });
    expect(r.status).toBe(415);
    expect((await call('GET', '/__editor/api/day/26')).status).toBe(400);
    expect((await call('GET', '/__editor/api/day/abc')).status).toBe(400);
  });

  test('cuerpo mayor de 25 MB → 413', async () => {
    const r = await call('POST', '/__editor/api/media?day=3&name=a.jpg', {
      headers: { 'Content-Type': 'application/octet-stream' },
      body: Buffer.alloc(25 * 1024 * 1024 + 1),
    }).catch(() => ({ status: 413, text: '' }));
    expect(r.status).toBe(413);
  });

  test('sube media por HTTP', async () => {
    const r = await call('POST', '/__editor/api/media?day=3&name=Foto%20Uno.PNG', {
      headers: { 'Content-Type': 'application/octet-stream' },
      body: Buffer.from('png'),
    });
    expect(r.status).toBe(200);
    expect(JSON.parse(r.text)).toEqual({ path: 'media/day-03/foto-uno.png' });
  });

  test('lo que no es de la API pasa al siguiente middleware', async () => {
    expect((await call('GET', '/otra-cosa')).status).toBe(418);
  });

  test('sin modo celular, una IP de la red local se rechaza aunque traiga clave', async () => {
    const r = await call('GET', '/__editor/api/days', { headers: { Host: `192.168.0.29:${port}`, 'X-Editor-Clave': 'lo-que-sea' } });
    expect(r.status).toBe(403);
  });
});

describe('middleware HTTP en modo celular', () => {
  const root = mkTmp();
  const KEY = 'clave-de-prueba';
  let server: http.Server;
  let port = 0;

  beforeAll(async () => {
    const mw = createEditorMiddleware({ root, lanKey: KEY });
    server = http.createServer((req, res) => mw(req, res, () => { res.statusCode = 418; res.end('next'); }));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  const call = (method: string, url: string, headers: Record<string, string>, body?: string) =>
    new Promise<number>((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      });
      req.on('error', reject);
      req.end(body);
    });
  const lan = (extra: Record<string, string> = {}) => ({ Host: `192.168.0.29:${port}`, ...extra });

  test('IP privada con la clave correcta: lee y guarda', async () => {
    expect(await call('GET', '/__editor/api/days', lan({ 'X-Editor-Clave': KEY }))).toBe(200);
    const put = await call(
      'PUT',
      '/__editor/api/day/3',
      lan({ 'X-Editor-Clave': KEY, 'Content-Type': 'application/json', Origin: `http://192.168.0.29:${port}` }),
      JSON.stringify(day(3)),
    );
    expect(put).toBe(200);
    expect(fs.existsSync(dayFilePaths(root, 3).draft)).toBe(true);
  });

  test('IP privada sin clave o con clave incorrecta → 403', async () => {
    expect(await call('GET', '/__editor/api/days', lan())).toBe(403);
    expect(await call('GET', '/__editor/api/days', lan({ 'X-Editor-Clave': 'otra' }))).toBe(403);
    expect(await call('GET', '/__editor/api/days', lan({ 'X-Editor-Clave': '' }))).toBe(403);
  });

  test('otras redes privadas también valen (10.x y 172.16–31.x)', async () => {
    expect(await call('GET', '/__editor/api/days', { Host: `10.0.0.5:${port}`, 'X-Editor-Clave': KEY })).toBe(200);
    expect(await call('GET', '/__editor/api/days', { Host: `172.20.1.2:${port}`, 'X-Editor-Clave': KEY })).toBe(200);
  });

  test('IP pública o nombre de dominio → 403 aunque traiga la clave', async () => {
    expect(await call('GET', '/__editor/api/days', { Host: `8.8.8.8:${port}`, 'X-Editor-Clave': KEY })).toBe(403);
    expect(await call('GET', '/__editor/api/days', { Host: `172.32.0.1:${port}`, 'X-Editor-Clave': KEY })).toBe(403);
    expect(await call('GET', '/__editor/api/days', { Host: 'evil.example.com', 'X-Editor-Clave': KEY })).toBe(403);
    expect(await call('GET', '/__editor/api/days', { Host: `192.168.0.29.evil.example.com:${port}`, 'X-Editor-Clave': KEY })).toBe(403);
  });

  test('Origin de otro sitio → 403 aunque traiga la clave', async () => {
    const r = await call('GET', '/__editor/api/days', lan({ 'X-Editor-Clave': KEY, Origin: 'http://evil.example.com' }));
    expect(r).toBe(403);
  });

  test('desde el propio PC (localhost) sigue funcionando sin clave', async () => {
    expect(await call('GET', '/__editor/api/days', { Host: `localhost:${port}` })).toBe(200);
  });
});

describe('clave del modo celular', () => {
  test('se crea una vez en el archivo indicado y se reutiliza', () => {
    const file = path.join(mkTmp(), 'sub', 'clave-celular');
    const first = loadOrCreateLanKey(file);
    expect(first).toMatch(/^[a-z2-9]{10}$/);
    expect(fs.readFileSync(file, 'utf8').trim()).toBe(first);
    expect(loadOrCreateLanKey(file)).toBe(first);
  });

  test('una clave guardada inválida se reemplaza', () => {
    const file = path.join(mkTmp(), 'clave-celular');
    writeFile(file, 'x');
    expect(loadOrCreateLanKey(file)).toMatch(/^[a-z2-9]{10}$/);
  });

  test('la clave real vive fuera de la carpeta del proyecto (Vite sirve lo que hay dentro)', () => {
    const rel = path.relative(path.resolve('.'), LAN_KEY_FILE);
    expect(rel.startsWith('..') || path.isAbsolute(rel)).toBe(true);
  });

  test('el cliente toma la clave de ?clave= y la recuerda en la pestaña', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(lanKey({ search: '' }, store)).toBeNull();
    expect(lanKey({ search: '?clave=abc234defg' }, store)).toBe('abc234defg');
    expect(lanKey({ search: '' }, store)).toBe('abc234defg');
    expect(lanKey({ search: '' }, null)).toBeNull();
  });
});

describe('ayudantes del contenido del editor', () => {
  test('emptyDay', () => {
    expect(emptyDay(7)).toEqual({ day: 7, published: false, title: '', blocks: [] });
  });

  test('cleanDay quita vacíos opcionales y conserva los obligatorios', () => {
    const cleaned = cleanDay({
      day: 7,
      published: true,
      title: ' Hola ',
      subtitle: '',
      cover: '',
      preview: '  ',
      signature: '',
      blocks: [
        { type: 'text', content: '', style: 'normal' },
        { type: 'image', src: 'media/day-07/a.jpg', alt: '', caption: 'ok' },
        { type: 'gallery', images: [{ src: 'media/day-07/a.jpg', alt: '', caption: '' }], caption: '' },
        { type: 'letter', greeting: '', content: 'x', signature: '', blocks: [] },
      ],
    });
    expect(cleaned).toEqual({
      day: 7,
      published: true,
      title: 'Hola',
      blocks: [
        { type: 'text', content: '', style: 'normal' },
        { type: 'image', src: 'media/day-07/a.jpg', caption: 'ok' },
        { type: 'gallery', images: [{ src: 'media/day-07/a.jpg' }] },
        { type: 'letter', content: 'x' },
      ],
    });
  });

  test('groupErrors separa ruta y mensaje', () => {
    const g = groupErrors(['title: no puede estar vacío', 'blocks[2].url: es obligatorio', 'blocks[2].url: otra', 'sin ruta']);
    expect(g.get('title')).toEqual(['no puede estar vacío']);
    expect(g.get('blocks[2].url')).toEqual(['es obligatorio', 'otra']);
    expect(g.get('')).toEqual(['sin ruta']);
  });
});

describe('barra de Markdown', () => {
  test('negrita sobre la selección', () => {
    expect(applyMarkdownAction('hola mundo', 5, 10, 'bold')).toEqual({ value: 'hola **mundo**', start: 7, end: 12 });
  });
  test('cursiva sin selección inserta texto de ejemplo seleccionado', () => {
    const r = applyMarkdownAction('', 0, 0, 'italic');
    expect(r.value).toBe('*texto*');
    expect(r.value.slice(r.start, r.end)).toBe('texto');
  });
  test('enlace deja seleccionada la URL', () => {
    const r = applyMarkdownAction('mira aquí', 5, 9, 'link');
    expect(r.value).toBe('mira [aquí](https://)');
    expect(r.value.slice(r.start, r.end)).toBe('https://');
  });
  test('lista prefija cada línea de la selección', () => {
    expect(applyMarkdownAction('uno\ndos', 0, 7, 'list').value).toBe('- uno\n- dos');
    expect(applyMarkdownAction('uno\ndos', 5, 5, 'list').value).toBe('uno\n- dos');
  });
});
