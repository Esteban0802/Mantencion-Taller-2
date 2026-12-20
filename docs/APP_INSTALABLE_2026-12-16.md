# Vectaria instalable — primera etapa

Implementación local, sin publicación ni cambios de Firebase, reglas o permisos.

## Alcance

- Manifiesto con identidad Vectaria, inicio en `index.html`, alcance relativo y apertura independiente.
- Iconos PNG de 192 y 512 px, variante maskable con margen de seguridad y Apple de 180 px. Se rasterizan desde `img/vectaria-symbol.svg`.
- Integración en las diez páginas operativas, incluido el acceso y el cambio de contraseña. La página corporativa queda fuera.
- Botón discreto «Instalar Vectaria». Solo invoca el diálogo del navegador cuando este lo ofrece; en los demás casos muestra instrucciones manuales. Safari/iPhone/iPad tiene instrucciones específicas.
- La opción se oculta en modo instalado. No se fuerza ni repite una instalación rechazada.
- Aviso ante pérdida de conexión detectada por el navegador. No garantiza detectar una caída de Firebase o del proveedor con la red aún conectada.

## Actualizaciones

El constructor genera `pwa-version.json` y escribe la misma huella en las páginas operativas. La huella depende del contenido publicado. Cada cinco minutos, con la pantalla visible y conexión, se consulta ese archivo; también al volver a la pantalla o recuperar conexión.

Si existe otra versión aparece un aviso sin recargar. El usuario debe guardar, pulsar el botón y confirmar antes de recargar. No se promete detectar automáticamente todos los formularios pendientes. No se cambian versiones de dependencias ni se recargan otras pestañas.

No hay service worker ni caché operativa nueva en esta etapa: instalar no habilita trabajo offline, no almacena documentación sensible para uso offline y no sustituye el respaldo. Las capacidades de persistencia que existieran previamente en otros módulos no son modificadas.

## Publicación

1. Generar con `npm run build:production`.
2. Subir el contenido completo de `dist` al subdominio de la aplicación mediante una publicación coherente; no mezclar archivos de versiones diferentes. Incluir archivos ocultos como `.htaccess`.
3. En Apache/HostGator, `.htaccess` incorpora el tipo del manifiesto y evita caché de HTML/manifiesto/huella. Revisar su compatibilidad con la configuración del hosting.
4. Mantener HTTPS y configurar en Firebase el dominio definitivo y cualquier restricción de dominio aplicable.
5. Probar instalación en Android/Chrome, Windows/Edge o Chrome y Safari/iPhone/iPad reales. La disponibilidad de instalación depende de navegador, versión y políticas del equipo.
6. Comprobar acceso, permisos, navegación, evidencias y cierre de sesión desde la ventana instalada.
7. Mantener abierta una versión anterior, publicar otra y comprobar el aviso después de cinco minutos o al volver a la ventana. Confirmar que no se recarga sin consentimiento.

El paquete independiente `dist-corporativa` no incluye la instalación de la plataforma. No hace falta cambiar DNS para desarrollar; sí necesitamos la dirección HTTPS definitiva para la validación final.

## Comprobaciones realizadas

`scripts/probar-pwa.cjs` comprueba el manifiesto, iconos, diez páginas y exclusión corporativa; prueba interfaz móvil, instalación simulada, instrucciones iPhone, desconexión, aviso de versión y cancelación de recarga conservando un formulario. No conecta con Firebase ni instala realmente en el sistema operativo.

`scripts/generar-iconos-pwa.cjs` permite regenerar iconos. Ambos scripts requieren Playwright disponible y Microsoft Edge. Admiten `VECTARIA_PLAYWRIGHT_PATH` si Playwright se encuentra fuera de las dependencias del proyecto.

Pendiente: instalación real en dispositivos y dominio definitivo. No se ha desplegado nada.

## Acceso desde la página corporativa

La portada y el pie incluyen «Instalar Vectaria». El enlace abre la plataforma configurada con el parámetro instalar=1; la plataforma muestra sus instrucciones y conserva su propio botón. El parámetro se retira de la dirección sin recargar ni alterar el resto del enlace. La página corporativa no incorpora manifiesto ni intenta instalarse. Si la dirección definitiva está pendiente en el paquete independiente, se muestra un aviso sin redirigir al mismo sitio.

Comprobado en navegador de prueba: enlace corporativo, aviso de dirección pendiente, apertura automática del diálogo en plataforma, permanencia del botón interno y cinco anchos sin desborde.

## Ajuste de acceso para la app instalada en iPhone

El usuario mostró fondo blanco y poco contraste del logo al abrir desde el icono instalado. No se atribuye una causa exclusiva sin comprobar el teléfono. Se endureció la presentación del acceso y cambio de contraseña: clase raíz propia con fondo oscuro opaco y `color-scheme: dark`, fondo de cuerpo con color explícito (el estilo heredado tenía un shorthand `!important` que lo dejaba transparente), attachment scroll, panel opaco sin backdrop blur, logo sin filtros de composición y márgenes de zona segura. Campos móviles de 16 px para evitar zoom automático de enfoque.

`scripts/probar-acceso-app.cjs`: 20 combinaciones verificadas en Chromium con tamaño y agente móvil, preferencia clara/oscura y modo instalado simulado, más tablet, escritorio y horizontal. Comprueba fondo, contraste de base, tamaño de campos y ausencia de desborde. No es una prueba física de Safari/WebKit.

ZIP de ajuste contiene `css/acceso-app.css`, las diez páginas HTML con huella de versión coherente y `pwa-version.json`. No incluye `.htaccess` ni código de Firebase; conserva los arreglos de servidor y los datos. Debe extraerse en la carpeta de `app.vectaria.cl`. Pendiente: aplicar por el usuario y verificar nuevamente en iPhone real.

