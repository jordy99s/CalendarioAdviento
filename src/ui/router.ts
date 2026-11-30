export type Route = 'welcome' | 'calendar' | 'album';

const HASH: Record<Route, string> = { welcome: '#/bienvenida', calendar: '#/', album: '#/album' };

/** `#/album` → álbum; `#/bienvenida` → bienvenida; cualquier otra cosa → calendario. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/+$/, '').toLowerCase();
  if (path === 'album') return 'album';
  if (path === 'bienvenida') return 'welcome';
  return 'calendar';
}

export function currentRoute(): Route {
  return parseRoute(typeof location === 'undefined' ? '' : location.hash);
}

/** Cambia el hash. `replace` evita dejar la bienvenida en el historial al pasar al calendario. */
export function setRoute(route: Route, opts: { replace?: boolean } = {}): void {
  if (currentRoute() === route && location.hash === HASH[route]) return;
  if (opts.replace) {
    location.replace(`${location.pathname}${location.search}${HASH[route]}`);
  } else {
    location.hash = HASH[route];
  }
}

/** Escucha los cambios de ruta (atrás/adelante, enlaces del menú). Devuelve la función que deja de escuchar. */
export function onRouteChange(fn: (route: Route) => void): () => void {
  const handler = (): void => fn(currentRoute());
  window.addEventListener('hashchange', handler);
  return () => window.removeEventListener('hashchange', handler);
}
