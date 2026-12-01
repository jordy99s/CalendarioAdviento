import { expect, test } from '@playwright/test';
import { blockYouTube, modal, progressData, progressText, start, STORAGE_KEY, tile } from './helpers';

test.use({ reducedMotion: 'reduce' });

const NOW = '2026-12-03T10:00:00-06:00';

test('4. abrir, cerrar y persistir; reabrir no repite la secuencia', async ({ page }) => {
  await start(page, { time: NOW });
  // Anota si alguna vez aparece el escenario de la secuencia de apertura.
  await page.evaluate(() => {
    (window as unknown as { __stage: number }).__stage = 0;
    new MutationObserver(() => {
      if (document.querySelector('.opening-stage')) (window as unknown as { __stage: number }).__stage++;
    }).observe(document.body, { childList: true, subtree: true });
  });
  const stageSeen = (): Promise<number> => page.evaluate(() => (window as unknown as { __stage: number }).__stage);

  await tile(page, 2).click();
  await expect(modal(page)).toBeVisible();
  await expect(modal(page).getByText('Contenido secreto del día dos.')).toBeVisible();
  expect(await stageSeen()).toBeGreaterThan(0); // primera vez: hay secuencia

  await modal(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(tile(page, 2)).toHaveClass(/tile--opened/);
  await expect(tile(page, 2)).toContainText('Un mensaje de prueba');
  await expect(page.locator('.progress__text')).toHaveText(progressText(1));

  await page.reload();
  await expect(tile(page, 2)).toHaveClass(/tile--opened/);
  await expect(page.locator('.progress__text')).toHaveText(progressText(1));

  await page.evaluate(() => {
    (window as unknown as { __stage: number }).__stage = 0;
    new MutationObserver(() => {
      if (document.querySelector('.opening-stage')) (window as unknown as { __stage: number }).__stage++;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await tile(page, 2).click();
  await expect(modal(page).getByText('Contenido secreto del día dos.')).toBeVisible();
  expect(await stageSeen()).toBe(0); // reapertura: sin secuencia
});

test('9. YouTube: sin iframe hasta tocar; después, iframe nocookie y enlace externo', async ({ page }) => {
  await blockYouTube(page);
  await start(page, { time: NOW });
  await tile(page, 3).click();

  const facade = modal(page).getByRole('button', { name: /Reproducir video/ });
  await expect(facade).toBeVisible();
  await expect(modal(page).locator('iframe')).toHaveCount(0);
  await expect(modal(page).getByRole('link', { name: 'Ver en YouTube' })).toBeVisible();

  await facade.click();
  const frame = modal(page).locator('iframe[src*="youtube-nocookie.com/embed/"]');
  await expect(frame).toHaveCount(1);
  await expect(frame).toHaveAttribute('src', /autoplay=1/);
  await expect(modal(page).getByRole('link', { name: 'Ver en YouTube' })).toBeVisible();
});

test('11. si el JSON del día da 404: error amable, "Reintentar" y la casilla sigue disponible', async ({ page }) => {
  await page.route('**/day-02.json*', (r) => r.fulfill({ status: 404, body: 'Not Found' }));
  await start(page, { time: NOW });

  await tile(page, 2).click();
  await expect(modal(page).getByText('No pude cargar esta sorpresa')).toBeVisible();
  const retry = modal(page).getByRole('button', { name: 'Reintentar' });
  await expect(retry).toBeVisible();

  await modal(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(tile(page, 2)).toHaveClass(/tile--available/);
  await expect(page.locator('.progress__text')).toHaveText(progressText(0));

  // Vuelve la red: reabrir carga el día y recién entonces se marca como abierto.
  await page.unroute('**/day-02.json*');
  await tile(page, 2).click();
  await expect(modal(page).getByText('Contenido secreto del día dos.')).toBeVisible();
  await modal(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(tile(page, 2)).toHaveClass(/tile--opened/);
});

test('12. extra: con efectos activados la secuencia de apertura se ve y se puede saltar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await start(page, {
    time: NOW,
    seed: progressData({ prefs: { music: false, effects: true } }),
  });
  await tile(page, 1).click();
  await expect(modal(page).locator('.opening-stage')).toBeVisible();
  await modal(page).getByRole('button', { name: 'Saltar' }).click();
  await expect(modal(page).getByText('Primer párrafo de la carta de prueba.')).toBeVisible();
  await expect(modal(page).locator('.opening-stage')).toHaveCount(0);
});

test('13. pregunta: responder Sí, recargar y reabrir la recuerda; cambiar a No también persiste', async ({ page }) => {
  await start(page, { time: '2026-12-04T10:00:00-06:00' });
  const answers = (): Promise<Record<string, string>> =>
    page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { answers?: Record<string, string> }).answers ?? {}, STORAGE_KEY);
  const yes = () => modal(page).getByRole('button', { name: '¡Sí!' });
  const no = () => modal(page).getByRole('button', { name: 'No', exact: true });

  await tile(page, 4).click();
  await expect(modal(page).getByRole('heading', { name: '¿Quieres pasar la Navidad conmigo?' })).toBeVisible();
  await expect(yes()).toHaveAttribute('aria-pressed', 'false');
  await expect(no()).toHaveAttribute('aria-pressed', 'false');
  await expect(modal(page).getByText('Tu respuesta quedó guardada')).toBeHidden();

  await yes().click();
  await expect(yes()).toHaveAttribute('aria-pressed', 'true');
  await expect(modal(page).getByText('Entonces es una cita de prueba.')).toBeVisible();
  await expect(modal(page).getByText('Tu respuesta quedó guardada')).toBeVisible();
  expect(await answers()).toEqual({ '4:pregunta': 'yes' });

  // Cierra, recarga la página y vuelve a abrir el día: la respuesta sigue ahí, sin animación.
  await modal(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(modal(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.grid .tile')).toHaveCount(24);
  await tile(page, 4).click();
  await expect(yes()).toHaveAttribute('aria-pressed', 'true');
  await expect(no()).toHaveAttribute('aria-pressed', 'false');
  await expect(modal(page).getByText('Entonces es una cita de prueba.')).toBeVisible();
  await expect(modal(page).locator('.ask__burst')).toHaveCount(0);

  // Cambiar de opinión: "Cambiar mi respuesta" y luego No.
  await modal(page).getByRole('button', { name: 'Cambiar mi respuesta' }).click();
  await expect(yes()).toBeFocused();
  await expect(yes()).toHaveAttribute('aria-pressed', 'false');
  expect(await answers()).toEqual({});
  await no().click();
  await expect(no()).toHaveAttribute('aria-pressed', 'true');
  await expect(modal(page).getByText('Está bien, de prueba.')).toBeVisible();
  expect(await answers()).toEqual({ '4:pregunta': 'no' });

  await page.reload();
  await expect(page.locator('.grid .tile')).toHaveCount(24);
  await tile(page, 4).click();
  await expect(no()).toHaveAttribute('aria-pressed', 'true');
  await expect(yes()).toHaveAttribute('aria-pressed', 'false');
});
