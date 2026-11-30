// TEMPORAL (Tarea 6): página de muestra para revisar el sistema visual a ojo.
// La Tarea 8 reescribe este archivo (y elimina styles/sample.css).
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/effects.css';
import './styles/sample.css';

import type { CalendarConfig } from './content/types';
import { h } from './ui/dom';
import { icon } from './ui/icons';
import { burstParticles, mountLights, mountSnow } from './ui/effects';
import { ui } from './ui/strings';
import { applyEffectsPreference, applyTheme, effectsEnabled } from './ui/theme';

// Nota: un `import ... from '../content/calendar.json'` estático choca en desarrollo con el
// middleware de /content/** (responde application/json, no un módulo), así que la muestra hace fetch.
async function boot(): Promise<void> {
const config = (await (await fetch('./content/calendar.json')).json()) as CalendarConfig;
const app = document.querySelector<HTMLElement>('#app')!;

applyTheme(config);
let effects = effectsEnabled({ effects: config.effects.snow });
applyEffectsPreference(effects);
mountLights(document.body);
mountSnow(document.body, 14);
document.body.classList.add('has-dock');

const rule = h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 }));

const hero = h(
  'header',
  { class: 'sample__hero' },
  h('p', { class: 'hand' }, `Para ti, ${config.herName}`),
  h('h1', { class: 'display' }, config.title),
  rule,
  h('p', { class: 'subtitle' }, config.subtitle),
);

const openBtn = h('button', { class: 'btn btn--hand', type: 'button' }, '¡Ábreme, amor!');
openBtn.addEventListener('click', () => void burstParticles(openBtn.getBoundingClientRect()));

const effectsBtn = h('button', { class: 'btn btn--ghost', type: 'button' }, ui.effectsOff);
effectsBtn.addEventListener('click', () => {
  effects = !effects;
  applyEffectsPreference(effects);
  effectsBtn.textContent = effects ? ui.effectsOff : ui.effectsOn;
});

const card = h(
  'section',
  { class: 'paper sample__card' },
  h('span', { class: 'seal seal--lg' }, icon('heartFilled')),
  h('p', {}, config.welcome.paragraphs[0] ?? ''),
  h('p', { class: 'hand sample__sign' }, config.welcome.signoff),
  h('div', { class: 'cluster', style: 'justify-content:center' }, openBtn, effectsBtn),
);

const tile = (n: number, state: 'locked' | 'ready' | 'open') => {
  const symbol = state === 'locked' ? icon('lock', { size: 18 }) : state === 'open' ? icon('heartFilled', { size: 18 }) : icon('gift', { size: 18 });
  return h(
    'li',
    {},
    h(
      'button',
      { class: `sample__tile sample__tile--${state}`, type: 'button', 'aria-label': `Día ${n}` },
      h('b', { class: state === 'locked' ? 'num' : 'num foil-text' }, String(n)),
      symbol,
    ),
  );
};

const grid = h(
  'ul',
  { class: 'sample__grid' },
  tile(1, 'open'),
  tile(2, 'open'),
  tile(3, 'ready'),
  tile(4, 'locked'),
  tile(5, 'locked'),
  tile(6, 'locked'),
);

const dock = h(
  'nav',
  { class: 'dock', 'aria-label': 'Principal' },
  h(
    'div',
    { class: 'dock__inner' },
    h('a', { class: 'dock__item', href: '#/', 'aria-current': 'page' }, icon('calendar', { size: 20 }), ui.calendar),
    h('a', { class: 'dock__item', href: '#/album' }, icon('album', { size: 20 }), ui.album),
  ),
);

app.replaceChildren(h('div', { class: 'container sample' }, hero, card, grid), dock);
}

void boot();
