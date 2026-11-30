import { expect, test } from '@playwright/test';
import { calendar, installClock, progressData, progressText, start, tile } from './helpers';

// Con movimiento reducido la bienvenida ya aparece abierta y la apertura es un fundido de 200 ms:
// pruebas rápidas y deterministas.
test.use({ reducedMotion: 'reduce' });

test('1. antes del inicio las 24 casillas están bloqueadas y hay cuenta atrás', async ({ page }) => {
  await start(page, { time: '2026-11-28T12:00:00-06:00' });
  await expect(page.locator('.grid .tile.tile--locked')).toHaveCount(24);
  await expect(page.locator('.countdown__line')).toContainText('Faltan 2 días');
  await expect(page.locator('.progress__text')).toHaveText(progressText(0));
});

test('2. bienvenida: primera visita, recarga y volver a ver la introducción', async ({ page }) => {
  await installClock(page, '2026-12-03T10:00:00-06:00');
  await page.goto('/');
  const begin = page.getByRole('button', { name: 'Comenzar nuestra historia' });
  await expect(begin).toBeVisible();
  await begin.click();
  await expect(page.locator('.grid .tile')).toHaveCount(24);
  await expect(begin).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.grid .tile')).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Comenzar nuestra historia' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Ver la introducción' }).click();
  await expect(page.getByRole('button', { name: 'Comenzar nuestra historia' })).toBeVisible();
});

test('3. estados de las casillas y toast al tocar una bloqueada', async ({ page }) => {
  await start(page, { time: '2026-12-03T10:00:00-06:00' });
  for (const day of [1, 2, 3]) await expect(tile(page, day)).toHaveClass(/tile--available/);
  await expect(tile(page, 4)).toHaveClass(/tile--locked/);
  await expect(tile(page, 5)).toHaveClass(/tile--locked/);

  await tile(page, 4).click();
  const toast = page.locator('.toast .toast__text');
  await expect(toast).toBeVisible();
  expect(calendar.messages.locked).toContain((await toast.textContent())?.trim());
});

test('5. a medianoche, con la página abierta, el día nuevo se desbloquea sin recargar', async ({ page }) => {
  await start(page, { time: '2026-12-03T23:59:55-06:00' });
  await expect(tile(page, 3)).toHaveClass(/tile--available/);
  await expect(tile(page, 4)).toHaveClass(/tile--locked/);

  // Congela el reloj: desde aquí el tiempo solo avanza con runFor (sin depender del tiempo real).
  await page.clock.pauseAt(new Date('2026-12-03T23:59:56-06:00'));
  await expect(tile(page, 4)).toHaveClass(/tile--locked/);
  await page.clock.runFor(7000);
  await expect(tile(page, 4)).toHaveClass(/tile--available/);
  await expect(tile(page, 5)).toHaveClass(/tile--locked/);
});

test('6. un día desbloqueado pero sin publicar queda "pendiente" y no suma progreso', async ({ page }) => {
  await start(page, { time: '2026-12-05T08:00:00-06:00' });
  const five = tile(page, 5);
  await expect(five).toHaveClass(/tile--pending/);
  await expect(five).toContainText('Estoy preparando algo especial');
  await expect(page.locator('.progress__text')).toHaveText(progressText(0));

  await five.click();
  await expect(page.locator('.toast .toast__text')).toContainText('Estoy preparando algo especial');
  await expect(page.locator('dialog.surprise-modal')).toHaveCount(0);
  await expect(page.locator('.progress__text')).toHaveText(progressText(0));
});

test('7. LocalStorage manipulado: un día futuro "abierto" sigue bloqueado y no cuenta', async ({ page }) => {
  const tampered = progressData({
    opened: { '10': '2026-12-01T00:00:00Z', '99': '2026-12-01T00:00:00Z', basura: 'x' },
    junk: { a: 1 },
  });
  await start(page, { time: '2026-12-03T10:00:00-06:00', seed: tampered });
  await expect(tile(page, 10)).toHaveClass(/tile--locked/);
  await expect(page.locator('.grid .tile.tile--opened')).toHaveCount(0);
  await expect(page.locator('.progress__text')).toHaveText(progressText(0));
});

test.describe('otra zona horaria', () => {
  test.use({ timezoneId: 'Europe/Madrid' });

  test('8. en Madrid (06:30) sigue mandando la hora de Managua (23:30 del día anterior)', async ({ page }) => {
    await start(page, { time: '2026-12-01T05:30:00Z' });
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(zone).toBe('Europe/Madrid');
    await expect(tile(page, 1)).toHaveClass(/tile--locked/);
    await expect(page.locator('.grid .tile.tile--locked')).toHaveCount(24);
  });
});
