import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/effects.css';
import './styles/app.css';
import './styles/tiles.css';
import './styles/blocks.css';
import './styles/surprise.css';
import './styles/album.css';

import { loadCalendar, loadManifest } from './content/loader';
import { createProgressStore } from './core/storage';
import { createApp, registerSurpriseHandlers } from './ui/app';
import { h } from './ui/dom';
import { icon } from './ui/icons';
import { ui } from './ui/strings';
import { createSurpriseHandlers } from './ui/surprise-flow';
import { applyEffectsPreference, applyTheme, effectsEnabled } from './ui/theme';

const root = document.querySelector<HTMLElement>('#app');

/** Pantalla amable cuando el contenido no se pudo cargar (sin conexión, JSON dañado…). */
function renderLoadError(target: HTMLElement): void {
  const retry = h('button', { type: 'button', class: 'btn', on: { click: () => void boot() } }, ui.retry);
  target.replaceChildren(
    h(
      'section',
      { class: 'boot boot--error' },
      h(
        'div',
        { class: 'paper boot__card' },
        h('span', { class: 'seal boot__seal', 'aria-hidden': 'true' }, icon('heartFilled')),
        h('h1', { class: 'boot__title' }, ui.loadErrorTitle),
        h('p', { class: 'boot__text' }, ui.loadErrorText),
        retry,
      ),
    ),
  );
}

function renderLoading(target: HTMLElement): void {
  target.replaceChildren(
    h('section', { class: 'boot', role: 'status' }, h('span', { class: 'boot__heart' }, icon('heartFilled', { size: 28 })), h('p', { class: 'sr-only' }, ui.loading)),
  );
}

async function boot(): Promise<void> {
  if (!root) return;
  renderLoading(root);

  let config;
  let manifest;
  try {
    config = await loadCalendar();
    applyTheme(config);
    manifest = await loadManifest();
  } catch {
    renderLoadError(root);
    return;
  }

  let app: ReturnType<typeof createApp> | undefined;
  try {
    const store = createProgressStore(config.id);
    applyEffectsPreference(effectsEnabled(store.get().prefs));
    store.registerVisit(); // una vez por carga; alimenta el mensaje secundario de la cabecera

    registerSurpriseHandlers(createSurpriseHandlers());
    const created = createApp(root, { config, manifest, store });
    app = created;
    // Primera visita: la bienvenida sustituye la entrada actual, así "Atrás" no cae en un calendario sin introducción.
    if (!store.get().introSeen) created.navigate('welcome', { replace: true });
    // Simulador de desarrollo: Rollup elimina esta rama (y el módulo) en producción.
    if (import.meta.env.DEV) {
      import('./dev/sim-panel').then((m) => m.mountSimPanel(created)).catch((e) => console.error('No se pudo cargar el simulador', e));
    }
  } catch (e) {
    if (import.meta.env.DEV) console.error('No se pudo iniciar la aplicación', e);
    try {
      app?.destroy();
    } catch {
      /* nada que limpiar */
    }
    registerSurpriseHandlers(null);
    renderLoadError(root);
  }
}

void boot();
