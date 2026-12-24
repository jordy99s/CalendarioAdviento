# Publicar la sorpresa de hoy en 5 pasos

Sin tocar código. Tiempo: unos 10 minutos más lo que tardes en escribir. El detalle completo está en el [README](../README.md).

## Los 5 pasos

1. **Abre el editor.** En la carpeta del proyecto:

   ```bash
   npm run editor
   ```

   Se abre una pestaña del navegador con el editor (solo funciona en tu computadora).

2. **Elige el día y arma la sorpresa.** Clic en el día de la lista de la izquierda → escribe el título → **＋ Agregar bloque** (texto, foto, carta…) → sube tus fotos o audios desde el mismo bloque. A la derecha ves cómo quedará la casilla y la sorpresa en un teléfono. Pulsa **Validar** para revisar errores.

3. **Márcala como Publicada y Guarda.** Activa el interruptor **Publicada** (si lo dejas en *Borrador*, el archivo queda en `drafts/` y no se sube a ningún lado) y pulsa **Guardar y publicar** (con *Borrador* el botón se llama **Guardar borrador**, y guarda aunque falten cosas; publicar sí exige que todo esté correcto). El editor mueve el archivo a `content/days/` y tus fotos a `content/media/`.

4. **Súbela a GitHub.**

   ```bash
   git add content
   git commit -m "Sorpresa día 7"
   git push
   ```

   Cambia el `7` por el día que toque. Opcional, antes de subir: `npm run validate:content` (debe terminar sin errores).

5. **Comprueba el resultado.** En GitHub abre la pestaña **Actions** y espera a que la última ejecución salga en verde (unos 4 a 8 minutos: la Action prueba y construye antes de publicar). Abre el enlace del sitio (`https://USUARIO.github.io/REPOSITORIO/`), recarga con Ctrl+Shift+R y mira que la casilla de hoy esté disponible.

> **Antes del paso 4, recuerda:** si el repositorio es público, lo que subes se puede leer en GitHub aunque el sitio todavía no lo muestre. Sube cada sorpresa cerca de su fecha y deja las demás como *Borrador*. Lo ideal es la noche anterior o, como muy tarde, **30 minutos antes de la medianoche**: el despliegue tarda de 4 a 8 minutos, y el archivo del día siguiente ya se despliega por adelantado (también en la ejecución nocturna de las 00:05).

> **La primera vez:** en `content/calendar.json` hay dos textos provisionales entre corchetes, `signature` y `messages.allOpened.message`. Reemplázalos **antes de publicar la primera sorpresa**; si no, `npm run validate:content` falla y la Action no despliega nada.

> **Fotos del iPhone:** el formato HEIC no se acepta. Conviértelas a JPG antes de subirlas.

> **Si el editor está sin conexión** (no lo abriste con `npm run editor`), Guardar, Eliminar y Subir están desactivados: solo puedes importar y exportar JSON.

## Variante sin editor

Si prefieres escribir el JSON a mano:

1. Copia una plantilla: `content/demo/day-01.json` → `content/days/day-07.json` (siempre `day-` y dos dígitos).
2. Cambia `"day": 7`, el título y los bloques. **Quita o cambia `cover`** (la multimedia de la demo no existe en `content/media`) y todo texto entre corchetes (`[Demo]`…). Pon `"published": true` solo cuando esté lista.
3. Copia tus fotos a `content/media/day-07/` y cítalas como `"media/day-07/foto.jpg"` (sin barra inicial). Redúcelas antes a menos de ~400 KB.
4. Revisa con `npm run validate:content` y mira el resultado con `npm run dev` (en el panel **🛠 Sim** pon la fecha de ese día para poder abrirlo).
5. Sigue desde el paso 4: `git add content`, `git commit`, `git push`.

## Referencia rápida: los 16 bloques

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
| `question` — pregunta con botones Sí / No (la respuesta queda guardada solo en el teléfono de ella; tú no la recibes) | **`question`**, `eyebrow`, `yesLabel`, `noLabel`, `yesReply`, `noReply`, `id` | `{ "type": "question", "question": "¿Pasamos la Navidad juntos?", "yesReply": "Entonces es una cita.", "noReply": "Igual te quiero muchísimo." }` |
| `coupon` — vale con botón Canjear, que se inhabilita al usarlo (queda guardado solo en el teléfono de ella; tú no recibes aviso) | **`title`**, `eyebrow`, `description`, `buttonLabel`, `redeemedReply`, `id` | `{ "type": "coupon", "title": "Vale por una cita" }` |
| `cake` — pastel de cumpleaños: ella apaga las velitas tocándolas (o soplando, si su teléfono deja usar el micrófono) y se revela lo de dentro, con confeti. Solo suelto en el día | `eyebrow`, `title`, `candles` (`"1"`–`"9"`), `age`, `doneTitle`, `wish`, `blocks`, `id` | `{ "type": "cake", "candles": "5", "blocks": [] }` |
| `counter` — contador en vivo: tiempo desde una fecha (`since`) o cuenta regresiva hasta ella (`until`) | **`date`** (AAAA-MM-DD, opcional HH:MM), `direction`, `eyebrow`, `title`, `caption`, `doneText` | `{ "type": "counter", "date": "2025-04-26" }` |
| `flipcards` — tarjetas que se voltean al tocarlas (frente → reverso) | **`cards`** (1–12, cada una con **`front`**, **`back`**, `image`, `alt`), `title`, `intro`, `doneText` | `{ "type": "flipcards", "cards": [ { "front": "…", "back": "…" } ] }` |
| `quiz` — preguntas de opción múltiple, una a la vez, con puntaje al final | **`questions`** (1–10, cada una con **`question`**, **`options`** (2–4), **`answer`** (0 = la primera opción), `note`), `title`, `intro`, `doneText` | `{ "type": "quiz", "questions": [ { "question": "…", "options": ["…", "…"], "answer": 0 } ] }` |
| `recall` — recuerda lo que respondió otro día | **`fromDay`** (`"1"`–`"25"`), **`question`**, **`yesText`**, `noText`, `emptyText`, `eyebrow`, `id` | `{ "type": "recall", "fromDay": "1", "question": "…", "yesText": "…" }` |

Un día completo con dos bloques:

```json
{
  "day": 7,
  "published": true,
  "title": "Título de la sorpresa",
  "preview": "Texto breve (se guarda, pero todavía no se muestra)",
  "blocks": [
    { "type": "text", "content": "Un mensaje corto." },
    { "type": "youtube", "url": "https://www.youtube.com/watch?v=ID_DE_11_CARACTERES" }
  ]
}
```

El campo `preview` es opcional: se guarda para uso futuro y por ahora **no se muestra** (la casilla enseña la portada y el título).

URL de YouTube aceptadas: `watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `m.youtube.com` y `music.youtube.com`. Si el autor del video desactivó el embebido, solo funcionará el enlace "Ver en YouTube".

## Si algo no sale

- **Quiero retirar una sorpresa publicada:** desactiva *Publicada* y guarda (o `"published": false`) y sube el cambio. Su multimedia se queda en `content/media/` (sigue en git y es pública en GitHub; bórrala a mano si hace falta). Si ella ya la había abierto, la casilla vuelve a decir "preparándose" hasta que la publiques otra vez; su progreso no se pierde.
- **La casilla de hoy dice "preparando algo especial":** revisa que `published` sea `true`, que el nombre sea `day-XX.json` y que la Action haya terminado en verde.
- **La Action sale en rojo:** abre la ejecución; el mensaje indica el archivo y el campo con el error (o que `calendar.json` aún tiene textos provisionales entre corchetes). Corrígelo y repite `git add`, `commit` y `push`. Si tocaste `calendar.json`, ejecuta `npm run check` en tu computadora y lee el error. Si falló la ejecución nocturna (que no corre las E2E), relánzala desde *Actions* → *Run workflow*.
- **Veo la versión anterior:** recarga forzada (Ctrl+Shift+R) y espera un par de minutos.
- **Ella no ve su progreso:** pídele que abra el enlace en Safari o Chrome y no desde WhatsApp o Instagram.

Más casos en la sección *Solución de problemas* del [README](../README.md#solución-de-problemas).
