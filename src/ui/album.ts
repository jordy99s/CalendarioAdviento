/**
 * Álbum de recuerdos: una página de cartulina con una Polaroid por cada sorpresa ya
 * descubierta (abierta, publicada y desbloqueada), ordenadas como en el calendario.
 * Tocar una Polaroid la reabre; con todo descubierto aparece el botón de la celebración.
 */
import { resolveMediaUrl } from '../content/loader';
import type { ManifestEntry } from '../content/types';
import { orderedDays, totalDays } from '../core/state';
import type { AppController } from './app';
import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';

/** Inclinación alterna (−2° … +2°), fija para cada día: no parecen puestas con regla. */
function tiltFor(index: number, day: number): string {
  const magnitude = (8 + ((day * 7) % 5) * 3) / 10; // 0.8 … 2.0
  return `${index % 2 === 0 ? -magnitude : magnitude}deg`;
}

function memory(app: AppController, day: number, index: number, entry: ManifestEntry | undefined): HTMLElement {
  const { config, store } = app;
  const openedAt = store.openedAt(day);
  const date = openedAt
    ? new Intl.DateTimeFormat('es-NI', { timeZone: config.timezone, day: 'numeric', month: 'long' }).format(openedAt)
    : '';
  const title = entry?.title ?? ui.dayLabel(day);

  const pic = h('span', { class: 'memory__pic' });
  const fallback = (): void => {
    pic.replaceChildren(h('span', { class: 'memory__empty' }, icon('heartFilled', { size: 34 })));
  };
  if (entry?.cover) {
    const img = h('img', { class: 'memory__img', src: resolveMediaUrl(entry.cover), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', fallback);
    pic.append(img);
  } else {
    fallback();
  }

  const button = h(
    'button',
    {
      type: 'button',
      class: 'memory',
      dataset: { day: String(day) },
      style: `--tilt:${tiltFor(index, day)}`,
      'aria-label': date ? `${ui.dayLabel(day)}: ${title}. ${ui.discoveredOn(date)}` : `${ui.dayLabel(day)}: ${title}`,
      on: { click: (e: Event) => app.openDay(day, e.currentTarget as HTMLElement) },
    },
    h('span', { class: 'memory__photo' }, pic, h('span', { class: 'memory__day num' }, String(day))),
    h('span', { class: 'memory__title hand' }, title),
    date ? h('span', { class: 'memory__date' }, ui.discoveredOn(date)) : null,
  );
  return h('li', { class: 'album__item' }, button);
}

export function renderAlbum(app: AppController): HTMLElement {
  const { config } = app;
  const byDay = new Map(app.getManifest().days.map((e) => [e.day, e]));
  const found = orderedDays(config).filter((day) => app.getDayState(day) === 'opened');

  const header = h(
    'header',
    { class: 'album__head' },
    h('h1', { class: 'album__title' }, ui.album),
    h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
    h('p', { class: 'subtitle album__intro' }, found.length > 0 ? ui.albumIntro : ui.emptyAlbum),
    found.length > 0 ? h('p', { class: 'hand album__count' }, ui.albumCount(found.length)) : null,
  );

  const body =
    found.length > 0
      ? h('ul', { class: 'album__grid', 'aria-label': ui.album }, ...found.map((day, i) => memory(app, day, i, byDay.get(day))))
      : h('div', { class: 'album__empty', 'aria-hidden': 'true' }, icon('album', { size: 56 }));

  const celebrate =
    found.length > 0 && app.discoveredCount() >= totalDays(config)
      ? h('button', { type: 'button', class: 'btn btn--hand album__celebrate', on: { click: () => app.showCelebration() } }, ui.viewCelebration)
      : null;

  return h('section', { class: 'container album' }, h('div', { class: 'paper album__sheet' }, header, body, celebrate));
}
