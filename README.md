# Nuestro diciembre

Un calendario de adviento romántico: una página web estática con una sorpresa para cada día de diciembre (cartas, fotos, galerías, videos de YouTube, notas de voz, citas y enlaces). Cada casilla se desbloquea sola a la medianoche, el progreso queda guardado en el navegador de quien lo abre, y todo el contenido vive en archivos JSON que se editan con un editor visual local o a mano.

> Guía de una página para el día a día: [docs/guia-publicar-sorpresa.md](docs/guia-publicar-sorpresa.md).

## Contenido

1. [Descripción](#descripción)
2. [Stack](#stack)
3. [Arquitectura](#arquitectura)
4. [Estructura de carpetas](#estructura-de-carpetas)
5. [Requisitos](#requisitos)
6. [Ejecución local](#ejecución-local)
7. [Editor visual](#editor-visual)
8. [Crear una sorpresa](#crear-una-sorpresa)
9. [Editar una sorpresa](#editar-una-sorpresa)
10. [Imágenes](#imágenes)
11. [Videos de YouTube](#videos-de-youtube)
12. [Audios](#audios)
13. [Publicar una nueva sorpresa](#publicar-una-nueva-sorpresa)
14. [Modificar el diseño](#modificar-el-diseño)
15. [Configuración](#configuración)
16. [Simulación](#simulación)
17. [Pruebas](#pruebas)
18. [Despliegue en GitHub Pages](#despliegue-en-github-pages)
19. [Limitaciones de privacidad y seguridad](#limitaciones-de-privacidad-y-seguridad)
20. [Limitaciones de LocalStorage](#limitaciones-de-localstorage)
21. [Solución de problemas](#solución-de-problemas)

## Descripción

- 24 casillas (días 1 al 24 de diciembre; el día 25 es opcional con `enableDay25`).
- Antes del 1 de diciembre muestra una cuenta regresiva; después, cada casilla se desbloquea a las 00:00 (hora de Managua, configurable) aunque la página esté abierta.
- Primera apertura con una pequeña animación; las reaperturas son directas.
- Barra de progreso, álbum de recuerdos con los días ya descubiertos, música ambiental opcional (siempre apagada hasta que ella la active) y una celebración al descubrirlo todo.
- Sin servidor, sin analítica, sin cookies, sin servicio externo salvo YouTube cuando hay un video.
- Todo el texto visible sale de `content/calendar.json` y de los archivos de cada día. El código no se toca para el uso diario.

## Stack

- [Vite 6](https://vite.dev/) + TypeScript, sin framework de interfaz.
- Fuentes empaquetadas con `@fontsource` (Cormorant Garamond, Nunito, Caveat); no se usa Google Fonts.
- Vitest (+ jsdom) para pruebas unitarias; Playwright para pruebas de extremo a extremo.
- GitHub Actions + GitHub Pages para publicar.
- Dependencias de ejecución: solo las tres fuentes.

## Arquitectura

```
 content/                       (tú escribes aquí)
   calendar.json  days/  media/
        │
        ▼
 plugin de contenido (tools/vite-content-plugin.ts + tools/content/pipeline.ts)
        │   build: solo días publicados con desbloqueo ≤ ahora + buildLookaheadDays (1 día)
        │   dev:   todos los publicados, sin filtrar por fecha (manda el simulador)
        ▼
 dist/content/  calendar.json · manifest.json · days/day-XX.json · media/…   ← lo único público
        │
        ▼
 app (src/)  ──  lee manifest.json, pide cada día al abrirlo, valida y dibuja los bloques
                 estado de las casillas = hora de Managua + progreso guardado en LocalStorage

 Solo en desarrollo (npm run dev / npm run editor; NO llegan a dist/):
   · editor visual  (editor.html + src/editor/ + tools/vite-editor-plugin.ts)
   · simulador "Sim" (src/dev/) y contenido de demostración (content/demo/)
```

Puntos clave:

- El build **no copia** borradores, `content/demo` ni el editor. `npm run verify:dist` falla si encuentra alguno en `dist/` y también si hay un día sin publicar o aún no desbloqueado.
- La app usa `base: './'` y rutas con `#/`, así que funciona en `https://USUARIO.github.io/REPOSITORIO/` sin importar el nombre del repositorio.
- **Desviación deliberada de la especificación:** los medios viven en `content/media/` y no en `assets/`. Así el build puede copiar solo la multimedia de los días ya desbloqueados y no filtrar las fotos de los días futuros.

## Estructura de carpetas

```
index.html                  entrada de la app pública
editor.html                 entrada del editor (solo desarrollo; no entra al build)
content/
  calendar.json             configuración central (ver Configuración)
  days/day-01.json …        sorpresas publicadas
  media/day-01/…            fotos, videos y audios de cada día ("media/day-01/foto.jpg")
  media/music/…             música ambiental (opcional)
  demo/                     días de demostración 1–6 y su media (solo desarrollo)
drafts/                     borradores del editor (ignorada por git; la crea el editor)
  day-07.json  media/day-07/…
src/                        código de la app (content, core, blocks, ui, styles, dev, editor)
tools/                      Node: pipeline de contenido, validación, verificación de dist, API del editor
tests/                      unit/, e2e/ y fixtures/
docs/                       spec.md y guia-publicar-sorpresa.md
.github/workflows/deploy.yml   validación, pruebas, build y despliegue
```

## Requisitos

- Node.js **20.13 o superior** (el CI usa Node 22) y npm.
- Git.
- Un navegador moderno. Para ver el sitio publicado se recomienda abrirlo en **Safari o Chrome**, no dentro del navegador interno de WhatsApp o Instagram (ver [Limitaciones de LocalStorage](#limitaciones-de-localstorage)).

## Ejecución local

```bash
npm install
npm run dev
```

Abre la dirección que imprime Vite (normalmente `http://localhost:5173/`). En desarrollo:

- Se muestran **todos** los días publicados, sin importar la fecha real; el estado de cada casilla depende de la fecha simulada (ver [Simulación](#simulación)).
- Cualquier cambio en `content/` recarga la página.
- Aparece el botón flotante **🛠 Sim** abajo a la izquierda.

Otros comandos útiles: `npm run build` (genera `dist/`), `npm run preview` (sirve `dist/` tal como quedará publicado).

## Editor visual

```bash
npm run editor
```

Levanta el servidor de desarrollo y abre `editor.html` en tu navegador. **Solo funciona en tu computadora**: no existe en el sitio publicado y no usa tokens ni contraseñas; escribe directamente en tu carpeta del proyecto.

Qué ofrece:

- Lista de los días 1 a 25 con su estado: publicado (●), borrador (◐) o vacío (○), y la fecha de desbloqueo.
- Formulario del día: Borrador/Publicada, título, subtítulo, texto de previsualización (se guarda, pero por ahora no se muestra), portada, firma y la lista de bloques (agregar, reordenar con ↑ ↓, eliminar). Subir imágenes, audios y videos desde el mismo formulario.
- Vista previa en vivo: la casilla abierta y la sorpresa completa en un marco de teléfono de 390 px.
- Botones: **Guardar borrador** / **Guardar y publicar** (es el mismo botón: cambia de nombre según el interruptor Borrador/Publicada), **Validar**, **Exportar JSON**, **Importar JSON** y **Eliminar día**. Los errores de validación aparecen junto a cada campo.

Flujo **borrador → publicado**:

| Estado | Dónde queda el JSON | Dónde queda la media subida | ¿Va a git? |
|---|---|---|---|
| Borrador (Publicada desactivada) | `drafts/day-XX.json` | `drafts/media/day-XX/` | No (`drafts/` está en `.gitignore`) |
| Publicada | `content/days/day-XX.json` | `content/media/day-XX/` | Sí |

Los **borradores se guardan aunque estén incompletos** (los problemas salen como avisos en el resumen, sin impedir guardar). **Publicar y exportar sí son estrictos**: con errores pendientes no se publica ni se exporta nada. Además, solo se pueden publicar los días que el calendario muestra (hasta `endDay`, o el 25 con `enableDay25`); para los demás el interruptor queda desactivado y solo cabe el borrador.

Al guardar como **Publicada**, el editor mueve el JSON a `content/days/`, borra el borrador y mueve a `content/media/day-XX/` toda la media que el día usa y que estaba en `drafts/media/day-XX/`. Al volver a guardar como borrador, el JSON vuelve a `drafts/`. Si abres el editor fuera de `npm run editor` (modo sin conexión), **Guardar, Eliminar y Subir** se desactivan y solo quedan Importar y Exportar.

### Editor desde el celular

```bash
npm run editor:celular
```

Igual que `npm run editor`, pero el servidor también escucha en tu red local. En la terminal aparece, debajo de las direcciones de Vite, un enlace como `http://192.168.0.29:5173/editor.html?clave=…`. Ábrelo en el celular **conectado al mismo Wi-Fi** que la computadora: puedes escribir y subir fotos o audios directo desde el teléfono. Los archivos se guardan en la computadora, como siempre; el `git push` se sigue haciendo desde ahí.

- La **clave** impide que otro aparato de la red modifique tus archivos. Se guarda fuera del proyecto, en `.nuestro-diciembre/clave-celular` dentro de tu carpeta de usuario (Vite sirve todo lo que hay en la carpeta del proyecto, así que ahí se podría descargar), para que el enlace siga valiendo; borra ese archivo para generar otra. Sin la clave, el editor abre pero no puede leer ni guardar nada.
- Solo se aceptan IPs privadas (`192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`). Desde la computadora, `localhost` sigue funcionando sin clave.
- La primera vez, Windows puede preguntar si permites a **Node.js** usar la red: acepta solo en **redes privadas**. Si el celular no conecta, revisa que la red Wi-Fi de Windows sea de tipo **Privada**.
- Úsalo solo en tu Wi-Fi de casa, no en redes públicas: mientras corre, cualquier aparato de esa red puede ver la app y los borradores (no modificarlos). Ciérralo con `Ctrl+C` al terminar.
- Si la computadora tiene varias direcciones (por ejemplo `192.168.56.1` de VirtualBox), usa la de tu Wi-Fi.

## Crear una sorpresa

**Con el editor (recomendado):** `npm run editor` → elige el día → agrega bloques → revisa la vista previa → activa **Publicada** → **Guardar y publicar**.

**A mano:** crea `content/days/day-07.json` (dos dígitos, siempre `day-XX.json`). Puedes partir de `content/demo/day-01.json` como plantilla (los de `demo/` nunca se publican). Al copiarla a `content/days/` **quita o reemplaza `cover`** (la multimedia de la demo no está en `content/media`, así que la validación fallaría) y **cada texto entre corchetes** (`[Demo]`…); deja `"published": true` solo cuando esté lista.

```json
{
  "day": 7,
  "published": true,
  "title": "Título de la sorpresa",
  "subtitle": "Una línea opcional",
  "cover": "media/day-07/portada.jpg",
  "preview": "Texto breve (opcional; se guarda, pero todavía no se muestra)",
  "blocks": [
    { "type": "text", "content": "Un mensaje con **negrita** y *cursiva*." },
    { "type": "image", "src": "media/day-07/foto.jpg", "alt": "Descripción de la foto", "caption": "Pie de foto" }
  ],
  "signature": "Con todo mi amor."
}
```

Reglas:

- `day` debe coincidir con el nombre del archivo (`day-07.json` → `7`).
- `title` es obligatorio. `subtitle`, `cover`, `preview` y `signature` son opcionales; sin `signature` se usa la de `calendar.json`.
- `preview` se guarda para uso futuro y **por ahora no se muestra**: la casilla enseña la portada y el título.
- Un día con `published: true` necesita al menos un bloque. Con `published: false` no se despliega nunca.
- Las rutas de media empiezan con `media/` (por ejemplo `media/day-07/foto.jpg`, que corresponde al archivo `content/media/day-07/foto.jpg`) o son URL `https://`. No se admiten `..`.
- Los días sin archivo son válidos: esa casilla muestra el mensaje de "preparando algo especial" una vez desbloqueada.
- Los textos entre corchetes (`[Tu firma]`) se tratan como pendientes: `npm run validate:content` avisa si quedan. **Antes de publicar la primera sorpresa** debes reemplazar `signature` y `messages.allOpened.message` en `content/calendar.json`: en cuanto hay un día publicado, `validate:content` falla (y el despliegue se bloquea) mientras queden textos provisionales.

### Los 16 tipos de bloque

| `type` | Para qué sirve | Campos (obligatorios en negrita) | Ejemplo mínimo |
|---|---|---|---|
| `text` | Mensaje en Markdown seguro (`**negrita**`, `*cursiva*`, listas con `- `, citas con `> `) | **`content`**, `style` (`normal` o `dedication`) | `{ "type": "text", "content": "Hola." }` |
| `image` | Una foto con ampliación | **`src`**, `alt`, `caption` | `{ "type": "image", "src": "media/day-07/foto.jpg" }` |
| `gallery` | Varias fotos (carrusel adaptable) | **`images`** (lista de `{ src, alt?, caption? }`), `caption` | `{ "type": "gallery", "images": [{ "src": "media/day-07/a.jpg" }] }` |
| `youtube` | Video de YouTube embebido | **`url`**, `title`, `caption` | `{ "type": "youtube", "url": "https://youtu.be/ID_DE_11_CARACTERES" }` |
| `video` | Video MP4 propio, con controles | **`src`**, `poster`, `caption` | `{ "type": "video", "src": "media/day-07/clip.mp4" }` |
| `audio` | Canción o nota de voz | **`src`**, `title`, `caption` | `{ "type": "audio", "src": "media/day-07/nota.m4a" }` |
| `letter` | Carta con diseño de papel; puede incluir otros bloques (menos otra carta) | **`content`**, `greeting`, `signature`, `blocks` | `{ "type": "letter", "content": "Querida…" }` |
| `quote` | Frase destacada | **`text`**, `author` | `{ "type": "quote", "text": "Una frase." }` |
| `link` | Botón con enlace externo `http(s)` | **`url`**, **`label`**, `description` | `{ "type": "link", "url": "https://ejemplo.com", "label": "Ver" }` |
| `question` | Pregunta navideña con dos botones, Sí y No; su respuesta queda guardada en su dispositivo y puede cambiarla | **`question`**, `eyebrow` (texto pequeño de arriba), `yesLabel` (por defecto `¡Sí!`), `noLabel` (por defecto `No`), `yesReply` y `noReply` (mensaje en texto plano según lo que responda), `id` (por defecto `pregunta`) | `{ "type": "question", "question": "¿Pasamos la Navidad juntos?", "yesReply": "Entonces es una cita.", "noReply": "Igual te quiero muchísimo." }` |
| `coupon` | Vale con un botón **Canjear** que queda inhabilitado al usarlo; el canje se guarda en su dispositivo | **`title`**, `eyebrow`, `description`, `buttonLabel` (por defecto `Canjear`), `redeemedReply` (mensaje al canjearlo), `id` (por defecto `cupon`) | `{ "type": "coupon", "title": "Vale por una cita" }` |
| `cake` | Pastel de cumpleaños: ella toca cada velita (o le sopla al teléfono, si hay micrófono) y, al apagar la última, cae confeti y aparece lo que va dentro. Queda guardado en su dispositivo. Solo suelto en el día, nunca dentro de otro bloque | `eyebrow`, `title`, `candles` (`"1"`–`"9"`, por defecto `"5"`), `age` (velas con forma de número, p. ej. `"25"`; reemplaza a `candles`), `doneTitle`, `wish`, `blocks` (lo que se revela; puede llevar una carta), `id` (por defecto `pastel`) | `{ "type": "cake", "candles": "5", "blocks": [ { "type": "letter", "content": "…" } ] }` |
| `counter` | Contador en vivo (se mueve cada segundo): el tiempo que ha pasado desde una fecha, con el total en días, horas y minutos, o una cuenta regresiva hasta ella. Usa la hora del calendario (Managua) | **`date`** (`"2025-04-26"` o `"2025-04-26 20:30"`), `direction` (`since` por defecto, o `until`), `eyebrow`, `title`, `caption`, `doneText` (al llegar la fecha, solo con `until`) | `{ "type": "counter", "date": "2025-04-26", "title": "Llevamos juntos" }` |
| `flipcards` | Rejilla de tarjetas boca abajo: al tocar una, gira y muestra su reverso. Cuenta cuántas ha descubierto y, al voltearlas todas, muestra `doneText`. No se guarda: al reabrir vuelven a estar boca abajo | **`cards`** (de 1 a 12: **`front`**, **`back`**, `image` opcional en el frente, `alt`), `title`, `intro`, `doneText` | `{ "type": "flipcards", "cards": [ { "front": "5 de abril", "back": "Nuestra primera cita." } ] }` |
| `quiz` | Preguntas de opción múltiple, una a la vez. Al elegir ve si acertó (la correcta en verde) y la nota de la pregunta; al final, "Acertó N de M", una frase según el puntaje y `doneText`, con un botón para jugar otra vez. No se guarda | **`questions`** (de 1 a 10: **`question`**, **`options`** de 2 a 4, **`answer`** = posición de la correcta empezando en 0, `note` opcional), `title`, `intro`, `doneText` | `{ "type": "quiz", "questions": [ { "question": "¿Dónde nos conocimos?", "options": ["En la U", "En Tinder"], "answer": 1 } ] }` |
| `recall` | Recuerda una pregunta de otro día y muestra un texto según lo que respondió en ese teléfono (Sí, No o sin respuesta). Solo lee la respuesta | **`fromDay`** (texto, `"1"` a `"25"`), **`question`**, **`yesText`**, `noText`, `emptyText`, `eyebrow`, `id` (el de la pregunta original, si tenía) | `{ "type": "recall", "fromDay": "1", "question": "¿Pasamos la Navidad juntos?", "yesText": "Y hoy por fin es 24." }` |

La guía rápida repite esta tabla con ejemplos más completos.

Sobre `question`: el `id` solo importa si un mismo día lleva **más de una** pregunta; cada una necesita el suyo (minúsculas sin acentos, números y guiones, hasta 40 caracteres) y `validate:content` falla si dos se repiten. Cambiar el `id` de una pregunta ya publicada hace que se olvide la respuesta que ella ya había dado. Puede ir también dentro de una `letter`. Si no escribes `yesReply` o `noReply`, esa respuesta solo muestra el aviso de que quedó guardada.

## Editar una sorpresa

- **Publicada:** ábrela en el editor (clic en el día), cambia lo que necesites y **Guardar y publicar**. O edita `content/days/day-XX.json` a mano.
- **Volverla borrador** (para retirarla del sitio): desactiva Publicada y guarda, o pon `"published": false`. En el siguiente despliegue deja de estar en el sitio. Ojo: su multimedia **se queda en `content/media/`** (sigue en git y, por tanto, pública en GitHub); bórrala a mano si no debe verse. Si ella ya había abierto ese día, la casilla vuelve a mostrarse como "preparándose" hasta que lo publiques otra vez (su progreso se conserva).
- **Quitarla del todo:** **Eliminar día** en el editor (borra el JSON; la media no se toca) o borra el archivo.
- Después de cualquier cambio: `git add content && git commit -m "…" && git push`. Quien ya abrió ese día lo verá actualizado la próxima vez que lo abra; el progreso no se reinicia al cambiar contenido.
- Valida siempre antes de subir: `npm run validate:content`.

## Imágenes

- Van en `content/media/day-XX/` y se citan como `media/day-XX/nombre.jpg`. Formatos permitidos en el editor: `jpg`, `jpeg`, `png`, `webp`, `gif`, `svg`. Las fotos del iPhone en formato **HEIC no se aceptan**: expórtalas o conviértelas a JPG antes (por ejemplo, al compartirlas desde Fotos elige el formato "Más compatible", o ábrelas en el Mac o en Windows y expórtalas como JPG).
- Las que subas con el **editor** se comprimen solas en tu navegador: lado mayor máximo 1600 px y JPEG con calidad 0.82 (GIF y SVG se dejan tal cual; si la compresión no reduce el peso se conserva el original). Los nombres se limpian a minúsculas, números, `-`, `_` y `.`.
- Si las pones a mano, redúcelas antes (una foto de teléfono de 5 MB tarda en cargar con datos móviles). Apunta a menos de 400 KB por foto.
- Las imágenes se cargan de forma diferida y se pueden ampliar al tocarlas.
- Escribe siempre el campo `alt` (descripción): es lo que lee un lector de pantalla.
- Recuerda: **todo archivo desplegado es público por su URL** (ver [Limitaciones de privacidad](#limitaciones-de-privacidad-y-seguridad)).

## Videos de YouTube

Pega el enlace en un bloque `youtube`. Se aceptan estos formatos:

- `https://www.youtube.com/watch?v=ID`
- `https://youtu.be/ID`
- `https://www.youtube.com/shorts/ID`
- `https://www.youtube.com/embed/ID`
- `https://m.youtube.com/watch?v=ID`
- `https://music.youtube.com/watch?v=ID`

El ID tiene 11 caracteres. El editor muestra "✓ ID detectado" o "✗ URL no válida", y `npm run validate:content` rechaza lo que no se reconoce.

Cómo se muestra:

- Primero aparece una miniatura (cargada desde `i.ytimg.com`, de YouTube) y **solo al tocarla** se crea el reproductor, que usa `youtube-nocookie.com`, sin reproducción automática. Antes de ese toque solo se pide la miniatura; el reproductor y sus scripts no se cargan.
- Siempre hay un enlace "Ver en YouTube" por si el reproductor embebido no funciona.
- **Aviso:** algunos videos tienen desactivado el embebido (muchos videos musicales oficiales). En ese caso el reproductor muestra un error y solo sirve el enlace a YouTube. Prueba cada video en la vista previa antes de publicar.
- Un video "No listado" se puede embeber y ver con el enlace, pero **no es privado**: cualquiera con el enlace lo ve.
- Para videos propios largos, YouTube suele ser mejor opción que un MP4 dentro del repositorio.

## Audios

- Bloque `audio` con `src` (por ejemplo `media/day-09/nota-de-voz.m4a`) y `title` opcional. Formatos permitidos en el editor: `mp3`, `m4a`, `wav`, `ogg`. Los videos MP4 propios usan el bloque `video`.
- Nunca suenan solos: el navegador exige que ella pulse reproducir.
- **Música ambiental** (opcional): copia el archivo a `content/media/music/` y pon en `calendar.json`:

  ```json
  "music": { "src": "media/music/cancion.mp3", "title": "Nombre de la canción" }
  ```

  Con `"src": null` no aparece el botón de música. Empieza siempre apagada; solo suena cuando ella pulsa "Activar música". El archivo de música se incluye siempre en el despliegue.
- Pesos: el editor admite archivos de hasta 25 MB. GitHub rechaza archivos de más de 100 MB y recomienda sitios de Pages por debajo de 1 GB; con decenas de fotos y algún audio estás muy lejos de eso, pero cuida los videos MP4.
- Respeta los derechos de autor de lo que subas (el repositorio es público; ver abajo).

## Publicar una nueva sorpresa

```bash
npm run validate:content
git add content/
git commit -m "Sorpresa día 7"
git push
```

Al hacer push a `main`, GitHub Actions valida, prueba, construye y despliega. El sitio se actualiza en unos **4 a 8 minutos** (el flujo ejecuta pruebas y build antes de publicar): revisa la pestaña **Actions** del repositorio y recarga.

Cómo decide el build qué incluir:

- Solo los días con `published: true` cuyo desbloqueo ocurra como máximo **1 día después de ahora** (`buildLookaheadDays`). Un día más lejano no se copia al sitio aunque esté en el repositorio.
- El flujo de despliegue también se ejecuta **cada noche a las 00:05 hora de Managua** (`cron: '5 6 * * *'`, hora UTC). Así, un día que subiste con antelación aparece solo cuando se acerca su fecha, sin que tengas que hacer nada. Esa ejecución nocturna **no corre las E2E** (validación, tipos, pruebas unitarias, build y `verify:dist` sí); si falla, vuelve a lanzarla desde *Actions* → el flujo → *Run workflow*.
- Puedes lanzarlo a mano desde Actions → el flujo de despliegue → *Run workflow* (`workflow_dispatch`).
- Un día desbloqueado cuyo JSON no está desplegado se ve como "pendiente" ("Estoy preparando algo especial para ti…") hasta que lo publiques; después, ella puede abrirlo cuando vuelva.

Recomendación: mantén las sorpresas futuras como **borradores** (carpeta `drafts/`, que git ignora) y publica cada una cerca de su fecha, idealmente la noche anterior o, como muy tarde, **30 minutos antes de la medianoche** (con `buildLookaheadDays: 1` el archivo del día siguiente se despliega por adelantado, y la ejecución nocturna de las 00:05 también lo incluye; si lo subes a las 23:55, el despliegue de 4 a 8 minutos puede no estar listo cuando ella abra la casilla). Si el repositorio es público (necesario en una cuenta gratuita), lo que subas antes de tiempo se puede leer en GitHub. Detalles en [Limitaciones de privacidad](#limitaciones-de-privacidad-y-seguridad).

## Modificar el diseño

- **Colores:** `theme.colors` en `content/calendar.json` (`rose`, `blush`, `wine`, `red`, `cream`, `gold`, todos `#RRGGBB`). Se aplican al cargar la página.
- **Tokens de diseño:** `src/styles/tokens.css` define variables CSS: colores de marca, tinta (`--ink`, `--ink-soft`), lámina dorada, sombras, radios (`--radius-s/m/l`), espaciado (`--space-1…8`), tipografías (`--font-display`, `--font-body`, `--font-hand`), duraciones (`--dur-1…3`) y medidas de estructura (`--tap`, `--dock-h`). Los valores de ese archivo son el respaldo de los colores de `calendar.json`.
- **Contraste:** el dorado y el rosa son decorativos. El texto sobre fondo crema debe usar `--ink` o `--wine`; si cambias la paleta, comprueba que siguen legibles.
- **Efectos:** `effects.snow` (nieve), `effects.lights` (luces) y `effects.particles` (corazones y destellos al abrir una sorpresa y lluvia de corazones de la celebración final) en `calendar.json`; en `false` cada uno se apaga por completo. Quien visita puede además elegir "Reducir efectos", y se respeta la preferencia de movimiento reducido del sistema.
- **Textos de la interfaz:** casi todo sale de `calendar.json`; unas pocas etiquetas menores ("Cerrar", "Álbum"…) están en `src/ui/strings.ts`.

## Configuración

Todo está en `content/calendar.json`. Tras editarlo, ejecuta `npm run validate:content`. Los campos de fecha (`year`, `month`, `startDay`, `endDay`, `enableDay25`, `order`, `timezone`, `unlockTime`) se pueden cambiar con seguridad: las pruebas automáticas usan su propio calendario de prueba y no dependen de este archivo.

| Campo | Qué hace |
|---|---|
| `id` | Identificador único del calendario. Forma la clave de LocalStorage (`nuestro-diciembre:{id}:v1`): si lo cambias, todos pierden su progreso. |
| `title` | Título del calendario (pestaña y cabecera). |
| `subtitle` | Línea bajo el título. |
| `herName` | Nombre o apodo de ella ("Para ti, …"). |
| `signature` | Tu firma por defecto al final de cada sorpresa (si el día no tiene `signature`). Quedó como `[Tu firma]`: reemplázala. |
| `year` | Año del calendario (2026). |
| `month` | Mes (1–12); 12 = diciembre. |
| `startDay` | Primer día con sorpresa (1). |
| `endDay` | Último día (hasta 24). El último día se presenta como sorpresa final. |
| `enableDay25` | `true` agrega el día 25 (Navidad) como sorpresa final. |
| `timezone` | Zona horaria que manda para desbloquear, sin importar la del teléfono (`America/Managua`, UTC−6 sin horario de verano). |
| `unlockTime` | Hora del desbloqueo `HH:MM` (`00:00`). |
| `order` | `"chronological"` o una lista con todos los días en el orden de casillas que quieras (cada día exactamente una vez). |
| `buildLookaheadDays` | Cuántos días de antelación puede tener un día para entrar al despliegue (1). Con 0 solo se despliega lo ya desbloqueado, pero entonces el nuevo día depende de que corra el despliegue justo tras la medianoche. |
| `birthdayDay` | Opcional. El día de su cumpleaños: esa casilla tiene diseño propio (banderines, globos y pastel; en el móvil ocupa dos filas) y una apertura especial con confeti. Debe ser un día del calendario anterior al último. |
| `welcome.title` · `subtitle` · `paragraphs` · `signoff` · `button` | Texto de la pantalla de bienvenida (sobre). |
| `messages.locked` | Frases que salen al tocar una casilla bloqueada. |
| `messages.pending` | Frase para un día ya desbloqueado pero sin sorpresa publicada. |
| `messages.available` | Frase de las casillas disponibles ("¡Ábreme, amor!"). |
| `messages.secondary` | Frases que rotan en el calendario según la visita. |
| `messages.beforeStart` | Texto antes del 1 de diciembre. |
| `messages.afterEnd` | Texto cuando diciembre ya terminó (las sorpresas siguen disponibles). |
| `messages.allOpened.title` · `message` | Celebración al descubrirlo todo. `message` quedó como `[Escribe aquí tu mensaje final]`: reemplázalo. |
| `messages.christmas` | Encabezado de la sorpresa final. |
| `music.src` · `music.title` | Música ambiental opcional (`null` = sin música). |
| `effects.snow` · `lights` · `particles` | Activa o apaga nieve, luces y partículas (corazones y destellos al abrir una sorpresa y en la celebración final). |
| `theme.colors.*` | Los seis colores de marca (ver [Modificar el diseño](#modificar-el-diseño)). |

`validate:content` solo avisa de los textos que sigan entre corchetes mientras no haya sorpresas publicadas; con al menos un día publicado, esos textos provisionales son un **error** y el despliegue se bloquea. Reemplaza `signature` y `messages.allOpened.message` antes de publicar la primera sorpresa.

## Simulación

Solo en `npm run dev` (nunca en `dist/`). El botón **🛠 Sim** despliega un panel con:

- La fecha simulada en Managua y un selector de fecha y hora (interpretado en la zona del calendario).
- Atajos: "30 nov 23:59:50" (ver el desbloqueo en vivo), "1 dic 00:00", "Medianoche siguiente −5 s", "Día 24", "Después de Navidad (26 dic)" y "Hora real".
- Casillas por día para **ocultar el contenido** y ver cómo se ve un día pendiente.
- "Abrir días 1…N" para rellenar el progreso, "Reiniciar progreso", "Ver celebración final" y "Vista móvil 390 px".
- **Fuente: contenido real / demostración.** Con "demostración" la app lee `content/demo/` (días 1–6 con carta, foto, YouTube, galería, texto y nota de voz, todos con el prefijo "[Demo]"), sin tocar tus días reales. La demo nunca se despliega.

La fecha simulada se conserva mientras la pestaña siga abierta. Para probar un día real: pon la fecha de ese día en Sim y ábrelo.

## Pruebas

```bash
npm test               # unitarias (Vitest): fechas, estados, validación, bloques, pipeline…
npm run test:e2e       # extremo a extremo (Playwright) sobre un build con contenido de prueba
npm run check          # validate:content + typecheck + test + build + verify:dist
```

La primera vez que uses Playwright instala el navegador: `npx playwright install chromium`. También existen `npm run typecheck`, `npm run validate:content` y `npm run verify:dist`. Las pruebas E2E fijan el reloj, así que cubren la medianoche en vivo, otra zona horaria, LocalStorage manipulado y la vista móvil. El flujo de GitHub Actions ejecuta todo esto en cada push (la ejecución nocturna omite las E2E) y no publica si algo falla.

## Despliegue en GitHub Pages

1. **Crear el repositorio** en GitHub (por ejemplo `REPOSITORIO`). Con una cuenta gratuita, Pages solo se publica desde un repositorio **público**; lee antes [Limitaciones de privacidad](#limitaciones-de-privacidad-y-seguridad).
2. **Conectar y subir** (rama `main`):

   ```bash
   git remote add origin https://github.com/USUARIO/REPOSITORIO.git
   git branch -M main
   git push -u origin main
   ```

3. **Activar Pages:** en GitHub, *Settings → Pages → Build and deployment → Source: **GitHub Actions***. Sin este paso el sitio queda en blanco o con el README.
4. El push dispara `.github/workflows/deploy.yml`. Sigue el progreso en la pestaña **Actions**.
5. **URL final:** `https://USUARIO.github.io/REPOSITORIO/`.

El flujo se ejecuta en cada push a `main`, a mano (`workflow_dispatch`) y cada noche a las 00:05 de Managua. Hace: `npm ci` → `validate:content` → `typecheck` → `npm test` → E2E con Playwright (la ejecución nocturna las omite) → `build` → `verify:dist` → publica `dist/`. Si falla cualquier paso, no se despliega y la versión anterior sigue en línea (si fallan las E2E, el informe de Playwright queda como artefacto de la ejecución).

## Limitaciones de privacidad y seguridad

Lee esto una vez con calma; es lo que conviene saber antes de poner fotos reales.

- **El bloqueo por fecha es experiencia, no seguridad.** Impide abrir una casilla desde la interfaz, nada más. GitHub Pages sirve archivos estáticos: no hay servidor que decida quién ve qué.
- **No hay un reloj de servidor confiable.** El desbloqueo se calcula con la hora del dispositivo, interpretada en la zona del calendario (Managua) y no en la del teléfono. Si ella cambia la hora de su teléfono, puede adelantar casillas. LocalStorage manipulado, en cambio, no desbloquea nada: un día futuro nunca aparece como disponible por eso.
- **Todo archivo desplegado es público por su URL.** Cualquiera que conozca (o adivine) `…/content/days/day-05.json` o `…/content/media/day-05/foto.jpg` puede descargarlo sin abrir la app, y las herramientas de desarrollo del navegador muestran todo lo que la página descarga.
- **El build solo despliega días ya desbloqueados, más 1 día de antelación** (`buildLookaheadDays`). Por eso la sorpresa de mañana puede ser accesible por URL desde la 00:05 de hoy.
- **El repositorio público también es una fuente.** Si subes con `git push` un JSON o una foto de un día futuro, aunque el sitio no lo despliegue, **se puede leer en GitHub** (código, historial, forks). Para no arruinar sorpresas: deja las futuras como **borradores** (`drafts/` no se sube) y publícalas cerca de su fecha. Lo que ya se subió queda en el historial de git aunque lo borres después.
- **`noindex` no hace privado el sitio.** La página lleva `<meta name="robots" content="noindex, nofollow">`, que pide a los buscadores honestos que no la listen. Cualquiera con el enlace puede entrar. No lo compartas públicamente y no pongas datos sensibles (direcciones, teléfonos, documentos).
- **Sin contraseñas ni tokens:** no los hay en el código ni deben ponerse en el contenido.
- **Sin seguimiento:** no hay analítica, publicidad ni cookies. La única conexión externa es YouTube: la miniatura se carga desde `i.ytimg.com` y, al tocar reproducir, el reproductor desde `youtube-nocookie.com`.

## Limitaciones de LocalStorage

- El progreso (días abiertos, fecha en que los descubrió, introducción vista, preferencias de música y efectos) se guarda en LocalStorage: es **por navegador y por dispositivo**. Si abre el sitio en el teléfono y luego en la computadora, empezará de cero en el segundo.
- **Se pierde** si borra los datos del sitio o del navegador, si usa una ventana privada o si el navegador limpia el almacenamiento. Nada se envía a ningún servidor.
- Los **navegadores internos de redes sociales** (WhatsApp, Instagram, Facebook…) y algunos modos privados de Safari pueden bloquear el almacenamiento. La app sigue funcionando, guarda el progreso solo en memoria y muestra un aviso discreto, pero se perderá al cerrar. Por eso conviene decirle que abra el enlace en **Safari o Chrome** (o "Abrir en el navegador" desde el menú del enlace).
- La respuesta a un bloque `question` (Sí o No) vive **solo en el dispositivo y navegador de ella**, junto con el resto del progreso: si borra los datos del sitio o abre el calendario en otro teléfono, pierde su respuesta y volverá a ver la pregunta sin responder. **Tú no la recibes**: no hay servidor que la envíe, así que la única forma de saber lo que contestó es preguntárselo.
- El canje de un bloque `coupon` se guarda igual: **tú no recibes aviso**, y si ella borra los datos del sitio o cambia de teléfono el cupón vuelve a aparecer sin canjear.
- Publicar o cambiar contenido no reinicia el progreso. Cambiar el `id` del calendario, sí.

## Solución de problemas

| Síntoma | Qué revisar |
|---|---|
| La sorpresa de hoy no aparece (casilla "pendiente") | 1) ¿Tiene `"published": true`? 2) ¿El archivo se llama `day-XX.json` y `day` coincide? 3) ¿Pasó ya su fecha (o está a un día como máximo)? 4) ¿Hiciste `git push` a `main` y terminó la Action en verde (pestaña **Actions**)? 5) `npm run validate:content` sin errores. |
| La Action falla | Abre la ejecución: casi siempre es un error de validación del JSON (te dice el archivo y el campo), una media que no existe o textos provisionales (`[…]`) en `calendar.json`. Corrige, vuelve a hacer push. Si fue la ejecución nocturna, relánzala desde *Actions* → *Run workflow*. |
| La Action falla tras editar `calendar.json` | Ejecuta `npm run check` en tu computadora y lee el error: te dice qué validación o prueba no pasa. |
| Una casilla sigue bloqueada aunque ya es la fecha | La hora la decide el reloj del dispositivo en zona Managua. Comprueba que el teléfono tenga fecha y hora automáticas. Recarga. |
| Un video de YouTube no se reproduce | Probablemente el autor desactivó el embebido: usa el enlace "Ver en YouTube" o elige otro video. Comprueba que la URL sea válida (el editor lo indica). |
| Las imágenes no cargan | La ruta debe empezar con `media/` y apuntar a un archivo de `content/media/` (mayúsculas y minúsculas importan en Pages). Ejecuta `npm run validate:content`. |
| Página en blanco o solo el README en Pages | *Settings → Pages → Source* no está en **GitHub Actions**. |
| Veo la versión vieja después de publicar | Caché: recarga forzada (Ctrl+Shift+R, Cmd+Shift+R, o en el móvil cierra y reabre la pestaña). Espera unos 4 a 8 minutos tras el push (lo que tarda la Action). |
| `npm run dev` falla al arrancar | Comprueba `node -v` (≥ 20.13) y vuelve a ejecutar `npm install`. |
| `npm run verify:dist` falla | Hay un borrador, un día no desbloqueado o una herramienta de desarrollo en `dist/`. El mensaje indica cuál. No lo evites: es lo que protege las sorpresas futuras. |
| Se perdió el progreso | Datos del navegador borrados o dispositivo distinto (ver [Limitaciones de LocalStorage](#limitaciones-de-localstorage)). |
