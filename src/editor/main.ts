import '../styles/fonts.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/layout.css';
import '../styles/effects.css';
import '../styles/app.css';
import '../styles/tiles.css';
import '../styles/blocks.css';
import '../styles/surprise.css';
import '../styles/album.css';
import './editor.css';

import { loadCalendar } from '../content/loader';
import type { CalendarConfig, DayContent } from '../content/types';
import { validateDay } from '../content/validate';
import { calendarDays, unlockInstant } from '../core/time';
import { h } from '../ui/dom';
import { applyEffectsPreference, applyTheme } from '../ui/theme';
import { createApi, type DayStatus, type DaySummary } from './api';
import { buildDayForm } from './block-forms';
import { cleanDay, emptyDay, groupErrors } from './content';
import { createErrorStore, debounce, mediaKindOf, type FormEnv, type MediaKind } from './form';
import { EDITOR_MARKER, MAX_UPLOAD_BYTES, compressImage, uploadFileName } from './media';
import { createPreview, resolveEditorMedia } from './preview';

const root = document.querySelector<HTMLElement>('#editor');
const KIND_LABEL: Record<MediaKind, string> = { image: 'una imagen', video: 'un video MP4', audio: 'un audio' };
const STATUS_TEXT: Record<DayStatus, string> = { published: 'publicado', draft: 'borrador', empty: 'vacío' };
const STATUS_DOT: Record<DayStatus, string> = { published: '●', draft: '◐', empty: '○' };
const pad = (n: number): string => String(n).padStart(2, '0');

async function start(target: HTMLElement): Promise<void> {
  target.dataset.marker = EDITOR_MARKER;
  applyEffectsPreference(false);

  let config: CalendarConfig;
  try {
    config = await loadCalendar();
  } catch (e) {
    target.replaceChildren(
      h('div', { class: 'ed-fatal' }, h('h1', {}, 'No se pudo cargar content/calendar.json'), h('p', {}, (e as Error).message), h('p', {}, 'Abre el editor con "npm run editor" desde la carpeta del proyecto.')),
    );
    return;
  }
  applyTheme(config);

  const api = createApi();
  let online = false;
  let summaries: DaySummary[] = [];
  try {
    summaries = await api.listDays();
    online = true;
  } catch {
    online = false;
  }

  /* --------------------------------------------------------------- estado -- */
  const errors = createErrorStore();
  const preview = createPreview(config);
  const inCalendar = new Set(calendarDays(config));
  let day = 1;
  let content: DayContent = emptyDay(1);
  let baseline = '';
  let dirty = false;
  let errorsActive = false;
  let busy = false;

  const snapshot = (): string => JSON.stringify(cleanDay(content));
  const validate = (): string[] => {
    const r = validateDay(cleanDay(content), { expectedDay: day });
    return r.ok ? [] : r.errors;
  };

  /* ------------------------------------------------------------ elementos -- */
  const toastHost = h('div', { class: 'ed-toasts', role: 'status', 'aria-live': 'polite' });
  function toast(message: string, type: 'ok' | 'error' = 'ok'): void {
    const el = h('p', { class: `ed-toast ${type === 'error' ? 'is-error' : 'is-ok'}`, role: type === 'error' ? 'alert' : undefined }, message);
    toastHost.append(el);
    setTimeout(() => el.remove(), type === 'error' ? 7000 : 3500);
  }

  const dayTitle = h('h1', { class: 'ed-bar__title' });
  const dirtyBadge = h('span', { class: 'ed-badge', hidden: true }, '● Cambios sin guardar');
  const notice = h('div', { class: 'ed-notice', role: 'status', hidden: true });
  const summary = h('div', { class: 'ed-summary', hidden: true });
  const formHost = h('div', { class: 'ed-formhost' });
  const dayList = h('ul', { class: 'ed-days' });

  const button = (text: string, click: () => void, cls = ''): HTMLButtonElement =>
    h('button', { type: 'button', class: `ed-btn ${cls}`.trim(), on: { click } }, text);
  const saveBtn = button('Guardar', () => void save(), 'ed-btn--primary');
  const validateBtn = button('Validar', () => runValidation(true));
  const exportBtn = button('Exportar JSON', () => exportJson());
  const importInput = h('input', { type: 'file', class: 'sr-only', accept: 'application/json,.json', tabindex: '-1', 'aria-hidden': 'true' });
  const importBtn = button('Importar JSON', () => importInput.click());
  const deleteBtn = button('Eliminar día', () => void removeDay(), 'ed-btn--danger');

  function syncChrome(): void {
    dirtyBadge.hidden = !dirty;
    dayTitle.textContent = `Día ${day}`;
    saveBtn.disabled = !online || busy;
    deleteBtn.disabled = !online || busy;
    for (const b of [saveBtn, deleteBtn]) b.title = online ? '' : 'Requiere abrir el editor con "npm run editor"';
    notice.hidden = online;
    if (!online) {
      notice.textContent =
        'No hay conexión con el servidor del editor: Guardar, Eliminar y Subir están desactivados. Puedes importar y exportar JSON. Para guardar en el proyecto, abre el editor con "npm run editor".';
    }
    saveBtn.textContent = content.published ? 'Guardar y publicar' : 'Guardar borrador';
  }

  function renderDayList(): void {
    dayList.replaceChildren(
      ...Array.from({ length: 25 }, (_, i) => i + 1).map((n) => {
        const s = summaries.find((x) => x.day === n) ?? { day: n, status: 'empty' as DayStatus };
        const date = new Intl.DateTimeFormat('es-NI', { timeZone: config.timezone, day: 'numeric', month: 'short' }).format(unlockInstant(n, config));
        const outside = !inCalendar.has(n);
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: `ed-day is-${s.status}${n === day ? ' is-current' : ''}${outside ? ' is-outside' : ''}`,
              'aria-current': n === day ? 'true' : undefined,
              'aria-label': `Día ${n}, ${STATUS_TEXT[s.status]}${s.title ? `, ${s.title}` : ''}, se desbloquea el ${date}${outside ? ' (fuera del calendario actual)' : ''}`,
              title: outside ? 'Este día no está activo en calendar.json' : undefined,
              on: { click: () => void selectDay(n) },
            },
            h('span', { class: 'ed-day__dot', 'aria-hidden': 'true' }, STATUS_DOT[s.status]),
            h('span', { class: 'ed-day__num' }, String(n)),
            h('span', { class: 'ed-day__info' }, h('span', { class: 'ed-day__title' }, s.title ?? STATUS_TEXT[s.status]), h('span', { class: 'ed-day__date' }, date)),
          ),
        );
      }),
    );
  }

  async function refreshList(): Promise<void> {
    if (online) {
      try {
        summaries = await api.listDays();
      } catch {
        /* se conserva la lista anterior */
      }
    }
    renderDayList();
  }

  /* ------------------------------------------------------------ validación -- */
  function showSummary(title: string, list: string[]): void {
    if (list.length === 0) {
      summary.hidden = true;
      summary.replaceChildren();
      return;
    }
    summary.hidden = false;
    summary.replaceChildren(
      h('strong', {}, title),
      h(
        'ul',
        {},
        ...list.map((line) => {
          const sep = line.indexOf(': ');
          const path = sep > 0 && /^[A-Za-z0-9_.[\]]+$/.test(line.slice(0, sep)) ? line.slice(0, sep) : '';
          const text = path ? `${path} — ${line.slice(sep + 2)}` : line;
          return h(
            'li',
            {},
            path
              ? h(
                  'button',
                  {
                    type: 'button',
                    class: 'ed-link',
                    on: {
                      click: () => {
                        const field = formHost.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`);
                        field?.scrollIntoView({ block: 'center' });
                        field?.focus();
                      },
                    },
                  },
                  text,
                )
              : text,
          );
        }),
      ),
    );
  }

  function runValidation(announce: boolean): string[] {
    const list = validate();
    errorsActive = true;
    errors.set(groupErrors(list));
    showSummary(`Hay ${list.length} ${list.length === 1 ? 'cosa por corregir' : 'cosas por corregir'}:`, list);
    if (announce) toast(list.length === 0 ? '✓ Todo en orden: el día es válido.' : `Hay ${list.length} ${list.length === 1 ? 'problema' : 'problemas'} (revisa los campos marcados).`, list.length === 0 ? 'ok' : 'error');
    return list;
  }

  /* ------------------------------------------------------------ formulario -- */
  const refreshPreview = debounce(() => {
    preview.update(cleanDay(content));
    if (errorsActive) {
      const list = validate();
      errors.set(groupErrors(list));
      showSummary(`Hay ${list.length} ${list.length === 1 ? 'cosa por corregir' : 'cosas por corregir'}:`, list);
    }
  }, 250);

  function changed(): void {
    dirty = snapshot() !== baseline;
    syncChrome();
    refreshPreview();
  }

  const env: FormEnv = {
    day: () => day,
    online: () => online,
    changed,
    errors,
    mediaUrl: resolveEditorMedia,
    async upload(file, kind) {
      if (!online) throw new Error('No hay conexión con el editor: abre "npm run editor" para subir archivos.');
      if (mediaKindOf(file.name) !== kind) throw new Error(`"${file.name}" no es ${KIND_LABEL[kind]} compatible.`);
      const blob = kind === 'image' ? await compressImage(file) : file;
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error(`"${file.name}" supera los 25 MB. Redúcelo o usa un enlace de YouTube.`);
      const saved = await api.uploadMedia(day, uploadFileName(file, blob), blob);
      toast(`Subido: ${saved}`);
      return saved;
    },
    listMedia: () => api.listMedia(day),
    toast,
  };

  function renderForm(): void {
    formHost.replaceChildren(buildDayForm(env, content, config.signature, inCalendar.has(day)));
    preview.update(cleanDay(content));
    syncChrome();
    renderDayList();
  }

  function setContent(next: DayContent, opts: { markDirty: boolean }): void {
    content = next;
    errorsActive = false;
    errors.set(new Map());
    showSummary('', []);
    baseline = opts.markDirty ? '' : snapshot();
    dirty = opts.markDirty;
    history.replaceState(null, '', `#${day}`);
    renderForm();
  }

  /* -------------------------------------------------------------- acciones -- */
  const discardOk = (): boolean => !dirty || confirm('Tienes cambios sin guardar. ¿Descartarlos?');

  async function selectDay(n: number): Promise<void> {
    if (n !== day && !discardOk()) return;
    day = n;
    let loaded: DayContent | null = null;
    if (online) {
      try {
        loaded = (await api.getDay(n)).content;
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    }
    setContent(loaded ?? emptyDay(n), { markDirty: false });
  }

  async function save(): Promise<void> {
    if (busy) return;
    // Borrador: se guarda aunque tenga avisos (el servidor aplica la misma regla). Publicar exige un día válido.
    const list = runValidation(false);
    if (content.published && list.length > 0) {
      toast(`No se publicó: hay ${list.length} ${list.length === 1 ? 'problema' : 'problemas'} por corregir.`, 'error');
      return;
    }
    busy = true;
    syncChrome();
    try {
      const result = await api.saveDay(day, cleanDay(content));
      if (!result.ok) {
        errors.set(groupErrors(result.errors));
        showSummary('El servidor encontró problemas:', result.errors);
        toast('No se guardó: revisa los campos marcados.', 'error');
        return;
      }
      baseline = snapshot();
      dirty = false;
      const w = result.warnings;
      if (w.length > 0) {
        errors.set(groupErrors(w));
        showSummary(result.status === 'draft' ? 'Borrador guardado con avisos (no impiden guardarlo, pero habrá que resolverlos para publicar):' : 'Publicado, pero revisa:', w);
      } else showSummary('', []);
      const note = w.length > 0 ? ` con ${w.length} ${w.length === 1 ? 'aviso' : 'avisos'}` : '';
      toast(result.status === 'published' ? `✓ Día ${day} publicado${result.moved.length ? ` (${result.moved.length} archivo(s) movidos a content/media)` : ''}${note}.` : `✓ Borrador del día ${day} guardado${note}.`);
      await refreshList();
    } catch (e) {
      toast(`No se pudo guardar: ${(e as Error).message}`, 'error');
    } finally {
      busy = false;
      syncChrome();
    }
  }

  async function removeDay(): Promise<void> {
    const status = summaries.find((s) => s.day === day)?.status ?? 'empty';
    const what = status === 'empty' ? 'Se vaciará el formulario' : `Se borrará ${status === 'published' ? 'el día publicado' : 'el borrador'} (los archivos de multimedia no se tocan)`;
    if (!confirm(`¿Eliminar el día ${day}? ${what}. No se puede deshacer.`)) return;
    try {
      await api.deleteDay(day);
      dirty = false;
      setContent(emptyDay(day), { markDirty: false });
      await refreshList();
      toast(`Día ${day} eliminado.`);
    } catch (e) {
      toast(`No se pudo eliminar: ${(e as Error).message}`, 'error');
    }
  }

  function exportJson(): void {
    const list = runValidation(false);
    if (list.length > 0) {
      toast('No se exportó: corrige primero lo marcado.', 'error');
      return;
    }
    const blob = new Blob([JSON.stringify(cleanDay(content), null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: `day-${pad(day)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      toast('El archivo no es un JSON válido.', 'error');
      return;
    }
    const r = validateDay(raw);
    if (!r.ok) {
      showSummary(`"${file.name}" no es un día válido:`, r.errors);
      toast('No se importó: el archivo tiene problemas.', 'error');
      return;
    }
    const imported = structuredClone(r.value);
    if (imported.day !== day) {
      if (!confirm(`El archivo es del día ${imported.day}, pero estás editando el día ${day}. ¿Cargarlo aquí como día ${day}?`)) return;
      imported.day = day;
    } else if (!discardOk()) return;
    setContent(imported, { markDirty: true });
    toast(`Importado "${file.name}". Revisa y guarda cuando estés listo.`);
  });

  window.addEventListener('beforeunload', (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = '';
  });

  /* ---------------------------------------------------------------- montaje -- */
  const bar = h(
    'header',
    { class: 'ed-bar' },
    h('div', { class: 'ed-bar__id' }, h('span', { class: 'ed-bar__brand' }, 'Editor · ', config.title), dayTitle, dirtyBadge),
    h('div', { class: 'ed-bar__actions' }, saveBtn, validateBtn, exportBtn, importBtn, deleteBtn, importInput),
  );
  const left = h('nav', { class: 'ed-col ed-col--days', 'aria-label': 'Días' }, h('h2', { class: 'ed-col__title' }, 'Días'), dayList);
  const center = h('main', { class: 'ed-col ed-col--form' }, notice, summary, formHost);
  const right = h(
    'aside',
    { class: 'ed-col ed-col--preview', 'aria-label': 'Vista previa' },
    h('h2', { class: 'ed-col__title' }, 'Vista previa'),
    h('p', { class: 'ed-hint' }, 'Así se verá la casilla abierta y la sorpresa en el teléfono.'),
    preview.tileHost,
    preview.phone,
  );
  target.replaceChildren(bar, h('div', { class: 'ed-layout' }, left, center, right), toastHost);

  const fromHash = Number(location.hash.slice(1));
  const first = Number.isInteger(fromHash) && fromHash >= 1 && fromHash <= 25 ? fromHash : (summaries.find((s) => s.status !== 'empty')?.day ?? 1);
  syncChrome();
  renderDayList();
  await selectDay(first);
}

if (root) void start(root);
