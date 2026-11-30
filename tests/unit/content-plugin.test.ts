import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { contentPlugin, createContentMiddleware } from '../../tools/vite-content-plugin';
import { img, makeContentDir, makeDay, mkTmp, writeFile, writeJson } from '../helpers/content-fixture';

const NOW = new Date('2026-12-02T12:00:00Z');
const root = mkTmp();
let server: http.Server;
let base = '';

beforeAll(async () => {
  const contentDir = makeContentDir(root, [
    makeDay(1, { blocks: [img('media/day-01/a.jpg')] }),
    makeDay(10, { title: 'Futuro' }),
    makeDay(2, { published: false }),
  ]);
  writeFile(path.join(contentDir, 'media/day-01/a.jpg'), 'AAAA');
  writeFile(path.join(contentDir, 'demo/media/day-01/demo.png'), 'DEMO');
  writeJson(path.join(contentDir, 'demo/day-01.json'), makeDay(1, { title: 'Demo uno' }));
  writeFile(path.join(root, 'drafts/media/day-05/d.jpg'), 'DRAFT');
  writeFile(path.join(root, 'secret.txt'), 'SECRET');
  const mw = createContentMiddleware({ contentDir, now: () => NOW });
  server = http.createServer((req, res) => mw(req, res, () => { res.statusCode = 418; res.end('next'); }));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(root, { recursive: true, force: true });
});

function rawGet(p: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const { port } = new URL(base);
    http
      .get({ host: '127.0.0.1', port, path: p }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });
}

describe('dev middleware', () => {
  test('calendar.json is served with no-store', async () => {
    const res = await fetch(`${base}/content/calendar.json`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toContain('application/json');
  });
  test('manifest lists every published day regardless of date', async () => {
    const m = (await (await fetch(`${base}/content/manifest.json`)).json()) as { days: { day: number }[] };
    expect(m.days.map((d) => d.day)).toEqual([1, 10]);
  });
  test('?source=demo switches manifest and days to content/demo', async () => {
    const m = (await (await fetch(`${base}/content/manifest.json?source=demo`)).json()) as { days: { title: string }[] };
    expect(m.days.map((d) => d.title)).toEqual(['Demo uno']);
    const d = (await (await fetch(`${base}/content/days/day-01.json?source=demo`)).json()) as { title: string };
    expect(d.title).toBe('Demo uno');
    const normal = (await (await fetch(`${base}/content/days/day-01.json?v=x`)).json()) as { title: string };
    expect(normal.title).toBe('Día 1');
  });
  test('media lookup order: content/media, drafts/media, demo/media', async () => {
    const a = await fetch(`${base}/content/media/day-01/a.jpg`);
    expect(await a.text()).toBe('AAAA');
    expect(a.headers.get('content-type')).toBe('image/jpeg');
    expect(await (await fetch(`${base}/content/media/day-05/d.jpg`)).text()).toBe('DRAFT');
    const demo = await fetch(`${base}/content/media/day-01/demo.png`);
    expect(await demo.text()).toBe('DEMO');
    expect(demo.headers.get('content-type')).toBe('image/png');
  });
  test('unknown -> 404; path traversal never leaks files', async () => {
    expect((await fetch(`${base}/content/media/nope.jpg`)).status).toBe(404);
    expect((await fetch(`${base}/content/days/day-99.json`)).status).toBe(404);
    // fetch() would normalise the dot segments, so send the raw request line.
    for (const p of ['/content/media/..%2f..%2f..%2fsecret.txt', '/content/media/%2e%2e/%2e%2e/%2e%2e/secret.txt', '/content/days/..%2fcalendar.json']) {
      const { status, body } = await rawGet(p);
      // 404 from the guard, or 418 when URL normalisation already moved the path out of /content/.
      expect([404, 418]).toContain(status);
      expect(body).not.toContain('SECRET');
    }
  });
  test('only GET is served; other paths fall through to next()', async () => {
    expect((await fetch(`${base}/content/calendar.json`, { method: 'POST' })).status).toBe(405);
    expect((await fetch(`${base}/index.html`)).status).toBe(418);
  });
  test('Range requests return 206', async () => {
    const res = await fetch(`${base}/content/media/day-01/a.jpg`, { headers: { Range: 'bytes=1-2' } });
    expect(res.status).toBe(206);
    expect(await res.text()).toBe('AA');
  });
});

describe('contentPlugin', () => {
  test('is a single plugin exposing configureServer and closeBundle', () => {
    const p = contentPlugin();
    expect(p.name).toBe('nd-content');
    expect(typeof p.configureServer).toBe('function');
    expect(p.closeBundle).toBeDefined();
  });
});

describe('dev manifest: días inválidos', () => {
  test('avisa con console.warn una vez por cambio de archivo y omite el día', async () => {
    const dir = mkTmp();
    const contentDir = makeContentDir(dir, [makeDay(1)]);
    writeFile(path.join(contentDir, 'days/day-02.json'), '{ no es json');
    const mw = createContentMiddleware({ contentDir, now: () => NOW });
    const srv = http.createServer((req, res) => mw(req, res, () => res.end('next')));
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/content/manifest.json`;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const m = (await (await fetch(url)).json()) as { days: { day: number }[] };
      expect(m.days.map((d) => d.day)).toEqual([1]);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain('day-02.json');

      await fetch(url);
      expect(warn).toHaveBeenCalledTimes(1);

      const file = path.join(contentDir, 'days/day-02.json');
      fs.writeFileSync(file, '{ sigue roto');
      const later = new Date(Date.now() + 5000);
      fs.utimesSync(file, later, later);
      await fetch(url);
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
      await new Promise((r) => srv.close(r));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
