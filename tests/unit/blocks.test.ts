// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, renderBlocks, type RenderContext } from '../../src/blocks/registry';
import type { Block, MediaImage } from '../../src/content/types';
import { openLightbox } from '../../src/ui/lightbox';

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return {
    day: 7,
    resolveMedia: (src) => `/resolved/${src}`,
    openLightbox: vi.fn(),
    ...overrides,
  };
}

// Los bloques con error avisan por console.warn en desarrollo; se silencia para no ensuciar la salida.
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

const MINIMAL: Block[] = [
  { type: 'text', content: 'Hola **amor**' },
  { type: 'image', src: 'media/day-07/a.jpg' },
  { type: 'gallery', images: [{ src: 'media/day-07/a.jpg' }, { src: 'media/day-07/b.jpg' }] },
  { type: 'youtube', url: YT },
  { type: 'video', src: 'media/day-07/v.mp4' },
  { type: 'audio', src: 'media/day-07/a.mp3' },
  { type: 'letter', content: 'Querida tú' },
  { type: 'quote', text: 'Contigo, siempre.' },
  { type: 'link', url: 'https://example.com', label: 'Mira esto' },
  { type: 'question', question: '¿Me acompañas?' },
];

describe('renderBlock: los 10 tipos', () => {
  for (const block of MINIMAL) {
    it(`${block.type} se renderiza sin lanzar y sin ser un error`, () => {
      const el = renderBlock(block, makeCtx());
      expect(el).toBeInstanceOf(HTMLElement);
      expect(el.classList.contains('block--error')).toBe(false);
      expect(el.classList.contains('block')).toBe(true);
    });
  }

  it('renderBlocks devuelve un fragmento con un elemento por bloque', () => {
    const fragment = renderBlocks(MINIMAL, makeCtx());
    expect(fragment.children).toHaveLength(MINIMAL.length);
  });
});

describe('errores', () => {
  it('un tipo desconocido da .block--error con texto amable', () => {
    const el = renderBlock({ type: 'nope' } as unknown as Block, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
    expect(el.textContent).toContain('no se pudo mostrar');
  });

  it('un bloque nulo tampoco lanza', () => {
    const el = renderBlock(null as unknown as Block, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
  });

  it('un renderer que lanza da .block--error y no propaga la excepción', async () => {
    vi.resetModules();
    const registry = await import('../../src/blocks/registry');
    registry.registerBlock('quote', () => {
      throw new Error('boom');
    });
    const el = registry.renderBlock({ type: 'quote', text: 'x' }, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
  });

  it('un renderer que no devuelve un elemento da .block--error', async () => {
    vi.resetModules();
    const registry = await import('../../src/blocks/registry');
    registry.registerBlock('quote', (() => 'texto') as never);
    const el = registry.renderBlock({ type: 'quote', text: 'x' }, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
  });

  it('un link con javascript: da .block--error y sin <a>', () => {
    const el = renderBlock({ type: 'link', url: 'javascript:alert(1)', label: 'x' }, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
    expect(el.querySelector('a')).toBeNull();
  });

  it('un ID de YouTube inválido da .block--error', () => {
    const el = renderBlock({ type: 'youtube', url: 'https://example.com/video' }, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
  });

  it('una galería vacía da .block--error', () => {
    const el = renderBlock({ type: 'gallery', images: [] }, makeCtx());
    expect(el.classList.contains('block--error')).toBe(true);
  });
});

describe('text', () => {
  it('un texto con <script> no crea ningún script', () => {
    const el = renderBlock({ type: 'text', content: 'hola <script>alert(1)</script> <img src=x onerror=alert(1)>' }, makeCtx());
    expect(el.querySelector('script')).toBeNull();
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<script>');
  });

  it('style dedication añade la clase de dedicatoria', () => {
    const el = renderBlock({ type: 'text', content: 'Para ti', style: 'dedication' }, makeCtx());
    expect(el.classList.contains('block--dedication')).toBe(true);
    expect(renderBlock({ type: 'text', content: 'x' }, makeCtx()).classList.contains('block--dedication')).toBe(false);
  });
});

describe('image', () => {
  it('usa resolveMedia, lazy y async', () => {
    const img = renderBlock({ type: 'image', src: 'media/day-07/a.jpg', alt: 'Nosotros' }, makeCtx()).querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/resolved/media/day-07/a.jpg');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.alt).toBe('Nosotros');
  });

  it('sin alt usa el caption', () => {
    const img = renderBlock({ type: 'image', src: 'media/a.jpg', caption: 'En la playa' }, makeCtx()).querySelector('img')!;
    expect(img.alt).toBe('En la playa');
  });

  it('sin alt ni caption usa el texto de respaldo con el día', () => {
    const img = renderBlock({ type: 'image', src: 'media/a.jpg' }, makeCtx()).querySelector('img')!;
    expect(img.alt).toBe('Fotografía de la sorpresa del día 7');
  });

  it('muestra el caption en un figcaption', () => {
    const el = renderBlock({ type: 'image', src: 'media/a.jpg', caption: 'En la playa' }, makeCtx());
    expect(el.querySelector('figcaption')?.textContent).toBe('En la playa');
  });

  it('al tocarla abre el visor con la imagen resuelta', () => {
    const openLb = vi.fn();
    const el = renderBlock({ type: 'image', src: 'media/a.jpg', alt: 'A' }, makeCtx({ openLightbox: openLb }));
    el.querySelector('button')!.click();
    expect(openLb).toHaveBeenCalledTimes(1);
    const [images, index, trigger] = openLb.mock.calls[0] as [MediaImage[], number, HTMLElement];
    expect(index).toBe(0);
    expect(images[0]!.src).toBe('/resolved/media/a.jpg');
    // El botón pulsado viaja como disparador para devolverle el foco (Safari/Firefox macOS no enfocan al hacer clic).
    expect(trigger).toBe(el.querySelector('button'));
  });
});

describe('gallery', () => {
  const images = [{ src: 'media/1.jpg' }, { src: 'media/2.jpg', caption: 'Dos' }, { src: 'media/3.jpg' }];

  it('renderiza una miniatura de portada por imagen con lazy y alt de respaldo', () => {
    const el = renderBlock({ type: 'gallery', images }, makeCtx());
    const slides = el.querySelectorAll('.gallery__slide img');
    expect(slides).toHaveLength(3);
    for (const img of slides) {
      expect(img.getAttribute('loading')).toBe('lazy');
      expect((img as HTMLImageElement).alt).not.toBe('');
    }
  });

  it('el indicador es aria-live="polite" y arranca en "1 / N"', () => {
    const el = renderBlock({ type: 'gallery', images }, makeCtx());
    const status = el.querySelector('.gallery__status')!;
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('1 / 3');
  });

  it('siguiente/anterior actualizan el indicador y se desactivan en los extremos', () => {
    const el = renderBlock({ type: 'gallery', images }, makeCtx());
    const [prev, next] = Array.from(el.querySelectorAll<HTMLButtonElement>('.gallery__nav'));
    const status = el.querySelector('.gallery__status')!;
    expect(prev!.getAttribute('aria-disabled')).toBe('true');
    next!.click();
    expect(status.textContent).toBe('2 / 3');
    expect(prev!.getAttribute('aria-disabled')).toBe('false');
    next!.click();
    expect(status.textContent).toBe('3 / 3');
    expect(next!.getAttribute('aria-disabled')).toBe('true');
    next!.click(); // en el extremo: se ignora
    expect(status.textContent).toBe('3 / 3');
    // Nunca `disabled`: un botón con el foco que se desactiva lo pierde.
    expect(prev!.disabled).toBe(false);
    expect(next!.disabled).toBe(false);
    prev!.click();
    expect(status.textContent).toBe('2 / 3');
  });

  it('tocar una foto abre el visor en ese índice con las rutas resueltas', () => {
    const openLb = vi.fn();
    const el = renderBlock({ type: 'gallery', images }, makeCtx({ openLightbox: openLb }));
    el.querySelectorAll<HTMLButtonElement>('.gallery__slide button')[1]!.click();
    const [passed, index, trigger] = openLb.mock.calls[0] as [MediaImage[], number, HTMLElement];
    expect(index).toBe(1);
    expect(trigger).toBe(el.querySelectorAll('.gallery__slide button')[1]);
    expect(passed).toHaveLength(3);
    expect(passed[1]!.src).toBe('/resolved/media/2.jpg');
  });

  it('el carril desplazable (tabindex=0) tiene nombre accesible', () => {
    const track = renderBlock({ type: 'gallery', images }, makeCtx()).querySelector('.gallery__track')!;
    expect(track.getAttribute('tabindex')).toBe('0');
    expect(track.getAttribute('aria-label')).toBe('Galería de fotos, desliza para ver más');
  });

  it('una sola imagen no muestra controles', () => {
    const el = renderBlock({ type: 'gallery', images: [{ src: 'media/1.jpg' }] }, makeCtx());
    expect(el.querySelector('.gallery__nav')).toBeNull();
    expect(el.querySelector('.gallery__status')).toBeNull();
  });
});

describe('youtube', () => {
  it('antes del clic hay un button y ningún iframe; el enlace a YouTube existe', () => {
    const el = renderBlock({ type: 'youtube', url: YT, title: 'Nuestra canción' }, makeCtx());
    const facade = el.querySelector('button')!;
    expect(facade).not.toBeNull();
    expect(facade.getAttribute('aria-label')).toBe('Reproducir video: Nuestra canción');
    expect(el.querySelector('iframe')).toBeNull();
    const link = el.querySelector<HTMLAnchorElement>('a.yt__external')!;
    expect(link.textContent).toBe('Ver en YouTube');
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('la miniatura es lazy', () => {
    const img = renderBlock({ type: 'youtube', url: YT }, makeCtx()).querySelector('img')!;
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('src')).toContain('i.ytimg.com/vi/dQw4w9WgXcQ');
  });

  it('tras el clic aparece el iframe nocookie con autoplay (el clic es el gesto) y el enlace sigue', () => {
    const el = renderBlock({ type: 'youtube', url: YT, title: 'Canción' }, makeCtx());
    el.querySelector('button')!.click();
    const iframe = el.querySelector('iframe')!;
    expect(iframe.src.startsWith('https://www.youtube-nocookie.com/embed/')).toBe(true);
    expect(iframe.src).toContain('autoplay=1');
    expect(iframe.title).toBe('Canción');
    expect(iframe.getAttribute('allow')).toBe('encrypted-media; picture-in-picture; fullscreen');
    expect(iframe.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe.hasAttribute('allowfullscreen')).toBe(true);
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('a.yt__external')).not.toBeNull();
  });

  it('un Short usa la proporción vertical', () => {
    const short = renderBlock({ type: 'youtube', url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ' }, makeCtx());
    expect(short.querySelector('.yt__frame--short')).not.toBeNull();
    expect(renderBlock({ type: 'youtube', url: YT }, makeCtx()).querySelector('.yt__frame--short')).toBeNull();
  });
});

describe('video y audio', () => {
  it('video: controls, preload metadata, playsinline, sin autoplay, poster resuelto', () => {
    const el = renderBlock({ type: 'video', src: 'media/v.mp4', poster: 'media/p.jpg' }, makeCtx());
    const video = el.querySelector('video')!;
    expect(video.hasAttribute('autoplay')).toBe(false);
    expect(video.hasAttribute('controls')).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.getAttribute('preload')).toBe('metadata');
    expect(video.getAttribute('poster')).toBe('/resolved/media/p.jpg');
    const source = video.querySelector('source')!;
    expect(source.getAttribute('src')).toBe('/resolved/media/v.mp4');
    expect(source.getAttribute('type')).toBe('video/mp4');
  });

  it('video y audio traen un enlace de respaldo dentro del elemento', () => {
    const video = renderBlock({ type: 'video', src: 'media/v.mp4' }, makeCtx()).querySelector('video')!;
    const vlink = video.querySelector('a')!;
    expect(vlink.getAttribute('href')).toBe('/resolved/media/v.mp4');
    expect(vlink.textContent).toBe('Descargar el video');
    const audio = renderBlock({ type: 'audio', src: 'media/a.mp3' }, makeCtx()).querySelector('audio')!;
    const alink = audio.querySelector('a')!;
    expect(alink.getAttribute('href')).toBe('/resolved/media/a.mp3');
    expect(alink.textContent).toBe('Escuchar el audio');
  });

  it('video sin poster no pone el atributo', () => {
    const video = renderBlock({ type: 'video', src: 'media/v.mp4' }, makeCtx()).querySelector('video')!;
    expect(video.hasAttribute('poster')).toBe(false);
  });

  it('audio: controls, preload none, sin autoplay, título en el DOM', () => {
    const el = renderBlock({ type: 'audio', src: 'media/a.mp3', title: 'Un mensajito' }, makeCtx());
    const audio = el.querySelector('audio')!;
    expect(audio.hasAttribute('autoplay')).toBe(false);
    expect(audio.hasAttribute('controls')).toBe(true);
    expect(audio.getAttribute('preload')).toBe('none');
    expect(audio.getAttribute('src')).toBe('/resolved/media/a.mp3');
    expect(el.textContent).toContain('Un mensajito');
  });
});

describe('letter', () => {
  it('muestra saludo, cuerpo en Markdown y firma', () => {
    const el = renderBlock(
      { type: 'letter', greeting: 'Mi amor,', content: 'Te **quiero**.', signature: 'Tuyo' },
      makeCtx(),
    );
    expect(el.querySelector('.letter__greeting')?.textContent).toBe('Mi amor,');
    expect(el.querySelector('.letter__body strong')?.textContent).toBe('quiero');
    expect(el.querySelector('.letter__signature')?.textContent).toBe('Tuyo');
    expect(el.querySelector('.seal')).not.toBeNull();
  });

  it('renderiza una imagen anidada', () => {
    const el = renderBlock(
      { type: 'letter', content: 'Mira', blocks: [{ type: 'image', src: 'media/a.jpg', alt: 'Foto' }] },
      makeCtx(),
    );
    const img = el.querySelector('.letter__blocks img');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe('/resolved/media/a.jpg');
  });

  it('un bloque anidado roto no tumba la carta', () => {
    const el = renderBlock(
      { type: 'letter', content: 'x', blocks: [{ type: 'link', url: 'javascript:1', label: 'x' }] },
      makeCtx(),
    );
    expect(el.classList.contains('block--error')).toBe(false);
    expect(el.querySelector('.letter__blocks .block--error')).not.toBeNull();
  });
});

describe('quote y link', () => {
  it('quote: blockquote con cite opcional', () => {
    const el = renderBlock({ type: 'quote', text: 'Siempre', author: 'Yo' }, makeCtx());
    expect(el.tagName).toBe('BLOCKQUOTE');
    expect(el.querySelector('cite')?.textContent).toBe('Yo');
    expect(renderBlock({ type: 'quote', text: 'Siempre' }, makeCtx()).querySelector('cite')).toBeNull();
  });

  it('link: ancla ribbon segura con etiqueta y descripción', () => {
    const el = renderBlock(
      { type: 'link', url: 'https://example.com/x', label: 'Ábrelo', description: 'Una sorpresa' },
      makeCtx(),
    );
    const a = el.querySelector<HTMLAnchorElement>('a.btn.btn--ribbon')!;
    expect(a.getAttribute('href')).toBe('https://example.com/x');
    expect(a.target).toBe('_blank');
    expect(a.rel).toContain('noopener');
    expect(a.rel).toContain('noreferrer');
    expect(a.textContent).toContain('Ábrelo');
    expect(a.textContent).toContain('Una sorpresa');
  });
});

describe('lightbox', () => {
  const imgs: MediaImage[] = [
    { src: '/a.jpg', alt: 'A', caption: 'Uno' },
    { src: '/b.jpg', alt: 'B' },
    { src: '/c.jpg', alt: 'C' },
  ];

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  const dialog = () => document.querySelector<HTMLDialogElement>('dialog.lightbox');
  const img = () => dialog()!.querySelector<HTMLImageElement>('.lightbox__img')!;
  const key = (k: string) => dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  it('abre un dialog con la imagen inicial y el contador', () => {
    openLightbox(imgs, 1);
    expect(dialog()).not.toBeNull();
    expect(dialog()!.open).toBe(true);
    expect(img().getAttribute('src')).toBe('/b.jpg');
    expect(dialog()!.querySelector('.lightbox__counter')?.textContent).toBe('2 / 3');
  });

  it('las flechas del teclado navegan y no salen de los límites', () => {
    openLightbox(imgs, 0);
    key('ArrowRight');
    expect(img().getAttribute('src')).toBe('/b.jpg');
    key('ArrowRight');
    key('ArrowRight');
    expect(img().getAttribute('src')).toBe('/c.jpg');
    key('ArrowLeft');
    expect(img().getAttribute('src')).toBe('/b.jpg');
  });

  it('los botones siguiente/anterior navegan', () => {
    openLightbox(imgs, 0);
    dialog()!.querySelector<HTMLButtonElement>('.lightbox__nav--next')!.click();
    expect(img().getAttribute('src')).toBe('/b.jpg');
    dialog()!.querySelector<HTMLButtonElement>('.lightbox__nav--prev')!.click();
    expect(img().getAttribute('src')).toBe('/a.jpg');
  });

  it('deslizar con el dedo cambia de imagen', () => {
    openLightbox(imgs, 1);
    const stage = dialog()!.querySelector('.lightbox__stage')!;
    const fire = (type: string, x: number, y = 100) =>
      stage.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
    fire('pointerdown', 250);
    fire('pointerup', 80);
    expect(img().getAttribute('src')).toBe('/c.jpg');
    fire('pointerdown', 80);
    fire('pointerup', 250);
    fire('pointerdown', 80);
    fire('pointerup', 250);
    expect(img().getAttribute('src')).toBe('/a.jpg');
  });

  it('un gesto casi vertical o corto no cambia de imagen', () => {
    openLightbox(imgs, 1);
    const stage = dialog()!.querySelector('.lightbox__stage')!;
    const fire = (type: string, x: number, y: number) =>
      stage.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
    fire('pointerdown', 100, 100);
    fire('pointerup', 160, 300);
    fire('pointerdown', 100, 100);
    fire('pointerup', 120, 100);
    expect(img().getAttribute('src')).toBe('/b.jpg');
  });

  it('cerrar quita el dialog y devuelve el foco al disparador', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    openLightbox(imgs, 0);
    expect(document.activeElement).not.toBe(trigger);
    dialog()!.querySelector<HTMLButtonElement>('.lightbox__close')!.click();
    // El cierre nativo notifica de forma asíncrona.
    return vi.waitFor(() => {
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('Escape cierra (también sin soporte nativo de <dialog>)', () => {
    openLightbox(imgs, 0);
    key('Escape');
    return vi.waitFor(() => expect(dialog()).toBeNull());
  });

  it('con una sola imagen no hay botones de navegación', () => {
    openLightbox([imgs[0]!], 0);
    expect(dialog()!.querySelector('.lightbox__nav')).toBeNull();
  });

  it('una lista vacía no abre nada', () => {
    openLightbox([], 0);
    expect(dialog()).toBeNull();
  });

  it('al cerrar devuelve el foco al disparador indicado aunque activeElement sea body', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger); // sin enfocar: simula Safari/Firefox macOS
    openLightbox(imgs, 0, trigger);
    key('Escape');
    return vi.waitFor(() => {
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('los botones usan aria-disabled y conservan el foco en el extremo; las flechas siguen funcionando', () => {
    openLightbox(imgs, 1);
    const next = dialog()!.querySelector<HTMLButtonElement>('.lightbox__nav--next')!;
    const prev = dialog()!.querySelector<HTMLButtonElement>('.lightbox__nav--prev')!;
    expect(prev.getAttribute('aria-disabled')).toBe('false');
    next.focus();
    next.click();
    expect(img().getAttribute('src')).toBe('/c.jpg');
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(next.disabled).toBe(false);
    expect(document.activeElement).toBe(next);
    next.click(); // se ignora
    expect(img().getAttribute('src')).toBe('/c.jpg');
    key('ArrowLeft');
    expect(img().getAttribute('src')).toBe('/b.jpg');
  });

  describe('clic en el escenario', () => {
    const stageEvents = (down: [number, number], up: [number, number]) => {
      const stage = dialog()!.querySelector('.lightbox__stage')!;
      stage.dispatchEvent(new MouseEvent('pointerdown', { clientX: down[0], clientY: down[1], bubbles: true }));
      stage.dispatchEvent(new MouseEvent('pointerup', { clientX: up[0], clientY: up[1], bubbles: true }));
      stage.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };

    it('un arrastre de más de 10 px que acaba en el escenario no cierra', () => {
      openLightbox([imgs[0]!], 0);
      stageEvents([100, 100], [100, 130]);
      expect(dialog()).not.toBeNull();
    });

    it('un toque quieto en el escenario sí cierra', () => {
      openLightbox([imgs[0]!], 0);
      stageEvents([100, 100], [102, 101]);
      return vi.waitFor(() => expect(dialog()).toBeNull());
    });
  });

  describe('ruta nativa de dialog (showModal y close simulados, jsdom no los trae)', () => {
    let showModal: ReturnType<typeof vi.fn>;
    let closeSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
      showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
      // Como en el navegador: close() quita `open` y avisa con un evento close asíncrono.
      closeSpy = vi.fn(function (this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return;
        this.removeAttribute('open');
        queueMicrotask(() => this.dispatchEvent(new Event('close')));
      });
      Object.defineProperty(proto, 'showModal', { configurable: true, writable: true, value: showModal });
      Object.defineProperty(proto, 'close', { configurable: true, writable: true, value: closeSpy });
    });

    afterEach(() => {
      const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
      delete proto.showModal;
      delete proto.close;
    });

    it('abre con showModal()', () => {
      openLightbox(imgs, 0);
      expect(showModal).toHaveBeenCalledTimes(1);
      expect(dialog()!.open).toBe(true);
    });

    it('Escape y el boton cerrar llaman a close() y el dialogo desaparece', async () => {
      openLightbox(imgs, 0);
      key('Escape');
      expect(closeSpy).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => expect(dialog()).toBeNull());

      openLightbox(imgs, 0);
      dialog()!.querySelector<HTMLButtonElement>('.lightbox__close')!.click();
      expect(closeSpy).toHaveBeenCalledTimes(2);
      await vi.waitFor(() => expect(dialog()).toBeNull());
    });

    it('un cierre nativo (evento close, p. ej. Escape del navegador) limpia el dialogo y devuelve el foco', () => {
      const trigger = document.createElement('button');
      document.body.append(trigger);
      trigger.focus();
      openLightbox(imgs, 0);
      dialog()!.removeAttribute('open');
      dialog()!.dispatchEvent(new Event('close'));
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    it('devuelve el foco al disparador tras cerrar con Escape', async () => {
      const trigger = document.createElement('button');
      document.body.append(trigger);
      trigger.focus();
      openLightbox(imgs, 0);
      expect(document.activeElement).not.toBe(trigger);
      key('Escape');
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
      expect(dialog()).toBeNull();
    });
  });
});
