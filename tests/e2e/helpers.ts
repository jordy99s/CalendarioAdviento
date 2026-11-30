import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page } from '@playwright/test';

export const STORAGE_KEY = 'nuestro-diciembre:e2e:v1';

const here = path.dirname(fileURLToPath(import.meta.url));

/** calendar.json del fixture: los mensajes que se esperan en pantalla salen de aquí, no se repiten a mano. */
export const calendar = JSON.parse(
  fs.readFileSync(path.join(here, '../fixtures/content/calendar.json'), 'utf8'),
) as { messages: { locked: string[]; pending: string[] } };

export const progressText = (n: number): string => `Has descubierto ${n} de nuestras 24 sorpresas`;

export interface SeedProgress {
  version?: number;
  opened?: Record<string, string>;
  introSeen?: boolean;
  celebrated?: boolean;
  prefs?: { music: boolean; effects: boolean };
  visits?: number;
  [extra: string]: unknown;
}

/** Progreso guardado listo para saltarse la bienvenida y con los efectos apagados (apertura = fundido breve). */
export function progressData(over: SeedProgress = {}): string {
  return JSON.stringify({
    version: 1,
    opened: {},
    introSeen: true,
    celebrated: false,
    prefs: { music: false, effects: false },
    visits: 1,
    ...over,
  });
}

/** Instala el reloj falso (siempre ANTES de `goto`) y, si se pide, siembra LocalStorage. */
export async function installClock(page: Page, time: string): Promise<void> {
  await page.clock.install({ time: new Date(time) });
}

/**
 * Reloj + siembra + `goto`. La siembra solo escribe cuando la clave no existe, así una recarga
 * conserva el progreso real en vez de volver a pisarlo.
 */
export async function start(
  page: Page,
  opts: { time: string; seed?: string; route?: string },
): Promise<void> {
  await installClock(page, opts.time);
  await page.addInitScript(
    ([key, data]) => {
      if (window.localStorage.getItem(key as string) === null) window.localStorage.setItem(key as string, data as string);
    },
    [STORAGE_KEY, opts.seed ?? progressData()],
  );
  await page.goto(opts.route ?? '/');
  await expect(page.locator('.grid .tile')).toHaveCount(24);
}

export const tile = (page: Page, day: number): Locator => page.locator(`.grid .tile[data-day="${day}"]`);

export const modal = (page: Page): Locator => page.locator('dialog.surprise-modal');

/** Bloquea YouTube (iframe, miniatura) para no depender de internet. */
export async function blockYouTube(page: Page): Promise<void> {
  await page.route('**/*youtube*', (r) => r.abort());
  await page.route('**/*ytimg*', (r) => r.abort());
}
