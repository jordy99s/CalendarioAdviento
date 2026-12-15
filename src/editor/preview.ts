/**
 * Vista previa fiel: reutiliza `renderTile` (casilla abierta) y `renderSurprise` (la sorpresa completa)
 * de la app, dentro de un marco de teléfono de 390 px con los mismos estilos de la hoja del modal.
 */
import type { CalendarConfig, DayContent, ManifestEntry } from '../content/types';
import { lastDay } from '../core/time';
import { h } from '../ui/dom';
import { openLightbox } from '../ui/lightbox';
import { renderSurprise } from '../ui/surprise-view';
import { renderTile, tileVariant } from '../ui/tile';
import type { RenderContext } from '../blocks/registry';

/** Igual que en producción pero apuntando al servidor de desarrollo (sirve borradores y media publicada). */
export const resolveEditorMedia = (src: string): string => (src.startsWith('https:') ? src : '/content/' + src);

export interface Preview {
  readonly tileHost: HTMLElement;
  readonly phone: HTMLElement;
  update(day: DayContent): void;
}

export function createPreview(config: CalendarConfig): Preview {
  const tileHost = h('div', { class: 'ed-preview__tile grid__cell' });
  const host = h('div', { class: 'surprise-host' });
  const scroller = h('div', { class: 'modal__scroll' }, host);
  const phone = h(
    'div',
    { class: 'ed-phone', role: 'region', 'aria-label': 'Vista previa de la sorpresa (390 px)' },
    h('div', { class: 'modal__sheet ed-phone__sheet' }, scroller),
  );

  function update(day: DayContent): void {
    const ctx: RenderContext = {
      day: day.day,
      resolveMedia: resolveEditorMedia,
      timeZone: config.timezone,
      openLightbox: (images, index, trigger) => openLightbox(images, index, trigger),
    };
    const now = new Date();

    try {
      const entry: ManifestEntry = {
        day: day.day,
        file: `days/day-${String(day.day).padStart(2, '0')}.json`,
        version: 'preview',
        title: day.title,
        subtitle: day.subtitle,
        cover: day.cover || undefined,
        preview: day.preview,
      };
      const tile = renderTile(day.day, 'opened', {
        variant: tileVariant(day.day, config),
        entry,
        openedAt: now,
        config,
        now,
        onActivate: () => scroller.scrollTo({ top: 0 }),
      });
      tile.tabIndex = -1;
      tileHost.replaceChildren(tile);
    } catch (err) {
      tileHost.replaceChildren(h('p', { class: 'ed-status is-bad' }, `No se pudo dibujar la casilla: ${(err as Error).message}`));
    }

    const top = scroller.scrollTop;
    try {
      host.replaceChildren(renderSurprise(day, { config, isFinal: day.day === lastDay(config), ctx }));
    } catch (err) {
      host.replaceChildren(h('p', { class: 'ed-status is-bad ed-phone__error' }, `No se pudo dibujar la sorpresa: ${(err as Error).message}`));
    }
    scroller.scrollTop = top;
  }

  return { tileHost, phone, update };
}
