# Web corporativa de Vectaria

Primera versión local, de una sola página. No publicada; no se conectaron dominios, correo ni servicios externos.

## Contenido

- Presentación e identidad visual oficial de Vectaria.
- Explorador de Taller, Bodega e Inventario, SHEQ y Programación, con capturas de sus interfaces reales cargadas con datos ficticios claramente identificados.
- Beneficios de coordinación, separación de sucursales y permisos por perfil.
- Resumen de respaldos y recuperación, con sus alcances reales.
- Planes Esencial, Profesional y Operación por sucursal, con los valores aprobados del catálogo local `js/planes-flexibles.js`.
- Ampliaciones, prueba gratuita de 30 días y explicación inicial incluida de hasta una hora.
- Preguntas frecuentes, contacto y resúmenes informativos de condiciones y privacidad.

La web pública no consulta Firebase, no crea empresas y no activa pruebas. Las solicitudes se coordinarán por correo cuando se configure la dirección real. Mientras falta el correo, los botones indican que el canal se encuentra en preparación y no muestran una confirmación falsa de envío. No se recolectan datos mediante formularios ni se añade analítica.

## Revisar localmente

Con el servidor habitual del proyecto, abrir `corporativa.html`. El acceso actual de la plataforma sigue siendo `index.html`; no se cambió el inicio de sesión ni se renombraron las páginas de la aplicación.

También se puede generar y revisar el paquete público de la aplicación:

```bash
npm run build:production
npm run preview:corporativa
```

La vista utiliza solo archivos públicos de `dist` y escucha en `127.0.0.1`, normalmente en el puerto 4180. La consola indica la dirección si ese puerto está ocupado. Para detenerla, cerrar el proceso o pulsar Ctrl+C si se ejecutó desde una terminal.

## Preparación del dominio corporativo

Se añadió `npm run build:corporativa`, que genera `dist-corporativa/index.html` y únicamente los estilos, módulos públicos de presentación e imágenes de marca necesarios. No incluye las páginas ni módulos internos de la aplicación.

Este paquete se puede publicar en el hosting corporativo; el sistema operativo de Vectaria se publicará por separado en su futura dirección. No se cambió la configuración de despliegue actual de Firebase ni se seleccionó un dominio inexistente.

Antes de generar la versión definitiva se podrán configurar:

- `CORPORATIVA_URL`: dirección HTTPS de la web corporativa, para la referencia canónica.
- `CORPORATIVA_APP_URL`: dirección HTTPS real de la plataforma, para «Ingresar».
- `CORPORATIVA_CONTACTO`: correo comercial real. Los botones preparan un correo que el visitante revisa y envía desde su propio programa; no hay envío automático.

Las direcciones quedan pendientes hasta disponer del dominio. Sin dirección de plataforma, el paquete independiente no redirige hacia su propio inicio ni inventa un subdominio. Sin correo, no abre una solicitud dirigida a una cuenta ficticia.

El catálogo público usa los valores versionados del proyecto. No muestra los contratos particulares ni lee en vivo los cambios que Super Admin haga en Firebase; un cambio de la oferta pública requiere actualizar y publicar la web corporativa.

## Validación

Se revisó en navegador de escritorio y móvil: navegación, menú, pestañas por teclado, módulos, precios, preguntas desplegables, ventanas informativas y estado de contacto pendiente. Se probaron anchos de 360, 390, 768, 1024 y 1440 píxeles sin desbordes horizontales ni errores de JavaScript. La página no realiza solicitudes a servicios externos ni envíos.

Se comprobó también el paquete corporativo independiente y la generación del paquete actual de la aplicación. Quedan pendientes el dominio, el correo y la dirección definitiva de acceso antes de publicar.

## Capturas reales con datos de demostración

Se sustituyeron las vistas ilustrativas de la portada y los cuatro módulos por imágenes JPEG de las páginas reales: `ordenes.html`, `inventario.html` en Servicio, `sheq.html` en Personal y `programacion.html`. Los nombres, órdenes, equipos, documentos y asignaciones son ficticios. Las capturas no accedieron a cuentas ni datos de Firebase.

Las imágenes están en `img/corporativa/`. Se cargan por módulo y se pueden ampliar en una ventana con desplazamiento, o abrir en su tamaño completo. El paquete corporativo independiente incluye las cuatro imágenes.

`scripts/capturar-corporativa.cjs` permite regenerarlas con Microsoft Edge y Playwright disponibles. Usa un origen local de demostración: sustituye el acceso a Firebase por lecturas de datos ficticios y rechaza escrituras y llamadas al servidor. Los componentes, estilos y renderizadores de la aplicación permanecen sin cambios. Si Playwright está instalado fuera del proyecto, se puede indicar su ubicación mediante `VECTARIA_PLAYWRIGHT_PATH`.

Se verificaron las cuatro imágenes, la ampliación, el cierre por teclado y la navegación de la imagen en un teléfono de 390 píxeles. La página se volvió a revisar en cinco anchos de pantalla sin desbordes horizontales. La vista previa local permanece independiente de la información real de la aplicación.
