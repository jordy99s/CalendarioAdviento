/**
 * Bloque "contador": el tiempo que ha pasado desde una fecha ("since", p. ej. desde que son novios)
 * o lo que falta para ella ("until", cuenta regresiva). Se actualiza cada segundo mientras está en
 * pantalla y se detiene solo al cerrar la sorpresa. Las fechas se leen en la hora del calendario
 * (`ctx.timeZone`), no en la del teléfono. Todo el texto entra por `h()` como texto.
 */
import { parseCounterDate } from '../content/counter-date';
import { clock } from '../core/clock';
import { getZonedParts, type ZonedParts } from '../core/time';
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DEFAULT_DONE = '¡Ya llegó el día!';

type Unit = 'years' | 'months' | 'days' | 'hours' | 'minutes' | 'seconds';
const LABELS: Record<Unit, [string, string]> = {
  years: ['año', 'años'],
  months: ['mes', 'meses'],
  days: ['día', 'días'],
  hours: ['hora', 'horas'],
  minutes: ['minuto', 'minutos'],
  seconds: ['segundo', 'segundos'],
};

interface Span extends Record<Unit, number> {
  /** Milisegundos entre las dos fechas (0 si la segunda no es posterior). */
  total: number;
}

/** Hora de pared como milisegundos "UTC ingenuos": así sumar meses no depende de la zona. */
const wallMs = (p: ZonedParts): number => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);

function addMonths(p: ZonedParts, n: number): number {
  const index = p.month - 1 + n;
  const year = p.year + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); // 31 ene + 1 mes = 28 feb
  return Date.UTC(year, month, Math.min(p.day, lastDay), p.hour, p.minute, p.second);
}

/** Años, meses, días… de calendario entre dos horas de pared (como se cuentan los aniversarios). */
export function timeBetween(from: ZonedParts, to: ZonedParts): Span {
  const a = wallMs(from);
  const b = wallMs(to);
  if (b <= a) return { years: 0, months: 0, days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 };
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  while (months > 0 && addMonths(from, months) > b) months--;
  let rest = b - addMonths(from, months);
  const days = Math.floor(rest / DAY);
  rest -= days * DAY;
  const hours = Math.floor(rest / HOUR);
  rest -= hours * HOUR;
  const minutes = Math.floor(rest / MINUTE);
  const seconds = Math.floor((rest - minutes * MINUTE) / SECOND);
  return { years: Math.floor(months / 12), months: months % 12, days, hours, minutes, seconds, total: b - a };
}

const deviceTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

registerBlock('counter', (block, ctx) => {
  const date = parseCounterDate(block.date);
  if (!date) fail('Fecha del contador no válida');
  const target: ZonedParts = { ...date, second: 0 };
  const until = block.direction === 'until';
  const timeZone = ctx.timeZone ?? deviceTimeZone();
  const numbers = new Intl.NumberFormat('es-NI');

  const units = {} as Record<Unit, { el: HTMLElement; num: HTMLElement; label: HTMLElement }>;
  const makeUnit = (u: Unit): HTMLElement => {
    const num = h('span', { class: 'counter__num' });
    const label = h('span', { class: 'counter__label' });
    const el = h('span', { class: 'counter__unit', dataset: { unit: u } }, num, label);
    units[u] = { el, num, label };
    return el;
  };

  const big = h('div', { class: 'counter__big' }, makeUnit('years'), makeUnit('months'), makeUnit('days'));
  const clockRow = h(
    'div',
    { class: 'counter__clock' },
    makeUnit('hours'),
    h('span', { class: 'counter__sep', 'aria-hidden': 'true' }, ':'),
    makeUnit('minutes'),
    h('span', { class: 'counter__sep', 'aria-hidden': 'true' }, ':'),
    makeUnit('seconds'),
  );
  // role="timer": los lectores de pantalla no anuncian cada segundo.
  const timer = h('div', { class: 'counter__timer', role: 'timer' }, big, clockRow);

  const totals = until
    ? null
    : {
        days: h('span', { dataset: { unit: 'days' } }),
        hours: h('span', { dataset: { unit: 'hours' } }),
        minutes: h('span', { dataset: { unit: 'minutes' } }),
      };
  const totalLine = totals
    ? h('p', { class: 'counter__total' }, 'Son ', totals.days, ', o ', totals.hours, ', o ', totals.minutes, '.')
    : null;

  const done = h('p', { class: 'counter__done foil-text' }, block.doneText?.trim() || DEFAULT_DONE);
  done.hidden = true;

  const el = h(
    'section',
    { class: `block block--counter counter counter--${until ? 'until' : 'since'}` },
    block.eyebrow?.trim() ? h('p', { class: 'hand counter__eyebrow' }, block.eyebrow) : null,
    block.title?.trim() ? h('h3', { class: 'counter__title' }, block.title) : null,
    timer,
    done,
    totalLine,
    block.caption?.trim() ? h('p', { class: 'counter__caption' }, block.caption) : null,
  );

  const plural = (n: number, u: Unit): string => (n === 1 ? LABELS[u][0] : LABELS[u][1]);

  /** Pinta el momento actual; devuelve false cuando ya no hay nada que seguir contando. */
  function paint(): boolean {
    const now = getZonedParts(clock.now(), timeZone);
    const span = until ? timeBetween(now, target) : timeBetween(target, now);

    if (until && span.total === 0) {
      el.setAttribute('data-done', '');
      timer.hidden = true;
      done.hidden = false;
      return false;
    }

    for (const u of Object.keys(units) as Unit[]) {
      const value = span[u];
      units[u].num.textContent = u === 'hours' || u === 'minutes' || u === 'seconds' ? String(value).padStart(2, '0') : String(value);
      units[u].label.textContent = plural(value, u);
    }
    // Los ceros a la izquierda sobran: "5 días" en vez de "0 años 0 meses 5 días".
    units.years.el.hidden = span.years === 0;
    units.months.el.hidden = span.years === 0 && span.months === 0;
    // Con menos de un día, un "0 días" gigante sobra: el reloj pasa a ser el protagonista.
    const clockOnly = span.years === 0 && span.months === 0 && span.days === 0;
    big.hidden = clockOnly;
    el.toggleAttribute('data-clock-only', clockOnly);

    if (totals) {
      const d = Math.floor(span.total / DAY);
      const hrs = Math.floor(span.total / HOUR);
      const min = Math.floor(span.total / MINUTE);
      totals.days.textContent = `${numbers.format(d)} ${plural(d, 'days')}`;
      totals.hours.textContent = `${numbers.format(hrs)} ${plural(hrs, 'hours')}`;
      totals.minutes.textContent = `${numbers.format(min)} ${plural(min, 'minutes')}`;
    }
    return true;
  }

  if (paint()) {
    const timerId = setInterval(() => {
      // Al cerrar la sorpresa el bloque sale de la página: deja de contar.
      if (!el.isConnected || !paint()) clearInterval(timerId);
    }, SECOND);
  }
  return el;
});
