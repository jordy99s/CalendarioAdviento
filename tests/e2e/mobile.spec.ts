import { expect, test, type Page } from '@playwright/test';
import { modal, progressData, start, tile } from './helpers';

test.use({ reducedMotion: 'reduce' });

const noHorizontalOverflow = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('10. móvil: sin desborde horizontal, objetivos táctiles de 44 px, cierre con Escape y foco de vuelta', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'solo el proyecto móvil (Pixel 7)');

  // El día 2 ya está abierto para que el álbum tenga una Polaroid.
  await start(page, {
    time: '2026-12-03T10:00:00-06:00',
    seed: progressData({ opened: { '2': '2026-12-02T09:00:00Z' } }),
  });

  // Calendario
  expect(await noHorizontalOverflow(page)).toBe(true);
  for (let day = 1; day <= 24; day++) {
    const box = await tile(page, day).boundingBox();
    expect(box, `casilla ${day}`).not.toBeNull();
    expect(box!.width, `ancho de la casilla ${day}`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `alto de la casilla ${day}`).toBeGreaterThanOrEqual(44);
  }

  // Modal abierto
  const trigger = tile(page, 1);
  await trigger.click();
  await expect(modal(page).getByText('Primer párrafo de la carta de prueba.')).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  const close = modal(page).getByRole('button', { name: 'Cerrar' });
  const box = await close.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);

  // Escape cierra y el foco vuelve a la casilla
  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Álbum
  await page.getByRole('link', { name: 'Nuestro álbum' }).click();
  await expect(page.locator('.album .memory').first()).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
});
