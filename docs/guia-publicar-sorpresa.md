# Publicar la sorpresa de hoy en 5 pasos

Sin tocar código. Tiempo: unos 10 minutos más lo que tardes en escribir. El detalle completo está en el [README](../README.md).

## Los 5 pasos

1. **Abre el editor.** En la carpeta del proyecto:

   ```bash
   npm run editor
   ```

   Se abre una pestaña del navegador con el editor (solo funciona en tu computadora).

2. **Elige el día y arma la sorpresa.** Clic en el día de la lista de la izquierda → escribe el título → **＋ Agregar bloque** (texto, foto, carta…) → sube tus fotos o audios desde el mismo bloque. A la derecha ves cómo quedará la casilla y la sorpresa en un teléfono. Pulsa **Validar** para revisar errores.

3. **Márcala como Publicada y Guarda.** Activa el interruptor **Publicada** (si lo dejas en *Borrador*, el archivo queda en `drafts/` y no se sube a ningún lado) y pulsa **Guardar**. El editor mueve el archivo a `content/days/` y tus fotos a `content/media/`.

4. **Súbela a GitHub.**

   ```bash
   git add content
   git commit -m "Sorpresa día 7"
   git push
   ```

   Cambia el `7` por el día que toque. Opcional, antes de subir: `npm run validate:content` (debe terminar sin errores).

5. **Comprueba el resultado.** En GitHub abre la pestaña **Actions** y espera a que la última ejecución salga en verde (unos 2 minutos). Abre el enlace del sitio (`https://USUARIO.github.io/REPOSITORIO/`), recarga con Ctrl+Shift+R y mira que la casilla de hoy esté disponible.

> **Antes del paso 4, recuerda:** si el repositorio es público, lo que subes se puede leer en GitHub aunque el sitio todavía no lo muestre. Sube cada sorpresa cerca de su fecha (ese mismo día o la noche anterior) y deja las demás como *Borrador*.

## Variante sin editor

Si prefieres escribir el JSON a mano:

1. Copia una plantilla: `content/demo/day-01.json` → `content/days/day-07.json` (siempre `day-` y dos dígitos).
2. Cambia `"day": 7`, pon `"published": true`, el título y los bloques. Quita los `[Demo]` del título y los textos de ejemplo.
3. Copia tus fotos a `content/media/day-07/` y cítalas como `"media/day-07/foto.jpg"` (sin barra inicial). Redúcelas antes a menos de ~400 KB.
4. Revisa con `npm run validate:content` y mira el resultado con `npm run dev` (en el panel **🛠 Sim** pon la fecha de ese día para poder abrirlo).
5. Sigue desde el paso 4: `git add content`, `git commit`, `git push`.

## Referencia rápida: los 9 bloques

Los campos en **negrita** son obligatorios. Todas las rutas de media empiezan con `media/`.

| Bloque | Campos | Ejemplo mínimo |
|---|---|---|
| `text` — mensaje (Markdown: `**negrita**`, `*cursiva*`, `- lista`) | **`content`**, `style` (`normal` o `dedication`) | `{ "type": "text", "content": "Hoy pensé en ti." }` |
| `image` — una foto | **`src`**, `alt`, `caption` | `{ "type": "image", "src": "media/day-07/foto.jpg", "alt": "Descripción de la foto" }` |
| `gallery` — varias fotos | **`images`** (cada una con **`src`**, `alt`, `caption`), `caption` | `{ "type": "gallery", "images": [{ "src": "media/day-07/a.jpg" }, { "src": "media/day-07/b.jpg" }] }` |
| `youtube` — video de YouTube | **`url`**, `title`, `caption` | `{ "type": "youtube", "url": "https://youtu.be/ID_DE_11_CARACTERES" }` |
| `video` — MP4 propio | **`src`**, `poster`, `caption` | `{ "type": "video", "src": "media/day-07/clip.mp4" }` |
| `audio` — canción o nota de voz | **`src`**, `title`, `caption` | `{ "type": "audio", "src": "media/day-07/nota.m4a", "title": "Para ti" }` |
| `letter` — carta (puede llevar otros bloques dentro, menos otra carta) | **`content`**, `greeting`, `signature`, `blocks` | `{ "type": "letter", "greeting": "Mi amor:", "content": "Quiero decirte…", "signature": "Tuyo" }` |
| `quote` — frase destacada | **`text`**, `author` | `{ "type": "quote", "text": "Una frase.", "author": "Alguien" }` |
| `link` — botón a una página | **`url`**, **`label`**, `description` | `{ "type": "link", "url": "https://ejemplo.com", "label": "Míralo aquí" }` |

Un día completo con dos bloques:

```json
{
  "day": 7,
  "published": true,
  "title": "Título de la sorpresa",
  "preview": "Texto breve para la casilla",
  "blocks": [
    { "type": "text", "content": "Un mensaje corto." },
    { "type": "youtube", "url": "https://www.youtube.com/watch?v=ID_DE_11_CARACTERES" }
  ]
}
```

URL de YouTube aceptadas: `watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `m.youtube.com` y `music.youtube.com`. Si el autor del video desactivó el embebido, solo funcionará el enlace "Ver en YouTube".

## Si algo no sale

- **La casilla de hoy dice "preparando algo especial":** revisa que `published` sea `true`, que el nombre sea `day-XX.json` y que la Action haya terminado en verde.
- **La Action sale en rojo:** abre la ejecución; el mensaje indica el archivo y el campo con el error. Corrígelo y repite `git add`, `commit` y `push`.
- **Veo la versión anterior:** recarga forzada (Ctrl+Shift+R) y espera un par de minutos.
- **Ella no ve su progreso:** pídele que abra el enlace en Safari o Chrome y no desde WhatsApp o Instagram.

Más casos en la sección *Solución de problemas* del [README](../README.md#solución-de-problemas).
