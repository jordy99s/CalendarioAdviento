# Nuestro diciembre — Plan de implementación

> **Para agentes ejecutores:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).
> **Modelo:** la planificación y la revisión las hace Opus (sesión principal); cada tarea la implementa un subagente con **Sonnet**.
> **Commits:** los subagentes **no hacen commit**. La sesión principal revisa cada tarea y hace el commit al cerrar cada ola (evita choques de `git index.lock` entre agentes en paralelo).

**Objetivo:** un calendario de adviento romántico, 100 % estático, en GitHub Pages, con 24 (o 25) sorpresas que se desbloquean por fecha en America/Managua, contenido en JSON publicado de forma progresiva, editor visual local y despliegue automático.

**Arquitectura:** Vite + TypeScript sin framework. El dominio puro (fechas, estados, validación, Markdown, YouTube, almacenamiento) vive en módulos sin DOM y con pruebas unitarias. Un plugin de Vite sirve `content/` en desarrollo y, en el build, emite a `dist/content/` **solo** los días publicados cuya fecha ya llegó (más 1 día de margen) junto con la multimedia que esos días referencian; un workflow programado redepliega cada medianoche de Managua. El editor y el simulador solo existen en el servidor de desarrollo.

**Stack:** Vite 6, TypeScript 5.8, Vitest 3 + jsdom, Playwright, tsx, @fontsource (Cormorant Garamond, Nunito, Caveat), GitHub Actions + GitHub Pages.

**Spec:** `docs/spec.md`

## Restricciones globales

- Node local es **20.13.1** → usar `vite@^6.3` (Vite 7 exige Node ≥ 20.19), `vitest@^3.2`, `jsdom@^26`, `typescript@~5.8`, `tsx@^4`, `@playwright/test@^1.53`, `@types/node@^20`. CI usa Node 22.
- Dependencias de runtime: solo `@fontsource/cormorant-garamond`, `@fontsource/nunito`, `@fontsource/caveat`. Nada más sin justificarlo en la revisión. Sin librería de Markdown: renderizador propio (Tarea 2).
- Sin backend, sin servicios externos, sin analítica, sin service worker, sin Google Fonts CDN (las fuentes se empaquetan).
- `base: './'` en Vite y rutas por hash (`#/`, `#/album`) → funciona en `https://USUARIO.github.io/REPO/` sin conocer el nombre del repo.
- Todo texto visible sale de `content/calendar.json`, excepto etiquetas de interfaz menores (por ejemplo "Álbum", "Cerrar"), que viven en `src/ui/strings.ts`.
- Idioma de la interfaz: español. Fechas con `Intl` en `es-NI` y la zona horaria configurada.
- Zona horaria por defecto `America/Managua` (UTC−6, sin horario de verano). Hora de desbloqueo `00:00`.
- Clave de LocalStorage: `nuestro-diciembre:{calendarId}:v1`.
- Rama principal `main`. Los borradores viven en `drafts/` (en `.gitignore`).
- Marcadores de exclusión: todo módulo solo-desarrollo exporta y usa la constante `'__ND_DEV_TOOLS__'`; el editor usa `'__ND_EDITOR__'`. `tools/verify-dist.ts` falla si aparecen en `dist/`.
- Accesibilidad: objetivos táctiles ≥ 44×44 px, `<dialog>` nativo para modales, Escape cierra, el foco vuelve al disparador, `prefers-reduced-motion` y preferencia propia "efectos" respetadas.
- Contraste: el dorado `#D4AF77` y el rosa `#E8B4B8` son **solo decorativos**; el texto sobre crema usa `--ink #4A1F2D` o `--wine #782D45`.
- No inventar nombres, fotos, fechas ni hechos de la pareja. Los textos provisionales van entre corchetes (`[Tu firma]`) y `validate:content` avisa si quedan.

## Foco de revisión

Casos que el spec implica y que ninguna tarea ejercitaría por defecto. Cada uno tiene su prueba en la tarea indicada.

1. **El teléfono de ella está en otra zona horaria o con la hora mal configurada en otra zona** → el desbloqueo sigue la hora de Managua. Prueba en Tarea 3 (`unlockInstant` con zonas distintas) y E2E en Tarea 12 (`timezoneId: 'Europe/Madrid'`).
2. **Navegador interno de WhatsApp/Instagram o Safari privado que bloquea LocalStorage** → la app funciona, el progreso vive en memoria y se muestra un aviso discreto. Pruebas en Tarea 4 (almacenamiento que lanza `SecurityError`) y Tarea 8 (aviso visible).
3. **Un día está en el manifiesto pero su JSON da 404 o está corrupto** → el modal muestra un mensaje de error amable con "Reintentar" y la casilla no se marca como abierta. Prueba en Tarea 9.
4. **Llega la medianoche con la página abierta o el teléfono dormido** (temporizadores congelados) → se recalcula en cada tic y en `visibilitychange`. Pruebas en Tarea 8 (temporizadores falsos) y Tarea 12 (`page.clock`).
5. **LocalStorage manipulado** con un día futuro marcado como abierto, o con claves basura → el día sigue bloqueado y no suma progreso. Pruebas en Tarea 3 (`getDayState`) y Tarea 12.

---

## Estructura de archivos

```
CalendarioAdviento/
├─ index.html                      # app pública (única entrada del build)
├─ editor.html                     # editor (solo dev; NO es entrada del build)
├─ vite.config.ts
├─ tsconfig.json  vitest.config.ts  playwright.config.ts
├─ package.json   .gitignore   README.md
├─ .github/workflows/deploy.yml
├─ content/
│  ├─ calendar.json                # configuración central
│  ├─ days/                        # day-01.json … publicados (vacío al inicio, .gitkeep)
│  ├─ media/                       # media/day-01/… y media/music/… (solo publicada)
│  └─ demo/                        # demo: day-01..06.json + demo/media/** (solo dev)
├─ drafts/                         # (gitignored) day-XX.json + media/day-XX/** borradores
├─ docs/  spec.md  guia-publicar-sorpresa.md  superpowers/plans/…
├─ tools/                          # Node: build, validación, editor API
│  ├─ content/pipeline.ts
│  ├─ vite-content-plugin.ts
│  ├─ vite-editor-plugin.ts
│  ├─ validate-content.ts  verify-dist.ts  build-e2e.ts  generate-demo-media.ts
├─ src/
│  ├─ main.ts                      # arranque de la app
│  ├─ content/  types.ts validate.ts block-schema.ts markdown.ts url.ts youtube.ts loader.ts
│  ├─ core/     time.ts state.ts storage.ts clock.ts scheduler.ts messages.ts
│  ├─ blocks/   registry.ts text.ts image.ts gallery.ts youtube.ts video.ts audio.ts letter.ts quote.ts link.ts
│  ├─ ui/       dom.ts strings.ts theme.ts app.ts welcome.ts calendar-view.ts tile.ts progress.ts
│  │            countdown.ts toast.ts modal.ts surprise-view.ts opening.ts lightbox.ts album.ts
│  │            celebration.ts music.ts effects.ts router.ts icons.ts
│  ├─ styles/   tokens.css base.css layout.css tiles.css surprise.css blocks.css effects.css album.css
│  ├─ dev/      sim-panel.ts sim-panel.css          # solo dev
│  └─ editor/   main.ts api.ts form.ts block-forms.ts media.ts preview.ts editor.css
└─ tests/
   ├─ unit/*.test.ts
   ├─ fixtures/content/…           # contenido de prueba para E2E
   └─ e2e/*.spec.ts
```

**Ruta de multimedia (desviación justificada del spec §11):** el spec sugiere `assets/images/`. Se usa `content/media/day-XX/` porque así el build puede copiar **solo** la multimedia de los días ya desbloqueados (requisito §11: "no incluir imágenes de futuras sorpresas"). En los JSON las rutas son relativas a `content/`: `"media/day-01/portada.jpg"`.

## Olas de ejecución

| Ola | Tareas (en paralelo dentro de la ola) | Depende de |
|-----|------|-----|
| 1 | T1 Andamiaje | — |
| 2 | T2 Contenido puro · T3 Fechas y estados · T4 Almacenamiento · T6 Sistema visual | T1 |
| 3 | T5 Pipeline de contenido · T7 Bloques | T2 (T7 también T6) |
| 4 | T8 Shell de la app y calendario | T3 T4 T5 T7 |
| 5 | T9 Apertura, álbum, final, música | T8 |
| 6 | T10 Simulador + demo · T11 Editor visual | T9 |
| 7 | T12 E2E + CI/CD · T13 Documentación | T10 T11 |
| 8 | T14 Verificación final (Opus) | todo |

Regla para el paralelismo: solo T1 modifica `package.json`. Si una tarea necesita otra dependencia, se detiene y lo informa.

---

### Tarea 1: Andamiaje del proyecto

**Archivos:**
- Crear: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `.gitattributes`, `index.html`, `src/main.ts` (mínimo), `content/calendar.json`, `content/days/.gitkeep`, `content/media/.gitkeep`, `tests/unit/smoke.test.ts`

**Interfaces:**
- Produce: los scripts npm de abajo (las tareas siguientes los usan tal cual).

- [ ] **Paso 1: rama principal.** El repositorio está en `master` sin commits: `git symbolic-ref HEAD refs/heads/main`.
- [ ] **Paso 2: `package.json`** con `"type": "module"`, `"private": true`, `"engines": {"node": ">=20.13"}` y los scripts:

```json
{
  "dev": "vite",
  "editor": "vite --open /editor.html",
  "build": "vite build",
  "preview": "vite preview",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "validate:content": "tsx tools/validate-content.ts",
  "verify:dist": "tsx tools/verify-dist.ts",
  "demo:media": "tsx tools/generate-demo-media.ts",
  "check": "npm run validate:content && npm run typecheck && npm test && npm run build && npm run verify:dist"
}
```
Instalar devDependencies (versiones de las restricciones globales) y las 3 `@fontsource`. Ejecutar `npx playwright install chromium`.

- [ ] **Paso 3: `tsconfig.json`**: `target ES2022`, `module ESNext`, `moduleResolution Bundler`, `strict`, `noUncheckedIndexedAccess`, `lib ["ES2022","DOM","DOM.Iterable"]`, `types ["vite/client","node"]`, `include ["src","tools","tests","*.ts"]`, `noEmit`, `resolveJsonModule`, `allowImportingTsExtensions false`.
- [ ] **Paso 4: `vite.config.ts`**: `base: './'`, `build.assetsDir: '_app'`, `build.outDir: process.env.OUT_DIR ?? 'dist'`, `build.rollupOptions.input: 'index.html'` (explícito, así `editor.html` nunca entra al build), `server.host: 'localhost'`. Deja el array `plugins: []` con el comentario `// T5: contentPlugin, T11: editorPlugin`.
- [ ] **Paso 5: `vitest.config.ts`**: `test.include ['tests/unit/**/*.test.ts']`, `environment 'node'` (los tests de DOM ponen `// @vitest-environment jsdom`).
- [ ] **Paso 6: `.gitignore`**: `node_modules/ dist/ dist-e2e/ drafts/ test-results/ playwright-report/ .DS_Store *.local`. `.gitattributes`: `* text=auto eol=lf`, y como binarios `*.jpg *.jpeg *.png *.webp *.mp4 *.mp3 *.m4a *.wav *.ogg`.
- [ ] **Paso 7: `index.html`**: `lang="es"`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<meta name="robots" content="noindex, nofollow">`, `<meta name="theme-color" content="#782D45">`, `<title>Nuestro diciembre</title>`, favicon SVG en línea (corazón borgoña, data URI), `<main id="app" aria-live="polite"></main>`, `<script type="module" src="/src/main.ts">`.
- [ ] **Paso 8: `content/calendar.json`** con estos valores exactos (el esquema lo define la Tarea 2):

```json
{
  "id": "nuestro-diciembre-2026",
  "title": "Nuestro diciembre",
  "subtitle": "Una pequeña sorpresa para cada día de diciembre",
  "herName": "mi amor",
  "signature": "[Tu firma]",
  "year": 2026, "month": 12, "startDay": 1, "endDay": 24, "enableDay25": false,
  "timezone": "America/Managua", "unlockTime": "00:00",
  "order": "chronological",
  "buildLookaheadDays": 1,
  "welcome": {
    "title": "Nuestro diciembre",
    "subtitle": "24 días, 24 pequeñas razones para recordarte lo especial que eres para mí.",
    "paragraphs": [
      "Cada día de diciembre encontrarás una pequeña sorpresa que he preparado pensando en ti. Algunas serán recuerdos, otras palabras que quizás no te digo lo suficiente, y otras simplemente pequeños motivos para hacerte sonreír.",
      "Espero que disfrutes descubriéndolas tanto como yo disfruto preparándolas para ti."
    ],
    "signoff": "Con todo mi amor.",
    "button": "Comenzar nuestra historia"
  },
  "messages": {
    "locked": ["Un poquito de paciencia, mi amor.", "Las cosas bonitas también merecen ser esperadas.", "Todavía no es momento de descubrir esta sorpresa.", "Prometo que la espera valdrá la pena."],
    "pending": ["Estoy preparando algo especial para ti. Vuelve un poquito más tarde."],
    "available": ["¡Ábreme, amor!"],
    "secondary": ["Cada día de diciembre es una excusa más para pensar en ti.", "Lo mejor de este diciembre es compartirlo contigo.", "Hoy también te elijo a ti."],
    "beforeStart": "Nuestro diciembre está a punto de comenzar…",
    "afterEnd": "Diciembre terminó, pero cada sorpresa sigue aquí para ti.",
    "allOpened": { "title": "Descubriste todas nuestras sorpresas", "message": "[Escribe aquí tu mensaje final]" },
    "christmas": "¡Feliz Navidad, mi amor!"
  },
  "music": { "src": null, "title": "" },
  "effects": { "snow": true, "lights": true, "particles": true },
  "theme": { "colors": { "rose": "#E8B4B8", "blush": "#F8E1E7", "wine": "#782D45", "red": "#C7435D", "cream": "#FFF5E9", "gold": "#D4AF77" } }
}
```

- [ ] **Paso 9: `src/main.ts`** mínimo (`document.querySelector('#app')!.textContent = 'Nuestro diciembre'`) y `tests/unit/smoke.test.ts` (`expect(1 + 1).toBe(2)`).
- [ ] **Paso 10: verificar.** `npm run typecheck && npm test && npm run build` termina con código 0 y existe `dist/index.html` (sin `dist/editor.html`).

---

### Tarea 2: Modelo de contenido, validación, Markdown, URLs y YouTube (puro, TDD)

**Archivos:**
- Crear: `src/content/types.ts`, `src/content/url.ts`, `src/content/youtube.ts`, `src/content/markdown.ts`, `src/content/block-schema.ts`, `src/content/validate.ts`
- Pruebas: `tests/unit/url.test.ts`, `tests/unit/youtube.test.ts`, `tests/unit/markdown.test.ts`, `tests/unit/validate.test.ts`

**Interfaces — Produce (`src/content/types.ts`, exacto):**

```ts
export interface ThemeColors { rose: string; blush: string; wine: string; red: string; cream: string; gold: string }
export interface CalendarConfig {
  id: string; title: string; subtitle: string; herName: string; signature: string;
  year: number; month: number; startDay: number; endDay: number; enableDay25: boolean;
  timezone: string; unlockTime: string;            // "HH:MM"
  order: 'chronological' | number[];
  buildLookaheadDays: number;
  welcome: { title: string; subtitle: string; paragraphs: string[]; signoff: string; button: string };
  messages: {
    locked: string[]; pending: string[]; available: string[]; secondary: string[];
    beforeStart: string; afterEnd: string; christmas: string;
    allOpened: { title: string; message: string };
  };
  music: { src: string | null; title: string };
  effects: { snow: boolean; lights: boolean; particles: boolean };
  theme: { colors: ThemeColors };
}
export interface MediaImage { src: string; alt?: string; caption?: string }
export type Block =
  | { type: 'text'; content: string; style?: 'normal' | 'dedication' }
  | ({ type: 'image' } & MediaImage)
  | { type: 'gallery'; images: MediaImage[]; caption?: string }
  | { type: 'youtube'; url: string; title?: string; caption?: string }
  | { type: 'video'; src: string; poster?: string; caption?: string }
  | { type: 'audio'; src: string; title?: string; caption?: string }
  | { type: 'letter'; greeting?: string; content: string; signature?: string; blocks?: Block[] }
  | { type: 'quote'; text: string; author?: string }
  | { type: 'link'; url: string; label: string; description?: string };
export type BlockType = Block['type'];
export interface DayContent {
  day: number; published: boolean; title: string; subtitle?: string;
  cover?: string; preview?: string; blocks: Block[]; signature?: string;
}
export interface ManifestEntry { day: number; file: string; version: string; title: string; subtitle?: string; cover?: string; preview?: string }
export interface Manifest { calendarId: string; generatedAt: string; days: ManifestEntry[] }
export type ValidationResult<T> = { ok: true; value: T; errors: [] ; warnings: string[] } | { ok: false; errors: string[]; warnings: string[] };
```

**Interfaces — Produce (funciones):**
- `url.ts`: `safeExternalUrl(raw: string): string | null` (solo `https:` y `http:`, devuelve `URL.href`); `isSafeMediaPath(raw: string): boolean` (relativa que empieza con `media/`, sin `..`, sin `\`, sin `//`, sin esquema; **o** una URL `https:`); `escapeHtml(s: string): string`.
- `youtube.ts`: `parseYouTubeId(raw: string): string | null`; `youtubeEmbedUrl(id: string): string` → `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`; `youtubeWatchUrl(id)` → `https://www.youtube.com/watch?v=${id}`; `youtubeThumbnailUrl(id)` → `https://i.ytimg.com/vi/${id}/hqdefault.jpg`.
- `markdown.ts`: `renderMarkdown(src: string): string` — escapa TODO el HTML primero y después aplica: párrafos (línea en blanco), `\n` → `<br>`, `**negrita**`, `*cursiva*` y `_cursiva_`, listas con `- `, `> ` cita, `[texto](url)` solo si `safeExternalUrl` acepta la URL (con `target="_blank" rel="noopener noreferrer"`; si no, queda el texto plano).
- `block-schema.ts`: `interface FieldSpec { key: string; label: string; kind: 'text'|'textarea'|'markdown'|'url'|'youtube'|'image'|'video'|'audio'|'image-list'|'select'|'blocks'; required?: boolean; options?: string[]; help?: string }`; `interface BlockSchema { type: BlockType; label: string; icon: string; fields: FieldSpec[]; create(): Block; validate(raw: Record<string, unknown>, path: string): string[] }`; `export const blockSchemas: Record<BlockType, BlockSchema>`. Etiquetas en español: Texto, Imagen, Galería, Video de YouTube, Video, Audio, Carta de amor, Cita, Enlace. **Agregar un tipo nuevo = una entrada aquí + un renderer en `src/blocks/`.**
- `validate.ts`: `validateCalendar(raw: unknown): ValidationResult<CalendarConfig>`; `validateDay(raw: unknown, opts?: { expectedDay?: number; maxDay?: number }): ValidationResult<DayContent>`; `findPlaceholders(value: unknown): string[]` (rutas de strings que contienen `[` … `]`, para avisos).

Reglas de validación: `day` entero en 1..`maxDay` (25 por defecto); `title` no vacío; `blocks` es un array (puede estar vacío solo si `published` es false); cada `src`/`cover`/`poster` cumple `isSafeMediaPath`; `youtube.url` pasa `parseYouTubeId`; `link.url` pasa `safeExternalUrl`; `letter.blocks` no admite otra `letter`; tipo desconocido → error `blocks[i].type: tipo de bloque desconocido "x"`. Calendario: `timezone` válida (`Intl.DateTimeFormat(undefined, {timeZone})` no lanza), `unlockTime` coincide con `/^([01]\d|2[0-3]):[0-5]\d$/`, `1 ≤ startDay ≤ endDay ≤ 24`, `order` es `"chronological"` o una permutación exacta de los días del calendario, los colores coinciden con `/^#[0-9a-fA-F]{6}$/`. Los mensajes de error van en español con la ruta (`blocks[2].url: …`).

- [ ] **Paso 1: escribir las pruebas que fallan.** Casos mínimos:
  - youtube: `parseYouTubeId` devuelve `'dQw4w9WgXcQ'` para `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s`, `https://youtu.be/dQw4w9WgXcQ?si=x`, `https://www.youtube.com/shorts/dQw4w9WgXcQ`, `https://m.youtube.com/watch?v=dQw4w9WgXcQ`, `https://www.youtube.com/embed/dQw4w9WgXcQ`, `https://music.youtube.com/watch?v=dQw4w9WgXcQ`; y `null` para `https://vimeo.com/123`, `https://www.youtube.com/watch?v=short`, `javascript:alert(1)`, `''`, `https://evil.com/watch?v=dQw4w9WgXcQ`.
  - markdown: `renderMarkdown('<img src=x onerror=alert(1)>')` no contiene `<img`; `renderMarkdown('**hola**')` contiene `<strong>hola</strong>`; `renderMarkdown('[x](javascript:alert(1))')` no contiene `href`; `renderMarkdown('[x](https://a.com)')` contiene `href="https://a.com/"` y `rel="noopener noreferrer"`; dos párrafos → dos `<p>`; `- a\n- b` → `<ul>` con 2 `<li>`.
  - url: `isSafeMediaPath('media/day-01/a.jpg')` es true; es false para `'../x.jpg'`, `'/etc/passwd'`, `'media/../../x'`, `'http://x.com/a.jpg'`, `'data:image/png;base64,AA'`; es true para `'https://x.com/a.jpg'`.
  - validate: el JSON de ejemplo del spec §11 con rutas `media/…` es válido; `validateDay({...ej, day: 26})` falla; YouTube inválido falla con un error que contiene `blocks[2].url`; tipo desconocido falla; `content/calendar.json` (leído con `fs`) es válido; `order` con un día repetido falla; `timezone: 'Mars/Base'` falla; `findPlaceholders(calendar)` incluye `signature`.
- [ ] **Paso 2:** `npx vitest run tests/unit/{url,youtube,markdown,validate}.test.ts` → FALLA (módulos inexistentes).
- [ ] **Paso 3:** implementar los 6 módulos con las firmas de arriba.
- [ ] **Paso 4:** las mismas pruebas → PASAN; `npm run typecheck` → 0 errores.

---

### Tarea 3: Motor de fechas y estados (puro, TDD)

**Archivos:**
- Crear: `src/core/time.ts`, `src/core/state.ts`, `src/core/clock.ts`
- Pruebas: `tests/unit/time.test.ts`, `tests/unit/state.test.ts`

**Interfaces:**
- Consume: `CalendarConfig` (T2).
- Produce:
  - `time.ts`: `getZonedParts(instant: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; second: number }`; `zonedDateTimeToInstant(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date`; `calendarDays(config): number[]` (de `startDay` a `lastDay`, con `lastDay = enableDay25 ? 25 : endDay`); `lastDay(config): number`; `unlockInstant(day: number, config): Date`; `isUnlocked(day, now: Date, config): boolean`; `calendarPhase(now, config): 'before' | 'active' | 'after'` (`before` si `now < unlockInstant(startDay)`; `after` si `now ≥ unlockInstant(lastDay) + 24 h`); `nextUnlockInstant(now, config): Date | null`; `splitDuration(ms: number): { days: number; hours: number; minutes: number; seconds: number }` (negativos → todo en 0); `formatLongDate(now, config): string` (`Intl` `es-NI`, `weekday long, day numeric, month long`, en la zona configurada, por ejemplo "martes, 1 de diciembre").
  - `state.ts`: `type DayState = 'locked' | 'available' | 'opened' | 'pending'`; `interface StateContext { now: Date; config: CalendarConfig; published: ReadonlySet<number>; opened: ReadonlySet<number> }`; `getDayState(day: number, ctx: StateContext): DayState`; `countDiscovered(ctx): number`; `totalDays(config): number`; `orderedDays(config): number[]`.
  - `clock.ts`: `export const clock = { now: (): Date => new Date() }` (el simulador reemplaza `clock.now` en desarrollo).

Algoritmo de `zonedDateTimeToInstant` (no lo determina la firma): `guess = Date.UTC(y, m-1, d, h, min)`; `offset = asUTC(getZonedParts(new Date(guess), tz)) - guess`; `t = guess - offset`; repetir una vez con `t` para cubrir cambios de horario; devolver `new Date(t)`.

Regla de `getDayState` (orden estricto): `!isUnlocked` → `locked` (aunque esté en `opened`); `!published.has(day)` → `pending`; `opened.has(day)` → `opened`; si no → `available`. `countDiscovered` cuenta los días que están a la vez desbloqueados, publicados y abiertos.

- [ ] **Paso 1: pruebas que fallan** con estos valores exactos (config = `content/calendar.json`):
  - `unlockInstant(1)` → `2026-12-01T06:00:00.000Z`; `unlockInstant(24)` → `2026-12-24T06:00:00.000Z`.
  - `isUnlocked(1, 2026-12-01T05:59:59.999Z)` es false; con `06:00:00.000Z` es true.
  - Con `unlockTime: '07:30'` → `unlockInstant(1)` = `2026-12-01T13:30:00.000Z`.
  - Con `timezone: 'Europe/Madrid'` → `unlockInstant(1)` = `2026-11-30T23:00:00.000Z`.
  - `calendarPhase(2026-11-30T16:00Z)` = `before`; `(2026-12-10T12:00Z)` = `active`; `(2026-12-25T05:59Z)` = `active`; `(2026-12-25T06:00Z)` = `after`; con `enableDay25: true`, `(2026-12-25T06:00Z)` = `active`.
  - `nextUnlockInstant(2026-12-03T10:00Z)` = `2026-12-04T06:00Z`; `nextUnlockInstant(2026-11-20T00:00Z)` = `2026-12-01T06:00Z`; `nextUnlockInstant(2026-12-24T07:00Z)` = `null`.
  - `splitDuration(90061000)` = `{days:1,hours:1,minutes:1,seconds:1}`.
  - `getDayState`: en `2026-12-03T12:00Z` con published `{1,2,4}` y opened `{1,10}` → día 1 `opened`, 2 `available`, 3 `pending`, 4 `locked`, 10 `locked` (manipulado). `countDiscovered` = 1.
  - `orderedDays` con `order: [3,1,2,…]` respeta ese orden; `"chronological"` → 1..24; `calendarDays` con `enableDay25` → 25 elementos.
  - Las pruebas corren también con `process.env.TZ = 'Asia/Tokyo'` (bloque `describe` que lo cambia y lo restaura) y dan los mismos resultados.
- [ ] **Paso 2:** ejecutar → FALLA.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar → PASAN; `npm run typecheck` sin errores.

---

### Tarea 4: Persistencia del progreso (puro, TDD)

**Archivos:**
- Crear: `src/core/storage.ts`
- Prueba: `tests/unit/storage.test.ts`

**Interfaces — Produce:**

```ts
export interface ProgressData {
  version: 1;
  opened: Record<string, string>;   // "3" -> ISO de descubrimiento
  introSeen: boolean; celebrated: boolean;
  prefs: { music: boolean; effects: boolean };
  visits: number;
}
export function storageKey(calendarId: string): string;              // `nuestro-diciembre:${id}:v1`
export function createProgressStore(calendarId: string, storage?: Storage | null): ProgressStore;
export interface ProgressStore {
  readonly persistent: boolean;               // false si LocalStorage no está disponible
  get(): Readonly<ProgressData>;
  openedDays(): Set<number>;
  openedAt(day: number): Date | null;
  markOpened(day: number, at: Date): void;    // conserva la primera fecha si ya existía
  setIntroSeen(v: boolean): void;
  setCelebrated(v: boolean): void;
  setPref(key: 'music' | 'effects', v: boolean): void;
  registerVisit(): number;                    // incrementa y devuelve visits
  reset(): void;
  subscribe(fn: (d: Readonly<ProgressData>) => void): () => void;
}
```
`storage` por defecto: `globalThis.localStorage`, envuelto en try/catch (acceder a la propiedad ya puede lanzar). Valores por defecto: `prefs.effects = true`, `prefs.music = false`.

- [ ] **Paso 1: pruebas que fallan** (con un `Storage` falso en memoria):
  - Sin datos → valores por defecto, `persistent === true`.
  - `markOpened(3, d1)`, después `markOpened(3, d2)` → `openedAt(3)` = d1; un store nuevo sobre el mismo storage ve el día 3 abierto.
  - JSON corrupto (`'{nope'`) → valores por defecto, y el texto original se copia en `storageKey(id) + ':corrupt'`.
  - Claves de `opened` fuera de 1..25, no numéricas o con fechas inválidas se descartan al cargar; `prefs` faltante se completa con los valores por defecto.
  - Un storage cuyo `getItem` y `setItem` lanzan `DOMException('SecurityError')` → `persistent === false` y `markOpened` funciona en memoria sin lanzar.
  - `setItem` que lanza `QuotaExceededError` después de cargar → no lanza y `persistent` pasa a false.
  - `reset()` borra la clave; `subscribe` se notifica en cada cambio.
  - Dos calendarios con id distinto no comparten datos.
- [ ] **Paso 2:** ejecutar → FALLA. **Paso 3:** implementar. **Paso 4:** PASAN y typecheck sin errores.

---

### Tarea 5: Pipeline de contenido (Node) y plugin de Vite de contenido

**Archivos:**
- Crear: `tools/content/pipeline.ts`, `tools/vite-content-plugin.ts`, `tools/validate-content.ts`, `tools/verify-dist.ts`, `src/content/loader.ts`
- Modificar: `vite.config.ts` (registrar `contentPlugin()`)
- Pruebas: `tests/unit/pipeline.test.ts`, `tests/unit/verify-dist.test.ts`, `tests/unit/loader.test.ts`

**Interfaces:**
- Consume: `validateCalendar`, `validateDay`, `findPlaceholders` (T2); `unlockInstant`, `calendarDays` (T3).
- Produce (`tools/content/pipeline.ts`):
  - `type IncludeMode = 'unlocked' | 'all'`
  - `loadCalendarConfig(contentDir: string): CalendarConfig` (lanza `ContentValidationError` con la lista de errores)
  - `loadDayFiles(dir: string): Array<{ file: string; day: DayContent | null; errors: string[] }>` (lee `day-XX.json`; si la carpeta no existe → `[]`)
  - `selectDaysForBuild(days: DayContent[], config, now: Date, include: IncludeMode): DayContent[]` → `published === true` y (`include === 'all'` o `unlockInstant(day) ≤ now + buildLookaheadDays × 24 h`), ordenados por día
  - `collectMediaPaths(day: DayContent): string[]` (cover, src, poster, images[], bloques anidados de la carta; solo rutas `media/…`, sin duplicados)
  - `buildManifest(days: DayContent[], config, now: Date): Manifest` (`file = "days/day-XX.json"`; `version` = primeros 10 hex de sha1 del JSON del día)
  - `validateContentDir(contentDir: string, opts?: { mediaDirs?: string[] }): { errors: string[]; warnings: string[] }` (calendario válido; cada día válido; el nombre del archivo coincide con `day`; no hay días duplicados; cada media referenciada existe en `contentDir`; avisos de `findPlaceholders`)
  - `emitContent(opts: { contentDir: string; outDir: string; include: IncludeMode; now: Date }): { days: number[]; media: string[] }` (escribe `outDir/content/calendar.json`, `manifest.json`, `days/*.json` y copia la multimedia referenciada por esos días y por `config.music.src`)
- Produce (`tools/vite-content-plugin.ts`): `contentPlugin(opts?: { contentDir?: string }): Plugin`.
  - **Dev** (`configureServer`): `GET /content/calendar.json`; `GET /content/manifest.json` (todos los publicados, `include: 'all'`, porque en dev manda el simulador); `GET /content/days/day-XX.json`; `GET /content/media/**` (busca en `content/media`, después `drafts/media`, después `content/demo/media`; protege contra recorrido de rutas: la ruta resuelta debe quedar dentro de la raíz). Si la URL lleva `?source=demo`, el manifiesto y los días salen de `content/demo/` en lugar de `content/days/`. Respuestas con `Cache-Control: no-store`. Además vigila `content/**` y hace recarga completa.
  - **Build** (`closeBundle`, solo `apply: 'build'`): `emitContent` con `contentDir = process.env.CONTENT_DIR ?? 'content'`, `include = process.env.CONTENT_INCLUDE ?? 'unlocked'`, `now = process.env.CONTENT_NOW ? new Date(...) : new Date()`; imprime los días incluidos. Nunca copia `content/demo` ni `drafts`.
- Produce (`src/content/loader.ts`, navegador): `loadCalendar(): Promise<CalendarConfig>`; `loadManifest(): Promise<Manifest>` (404 → manifiesto vacío); `loadDay(entry: ManifestEntry): Promise<DayContent>` (fetch `content/${entry.file}?v=${entry.version}`, valida y guarda en caché en un `Map`); `resolveMediaUrl(src: string): string` (`https:` sin cambios; si no, `${import.meta.env.BASE_URL}content/${src}`); `class ContentError extends Error { kind: 'network' | 'not-found' | 'invalid' }`. Calendario y manifiesto se piden con `cache: 'no-store'`. Solo en DEV: si `localStorage['nd:dev:source'] === 'demo'`, se agrega `?source=demo` (protegido con `import.meta.env.DEV` para que Rollup lo elimine).
- `tools/validate-content.ts`: CLI → `validateContentDir('content')`; imprime errores y avisos; sale con 1 si hay errores.
- `tools/verify-dist.ts`: exporta `verifyDist(distDir: string, now?: Date): string[]` y la CLI sale con 1 si hay problemas. Problemas: existe `editor.html`; existe cualquier ruta que contenga `demo` o `drafts` dentro de `dist/content`; algún `.js`/`.html` contiene `__ND_DEV_TOOLS__` o `__ND_EDITOR__`; un día en `dist/content/days` no está en el manifiesto o tiene `published: false`; un día emitido no pasaría `selectDaysForBuild` con `now` (se omite este chequeo si `CONTENT_INCLUDE=all`).

- [ ] **Paso 1: pruebas que fallan** (con un directorio temporal de `fs.mkdtempSync` como fixture):
  - `selectDaysForBuild` con días publicados 1, 2, 3 y 10, borrador 2 (`published:false`), `now = 2026-12-02T12:00Z`, lookahead 1 → `[1, 3]`. Con `include 'all'` → `[1, 3, 10]`.
  - `collectMediaPaths` encuentra la portada, la imagen dentro de `letter.blocks` y las imágenes de la galería, e ignora las URL `https:`.
  - `emitContent` copia `media/day-01/a.jpg` pero **no** `media/day-10/b.jpg` cuando el día 10 queda fuera; el manifiesto lista exactamente los días emitidos.
  - `validateContentDir` informa `day-03.json: el campo day (4) no coincide con el nombre del archivo`, y `media/day-01/falta.jpg no existe`.
  - `verifyDist`: un dist falso con `editor.html` → problema; con `__ND_DEV_TOOLS__` dentro de `_app/x.js` → problema; un dist limpio → `[]`.
  - `loader` (`// @vitest-environment jsdom`, `fetch` simulado): manifiesto 404 → `{days: []}`; día con JSON inválido → `ContentError` de tipo `invalid`; `resolveMediaUrl('media/a.jpg')` termina en `content/media/a.jpg`.
- [ ] **Paso 2:** ejecutar → FALLA. **Paso 3:** implementar y registrar el plugin en `vite.config.ts`.
- [ ] **Paso 4:** pruebas → PASAN; `npm run validate:content` → código 0 (con un aviso por `[Tu firma]`); `npm run build && npm run verify:dist` → código 0 y `dist/content/manifest.json` contiene `"days": []`.

---

### Tarea 6: Sistema visual (tokens, base, efectos decorativos)

> Antes de empezar, el implementador carga el skill `frontend-design:frontend-design` y aplica esta dirección. No improvisa otra.

**Archivos:**
- Crear: `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/layout.css`, `src/styles/effects.css`, `src/ui/dom.ts`, `src/ui/theme.ts`, `src/ui/effects.ts`, `src/ui/icons.ts`, `src/ui/strings.ts`
- Prueba: `tests/unit/dom.test.ts`, `tests/unit/theme.test.ts`

**Dirección artística — "papelería de invierno":** fondo crema con textura de papel sutil (SVG `feTurbulence` en data URI, opacidad ≤ 0.06); títulos en tinta borgoña; acentos de **lámina dorada** (degradado `#D4AF77 → #F3DDB0 → #B8935A`) en filetes y números; sellos de cera (degradado radial `#C7435D → #782D45` con un corazón en relieve); una guirnalda de luces cálidas en la parte superior (8 a 12 bombillas, brillo con `filter: drop-shadow` y parpadeo lento y desfasado de 3 a 6 s); como máximo 18 copos de nieve CSS, de 4 a 10 px, con opacidad 0.5 a 0.9, caída de 12 a 24 s. Nada de neón, nada de rojo saturado plano, nada de emojis como decoración principal. Debe parecer papelería hecha a mano, no un panel administrativo.

**Tipografía:** encabezados `Cormorant Garamond` 600/700 (cursiva para subtítulos); texto `Nunito` 400/600/700, 17 px en móvil, `line-height 1.6`; manuscrita `Caveat` 500/700 para firmas, "¡Ábreme, amor!", pies de Polaroid y saludos de carta. Solo subconjunto latino: importar `@fontsource/<familia>/latin-<peso>.css`.

**Tokens (`tokens.css`, `:root`):** `--rose #E8B4B8; --blush #F8E1E7; --wine #782D45; --red #C7435D; --cream #FFF5E9; --gold #D4AF77; --ink #4A1F2D; --ink-soft #6E4452; --gold-deep #A8834A; --paper #FFFBF5; --shadow-paper: 0 1px 2px rgb(74 31 45 / .08), 0 8px 24px -12px rgb(74 31 45 / .25); --radius-s 8px; --radius-m 14px; --radius-l 22px; --space-1..8 (4,8,12,16,24,32,48,64 px); --font-display, --font-body, --font-hand; --ease-soft cubic-bezier(.22,.8,.3,1); --dur-1 150ms; --dur-2 300ms; --dur-3 600ms`. `@media (prefers-reduced-motion: reduce)` y `html[data-effects="off"]` reducen las duraciones a `1ms` y ocultan nieve, luces animadas y partículas.

**Base y layout:** `box-sizing`; `html { -webkit-text-size-adjust: 100% }`; `body { min-height: 100dvh; overflow-x: hidden; padding: env(safe-area-inset-*) }`; foco visible: `outline 3px solid var(--red)` con `outline-offset 3px`; `.sr-only`; contenedor `max-width 1080px`; anclar la navegación inferior al área segura. Breakpoints: base (móvil), `min-width: 600px`, `min-width: 960px`.

**Interfaces — Produce:**
- `dom.ts`: `h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Partial<Record<string, unknown>> & { class?: string; dataset?: Record<string,string>; on?: Partial<Record<string, EventListener>> }, ...children: Array<Node | string | null | undefined | false>): HTMLElementTagNameMap[K]` (las strings siempre como `textContent`; `innerHTML` nunca se acepta en props); `clear(el: Element): void`; `html(markup: string): DocumentFragment` (solo para la salida de `renderMarkdown`).
- `theme.ts`: `applyTheme(config: CalendarConfig, root?: HTMLElement): void` (fija `--rose…--gold` desde `config.theme.colors`); `applyEffectsPreference(enabled: boolean): void` (`document.documentElement.dataset.effects = 'on' | 'off'`); `prefersReducedMotion(): boolean`; `effectsEnabled(prefs: { effects: boolean }): boolean`.
- `effects.ts`: `mountSnow(container: HTMLElement, count?: number): () => void`; `mountLights(container: HTMLElement, count?: number): () => void`; `burstParticles(origin: DOMRect | { x: number; y: number }, opts?: { count?: number; kinds?: Array<'heart' | 'sparkle'>; gold?: boolean }): Promise<void>` (elementos posicionados con `transform` y `opacity` y animados con `Element.animate`; se eliminan al terminar; resuelve de inmediato si los efectos están apagados).
- `icons.ts`: SVG en línea como strings constantes: `lock`, `heart`, `heartFilled`, `sparkle`, `envelope`, `gift`, `music`, `musicOff`, `close`, `chevronLeft`, `chevronRight`, `play`, `album`, `calendar`, `star`, `pen`. Función `icon(name, opts?: {size?: number; label?: string}): SVGElement` (`aria-hidden` salvo que haya `label`).
- `strings.ts`: `export const ui = { close: 'Cerrar', album: 'Nuestro álbum', calendar: 'Calendario', next: 'Siguiente', prev: 'Anterior', retry: 'Reintentar', loading: 'Cargando…', musicOn: 'Activar música', musicOff: 'Silenciar música', replayIntro: 'Ver la introducción', effectsOn: 'Activar efectos', effectsOff: 'Reducir efectos', storageWarning: 'Tu navegador no permite guardar el progreso; se perderá al cerrar esta pestaña.', openYouTube: 'Ver en YouTube', unlocksIn: 'Se abre en', discovered: 'Descubierto el', loadError: 'No pude cargar esta sorpresa.', emptyAlbum: 'Aquí aparecerán los recuerdos que vayas descubriendo.' } as const`.

- [ ] **Paso 1:** pruebas que fallan (jsdom): `h('p', {}, '<b>x</b>').innerHTML === '&lt;b&gt;x&lt;/b&gt;'`; `h('button', { on: { click } })` llama a `click`; `applyTheme` fija `--wine` en el elemento raíz; `applyEffectsPreference(false)` fija `data-effects="off"`; `burstParticles` resuelve sin crear nodos con `data-effects="off"`.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar. Importar los CSS desde `src/main.ts` temporalmente junto con una página de muestra (título, subtítulo, nieve y luces) para revisarla a ojo. **Paso 4:** pruebas PASAN, typecheck sin errores; `npm run dev` muestra la muestra sin errores en consola.

---

### Tarea 7: Renderizadores de bloques y visor ampliado

**Archivos:**
- Crear: `src/blocks/registry.ts`, `src/blocks/{text,image,gallery,youtube,video,audio,letter,quote,link}.ts`, `src/ui/lightbox.ts`, `src/styles/blocks.css`
- Prueba: `tests/unit/blocks.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consume: tipos, `renderMarkdown`, `parseYouTubeId` y las funciones de URL (T2); `h`, `html`, `icon`, `ui` (T6); `resolveMediaUrl` (T5).
- Produce:
  - `interface RenderContext { day: number; resolveMedia: (src: string) => string; openLightbox: (images: MediaImage[], index: number) => void }`
  - `type BlockRenderer<T extends Block = Block> = (block: T, ctx: RenderContext) => HTMLElement`
  - `registry.ts`: `registerBlock(type: BlockType, renderer: BlockRenderer): void`; `renderBlock(block: Block, ctx): HTMLElement` (un tipo desconocido o un renderer que lanza → `<div class="block block--error">` con texto amable; nunca propaga la excepción); `renderBlocks(blocks: Block[], ctx): DocumentFragment`. Cada archivo de bloque se registra solo al importarse; `registry.ts` importa los 9.
  - `lightbox.ts`: `openLightbox(images: MediaImage[], startIndex: number): void` (`<dialog>` a pantalla completa; flechas, deslizar con el dedo usando pointer events, flechas del teclado, Escape; el foco vuelve al disparador).

Detalles por bloque:
- **text:** `<div class="block block--text">` con `html(renderMarkdown(content))`; `style: 'dedication'` → centrado, `--font-hand`, 1.4em.
- **image:** `<figure>` con `<img loading="lazy" decoding="async" alt=…>` (si falta `alt`: el caption o `"Fotografía de la sorpresa del día N"`); al tocarla abre el lightbox; `<figcaption>` en Caveat; marco tipo Polaroid.
- **gallery:** carrusel con `scroll-snap-type: x mandatory` y miniaturas que se desplazan; botones anterior/siguiente; indicador "2 / 5" con `aria-live="polite"`; tocar → lightbox en ese índice. A partir de 960 px: rejilla tipo mosaico.
- **youtube:** fachada: botón con la miniatura (`youtubeThumbnailUrl`, `loading="lazy"`), icono de reproducir y `aria-label="Reproducir video: {title}"`; al hacer clic se reemplaza por `<iframe src={youtubeEmbedUrl} allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title=…>` dentro de un contenedor `aspect-ratio: 16/9` (Shorts: `9/16` si la URL contiene `/shorts/`, con alto máximo de 80vh). **Siempre** se muestra debajo un enlace "Ver en YouTube" (`target=_blank rel=noopener`). Un ID inválido → bloque de error.
- **video:** `<video controls preload="metadata" playsinline>` (sin `autoplay`), con `poster` resuelto y `<source type="video/mp4">`.
- **audio:** tarjeta tipo "nota de voz" con título en Caveat y `<audio controls preload="none">`.
- **letter:** hoja de papel (crema, líneas sutiles, sello de cera arriba); `greeting` en Caveat; cuerpo con Markdown en `--font-display` cursiva a 1.15em; `blocks` anidados renderizados dentro; `signature` en Caveat alineada a la derecha.
- **quote:** `<blockquote>` grande con comillas tipográficas doradas y `<cite>` opcional.
- **link:** `<a class="btn btn--ribbon" href={safeExternalUrl} target=_blank rel="noopener noreferrer">` con la etiqueta y la descripción debajo; una URL insegura → bloque de error.

- [ ] **Paso 1: pruebas que fallan:** cada uno de los 9 tipos se renderiza sin lanzar con datos mínimos válidos; YouTube muestra un `button` y ningún `iframe` antes del clic, y después del clic el `iframe.src` empieza con `https://www.youtube-nocookie.com/embed/` y no contiene `autoplay=1`; el enlace "Ver en YouTube" existe siempre; `video` y `audio` no tienen el atributo `autoplay`; una imagen sin `alt` usa el texto de respaldo; `renderBlock({type:'nope'} as any)` → `.block--error`; un renderer que lanza → `.block--error`; un texto con `<script>` no crea un `script`; un `link` con `javascript:` → `.block--error`; la carta renderiza una imagen anidada.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar → **Paso 4:** PASAN y typecheck sin errores.

---

### Tarea 8: Shell de la app, bienvenida y calendario

**Archivos:**
- Crear: `src/ui/app.ts`, `src/ui/router.ts`, `src/ui/welcome.ts`, `src/ui/calendar-view.ts`, `src/ui/tile.ts`, `src/ui/progress.ts`, `src/ui/countdown.ts`, `src/ui/toast.ts`, `src/core/scheduler.ts`, `src/core/messages.ts`, `src/styles/tiles.css`
- Modificar: `src/main.ts` (arranque real)
- Pruebas: `tests/unit/messages.test.ts`, `tests/unit/scheduler.test.ts`, `tests/unit/calendar-view.test.ts` (jsdom)

**Interfaces:**
- Consume: T2 a T7.
- Produce:
  - `messages.ts`: `pickMessage(list: string[], seed: number): string` (determinista, `list[seed mod n]`, lista vacía → `''`); `secondaryMessageForVisit(config, visits: number): string`.
  - `scheduler.ts`: `startScheduler(opts: { now: () => Date; config: CalendarConfig; onTick: (now: Date) => void; onUnlock: (now: Date) => void }): () => void` — tic cada 1000 ms alineado al segundo; llama a `onUnlock` cuando `nextUnlockInstant` calculado en el tic anterior queda ≤ `now`; también en `visibilitychange` (visible), `focus` y `pageshow`.
  - `tile.ts`: `type TileVariant = 'gift' | 'envelope' | 'window' | 'tag' | 'final'`; `tileVariant(day: number, config): TileVariant` (`lastDay` → `'final'`; si no, `['gift','envelope','window','tag'][(day - 1) % 4]`); `renderTile(day: number, state: DayState, opts: { variant: TileVariant; entry?: ManifestEntry; openedAt?: Date | null; config: CalendarConfig; now: Date; onActivate: (day: number, el: HTMLElement) => void }): HTMLButtonElement`.
  - `app.ts`: `createApp(root: HTMLElement, deps: { config: CalendarConfig; manifest: Manifest; store: ProgressStore }): AppController` con `interface AppController { refresh(): void; navigate(route: Route): void; openDay(day: number): void; showCelebration(): void; setPublishedFilter(fn: ((day: number) => boolean) | null): void; readonly config: CalendarConfig; readonly store: ProgressStore; getManifest(): Manifest; setManifest(m: Manifest): void }`. `openDay` y `showCelebration` delegan en ganchos que registra la Tarea 9 (`registerSurpriseHandlers({ openDay, showCelebration })`); hasta entonces, `openDay` muestra un toast.
  - `router.ts`: `type Route = 'welcome' | 'calendar' | 'album'`; `parseRoute(hash: string): Route` (`#/album` → album; `#/bienvenida` → welcome; cualquier otro → calendar); `onRouteChange(fn): () => void`.

Comportamiento:
- **Arranque (`main.ts`):** `loadCalendar` → `applyTheme` → `createProgressStore` → `applyEffectsPreference` → `loadManifest` → `createApp`. Si `introSeen` es false → vista de bienvenida. Error al cargar `calendar.json` → pantalla de error amable con "Reintentar". `store.registerVisit()` una vez por carga. Si `store.persistent` es false → banda con `ui.storageWarning`, que se puede descartar. Luego, protegido: `if (import.meta.env.DEV) import('./dev/sim-panel').then(m => m.mountSimPanel(app)).catch(() => {})` (el módulo lo crea T10; hasta entonces el import falla en silencio).
- **Bienvenida:** fondo borgoña profundo con nieve; un sobre con sello de cera que se abre con la animación de entrada (la solapa rota en `rotateX`, unos 900 ms) y sale una carta en crema con `welcome.title` (Cormorant 2.4rem), `subtitle` en cursiva, los `paragraphs`, el `signoff` en Caveat y el botón primario `welcome.button`. Al pulsarlo → `setIntroSeen(true)` y navegación a `calendar`. Con movimiento reducido: la carta ya aparece abierta.
- **Calendario:** guirnalda de luces arriba (si `effects.lights`); `h1` = `config.title`; subtítulo; fecha larga (`formatLongDate`); el mensaje secundario de la visita en Caveat; **progreso:** "Has descubierto {n} de nuestras {total} sorpresas", texto más una cinta con un corazón al final, `role="progressbar"`, `aria-valuenow`, `aria-valuemax`; **contador:** fase `before` → "Faltan D días HH:MM:SS para que comience nuestro diciembre" más `messages.beforeStart`; `active` → "Próxima sorpresa en HH:MM:SS" (con días si los hay); `after` → `messages.afterEnd`. Los dígitos usan `font-variant-numeric: tabular-nums` y `aria-live="off"`; un texto `sr-only` se actualiza cada minuto.
- **Rejilla:** `orderedDays(config)`; 3 columnas en móvil, 4 desde 600 px, 6 desde 960 px; `gap var(--space-3)`; casillas `aspect-ratio: 3/4`; la casilla `final` ocupa 2 columnas y 2 filas en móvil y 2 columnas en escritorio.
- **Casillas (`<button>`):** `aria-label` del estilo "Día 5, bloqueado: se abre en 2 días" / "Día 3, disponible: ábreme" / "Día 1, abierto: {title}" / "Día 4, preparándose".
  - `locked`: papel apagado (saturación de 0.6), número grande en dorado, candado pequeño; **nunca** lee `entry`. Al activarla → animación `nudge` (rotación ±3°, 400 ms) y toast con `pickMessage(messages.locked, contador)` más "Se abre en 2 d 4 h".
  - `available`: diseño según la variante (**gift:** caja rosa con cinta borgoña y moño; **envelope:** sobre crema con solapa en triángulo y sello de cera con el número; **window:** ventana arqueada con cristal escarchado y nieve dentro; **tag:** etiqueta de regalo con hilo dorado y sello postal; **final:** caja borgoña con lazo dorado, estrella y destellos), pulso suave dorado (`box-shadow` con 2.4 s de período) más 2 o 3 destellos, y la etiqueta `messages.available[0]` en Caveat.
  - `opened`: se convierte en Polaroid: la portada (`entry.cover` resuelta con `loading="lazy"`; si falta, un degradado blush→rose con un corazón), debajo el `entry.title` en Caveat (truncado a 2 líneas), una insignia de corazón borgoña y el número del día en la esquina. Se puede activar para volver a abrir.
  - `pending`: borde dorado discontinuo, icono de pluma o corazón, y el texto `pickMessage(messages.pending, day)` en tamaño pequeño. Al activarla → toast con el mensaje completo.
- **Navegación:** barra inferior fija con "Calendario" y "Nuestro álbum" (`#/album`; la vista de álbum la crea T9; hasta entonces es un marcador), y en la cabecera botones de música (oculto si `music.src` es null), efectos y "Ver la introducción" (`#/bienvenida`).
- **Refresco:** el scheduler `onTick` actualiza el contador; `onUnlock` → `refresh()` vuelve a renderizar los estados y anuncia "¡Hay una nueva sorpresa esperándote!" con un toast `role="status"`. Si `store.subscribe` cambia, también se refresca.

- [ ] **Paso 1: pruebas que fallan:**
  - messages: `pickMessage(['a','b','c'], 4) === 'b'`; lista vacía → `''`.
  - scheduler (`vi.useFakeTimers`, `vi.setSystemTime(2026-12-03T05:59:58Z)`): `onUnlock` se llama una vez tras avanzar 3 s; al disparar `visibilitychange` tras un salto de reloj de 2 días sin tics, se llama `onUnlock`.
  - calendar-view (jsdom, `clock.now` en `2026-12-03T12:00Z`, manifiesto con días 1, 2 y 4, store con día 1 abierto): se renderizan 24 botones; el día 1 tiene la clase `tile--opened` y muestra el título del manifiesto; el día 2 `tile--available`; el día 3 `tile--pending`; el día 4 `tile--locked` y su DOM **no** contiene el título del día 4; el texto de progreso es "Has descubierto 1 de nuestras 24 sorpresas"; con un store no persistente aparece `ui.storageWarning`.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar → **Paso 4:** PASAN, typecheck sin errores y `npm run build && npm run verify:dist` en verde. Verificación manual: `npm run dev` en 390×844 sin scroll horizontal.

---

### Tarea 9: Experiencia de apertura, sorpresa final, álbum, celebración y música

**Archivos:**
- Crear: `src/ui/modal.ts`, `src/ui/surprise-view.ts`, `src/ui/opening.ts`, `src/ui/album.ts`, `src/ui/celebration.ts`, `src/ui/music.ts`, `src/styles/surprise.css`, `src/styles/album.css`
- Modificar: `src/ui/app.ts` (registrar los handlers, ruta de álbum, botón de música)
- Prueba: `tests/unit/surprise.test.ts` (jsdom)

**Interfaces:**
- Consume: `AppController`, `registerSurpriseHandlers`, `renderBlocks`, `loadDay`, `burstParticles`, `ProgressStore`.
- Produce:
  - `modal.ts`: `openModal(opts: { label: string; className?: string; content: HTMLElement; onClose?: () => void; returnFocus?: HTMLElement | null }): { close(): void; el: HTMLDialogElement }` (`<dialog>` con `showModal()`; Escape y el botón ✕ cierran; en móvil es una hoja inferior a pantalla completa con `max-height: 100dvh` y desplazamiento interno; bloquea el scroll del body; el foco vuelve a `returnFocus`).
  - `surprise-view.ts`: `renderSurprise(day: DayContent, opts: { config: CalendarConfig; isFinal: boolean; ctx: RenderContext }): HTMLElement` (encabezado con "Día N" en dorado, `title` en Cormorant, `subtitle` en cursiva, los bloques, y la `signature` del día o `config.signature` en Caveat; si `isFinal`, una cabecera extra con `messages.christmas`, guirnalda y borde de lámina dorada). La **reutiliza el editor (T11)**.
  - `opening.ts`: `playOpeningSequence(stage: HTMLElement, variant: TileVariant, opts: { reducedMotion: boolean; isFinal: boolean }): Promise<void>` — en el escenario del modal se dibuja el regalo, sobre, ventana o etiqueta grande: (1) balanceo 450 ms → (2) el lazo se desata y la tapa se levanta / se rompe el sello y se abre la solapa / se abre la ventana, 550 ms → (3) `burstParticles` con 16 corazones y destellos (40 y dorados si `isFinal`) → (4) el contenido aparece desde abajo, 400 ms. Total ≤ 1.9 s (≤ 3 s en el final). Botón "Saltar" visible. Con `reducedMotion` → fundido de 200 ms.
  - `album.ts`: `renderAlbum(app: AppController): HTMLElement` — página tipo álbum: Polaroids con leve rotación alterna (−2°…2°) de los días abiertos, publicados y desbloqueados, por día; pie con el título en Caveat y "Descubierto el 3 de diciembre"; tocar → abrir (reapertura); estado vacío con `ui.emptyAlbum`; si todo está descubierto, un botón "Ver nuestra celebración".
  - `celebration.ts`: `showCelebration(config: CalendarConfig): Promise<void>` — capa a pantalla completa con lluvia de corazones de unos 4 s (estático con movimiento reducido), `messages.allOpened.title`, `messages.allOpened.message`, la firma y el botón "Cerrar".
  - `music.ts`: `createMusicController(src: string | null, store: ProgressStore): { readonly available: boolean; toggle(): Promise<boolean>; isPlaying(): boolean }` — `<audio loop preload="none">`; **nunca** suena hasta que el usuario pulsa el botón (aunque `prefs.music` sea true, solo muestra el estado "activar"); bajada de volumen de 0 a 0.35 en 1.5 s; un fallo al reproducir → toast y false.

Flujo de `openDay(day)`:
1. Se recalcula `getDayState` con `clock.now()`. Si no es `available` ni `opened` → toast del estado (nunca se abre un día bloqueado o pendiente, aunque se llame desde la consola o desde `#`).
2. Se abre el modal con un escenario de carga y `loadDay(entry)` en paralelo.
3. Error → `ui.loadError` más el botón `ui.retry`; **no** se marca como abierto.
4. Primera vez (`available`): `playOpeningSequence` y `loadDay` deben resolverse (`Promise.all`) → `renderSurprise` → `store.markOpened(day, clock.now())` → `app.refresh()` (la casilla de detrás cambia a `opened`; el progreso se actualiza con un pequeño rebote del corazón).
5. Reapertura (`opened`): sin secuencia, transición de 250 ms con escala de 0.98 a 1.
6. Al cerrar: si `countDiscovered === totalDays` y `!celebrated` → `showCelebration` y `setCelebrated(true)`.

- [ ] **Paso 1: pruebas que fallan** (jsdom; `HTMLDialogElement.prototype.showModal` y `close` simulados si jsdom no los trae; `Element.prototype.animate` simulado): abrir un día `available` llama a `markOpened` y la casilla pasa a `tile--opened`; abrir un día `locked` no llama a `loadDay` ni a `markOpened`; si `loadDay` rechaza → aparece el texto de `ui.loadError`, existe el botón Reintentar y no se marca como abierto; Escape cierra y el foco vuelve a la casilla; abrir el último día pendiente de descubrir llama a `showCelebration` una sola vez; el álbum lista solo los días abiertos y desbloqueados, ordenados; `createMusicController(null)` → `available === false`.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar → **Paso 4:** PASAN, typecheck sin errores y build con `verify:dist` en verde.

---

### Tarea 10: Simulador de desarrollo y contenido de demostración

**Archivos:**
- Crear: `src/dev/sim-panel.ts`, `src/dev/sim-panel.css`, `tools/generate-demo-media.ts`, `content/demo/day-01.json` … `day-06.json`, `content/demo/media/day-02/foto-ejemplo.svg`, `content/demo/media/day-04/recuerdo-{1..4}.svg`, `content/demo/media/day-01/portada.svg`, `content/demo/media/day-06/nota-de-voz-demo.wav` (generado)
- Prueba: `tests/unit/demo-content.test.ts`

**Interfaces:**
- Consume: `AppController`, `clock`, `nextUnlockInstant`, `unlockInstant`, `validateDay`.
- Produce: `mountSimPanel(app: AppController): void`; `export const DEV_MARKER = '__ND_DEV_TOOLS__'` (se usa en `data-marker` del panel para que el marcador exista si el módulo llegara a empaquetarse).

**Panel (botón flotante "🛠 Sim" abajo a la izquierda, se despliega):** muestra la fecha simulada en Managua; `<input type="datetime-local">` interpretado en la zona del calendario (con `zonedDateTimeToInstant`), que fija el desplazamiento: `clock.now = () => new Date(Date.now() + offset)`; atajos: "30 nov 23:59:50", "1 dic 00:00", "Medianoche siguiente −5 s", "Día 24", "Después de Navidad (26 dic)", "Hora real"; casillas por día para "Ocultar contenido (simular pendiente)" → `app.setPublishedFilter`; "Abrir días 1…N" (rellena `markOpened`); "Fuente: contenido real / demostración" (`localStorage['nd:dev:source']` y recarga); "Reiniciar progreso" (`store.reset()` y recarga); "Ver celebración final"; "Vista móvil 390 px" (alterna una clase en `body` que limita `#app` a 390 px con un marco de teléfono). El desplazamiento simulado se guarda en `sessionStorage['nd:dev:offset']` y se restaura al cargar. Llama a `app.refresh()` tras cada cambio.

**Contenido de demostración** (todos con `published: true` y título con el prefijo `"[Demo] "`; sin nombres, fechas ni hechos inventados; textos genéricos y obviamente provisionales):
- día 1, carta (`letter` con saludo "[Saludo]", cuerpo de 2 o 3 párrafos genéricos y firma "[Tu firma]"), portada `portada.svg`;
- día 2, `image` (foto-ejemplo.svg) más `text`;
- día 3, `youtube` `https://www.youtube.com/watch?v=aqz-KE-bpKQ` (Big Buck Bunny, licencia libre de la Blender Foundation) más `text` estilo `dedication`;
- día 4, `gallery` de 4 SVG más `quote`;
- día 5, solo `text` con Markdown (negrita, cursiva, lista);
- día 6, `audio` (`nota-de-voz-demo.wav`) más `text`.
- Los SVG: degradados de la paleta con un marco Polaroid y el texto "Foto de ejemplo — reemplázala" (800×600, < 3 KB cada uno).
- `tools/generate-demo-media.ts` escribe un WAV PCM mono de 8 kHz y 16 bits, unos 4 s, con una melodía suave de 6 notas senoidales con envolvente (sin dependencias). El resultado se versiona.

- [ ] **Paso 1: prueba que falla:** cada `content/demo/day-0X.json` pasa `validateDay` con `expectedDay`; cada media referenciada existe en `content/demo/media`; ningún título carece del prefijo `[Demo]`.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar y ejecutar `npm run demo:media`.
- [ ] **Paso 4:** PASA; `npm run build && npm run verify:dist` en verde (el panel y la demo no están en `dist`; `grep -r __ND_DEV_TOOLS__ dist` sin resultados). Manual: `npm run dev` → Sim → Fuente demostración → "Día 24" → abrir los días 1 a 6 sin errores en consola.

---

### Tarea 11: Editor visual local (`npm run editor`)

**Archivos:**
- Crear: `editor.html`, `tools/vite-editor-plugin.ts`, `src/editor/main.ts`, `src/editor/api.ts`, `src/editor/form.ts`, `src/editor/block-forms.ts`, `src/editor/media.ts`, `src/editor/preview.ts`, `src/editor/editor.css`
- Modificar: `vite.config.ts` (agregar `editorPlugin()`)
- Pruebas: `tests/unit/editor-api.test.ts`, `tests/unit/editor-media.test.ts`

**Interfaces:**
- Consume: `blockSchemas` y `validateDay` (T2); `renderTile` (T8); `renderSurprise` (T9); `resolveMediaUrl` (T5); `parseYouTubeId`.
- Produce:
  - `tools/vite-editor-plugin.ts`: `editorPlugin(opts?: { root?: string }): Plugin` con `apply: 'serve'` y estas rutas (solo localhost; JSON; cuerpo de 25 MB como máximo):
    - `GET /__editor/api/days` → `Array<{ day: number; status: 'published' | 'draft' | 'empty'; title?: string }>` para 1..25.
    - `GET /__editor/api/day/:n` → `{ status, content: DayContent | null }` (publicado: `content/days/day-XX.json`; borrador: `drafts/day-XX.json`).
    - `PUT /__editor/api/day/:n` → valida con `validateDay(body, { expectedDay: n })`; si hay errores → 422 `{ errors }`. Si `published` → escribe `content/days/day-XX.json`, borra `drafts/day-XX.json` y **mueve** a `content/media/day-XX/` toda la media referenciada que esté en `drafts/media/day-XX/`. Si es borrador → escribe `drafts/day-XX.json` y borra `content/days/day-XX.json`. JSON con 2 espacios y salto de línea final.
    - `DELETE /__editor/api/day/:n` → borra el borrador y el publicado (la media no se toca).
    - `POST /__editor/api/media?day=N&name=archivo.jpg` (cuerpo binario) → nombre saneado `[a-z0-9-_.]`, en minúsculas, extensión permitida (`jpg jpeg png webp gif svg mp4 m4a mp3 wav ogg`); se guarda en `drafts/media/day-XX/`, o en `content/media/day-XX/` si el día ya está publicado; devuelve `{ path: 'media/day-XX/nombre.ext' }`. Si el nombre existe, se agrega `-2`, `-3`…
    - `GET /__editor/api/media?day=N` → lista de rutas existentes en ambas ubicaciones.
    - Toda ruta resuelta se comprueba dentro de la raíz (anti recorrido de rutas); `n` fuera de 1..25 → 400.
  - Funciones puras exportadas para probarlas: `sanitizeFileName(name: string): string | null`, `dayFilePaths(root: string, day: number): { published: string; draft: string; publishedMedia: string; draftMedia: string }`, `handleSaveDay(root: string, day: number, body: unknown): { status: number; body: unknown }`.
  - `src/editor/media.ts`: `compressImage(file: File, opts?: { maxSize?: number; quality?: number }): Promise<Blob>` (canvas: lado mayor ≤ 1600 px, `image/jpeg` con calidad 0.82; GIF y SVG pasan sin cambios; si el resultado pesa más que el original, devuelve el original). Constante `export const EDITOR_MARKER = '__ND_EDITOR__'`.

**Interfaz del editor** (misma paleta y fuentes; densidad de herramienta pero cálida):
- Columna izquierda: lista de días 1..25 con el estado (● publicado verde, ◐ borrador ámbar, ○ vacío) y la fecha de desbloqueo.
- Centro, formulario: Publicado (interruptor con el texto "Borrador / Publicada"), Título*, Subtítulo, Texto de previsualización, Portada (subir o elegir entre la media del día, con miniatura), Firma. **Bloques:** lista de tarjetas con el icono y la etiqueta del tipo, botones ↑ ↓ 🗑 (con confirmación) y un formulario generado desde `blockSchemas[type].fields`; `markdown` → textarea con barra B / I / enlace / lista y vista previa en vivo; `youtube` → campo con validación en vivo ("✓ ID detectado: …" / "✗ URL no válida"); `image`, `video` y `audio` → subir más ruta y vista previa; `image-list` → lista de imágenes reordenable; `blocks` (anidados en la carta) → la misma UI recursiva sin el tipo `letter`; "＋ Agregar bloque" con un menú de los 9 tipos.
- Columna derecha, vista previa: arriba la casilla en estado `opened` (`renderTile`) y debajo la sorpresa completa (`renderSurprise`), en un marco de teléfono de 390 px; se actualiza al escribir (con un retardo de 250 ms).
- Barra superior: **Guardar** (PUT; muestra los errores de validación junto a cada campo usando la ruta del error), **Validar**, **Exportar JSON** (descarga `day-XX.json`, solo si pasa la validación), **Importar JSON** (archivo → valida → carga en el formulario y avisa si el `day` no coincide), **Eliminar día**, y un aviso de cambios sin guardar (`beforeunload`).
- Si la API no responde (el editor se abrió fuera de `npm run editor`), se desactivan Guardar y subir, y se mantiene Importar/Exportar con un aviso.

- [ ] **Paso 1: pruebas que fallan** (directorio temporal como raíz): `sanitizeFileName('Mi Foto (1).JPG')` → `'mi-foto-1.jpg'`; `'../../x.jpg'` → `'x.jpg'`; `'x.exe'` → `null`. `handleSaveDay` con un body inválido → 422 con `errors`; guardar como borrador escribe en `drafts/day-03.json` y no en `content/days`; guardar después como publicado mueve el JSON a `content/days/day-03.json`, borra el borrador y mueve `drafts/media/day-03/a.jpg` a `content/media/day-03/a.jpg`; un `day` del body distinto del de la URL → 422. `compressImage` con un SVG devuelve el mismo blob.
- [ ] **Paso 2:** FALLA → **Paso 3:** implementar y registrar el plugin.
- [ ] **Paso 4:** PASAN; typecheck sin errores; `npm run build && npm run verify:dist` en verde (sin `editor.html` ni `__ND_EDITOR__` en `dist`). Manual: `npm run editor` → crear el día 7 como borrador con texto, imagen y YouTube → guardar → aparece `drafts/day-07.json` → publicar → el archivo pasa a `content/days/` → con el Sim de la app en el 7 de diciembre se abre correctamente → borrar el día 7 al terminar.

---

### Tarea 12: Pruebas E2E con Playwright y CI/CD

**Archivos:**
- Crear: `playwright.config.ts`, `tools/build-e2e.ts`, `tests/fixtures/content/calendar.json`, `tests/fixtures/content/days/day-0{1,2,3,4}.json`, `tests/fixtures/content/media/day-01/cover.svg`, `tests/e2e/calendar.spec.ts`, `tests/e2e/mobile.spec.ts`, `tests/e2e/surprise.spec.ts`, `.github/workflows/deploy.yml`

**Interfaces:**
- `tools/build-e2e.ts`: ejecuta `vite build` por API con `CONTENT_DIR=tests/fixtures/content`, `CONTENT_INCLUDE=all` y `OUT_DIR=dist-e2e`.
- `playwright.config.ts`: `webServer: { command: 'npx tsx tools/build-e2e.ts && npx vite preview --outDir dist-e2e --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI }`; proyectos `desktop-chromium` y `mobile` (`devices['Pixel 7']`; también `devices['iPhone 13']` con el motor chromium si WebKit no está instalado); `use.timezoneId: 'America/Managua'`, salvo una prueba que usa `'Europe/Madrid'`.
- Fixtures: calendario con id `e2e`; los días 1 a 4 publicados (el día 3 con un bloque de YouTube y el día 4 con texto); el día 5 sin archivo.

Escenarios (cada uno usa `await page.clock.install({ time: … })` **antes** de `page.goto`):
1. **Antes del inicio** (`2026-11-28T12:00:00-06:00`): las 24 casillas tienen `tile--locked` y aparece "Faltan 2 días".
2. **Bienvenida:** primera visita → visible el botón "Comenzar nuestra historia" → clic → calendario; recargar → sin bienvenida; "Ver la introducción" → vuelve a aparecer.
3. **Estados** (`2026-12-03T10:00:00-06:00`): días 1, 2 y 3 `available`, día 4 `locked`, día 5 `locked`; tocar el día 4 → toast con uno de los mensajes de bloqueo.
4. **Abrir y persistir:** abrir el día 2 → el contenido es visible → cerrar → la casilla está `opened` y muestra el título → el progreso dice "1 de nuestras 24" → recargar → sigue `opened` → reabrir sin secuencia.
5. **Medianoche en vivo:** `2026-12-03T23:59:55-06:00` → `page.clock.runFor(7000)` → el día 4 pasa a `available` sin recargar.
6. **Días pendientes:** `2026-12-05T08:00:00-06:00` → el día 5 `pending` con el texto "Estoy preparando algo especial"; el progreso no cambia al tocarlo.
7. **Manipulación:** `localStorage` con `{"version":1,"opened":{"10":"2026-12-01T00:00:00Z"},…}` en `2026-12-03` → el día 10 sigue `locked` y el progreso es 0.
8. **Otra zona horaria** (`timezoneId: 'Europe/Madrid'`, instante `2026-12-01T05:30:00Z` = 23:30 en Managua el 30 de noviembre) → el día 1 sigue `locked`.
9. **YouTube** (día 3): no hay `iframe` antes del clic; tras el clic el `iframe[src*="youtube-nocookie.com/embed/"]` existe; el enlace "Ver en YouTube" es visible. (Bloquear la red con `page.route('**/*youtube*', r => r.abort())` para no depender de internet.)
10. **Móvil** (proyecto `mobile`): `document.documentElement.scrollWidth <= window.innerWidth` en el calendario, el álbum y el modal abierto; el botón de cerrar del modal está dentro del viewport; Escape cierra y el foco vuelve a la casilla; las casillas miden ≥ 44 px.
11. **Error de contenido:** `page.route('**/day-02.json*', r => r.fulfill({ status: 404 }))` → abrir el día 2 → "No pude cargar esta sorpresa" y botón Reintentar; la casilla sigue `available`.

**`.github/workflows/deploy.yml`:**
- `on: push` (`branches: [main]`), `workflow_dispatch`, `schedule: - cron: '5 6 * * *'` (00:05 en Managua: redepliega cada noche para que aparezcan los días recién desbloqueados).
- `permissions: { contents: read, pages: write, id-token: write }`; `concurrency: { group: pages, cancel-in-progress: false }`.
- Job `build` (ubuntu-latest): `actions/checkout@v4` → `actions/setup-node@v4` (`node-version: 22`, `cache: npm`) → `npm ci` → `npm run validate:content` → `npm run typecheck` → `npm test` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → `npm run build` → `npm run verify:dist` → `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3` (`path: dist`). Si fallan las E2E, sube `playwright-report` como artefacto.
- Job `deploy` (`needs: build`, `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`) → `actions/deploy-pages@v4`.

- [ ] **Paso 1:** escribir los fixtures, la configuración y las 11 pruebas.
- [ ] **Paso 2:** `npm run test:e2e` → todas PASAN (si alguna falla por un defecto de la app, se corrige la app y se informa en el resumen de la tarea).
- [ ] **Paso 3:** revisar `deploy.yml` punto por punto contra la lista de arriba (no se agrega ninguna dependencia para validarlo; GitHub lo valida en el primer push). `npm run check` → código 0.

---

### Tarea 13: Documentación

**Archivos:**
- Crear: `README.md`, `docs/guia-publicar-sorpresa.md`

`README.md` (en español, con las secciones del spec §20, en este orden): Descripción · Stack · Arquitectura (diagrama de texto: `content/` → plugin de contenido → `dist/content` filtrado por fecha; app; editor y simulador solo en dev) · Estructura de carpetas · Requisitos (Node ≥ 20.13, npm) · Ejecución local (`npm install`, `npm run dev`) · Editor visual (`npm run editor`, flujo borrador → publicado, dónde quedan los archivos) · Crear una sorpresa · Editar una sorpresa · Imágenes (dónde van y que el editor las comprime) · Videos de YouTube (formatos de URL admitidos y aviso de videos que no permiten embebido) · Audios · Publicar una nueva sorpresa (`git add content/ && git commit && git push`; el sitio se actualiza en unos 2 minutos; y el build nocturno a las 00:05) · Modificar el diseño (colores en `calendar.json`, tokens en `src/styles/tokens.css`) · Configuración (tabla con cada campo de `calendar.json`) · Simulación (panel Sim, fuente demo) · Pruebas (`npm test`, `npm run test:e2e`, `npm run check`) · Despliegue en GitHub Pages (crear el repo, `git remote add`, push a `main`, Settings → Pages → Source: **GitHub Actions**, URL final) · **Limitaciones de privacidad y seguridad** (todo archivo desplegado es público con su URL; si el repo es público, el JSON que subas antes de tiempo se ve en GitHub, así que conviene subir cada día cerca de su fecha o dejarlo como borrador; `noindex` no hace privado el sitio; el bloqueo por fecha es experiencia, no seguridad; GitHub Pages no tiene reloj de servidor y el bloqueo depende de la hora del dispositivo; la miniatura de YouTube se carga desde `i.ytimg.com`) · **Limitaciones de LocalStorage** (progreso por navegador y dispositivo; se pierde al borrar datos; los navegadores internos de redes sociales pueden no guardarlo, por eso conviene abrir el enlace en Safari o Chrome) · Solución de problemas (la sorpresa no aparece: ¿`published: true`?, ¿ya pasó la fecha?, ¿se ejecutó la Action?; YouTube no se reproduce: video con embebido desactivado; página en blanco en Pages: Source no está en GitHub Actions; caché: recarga forzada).

`docs/guia-publicar-sorpresa.md`: guía rápida de una página, "Publicar la sorpresa de hoy en 5 pasos", sin tocar código: (1) `npm run editor`, (2) elegir el día, crear bloques y previsualizar, (3) marcar Publicada y Guardar, (4) `git add content && git commit -m "Sorpresa día N" && git push`, (5) revisar la pestaña Actions y abrir el enlace. Incluye la variante sin editor (copiar `content/demo/day-01.json` como plantilla) y una tabla de referencia rápida de los 9 bloques con un ejemplo JSON mínimo de cada uno.

- [ ] **Paso 1:** escribir ambos documentos. **Paso 2:** verificar que cada comando citado existe en `package.json` y que cada ruta citada existe en el repositorio.

---

### Tarea 14: Verificación final (sesión principal, Opus)

- [ ] `npm run check` y `npm run test:e2e` en verde; guardar la salida.
- [ ] Revisión visual con el navegador integrado y capturas en 390×844 y 1280×800: bienvenida, calendario (antes del inicio, activo con los 4 estados, después de Navidad), apertura de cada variante, sorpresa final, álbum, celebración, editor. Revisar contraste, foco con el teclado y movimiento reducido.
- [ ] Inspeccionar `dist/`: sin editor, demo, borradores ni marcadores; `dist/content/manifest.json` correcto para la fecha de hoy.
- [ ] Corregir los defectos encontrados (delegándolos a Sonnet con instrucciones concretas) y volver a verificar.
- [ ] Resumen final: funcionalidades, estructura, resultados de las pruebas, comandos, publicación de sorpresas, despliegue y limitaciones pendientes.

---

## Autorrevisión (hecha al escribir el plan)

- **Cobertura del spec:** §5 → T8 · §6 → T8 · §7 → T8 y T9 · §8 → T3, T8 y T12 · §9 → T9 · §10 → T2 y T7 · §11 → T5 · §12 → T11 · §13 → T4 · §14 → T8 (progreso, contador, mensajes) y T9 (álbum, música, final, celebración) · §15 → T1 y T2 · §16 → T6, T8, T9 y T12 · §17 → T2, T5, T7 y T13 · §18 → T10 y T12 · §19 → T1, T5 y T12 · §20 → T13 · §21 → T10 · §22 y §23 → T14.
- **Riesgo de calendario:** el día 1 se desbloquea el 1 de diciembre a las 00:00 de Managua. Mientras el sitio no esté publicado, ella no ve nada; en cuanto se publique, se ven todos los días ya alcanzados y los anteriores siguen disponibles (regla 5).
