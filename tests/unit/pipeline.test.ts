import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  buildManifest,
  collectMediaPaths,
  ContentValidationError,
  emitContent,
  loadCalendarConfig,
  loadDayFiles,
  selectDaysForBuild,
  validateContentDir,
} from '../../tools/content/pipeline';
import type { CalendarConfig, DayContent } from '../../src/content/types';
import { baseConfig, img, makeContentDir, makeDay, mkTmp, writeFile, writeJson } from '../helpers/content-fixture';

const NOW = new Date('2026-12-02T12:00:00Z');
const tmps: string[] = [];
function tmp(): string {
  const d = mkTmp();
  tmps.push(d);
  return d;
}
afterEach(() => {
  for (const d of tmps.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe('selectDaysForBuild', () => {
  const days = [makeDay(10), makeDay(3), makeDay(2, { published: false }), makeDay(1)];
  test('unlocked: published days whose unlock is within the lookahead, sorted', () => {
    expect(selectDaysForBuild(days, baseConfig(), NOW, 'unlocked').map((d) => d.day)).toEqual([1, 3]);
  });
  test('all: every published day', () => {
    expect(selectDaysForBuild(days, baseConfig(), NOW, 'all').map((d) => d.day)).toEqual([1, 3, 10]);
  });
  test('lookahead 0 drops the day that is not yet unlocked', () => {
    const cfg = { ...baseConfig(), buildLookaheadDays: 0 };
    expect(selectDaysForBuild(days, cfg, NOW, 'unlocked').map((d) => d.day)).toEqual([1]);
  });
});

describe('collectMediaPaths', () => {
  test('finds cover, nested letter images, gallery, video poster and audio; ignores https; dedupes', () => {
    const day = makeDay(1, {
      cover: 'media/day-01/cover.jpg',
      blocks: [
        { type: 'text', content: 'x' },
        img('media/day-01/a.jpg'),
        img('https://example.com/remote.jpg'),
        { type: 'gallery', images: [{ src: 'media/day-01/g1.jpg' }, { src: 'media/day-01/g2.jpg' }, { src: 'media/day-01/a.jpg' }] },
        { type: 'video', src: 'media/day-01/v.mp4', poster: 'media/day-01/p.jpg' },
        { type: 'audio', src: 'media/day-01/s.mp3' },
        { type: 'letter', content: 'hola', blocks: [img('media/day-01/in-letter.jpg')] },
      ],
    });
    const found = collectMediaPaths(day);
    expect(new Set(found).size).toBe(found.length);
    expect([...found].sort()).toEqual(
      [
        'media/day-01/a.jpg',
        'media/day-01/cover.jpg',
        'media/day-01/g1.jpg',
        'media/day-01/g2.jpg',
        'media/day-01/in-letter.jpg',
        'media/day-01/p.jpg',
        'media/day-01/s.mp3',
        'media/day-01/v.mp4',
      ].sort(),
    );
  });
  test('also finds photos revealed by a cake (even inside its letter) and on flip cards', () => {
    const day = makeDay(21, {
      blocks: [
        {
          type: 'cake',
          blocks: [img('media/day-21/in-cake.jpg'), { type: 'letter', content: 'x', blocks: [img('media/day-21/in-cake-letter.jpg')] }],
        },
        {
          type: 'flipcards',
          cards: [
            { front: 'a', back: 'b', image: 'media/day-21/card.jpg' },
            { front: 'c', back: 'd', image: 'https://example.com/remote.jpg' },
            { front: 'e', back: 'f' },
          ],
        },
      ],
    });
    expect(collectMediaPaths(day).sort()).toEqual(['media/day-21/card.jpg', 'media/day-21/in-cake-letter.jpg', 'media/day-21/in-cake.jpg']);
  });
  test('https cover is ignored', () => {
    expect(collectMediaPaths(makeDay(1, { cover: 'https://x.test/c.jpg' }))).toEqual([]);
  });
});

describe('buildManifest', () => {
  test('entries carry file, sha1 version and header fields', () => {
    const d = makeDay(3, { subtitle: 'sub', cover: 'media/day-03/c.jpg', preview: 'pre' });
    const m = buildManifest([d, makeDay(1)], baseConfig(), NOW);
    expect(m.calendarId).toBe(baseConfig().id);
    expect(m.generatedAt).toBe(NOW.toISOString());
    expect(m.days.map((e) => e.day)).toEqual([1, 3]);
    const e = m.days[1]!;
    expect(e.file).toBe('days/day-03.json');
    expect(e.version).toBe(createHash('sha1').update(JSON.stringify(d)).digest('hex').slice(0, 10));
    expect(e).toMatchObject({ title: 'Día 3', subtitle: 'sub', cover: 'media/day-03/c.jpg', preview: 'pre' });
  });
});

describe('loadCalendarConfig / loadDayFiles', () => {
  test('loadCalendarConfig throws ContentValidationError listing the errors', () => {
    const contentDir = makeContentDir(tmp(), [], { ...baseConfig(), timezone: 'Nope/Nope' });
    let caught: unknown;
    try {
      loadCalendarConfig(contentDir);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ContentValidationError);
    expect((caught as ContentValidationError).errors.join('\n')).toContain('timezone');
  });
  test('loadCalendarConfig returns the config when valid', () => {
    const contentDir = makeContentDir(tmp(), []);
    expect(loadCalendarConfig(contentDir).id).toBe(baseConfig().id);
  });
  test('loadDayFiles: missing folder -> [], bad json and invalid day reported, others ignored', () => {
    const root = tmp();
    expect(loadDayFiles(path.join(root, 'nope'))).toEqual([]);
    const dir = path.join(root, 'days');
    writeJson(path.join(dir, 'day-01.json'), makeDay(1));
    writeFile(path.join(dir, 'day-02.json'), '{ not json');
    writeJson(path.join(dir, 'day-03.json'), { day: 3 });
    writeFile(path.join(dir, '.gitkeep'), '');
    writeFile(path.join(dir, 'notes.txt'), 'hi');
    const out = loadDayFiles(dir);
    expect(out.map((o) => o.file)).toEqual(['day-01.json', 'day-02.json', 'day-03.json']);
    expect(out[0]!.day?.day).toBe(1);
    expect(out[0]!.errors).toEqual([]);
    expect(out[1]!.day).toBeNull();
    expect(out[1]!.errors.length).toBeGreaterThan(0);
    expect(out[2]!.day).toBeNull();
    expect(out[2]!.errors.length).toBeGreaterThan(0);
  });
});

describe('emitContent', () => {
  function setup(): { root: string; contentDir: string; outDir: string } {
    const root = tmp();
    const contentDir = makeContentDir(root, [
      makeDay(1, { blocks: [img('media/day-01/a.jpg')] }),
      makeDay(10, { blocks: [img('media/day-10/b.jpg')] }),
      makeDay(2, { published: false, blocks: [img('media/day-02/draft.jpg')] }),
    ]);
    writeFile(path.join(contentDir, 'media/day-01/a.jpg'), 'A');
    writeFile(path.join(contentDir, 'media/day-10/b.jpg'), 'B');
    writeFile(path.join(contentDir, 'media/day-02/draft.jpg'), 'D');
    writeFile(path.join(contentDir, 'media/day-03/unref.jpg'), 'U');
    writeFile(path.join(contentDir, 'demo/day-01.json'), '{}');
    return { root, contentDir, outDir: path.join(root, 'out') };
  }

  test('copies only media of emitted days; manifest lists exactly the emitted days', () => {
    const { contentDir, outDir } = setup();
    const res = emitContent({ contentDir, outDir, include: 'unlocked', now: NOW });
    expect(res.days).toEqual([1]);
    expect(res.media).toEqual(['media/day-01/a.jpg']);
    expect(fs.existsSync(path.join(outDir, 'content/media/day-01/a.jpg'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'content/media/day-10/b.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(outDir, 'content/media/day-02/draft.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(outDir, 'content/media/day-03/unref.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(outDir, 'content/demo'))).toBe(false);
    expect(fs.existsSync(path.join(outDir, 'content/days/day-10.json'))).toBe(false);
    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'content/manifest.json'), 'utf8'));
    expect(manifest.days.map((d: { day: number }) => d.day)).toEqual([1]);
    expect(fs.existsSync(path.join(outDir, 'content/calendar.json'))).toBe(true);
    const dayOut = JSON.parse(fs.readFileSync(path.join(outDir, 'content/days/day-01.json'), 'utf8')) as DayContent;
    expect(dayOut.day).toBe(1);
  });

  test('include all emits every published day', () => {
    const { contentDir, outDir } = setup();
    const res = emitContent({ contentDir, outDir, include: 'all', now: NOW });
    expect(res.days).toEqual([1, 10]);
    expect(fs.existsSync(path.join(outDir, 'content/media/day-10/b.jpg'))).toBe(true);
  });

  test('copies config.music.src and removes stale output', () => {
    const root = tmp();
    const cfg = { ...baseConfig(), music: { src: 'media/music/song.mp3', title: 'Canción' } };
    const contentDir = makeContentDir(root, [], cfg);
    writeFile(path.join(contentDir, 'media/music/song.mp3'), 'M');
    const outDir = path.join(root, 'out');
    writeFile(path.join(outDir, 'content/days/day-09.json'), '{}');
    const res = emitContent({ contentDir, outDir, include: 'unlocked', now: NOW });
    expect(res.days).toEqual([]);
    expect(res.media).toEqual(['media/music/song.mp3']);
    expect(fs.existsSync(path.join(outDir, 'content/media/music/song.mp3'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'content/days/day-09.json'))).toBe(false);
    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'content/manifest.json'), 'utf8'));
    expect(manifest.days).toEqual([]);
  });

  test('throws ContentValidationError when an emitted day references missing media', () => {
    const root = tmp();
    const contentDir = makeContentDir(root, [makeDay(1, { blocks: [img('media/day-01/missing.jpg')] })]);
    expect(() => emitContent({ contentDir, outDir: path.join(root, 'out'), include: 'unlocked', now: NOW })).toThrow(
      ContentValidationError,
    );
  });

  test('rejects a published day outside the calendar range', () => {
    const root = tmp();
    const contentDir = makeContentDir(root, [makeDay(1), makeDay(3)], { ...baseConfig(), startDay: 3 });
    let caught: unknown;
    try {
      emitContent({ contentDir, outDir: path.join(root, 'out'), include: 'all', now: NOW });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ContentValidationError);
    expect((caught as ContentValidationError).errors.join(' | ')).toContain('day-01.json: el día 1 no forma parte del calendario');
  });

  test('an unpublished day outside the range does not block emission', () => {
    const root = tmp();
    const contentDir = makeContentDir(root, [makeDay(1, { published: false }), makeDay(3)], { ...baseConfig(), startDay: 3 });
    expect(emitContent({ contentDir, outDir: path.join(root, 'out'), include: 'all', now: NOW }).days).toEqual([3]);
  });

  test('throws when a day file is invalid', () => {
    const root = tmp();
    const contentDir = makeContentDir(root, []);
    writeFile(path.join(contentDir, 'days/day-01.json'), '{ nope');
    expect(() => emitContent({ contentDir, outDir: path.join(root, 'out'), include: 'unlocked', now: NOW })).toThrow(
      ContentValidationError,
    );
  });
});

/** Calendario de prueba con los textos provisionales ya reemplazados. */
function filledConfig(): CalendarConfig {
  const c = baseConfig();
  c.signature = 'Con amor.';
  c.messages.allOpened.message = 'Gracias por cada día.';
  return c;
}

describe('validateContentDir', () => {
  test('reports file name mismatch and missing media', () => {
    const contentDir = makeContentDir(tmp(), [makeDay(1, { blocks: [img('media/day-01/falta.jpg')] })]);
    writeJson(path.join(contentDir, 'days/day-03.json'), makeDay(4));
    const { errors } = validateContentDir(contentDir);
    expect(errors).toContain('day-03.json: el campo day (4) no coincide con el nombre del archivo');
    expect(errors).toContain('media/day-01/falta.jpg no existe');
  });

  test('duplicate days are errors', () => {
    const contentDir = makeContentDir(tmp(), [makeDay(4)]);
    writeJson(path.join(contentDir, 'days/day-4.json'), makeDay(4));
    const { errors } = validateContentDir(contentDir);
    expect(errors.some((e) => e.includes('duplicado'))).toBe(true);
  });

  test('placeholders in the calendar produce warnings, not errors', () => {
    const contentDir = makeContentDir(tmp(), []);
    const { errors, warnings } = validateContentDir(contentDir);
    expect(errors).toEqual([]);
    expect(warnings.some((w) => w.includes('signature'))).toBe(true);
    expect(warnings.some((w) => w.includes('messages.allOpened.message'))).toBe(true);
  });

  test('placeholders + algún día publicado → error; borrador o sin días → solo aviso; sin placeholders → sin error', () => {
    const published = makeContentDir(tmp(), [makeDay(1)]);
    const r = validateContentDir(published);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain('calendar.json tiene textos provisionales');
    expect(r.errors[0]).toContain('signature');
    expect(r.errors[0]).toContain('messages.allOpened.message');
    expect(r.errors[0]).toContain('reemplázalos antes de publicar sorpresas');

    const draftOnly = validateContentDir(makeContentDir(tmp(), [makeDay(1, { published: false })]));
    expect(draftOnly.errors).toEqual([]);
    expect(draftOnly.warnings.some((w) => w.includes('signature'))).toBe(true);

    expect(validateContentDir(makeContentDir(tmp(), [makeDay(1)], filledConfig())).errors).toEqual([]);
  });

  test('existing media passes; extra mediaDirs are honoured; invalid calendar is an error', () => {
    const root = tmp();
    const contentDir = makeContentDir(root, [makeDay(1, { blocks: [img('media/day-01/a.jpg')] })], filledConfig());
    expect(validateContentDir(contentDir).errors).toContain('media/day-01/a.jpg no existe');
    const extra = path.join(root, 'extra-media');
    writeFile(path.join(extra, 'day-01/a.jpg'), 'A');
    expect(validateContentDir(contentDir, { mediaDirs: [extra] }).errors).toEqual([]);
    const bad = makeContentDir(tmp(), [], { ...baseConfig(), unlockTime: '25:00' });
    expect(validateContentDir(bad).errors.join('\n')).toContain('unlockTime');
  });

  test('missing media of an unpublished day is only a warning', () => {
    const contentDir = makeContentDir(tmp(), [makeDay(2, { published: false, blocks: [img('media/day-02/x.jpg')] })]);
    const { errors, warnings } = validateContentDir(contentDir);
    expect(errors).toEqual([]);
    expect(warnings.some((w) => w.includes('media/day-02/x.jpg no existe'))).toBe(true);
  });
});
