/** Fails the build when the production bundle leaks dev tooling, drafts, demo content or locked days. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectMediaPaths, selectDaysForBuild } from './content/pipeline';
import type { DayContent, Manifest } from '../src/content/types';
import { validateCalendar } from '../src/content/validate';

const MARKERS = ['__ND_DEV_TOOLS__', '__ND_EDITOR__'];

function walk(dir: string): string[] {
  const out: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full), full);
    else out.push(full);
  }
  return out;
}

const rel = (base: string, full: string): string => path.relative(base, full).split(path.sep).join('/');

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function verifyDist(distDir: string, now: Date = new Date()): string[] {
  const problems: string[] = [];

  if (fs.existsSync(path.join(distDir, 'editor.html'))) problems.push('editor.html no debe estar en dist');

  const contentDir = path.join(distDir, 'content');
  for (const full of walk(contentDir)) {
    // `demo` y `drafts` cuentan solo como segmentos de ruta completos (no `demostracion.jpg`).
    const inContent = rel(contentDir, full).toLowerCase();
    const r = rel(distDir, full);
    const segment = (name: string): boolean => new RegExp(`(^|/)${name}(/|$)`).test(inContent);
    if (segment('demo')) problems.push(`${r}: contenido de demostración dentro de dist/content`);
    if (segment('drafts')) problems.push(`${r}: borradores dentro de dist/content`);
  }

  for (const full of walk(distDir)) {
    if (!/\.(js|html)$/i.test(full) || !fs.statSync(full).isFile()) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const marker of MARKERS) {
      if (text.includes(marker)) problems.push(`${rel(distDir, full)}: contiene el marcador ${marker}`);
    }
  }

  const manifestOnDisk = readJson<Manifest>(path.join(contentDir, 'manifest.json'));
  for (const entry of manifestOnDisk?.days ?? []) {
    if (typeof entry.file !== 'string' || !fs.existsSync(path.join(contentDir, entry.file))) {
      problems.push(`content/manifest.json: el archivo ${String(entry.file)} del día ${entry.day} no existe`);
    }
  }

  const referenced = new Set<string>();
  const dayDir = path.join(contentDir, 'days');
  const dayFiles = fs.existsSync(dayDir) ? fs.readdirSync(dayDir).filter((n) => /\.json$/i.test(n)).sort() : [];
  if (dayFiles.length > 0) {
    const manifest = readJson<Manifest>(path.join(contentDir, 'manifest.json'));
    const inManifest = new Set((manifest?.days ?? []).map((d) => d.file));
    if (!manifest) problems.push('content/manifest.json falta o no es válido');

    const cal = readJson<unknown>(path.join(contentDir, 'calendar.json'));
    const calResult = cal === null ? null : validateCalendar(cal);
    const config = calResult && calResult.ok ? calResult.value : null;
    if (!config) problems.push('content/calendar.json falta o no es válido');
    const checkUnlock = process.env.CONTENT_INCLUDE !== 'all';

    for (const name of dayFiles) {
      const where = `content/days/${name}`;
      const day = readJson<DayContent>(path.join(dayDir, name));
      if (!day) {
        problems.push(`${where}: JSON no válido`);
        continue;
      }
      if (Array.isArray(day.blocks)) for (const m of collectMediaPaths(day)) referenced.add(m);
      if (manifest && !inManifest.has(`days/${name}`)) problems.push(`${where}: no está en el manifiesto`);
      if (day.published !== true) {
        problems.push(`${where}: tiene published distinto de true`);
        continue;
      }
      if (config && checkUnlock && selectDaysForBuild([day], config, now, 'unlocked').length === 0) {
        problems.push(`${where}: el día ${day.day} todavía no se desbloquea (no debería estar en dist)`);
      }
    }
  }

  // Multimedia huérfana: no la usa ningún día emitido ni es la música de calendar.json.
  const calRaw = readJson<{ music?: { src?: unknown } }>(path.join(contentDir, 'calendar.json'));
  if (typeof calRaw?.music?.src === 'string') referenced.add(calRaw.music.src);
  const mediaDir = path.join(contentDir, 'media');
  for (const full of walk(mediaDir)) {
    if (!fs.statSync(full).isFile()) continue;
    const mediaPath = rel(contentDir, full);
    if (!referenced.has(mediaPath)) {
      problems.push(`content/${mediaPath}: multimedia que no usa ningún día emitido ni la música`);
    }
  }
  return problems;
}

function main(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const distDir = path.resolve(root, process.env.OUT_DIR ?? 'dist');
  const now = process.env.CONTENT_NOW ? new Date(process.env.CONTENT_NOW) : new Date();
  const problems = verifyDist(distDir, now);
  if (problems.length > 0) {
    console.error(`verify:dist encontró ${problems.length} problema(s) en ${distDir}:`);
    for (const p of problems) console.error(` - ${p}`);
    process.exit(1);
  }
  console.log(`verify:dist: ${distDir} está limpio`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
