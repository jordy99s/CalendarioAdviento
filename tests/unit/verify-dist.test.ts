import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { emitContent } from '../../tools/content/pipeline';
import { verifyDist } from '../../tools/verify-dist';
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
  delete process.env.CONTENT_INCLUDE;
});

function cleanDist(): string {
  const dist = path.join(tmp(), 'dist');
  writeFile(path.join(dist, 'index.html'), '<html><script type="module" src="./_app/x.js"></script></html>');
  writeFile(path.join(dist, '_app/x.js'), 'console.log("hi")');
  return dist;
}

function realisticDist(): string {
  const root = tmp();
  const contentDir = makeContentDir(root, [
    makeDay(1, { blocks: [img('media/day-01/a.jpg')] }),
    makeDay(10, { blocks: [img('media/day-10/b.jpg')] }),
  ]);
  writeFile(path.join(contentDir, 'media/day-01/a.jpg'), 'A');
  writeFile(path.join(contentDir, 'media/day-10/b.jpg'), 'B');
  const dist = path.join(root, 'dist');
  writeFile(path.join(dist, 'index.html'), '<html></html>');
  emitContent({ contentDir, outDir: dist, include: 'unlocked', now: NOW });
  return dist;
}

describe('verifyDist', () => {
  test('clean dist -> []', () => {
    expect(verifyDist(cleanDist(), NOW)).toEqual([]);
  });
  test('editor.html is a problem', () => {
    const dist = cleanDist();
    writeFile(path.join(dist, 'editor.html'), '<html></html>');
    expect(verifyDist(dist, NOW).some((p) => p.includes('editor.html'))).toBe(true);
  });
  test('dev markers inside js/html are problems', () => {
    const dist = cleanDist();
    writeFile(path.join(dist, '_app/y.js'), 'const m="__ND_DEV_TOOLS__"');
    writeFile(path.join(dist, 'z.html'), '<!-- __ND_EDITOR__ -->');
    const p = verifyDist(dist, NOW);
    expect(p.some((x) => x.includes('__ND_DEV_TOOLS__') && x.includes('y.js'))).toBe(true);
    expect(p.some((x) => x.includes('__ND_EDITOR__') && x.includes('z.html'))).toBe(true);
  });
  test('demo or drafts paths inside dist/content are problems', () => {
    const dist = cleanDist();
    writeFile(path.join(dist, 'content/demo/media/a.jpg'));
    writeFile(path.join(dist, 'content/media/drafts/b.jpg'));
    const p = verifyDist(dist, NOW);
    expect(p.some((x) => x.includes('demo'))).toBe(true);
    expect(p.some((x) => x.includes('drafts'))).toBe(true);
  });
  test('demo/drafts match whole path segments only', () => {
    const dist = cleanDist();
    writeFile(path.join(dist, 'content/media/day-01/demostracion.jpg'));
    writeFile(path.join(dist, 'content/media/day-01/mi-drafts-favoritos.jpg'));
    const p = verifyDist(dist, NOW);
    expect(p.some((x) => x.includes('demostración dentro') || x.includes('borradores dentro'))).toBe(false);
    writeFile(path.join(dist, 'content/media/demo/x.jpg'));
    expect(verifyDist(dist, NOW).some((x) => x.includes('demostración dentro'))).toBe(true);
  });
  test('media not referenced by any emitted day is a problem; the music file is allowed', () => {
    const dist = realisticDist();
    expect(verifyDist(dist, NOW)).toEqual([]);
    writeFile(path.join(dist, 'content/media/day-03/huerfana.jpg'));
    expect(verifyDist(dist, NOW).some((x) => x.includes('huerfana.jpg'))).toBe(true);

    const calPath = path.join(dist, 'content/calendar.json');
    const cal = JSON.parse(fs.readFileSync(calPath, 'utf8'));
    cal.music = { src: 'media/day-03/huerfana.jpg', title: 'Canción' };
    writeJson(calPath, cal);
    expect(verifyDist(dist, NOW).some((x) => x.includes('huerfana.jpg'))).toBe(false);
  });
  test('a manifest entry whose file does not exist is a problem', () => {
    const dist = realisticDist();
    const manifestPath = path.join(dist, 'content/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.days.push({ day: 2, file: 'days/day-02.json', version: 'abc', title: 'Fantasma' });
    writeJson(manifestPath, manifest);
    expect(verifyDist(dist, NOW).some((x) => x.includes('day-02.json') && x.includes('no existe'))).toBe(true);
  });
  test('output of emitContent verifies clean', () => {
    expect(verifyDist(realisticDist(), NOW)).toEqual([]);
  });
  test('a day not in the manifest is a problem', () => {
    const dist = realisticDist();
    writeJson(path.join(dist, 'content/days/day-05.json'), makeDay(5));
    expect(verifyDist(dist, NOW).some((x) => x.includes('day-05.json') && x.includes('manifiesto'))).toBe(true);
  });
  test('an unpublished emitted day is a problem', () => {
    const dist = realisticDist();
    writeJson(path.join(dist, 'content/days/day-01.json'), makeDay(1, { published: false }));
    expect(verifyDist(dist, NOW).some((x) => x.includes('day-01.json') && x.includes('published'))).toBe(true);
  });
  test('a day that would not pass selectDaysForBuild is a problem, unless CONTENT_INCLUDE=all', () => {
    const dist = realisticDist();
    const day10 = makeDay(10);
    writeJson(path.join(dist, 'content/days/day-10.json'), day10);
    const manifestPath = path.join(dist, 'content/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.days.push({ day: 10, file: 'days/day-10.json', version: 'abc', title: day10.title });
    writeJson(manifestPath, manifest);
    expect(verifyDist(dist, NOW).some((x) => x.includes('day-10.json') && x.includes('desbloque'))).toBe(true);
    process.env.CONTENT_INCLUDE = 'all';
    expect(verifyDist(dist, NOW)).toEqual([]);
  });
  test('realistic dist keeps the calendar id', () => {
    const dist = realisticDist();
    expect(JSON.parse(fs.readFileSync(path.join(dist, 'content/calendar.json'), 'utf8')).id).toBe(baseConfig().id);
  });
});
