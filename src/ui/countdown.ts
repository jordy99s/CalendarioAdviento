import type { CalendarConfig } from '../content/types';
import { calendarPhase, nextUnlockInstant, splitDuration } from '../core/time';
import { h } from './dom';
import { ui } from './strings';

const MIN = 60_000;

const two = (n: number): string => String(n).padStart(2, '0');

/** "2 d 4 h" · "5 h 12 min" · "42 min" (para el toast de una casilla bloqueada). */
export function formatRemainingShort(ms: number): string {
  const { days, hours, minutes } = splitDuration(ms);
  if (days >= 1) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours >= 1) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${Math.max(1, minutes)} min`;
}

/** "2 días" · "1 hora" · "30 minutos" (para el aria-label de una casilla bloqueada). */
export function formatRemainingLong(ms: number): string {
  const { days, hours, minutes } = splitDuration(ms);
  if (days >= 1) return days === 1 ? '1 día' : `${days} días`;
  if (hours >= 1) return hours === 1 ? '1 hora' : `${hours} horas`;
  const m = Math.max(1, minutes);
  return m === 1 ? '1 minuto' : `${m} minutos`;
}

export interface CountdownParts {
  phase: 'before' | 'active' | 'after';
  pre: string;
  /** Dígitos (con tabular-nums). Vacío si no hay cuenta atrás. */
  time: string;
  post: string;
  /** Mensaje manuscrito debajo ('' si no hay). */
  note: string;
}

export function countdownParts(now: Date, config: CalendarConfig): CountdownParts {
  const phase = calendarPhase(now, config);
  if (phase === 'after') return { phase, pre: '', time: '', post: '', note: config.messages.afterEnd };

  const next = nextUnlockInstant(now, config);
  if (!next) return { phase, pre: '', time: '', post: '', note: '' };

  const { days, hours, minutes, seconds } = splitDuration(next.getTime() - now.getTime());
  const clock = `${two(hours)}:${two(minutes)}:${two(seconds)}`;

  if (phase === 'before') {
    const lead = days >= 1 ? `${days} ${days === 1 ? 'día' : 'días'} ` : '';
    return {
      phase,
      pre: ui.countBeforePre,
      time: lead + clock,
      post: ui.countBeforePost,
      note: config.messages.beforeStart,
    };
  }
  return { phase, pre: ui.countActivePre, time: (days >= 1 ? `${days} d ` : '') + clock, post: '', note: '' };
}

/** Frase para lectores de pantalla: se actualiza cada minuto, sin segundos. */
function spokenSummary(parts: CountdownParts, now: Date, config: CalendarConfig): string {
  if (parts.phase === 'after') return parts.note;
  const next = nextUnlockInstant(now, config);
  if (!next) return '';
  const remaining = formatRemainingLong(next.getTime() - now.getTime());
  const head = parts.phase === 'before' ? 'Faltan' : 'Próxima sorpresa en';
  return parts.phase === 'before' ? `${head} ${remaining} para que comience nuestro diciembre.` : `${head} ${remaining}.`;
}

export interface Countdown {
  el: HTMLElement;
  update(now: Date): void;
}

export function createCountdown(config: CalendarConfig): Countdown {
  const pre = h('span', { class: 'countdown__pre' });
  const time = h('span', { class: 'countdown__time' });
  const post = h('span', { class: 'countdown__post' });
  // Los dígitos corren cada segundo: no se anuncian (aria-live="off" y oculto a lectores).
  time.setAttribute('aria-hidden', 'true');
  const line = h('p', { class: 'countdown__line', 'aria-live': 'off' }, pre, time, post);
  const note = h('p', { class: 'hand countdown__note' });
  const spoken = h('p', { class: 'sr-only' });
  const el = h('div', { class: 'countdown' }, line, note, spoken);

  let lastMinute = -1;
  const set = (node: HTMLElement, text: string): void => {
    if (node.textContent !== text) node.textContent = text;
  };

  function update(now: Date): void {
    const parts = countdownParts(now, config);
    el.dataset.phase = parts.phase;
    set(pre, parts.pre);
    set(time, parts.time);
    set(post, parts.post);
    line.hidden = parts.time === '';
    set(note, parts.note);
    note.hidden = parts.note === '';
    el.hidden = parts.time === '' && parts.note === '';

    const minute = Math.floor(now.getTime() / MIN);
    if (minute !== lastMinute) {
      lastMinute = minute;
      set(spoken, spokenSummary(parts, now, config));
    }
  }

  return { el, update };
}
