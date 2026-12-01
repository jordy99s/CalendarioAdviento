# Especificación — Nuestro diciembre: Calendario de Adviento Romántico

> Texto original del encargo (prompt), conservado como fuente de verdad del proyecto.
> El plan de implementación está en `docs/superpowers/plans/2026-11-30-calendario-adviento.md`.

## 1. Rol
Actúa como un desarrollador frontend senior, arquitecto de software y diseñador especializado en UI/UX, experiencias digitales interactivas, microinteracciones y diseño emocional.
Necesito que diseñes, desarrolles, pruebes y documentes una aplicación web completa que represente un calendario de adviento romántico y personalizado para mi novia.
El proyecto será un regalo personal de Navidad, por lo que la experiencia visual y emocional tiene tanta importancia como la calidad técnica.
No quiero una plantilla genérica de calendario ni una interfaz que parezca un sistema administrativo. Quiero una experiencia íntima, dulce, elegante, memorable y especialmente diseñada para una pareja.

## 2. Objetivo del proyecto
Desarrollar una aplicación web que permita a mi novia descubrir una sorpresa diferente cada día de diciembre, desde el 1 hasta el 24 de diciembre de 2026, con posibilidad de habilitar el día 25.
Cada sorpresa podrá contener mensajes románticos, fotografías, recuerdos, cartas, canciones, videos u otros detalles personalizados.
No quiero estar obligado a preparar todas las sorpresas antes de publicar la aplicación. Debo poder agregar, modificar y publicar el contenido progresivamente durante diciembre, sin afectar el progreso de los días que ella ya haya abierto.
La aplicación deberá poder desplegarse gratuitamente mediante GitHub Pages y ser accesible desde un enlace compartido.

## 3. Stack tecnológico
Utiliza preferiblemente: HTML5 semántico; CSS3 moderno; TypeScript; Vite; JSON para la configuración y administración del contenido; LocalStorage para la persistencia del progreso; GitHub Actions para integración y despliegue continuo; GitHub Pages como hosting.
Evita incorporar frameworks pesados, dependencias innecesarias o arquitecturas excesivamente complejas.
No utilizar: backend obligatorio; bases de datos externas; servicios de pago; servicios que requieran credenciales expuestas en el frontend; ASP.NET Core, PHP u otros servidores de aplicaciones en producción.
La aplicación deberá funcionar como un sitio completamente estático.

## 4. Dirección artística y diseño UI/UX
Diseña una identidad visual que combine el romanticismo con la Navidad.
La experiencia debe transmitir amor, ilusión, ternura, nostalgia, calidez y anticipación.
Utiliza una estética inspirada en: cartas de amor; sobres con sellos de cera; regalos navideños; fotografías Polaroid; álbumes de recuerdos; papelería romántica; luces navideñas cálidas; corazones y pequeños detalles decorativos; copos de nieve delicados.
Paleta de colores sugerida: Rosa empolvado #E8B4B8; Rosa pastel #F8E1E7; Borgoña #782D45; Rojo romántico #C7435D; Crema #FFF5E9; Dorado suave #D4AF77.
Utiliza tipografías elegantes para los encabezados, combinadas con una tipografía altamente legible para los textos.
Evita una estética infantil, excesivamente saturada o visualmente recargada.
El diseño debe sentirse artesanal, personalizado y emocional, no como una interfaz generada automáticamente.
Implementa un diseño mobile-first, ya que mi novia probablemente accederá principalmente desde su teléfono.

## 5. Pantalla de bienvenida
Al ingresar por primera vez, presentar una introducción romántica con una animación sutil.
Texto provisional:

> **Nuestro diciembre**
> 24 días, 24 pequeñas razones para recordarte lo especial que eres para mí.
> Cada día de diciembre encontrarás una pequeña sorpresa que he preparado pensando en ti. Algunas serán recuerdos, otras palabras que quizás no te digo lo suficiente, y otras simplemente pequeños motivos para hacerte sonreír.
> Espero que disfrutes descubriéndolas tanto como yo disfruto preparándolas para ti.
> Con todo mi amor.

Agregar un botón principal: **Comenzar nuestra historia**
La introducción debe poder omitirse en futuras visitas y volver a visualizarse voluntariamente.
Todos los textos deben ser personalizables desde la configuración.

## 6. Pantalla principal del calendario
Mostrar: título principal personalizado; subtítulo romántico; fecha actual; calendario de adviento; indicador de progreso; contador regresivo hasta el próximo día; cantidad de sorpresas descubiertas; elementos decorativos animados; mensajes románticos secundarios configurables.
El calendario debe presentar 24 casillas numeradas, con opción de habilitar una casilla especial para el 25 de diciembre.
Las casillas pueden tener diferentes diseños visuales, inspirados en regalos, cartas, sobres y pequeñas ventanas navideñas, manteniendo una identidad visual coherente.
El orden de las casillas debe poder configurarse, manteniendo por defecto un orden cronológico.

## 7. Estados de las casillas
Implementar cuatro estados claramente diferenciados.

### 7.1. Bloqueado
Días cuya fecha todavía no ha llegado. Número del día visible; icono de candado; apariencia de regalo cerrado; sin previsualización; sin acceso al contenido; animación sutil al intentar abrirlo.
Mensajes configurables como: «Un poquito de paciencia, mi amor». «Las cosas bonitas también merecen ser esperadas». «Todavía no es momento de descubrir esta sorpresa». «Prometo que la espera valdrá la pena».
Opcionalmente mostrar cuánto tiempo falta para desbloquear ese día.

### 7.2. Disponible y sin abrir
Días cuya fecha ya llegó y tienen contenido publicado, pero no han sido abiertos. Regalo o sobre cerrado; animación sutil para llamar la atención; brillo, pulso o pequeños destellos; indicador visual de que puede abrirse; mensaje como «¡Ábreme, amor!».

### 7.3. Abierto
Sorpresas ya descubiertas. Cambiar permanentemente su apariencia; mostrar previsualización (fotografía, portada, título o fragmento); pequeño corazón o indicador de recuerdo descubierto; permitir volver a abrir el contenido tantas veces como se desee. Las sorpresas abiertas deben mantenerse disponibles incluso después de finalizar diciembre.

### 7.4. Pendiente de publicación
Días cuya fecha ya llegó, pero sin contenido publicado. Mensaje: «Estoy preparando algo especial para ti. Vuelve un poquito más tarde». No marcar estos días como abiertos ni contabilizarlos en el progreso.

## 8. Sistema de desbloqueo por fechas
Configuración inicial: año 2026; mes diciembre; inicio 1 de diciembre; fin 24 de diciembre; zona horaria America/Managua; hora de desbloqueo 00:00. Configurables.
Reglas:
1. Un día futuro no puede abrirse mediante la interfaz.
2. El día actual puede abrirse si tiene contenido publicado.
3. Los días anteriores permanecen disponibles.
4. No es obligatorio abrir los días consecutivamente.
5. Si ella no visita la página durante varios días, podrá abrir todas las sorpresas anteriores disponibles.
6. El calendario debe actualizar automáticamente los estados al llegar la medianoche, incluso si permanece abierto.
7. Antes del inicio, mostrar una cuenta regresiva hasta el 1 de diciembre.
8. Después de finalizar, mantener disponibles todas las sorpresas publicadas.
9. Nunca revelar el título, portada o descripción real de una sorpresa futura desde la interfaz.

Comparación de fechas usando la zona horaria configurada, independientemente de la del dispositivo.
Documentar que GitHub Pages no proporciona un reloj de servidor confiable ni autorización real sobre los archivos estáticos. No presentar el bloqueo visual como medida de seguridad absoluta.

## 9. Experiencia de apertura de una sorpresa
Primera apertura: secuencia animada (el regalo se mueve; se desata un lazo o se abre un sobre; aparecen corazones/destellos/partículas; se revela el contenido; se actualiza el progreso; la casilla cambia a abierto). Especial pero no larga ni repetitiva.
Reapertura: contenido directo con transición más breve. Respetar prefers-reduced-motion.

## 10. Sistema flexible de contenido
Bloques dinámicos y reutilizables; una sorpresa puede contener uno o varios bloques ordenados.
- **Texto:** mensajes cortos o extensos, párrafos, dedicatorias, Markdown seguro.
- **Imagen:** imagen individual, texto descriptivo opcional, pie de foto, visualización ampliada.
- **Galería:** varias fotos, carrusel o galería adaptable, ampliar imágenes.
- **Video de YouTube:** URL normal, youtu.be y Shorts; extraer y validar el ID; reproductor embebido; relación de aspecto responsiva; youtube-nocookie.com; sin autoplay; enlace alternativo si no permite embebido.
- **Video local:** MP4, controles nativos, sin autoplay.
- **Audio:** canciones, notas de voz, dedicatorias; controles.
- **Carta de amor:** diseño de papel; tipografía diferenciada; saludo y firma opcionales; puede incorporar fotos y otros bloques.
- **Cita:** frase destacada, autor opcional.
- **Enlace:** botón personalizado.
- **Pregunta:** pregunta navideña con dos botones, Sí y No; mensaje opcional para cada respuesta; la respuesta se guarda en el progreso de ella (LocalStorage), se restaura al reabrir y puede cambiarla.

Preparado para agregar fácilmente nuevos tipos de bloques.

## 11. Administración del contenido
Separar contenido de implementación. Estructura similar a: content/calendar.json; content/days/day-01.json…; assets/images/; assets/videos/; assets/audio/.
Ejemplo conceptual:
```json
{
  "day": 1,
  "published": true,
  "title": "El comienzo de algo bonito",
  "subtitle": "Una pequeña carta para ti",
  "cover": "assets/images/day-01/cover.jpg",
  "preview": "Hoy comienza nuestro pequeño diciembre.",
  "blocks": [
    { "type": "text", "content": "Quiero comenzar este mes recordándote lo feliz que me hace tenerte en mi vida." },
    { "type": "image", "src": "assets/images/day-01/photo.jpg", "caption": "Uno de mis recuerdos favoritos contigo." },
    { "type": "youtube", "url": "https://www.youtube.com/watch?v=VIDEO_ID" }
  ],
  "signature": "Con todo mi amor."
}
```
Permitir días sin archivo. Renderizar correctamente con una sola sorpresa. Manifiesto de contenido publicado. No incluir borradores privados ni imágenes de futuras sorpresas en los archivos desplegados.

## 12. Editor visual de contenido
Editor local (no en producción): seleccionar día; crear/editar sorpresa; título y subtítulo; portada; agregar, eliminar y reordenar bloques; formato básico; imágenes locales; YouTube por URL; videos y audios locales; previsualización de casilla abierta; borrador/publicada; previsualizar resultado; importar/exportar JSON; validar antes de exportar. Comando `npm run editor`. Reutilizar componentes visuales del calendario. Guardar localmente vía entorno de desarrollo o exportar. Sin tokens de GitHub en JS ni autenticación simulada. Publicación = agregar archivos, commit, GitHub Actions despliega. Borradores fuera del repositorio público (.gitignore).

## 13. Persistencia del progreso
LocalStorage: días abiertos; fecha de descubrimiento; introducción vista; preferencias de sonido y animaciones; otras preferencias no sensibles. Clave versionada asociada al ID del calendario.
Mantener progreso al recargar y al reabrir el navegador; no reiniciar al publicar o actualizar contenido; manejar datos corruptos/inexistentes; manejar almacenamiento bloqueado; un día futuro no puede mostrarse disponible por manipulación de LocalStorage.
Documentar que el progreso es por navegador y dispositivo y puede perderse al borrar datos.

## 14. Funcionalidades adicionales
- **Barra de progreso:** «Has descubierto 7 de nuestras 24 sorpresas», con corazones.
- **Contador regresivo:** horas, minutos y segundos hasta el próximo desbloqueo.
- **Álbum de recuerdos:** todas las sorpresas abiertas como pequeño álbum.
- **Música ambiental opcional:** archivo proporcionado; desactivada al inicio; solo tras interacción explícita; controles discretos.
- **Mensajes dinámicos:** mensajes configurables que aparecen en distintas visitas o momentos.
- **Sorpresa final:** día 24 (o 25) con presentación diferenciada: animación especial, decoración adicional, carta final, mensaje de Navidad, galería, sorpresa más larga.
- Al descubrir todas: pequeña celebración y mensaje final personalizado.

## 15. Configuración centralizada
Nombre del calendario; nombre o apodo de ella; mi firma; título; mensaje de bienvenida; año; inicio y fin; zona horaria; hora de desbloqueo; cantidad de días; paleta vía variables CSS; mensajes de bloqueado; mensajes de pendiente; mensaje final; música; efectos visuales; orden de casillas; ID único del calendario. Evitar valores hardcodeados.

## 16. Responsive design y accesibilidad
Android, iPhone, tablets, portátiles, escritorio; prioridad móvil. Navegación táctil; áreas de interacción adecuadas; imágenes y videos responsivos; modales adaptables; teclado; contraste; textos alternativos; foco; Escape cierra modales; lectores de pantalla; reducción de animaciones. Sin desbordamiento horizontal ni problemas con las barras de los navegadores móviles.

## 17. Rendimiento y privacidad
Lazy loading de imágenes; carga diferida de videos; contenido detallado bajo demanda; recursos optimizados; animaciones eficientes; archivos inexistentes; estados de carga y error; prevención de errores JS; sanitización de Markdown; validación de URLs externas.
Sin seguimiento, publicidad ni analítica. noindex (aclarando que no hace privado el sitio). Sin contraseñas, credenciales, tokens ni datos sensibles. Todo archivo publicado es accesible por URL o devtools. La restricción por fechas es UX, no autorización. Sin service worker salvo invalidación correcta.

## 18. Modo de desarrollo y pruebas
Simulación solo en desarrollo: fechas; inicio de diciembre; medianoche; días futuros; días abiertos; días pendientes; reiniciar progreso; celebración final; experiencia móvil. No disponible en producción.
Pruebas (Vitest y Playwright): fechas y zonas horarias; desbloqueo; días anteriores sin abrir; días futuros; días sin contenido; persistencia; actualización de contenido; URLs de YouTube; validación JSON; renderizado de bloques; estados de error; navegación y móvil; exclusión del editor y herramientas en producción.

## 19. Despliegue en GitHub Pages
URL tipo https://USERNAME.github.io/REPOSITORY/ (subdirectorio). Configurar base path, rutas relativas, estáticos, multimedia, JSON, build, Actions, permisos mínimos.
`.github/workflows/deploy.yml`: instalar dependencias; validar contenido; verificar tipos; pruebas; build; verificar que no se incluyen borradores ni herramientas; desplegar. Automático en la rama principal.

## 20. Documentación
README.md completo: descripción; stack; arquitectura; carpetas; instalación; ejecución local; editor; crear/editar sorpresa; imágenes; YouTube; audios; publicar; modificar diseño; simulación; pruebas; despliegue; limitaciones de privacidad/seguridad; limitaciones de LocalStorage; solución de problemas. Guía rápida para publicar una sorpresa cada día sin tocar código.

## 21. Contenido de demostración
Día 1 carta; día 2 foto y mensaje; día 3 YouTube y dedicatoria; día 4 galería; día 5 texto; día 6 audio/nota de voz. Visibles en desarrollo sin publicarse. No inventar nombres, fotos personales, fechas ni acontecimientos. Contenido provisional fácilmente reemplazable. Demás días listos para agregar contenido.

## 22. Criterios de aceptación
Ejecución local; diseño romántico y cuidado; publicable en GitHub Pages; días futuros bloqueados; días anteriores abribles; días abiertos conservan estado y preview; progreso persistente; múltiples tipos de contenido; YouTube embebido; funciona sin contenido para todos los días; nuevas sorpresas sin tocar lógica; editor local funcional; sin borradores ni herramientas en producción; despliegue automático; experiencia móvil correcta; pruebas satisfactorias; documentación completa.

## 23. Metodología
Analizar requisitos, inspeccionar repositorio, diseñar arquitectura, carpetas, modelo de datos y estados, identidad visual, riesgos, plan detallado, estrategia de pruebas. Implementar de forma autónoma sin pedir aprobación para decisiones menores. Crear archivos reales. Probar durante el desarrollo. Antes de finalizar: calidad visual, animaciones, experiencia móvil con navegador y capturas, pruebas, build, corregir errores, estructura de despliegue, limitaciones pendientes. Resumen final con funcionalidades, estructura, resultados de pruebas, comandos, publicación de sorpresas y despliegue.
