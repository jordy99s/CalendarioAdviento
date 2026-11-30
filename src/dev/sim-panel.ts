/**
 * Panel de simulación SOLO para desarrollo (lo importa src/main.ts bajo `import.meta.env.DEV`).
 * Permite probar fechas, la medianoche, días pendientes, el progreso y la celebración final.
 * `DEV_MARKER` hace que `tools/verify-dist.ts` detecte este módulo si alguna vez llegara a empaquetarse.
 */
import './sim-panel.css';
import { clock } from '../core/clock';
import { calendarDays, getZonedParts, lastDay, nextUnlockInstant, unlockInstant, zonedDateTimeToInstant } from '../core/time';
import type { AppController } from '../ui/app';
import { h } from '../ui/dom';

export const DEV_MARKER = '__ND_DEV_TOOLS__';

const OFFSET_KEY = 'nd:dev:offset';
const SOURCE_KEY = 'nd:dev:source';
const MOBILE_KEY = 'nd:dev:mobile';
const MOBILE_CLASS = 'nd-sim-mobile';

function session(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function local(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function mountSimPanel(app: AppController): void {
  if (document.querySelector('[data-marker="' + DEV_MARKER + '"]')) return;
  const { config, store } = app;
  const tz = config.timezone;

  let offset = 0;
  const hidden = new Set<number>();

  // --- reloj simulado ---------------------------------------------------------------
  const fmt = new Intl.DateTimeFormat('es-NI', {
    timeZone: tz,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  function applyOffset(ms: number, refresh = true): void {
    offset = ms;
    clock.now = ms === 0 ? () => new Date() : () => new Date(Date.now() + ms);
    try {
      if (ms === 0) session()?.removeItem(OFFSET_KEY);
      else session()?.setItem(OFFSET_KEY, String(ms));
    } catch {
      /* storage blocked: the offset just won't survive a reload */
    }
    if (refresh) app.refresh();
    renderClock();
    syncInput();
  }

  function setInstant(target: Date): void {
    applyOffset(target.getTime() - Date.now());
  }

  // --- piezas de la interfaz ---------------------------------------------------------
  const clockOut = h('output', { class: 'nd-sim__clock', 'aria-live': 'off' });
  const tzNote = h('span', { class: 'nd-sim__tz' }, tz);

  function renderClock(): void {
    clockOut.textContent = `${fmt.format(clock.now())}${offset === 0 ? ' (hora real)' : ''}`;
    clockOut.classList.toggle('is-simulated', offset !== 0);
  }

  const dtInput = h('input', { type: 'datetime-local', class: 'nd-sim__input', 'aria-label': `Fecha y hora (${tz})`, step: 1 });
  function syncInput(): void {
    const p = getZonedParts(clock.now(), tz);
    dtInput.value = `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
  }
  function applyInput(): void {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(dtInput.value);
    if (!m) return;
    const [, y, mo, d, hh, mm] = m.map(Number) as number[];
    const ss = Number(m[6] ?? 0);
    // El segundo (si el campo lo trae) se suma aparte: zonedDateTimeToInstant trabaja a minutos.
    setInstant(new Date(zonedDateTimeToInstant(y!, mo!, d!, hh!, mm!, tz).getTime() + ss * 1000));
  }

  const btn = (label: string, onClick: () => void, extra = ''): HTMLButtonElement =>
    h('button', { type: 'button', class: `nd-sim__btn ${extra}`.trim(), on: { click: onClick } }, label);

  const first = config.startDay;
  const monthAt = (day: number, hour: number): Date =>
    zonedDateTimeToInstant(config.year, config.month, day, hour, 0, tz);

  const shortcuts = h(
    'div',
    { class: 'nd-sim__row' },
    btn('30 nov 23:59:50', () => setInstant(new Date(unlockInstant(first, config).getTime() - 10_000))),
    btn('1 dic 00:00', () => setInstant(unlockInstant(first, config))),
    btn('Medianoche siguiente −5 s', () => {
      const next = nextUnlockInstant(clock.now(), config);
      if (next) setInstant(new Date(next.getTime() - 5_000));
    }),
    btn('Día 24', () => setInstant(monthAt(24, 10))),
    btn('Después de Navidad (26 dic)', () => setInstant(monthAt(26, 10))),
    btn('Hora real', () => applyOffset(0)),
  );

  // Ocultar contenido por día
  const hideBoxes = calendarDays(config).map((day) => {
    const input = h('input', { type: 'checkbox', 'data-day': day });
    input.addEventListener('change', () => {
      if (input.checked) hidden.add(day);
      else hidden.delete(day);
      app.setPublishedFilter(hidden.size === 0 ? null : (d) => !hidden.has(d));
      app.refresh();
    });
    return h('label', { class: 'nd-sim__check' }, input, String(day));
  });

  // Abrir días 1…N
  const openN = h('input', { type: 'number', class: 'nd-sim__input nd-sim__num', min: 1, max: lastDay(config), value: 6, 'aria-label': 'Número de días a abrir' });
  const openBtn = btn('Abrir días 1…N', () => {
    const n = Math.min(lastDay(config), Math.max(0, Math.floor(Number(openN.value) || 0)));
    for (let d = first; d <= n; d++) store.markOpened(d, clock.now());
    app.refresh();
  });

  // Fuente de contenido
  const isDemo = local()?.getItem(SOURCE_KEY) === 'demo';
  function setSource(demo: boolean): void {
    try {
      if (demo) local()?.setItem(SOURCE_KEY, 'demo');
      else local()?.removeItem(SOURCE_KEY);
    } catch {
      /* ignore */
    }
    location.reload();
  }
  const sourceRow = h(
    'div',
    { class: 'nd-sim__row', role: 'group', 'aria-label': 'Fuente del contenido' },
    btn('Contenido real', () => setSource(false), isDemo ? '' : 'is-on'),
    btn('Demostración', () => setSource(true), isDemo ? 'is-on' : ''),
  );

  // Vista móvil
  function setMobile(on: boolean): void {
    document.body.classList.toggle(MOBILE_CLASS, on);
    mobileBtn.classList.toggle('is-on', on);
    mobileBtn.setAttribute('aria-pressed', String(on));
    try {
      if (on) session()?.setItem(MOBILE_KEY, '1');
      else session()?.removeItem(MOBILE_KEY);
    } catch {
      /* ignore */
    }
  }
  const mobileBtn = btn('Vista móvil 390 px', () => setMobile(!document.body.classList.contains(MOBILE_CLASS)));
  mobileBtn.setAttribute('aria-pressed', 'false');

  const section = (title: string, ...kids: (Node | string)[]): HTMLElement =>
    h('section', { class: 'nd-sim__section' }, h('h2', { class: 'nd-sim__h' }, title), ...kids);

  const body = h(
    'div',
    { class: 'nd-sim__body', id: 'nd-sim-body', hidden: true },
    section('Fecha simulada', clockOut, tzNote, h('div', { class: 'nd-sim__row' }, dtInput, btn('Aplicar', applyInput)), shortcuts),
    section('Ocultar contenido (simular pendiente)', h('div', { class: 'nd-sim__checks' }, ...hideBoxes)),
    section('Progreso', h('div', { class: 'nd-sim__row' }, openN, openBtn), h('div', { class: 'nd-sim__row' }, btn('Reiniciar progreso', () => { store.reset(); location.reload(); }), btn('Ver celebración final', () => app.showCelebration()))),
    section('Fuente', sourceRow),
    section('Pantalla', h('div', { class: 'nd-sim__row' }, mobileBtn)),
  );

  const toggle = h('button', { type: 'button', class: 'nd-sim__toggle', 'aria-expanded': 'false', 'aria-controls': 'nd-sim-body' }, '🛠 Sim');
  toggle.addEventListener('click', () => {
    const open = body.hidden;
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) syncInput();
  });

  const root = h('aside', { class: 'nd-sim', 'data-marker': DEV_MARKER, 'aria-label': 'Simulador de desarrollo' }, body, toggle);
  document.body.append(root);

  // --- restaurar estado de la sesión ----------------------------------------------------
  const saved = Number(session()?.getItem(OFFSET_KEY));
  if (Number.isFinite(saved) && saved !== 0) applyOffset(saved);
  else renderClock();
  if (session()?.getItem(MOBILE_KEY) === '1') setMobile(true);
  syncInput();
  window.setInterval(renderClock, 1000);
}
