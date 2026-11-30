// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ContentError, loadCalendar, loadDay, loadManifest, resolveMediaUrl } from '../../src/content/loader';
import type { ManifestEntry } from '../../src/content/types';
import { baseConfig, makeDay } from '../helpers/content-fixture';

type Mock = { ok: boolean; status: number; json: () => Promise<unknown> };
const reply = (status: number, body: unknown): Mock => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => {
    if (body instanceof Error) throw body;
    return body;
  },
});

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const entry = (day: number, version = 'v1'): ManifestEntry => ({
  day,
  file: `days/day-0${day}.json`,
  version,
  title: `Día ${day}`,
});

describe('loadManifest', () => {
  test('404 -> empty manifest', async () => {
    fetchMock.mockResolvedValue(reply(404, null));
    const m = await loadManifest();
    expect(m.days).toEqual([]);
  });
  test('requests with cache: no-store', async () => {
    fetchMock.mockResolvedValue(reply(200, { calendarId: 'x', generatedAt: 'now', days: [entry(1)] }));
    const m = await loadManifest();
    expect(m.days).toHaveLength(1);
    expect(fetchMock.mock.calls[0]![0]).toMatch(/content\/manifest\.json/);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ cache: 'no-store' });
  });
  test('network failure -> ContentError network', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(loadManifest()).rejects.toMatchObject({ kind: 'network' });
  });
  test('malformed manifest -> invalid', async () => {
    fetchMock.mockResolvedValue(reply(200, { days: 'nope' }));
    await expect(loadManifest()).rejects.toMatchObject({ kind: 'invalid' });
  });
});

describe('loadCalendar', () => {
  test('valid calendar loads with no-store', async () => {
    fetchMock.mockResolvedValue(reply(200, baseConfig()));
    expect((await loadCalendar()).id).toBe(baseConfig().id);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ cache: 'no-store' });
  });
  test('invalid calendar -> invalid; 404 -> not-found', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'x' }));
    await expect(loadCalendar()).rejects.toMatchObject({ kind: 'invalid' });
    fetchMock.mockResolvedValueOnce(reply(404, null));
    await expect(loadCalendar()).rejects.toMatchObject({ kind: 'not-found' });
  });
});

describe('loadDay', () => {
  test('invalid day JSON -> ContentError invalid', async () => {
    fetchMock.mockResolvedValue(reply(200, { day: 1 }));
    const err = await loadDay(entry(1, 'bad')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ContentError);
    expect((err as ContentError).kind).toBe('invalid');
  });
  test('unparseable body -> invalid', async () => {
    fetchMock.mockResolvedValue(reply(200, new SyntaxError('bad json')));
    await expect(loadDay(entry(1, 'syn'))).rejects.toMatchObject({ kind: 'invalid' });
  });
  test('404 -> not-found; failures are not cached', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, null));
    await expect(loadDay(entry(2, 'nf'))).rejects.toMatchObject({ kind: 'not-found' });
    fetchMock.mockResolvedValueOnce(reply(200, makeDay(2)));
    expect((await loadDay(entry(2, 'nf'))).day).toBe(2);
  });
  test('fetches content/<file>?v=<version> and caches', async () => {
    fetchMock.mockResolvedValue(reply(200, makeDay(3)));
    const e = entry(3, 'abc123');
    const a = await loadDay(e);
    const b = await loadDay(e);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toMatch(/content\/days\/day-03\.json\?v=abc123$/);
  });
  test('a day whose number differs from the manifest entry is invalid', async () => {
    fetchMock.mockResolvedValue(reply(200, makeDay(5)));
    await expect(loadDay(entry(4, 'mismatch'))).rejects.toMatchObject({ kind: 'invalid' });
  });
  test('network error -> network', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(loadDay(entry(1, 'neterr'))).rejects.toMatchObject({ kind: 'network' });
  });
  test('DEV with nd:dev:source=demo adds source=demo', async () => {
    localStorage.setItem('nd:dev:source', 'demo');
    fetchMock.mockResolvedValue(reply(200, makeDay(1)));
    await loadDay(entry(1, 'demo1'));
    expect(fetchMock.mock.calls[0]![0]).toMatch(/\?v=demo1&source=demo$/);
  });
});

describe('resolveMediaUrl', () => {
  test('relative path goes under content/', () => {
    expect(resolveMediaUrl('media/a.jpg').endsWith('content/media/a.jpg')).toBe(true);
  });
  test('https is unchanged', () => {
    expect(resolveMediaUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
  });
});
