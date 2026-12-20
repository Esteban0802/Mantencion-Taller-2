# Publicación Vectaria en HostGator

## Direcciones y carpetas confirmadas por el usuario

- Corporativa: `https://vectaria.cl/` → `/home2/esteba44/vectaria.cl`.
- Plataforma: `https://app.vectaria.cl/` → `/home2/esteba44/app.vectaria.cl`.
- DNS registrados en NIC: `ns12.hostgator.cl`, `ns13.hostgator.cl`.
- Corporativa ya extraída por el usuario. SSL y propagación aún en comprobación.
- Correo corporativo pendiente: la corporativa todavía informa que el canal está en preparación.

## Paquete de plataforma

`npm run build:production` construye la web. `node scripts/preparar-hostgator.mjs` prepara una copia con diez páginas operativas y recursos públicos en `outputs/publicacion/`, e inventario SHA-256 fuera del contenido público. El destino se registra en `tmp/hostgator-paquete.txt`.

El ZIP debe contener directamente `index.html`, `dashboard.html`, los demás módulos, `css`, `js`, `img`, `vendor`, `.htaccess`, `manifest.webmanifest` y `pwa-version.json`. Extraer en la raíz de la carpeta del subdominio y eliminar después solamente el ZIP subido. No subir el inventario, el repositorio, funciones, reglas, pruebas, dependencias del servidor ni archivos de entorno.

El frontend mantiene la conexión al proyecto Firebase existente `overtrack-42387`. No crea otra base de datos ni migra información. La configuración pública Firebase incluida en `js/firebase-config.js` es la que utiliza el navegador; no se incluyen credenciales de administración.

`.htaccess` desactiva listado de directorios, define el tipo del manifiesto y evita servir código JS/CSS antiguo sin revalidar. No se añadió redirección forzada HTTPS antes de que exista certificado. Tras confirmar SSL, habilitar HTTPS desde cPanel.

## Pendientes antes de validar operación

1. Certificado válido para `app.vectaria.cl`; verificar también corporativa y www. No iniciar sesión a través de HTTP ni saltar advertencias de certificado.
2. Firebase Console → Authentication → Configuración → Dominios autorizados: añadir `app.vectaria.cl`, conservando los anteriores. No sustituir `authDomain` del SDK por el dominio nuevo sin configuración adicional. Verificar recuperación de contraseña desde la dirección definitiva.
3. Consulta de solo lectura de funciones publicadas realizada el 16/12/2026: existen, entre otras, `gestionarInventarioServicio`, `gestionarInventarioTaller`, `gestionarRespaldoEmpresa`, `crearSucursalEmpresa` y operaciones de archivos. NO aparecen `gestionarContratoSucursal`, `gestionarPruebaGratuita` ni el programador `vencerPruebasGratuitas`. La existencia de una función no certifica que su código desplegado coincida con la versión local. Revisar y publicar de forma coordinada los cambios pendientes de funciones, reglas e índices antes de aceptar la validación completa. No se desplegó backend al preparar este paquete.
4. Revisar CORS real del bucket si una descarga/exportación desde el navegador falla. El `cors.json` local solo enumera orígenes de desarrollo; no aplicarlo para reemplazar la configuración real sin inspeccionarla y conservar sus entradas necesarias. Los permisos y cuotas se mantienen; no abrir reglas para resolver errores de origen.
5. No se encontró inicialización de App Check en la configuración web actual. Si se activa, registrar el dominio definitivo en su proveedor y probar antes de exigirlo.
6. Pruebas con usuarios autorizados: ingreso/salida, aislamiento empresa/sucursal, cuotas, OT, bodega, programación, SHEQ, evidencias, descargas, planes y prueba gratuita. Acceder a copias sin ejecutar restauraciones sobre empresas reales como simple comprobación.
7. Instalar desde la dirección HTTPS definitiva en Windows, Android y iPhone/iPad. La versión local previamente instalada es independiente; no cambia de dominio automáticamente.

## Validación local del paquete

- 400 pruebas unitarias aprobadas; sintaxis de funciones aprobada.
- Pruebas de manifiesto, diez páginas, instrucciones de instalación, desconexión y aviso de versión aprobadas.
- Imports JS locales comprobados; pantalla real de acceso e instrucciones verificadas en navegador con red externa bloqueada, sin sesión ni escrituras. Anchos 390, 768 y 1440 px sin desborde.
- Se corrigió en CSS móvil un desborde heredado de acceso a 768 px.
- Las reglas y el backend efectivamente desplegados NO quedan certificados por estas pruebas locales. La validación del dominio y de usuarios sigue pendiente.

Referencia de ayuda para dominios autorizados: https://firebase.google.com/docs/auth/faq-and-troubleshooting

## Actualización de Firebase completada el 16/12/2026

- Autorización del dominio `app.vectaria.cl` confirmada en captura del usuario.
- SSL validado por AutoSSL y HTTP → HTTPS confirmado en ambas direcciones con respuesta 302; HTTPS devuelve 200 y el título esperado. El usuario agregó la redirección al principio de los dos `.htaccess`. Conservar esos bloques al actualizar archivos; los ZIP iniciales no contienen esas adiciones manuales.
- 45 funciones seleccionadas publicadas y verificadas en estado ACTIVE. Tres nuevas: `gestionarContratoSucursal`, `gestionarPruebaGratuita`, `vencerPruebasGratuitas`. Se excluyó la función local de gestión global de infraestructura `gestionarRespaldosSistema`, que no estaba publicada y no forma parte del cambio de contratos/prueba gratuita.
- Reglas Firestore y Storage publicadas, descargadas nuevamente y comparadas con los archivos locales: coinciden.
- Índices existentes conservados (23); añadido el de vencimiento de prueba gratuita (24 en total). El nuevo índice está READY.
- CORS del bucket operativo actualizado exclusivamente para añadir `https://app.vectaria.cl` a GET, conservando los dos orígenes locales y los demás ajustes. Nueva metageneración: 5. No se abrieron reglas ni ACL.
- Configuración publicada de respaldo diario y recuperación verificada: ambas true y destino privado correcto en las funciones de respaldo/recuperación.
- Dos solicitudes sin sesión a las nuevas funciones de consulta devolvieron 401 UNAUTHENTICATED y admitieron el origen de la plataforma. No se usó identidad real ni se crearon datos para verificarlas.
- Registros técnicos y copia anterior de reglas/índices en `tmp/prepublicacion-firebase`, fuera de los paquetes públicos.
- Pasaron 400 pruebas unitarias, 213 de reglas y 5 de contratos/concurrencia. Los emuladores utilizaron `demo-overtrack`.
- No se activó la oferta gratuita, no se crearon empresas y no se migraron contratos existentes mediante esta publicación. No se ejecutaron manualmente restauraciones ni eliminaciones.

Pendiente: validación con sesión del Super Admin desde el dominio definitivo, pruebas de cada perfil y dispositivos reales. La publicación de código y las comprobaciones sin sesión no sustituyen esa validación.

## Corrección de acceso en Apache

La regla inicial `^(firebase|firestore|storage)(\\.|-)` también bloqueaba scripts públicos en subcarpetas. Se confirmó HTTP 403 en `js/firebase-config.js`, `js/storage-seguro.js` y `js/storage-quota.js`; `js/session.js` sí respondía 200. Esto impedía inicializar el formulario de acceso.

Corregido `.htaccess` para proteger únicamente los formatos internos de configuración y reglas, conservando restricciones de respaldos, archivos ocultos y carpetas internas. Se incorporó la redirección HTTPS de `app.vectaria.cl` con condición de dominio para no afectar localhost. Tres pruebas específicas aprobadas en `tests/hostgator-config.test.mjs`. El constructor ahora rechaza paquetes cuyo `.htaccess` bloquearía un JS/CSS/HTML público.

Preparado ZIP de corrección con únicamente `.htaccess`, para extraer sobre `/home2/esteba44/app.vectaria.cl`. No requiere volver a subir el frontend completo, desplegar Firebase ni tocar credenciales. El primer ZIP completo de plataforma debe considerarse reemplazado por esta configuración corregida. Pendiente: usuario aplica archivo y se verifica nuevamente HTTP y carga del login.

Aplicación de la corrección confirmada por lectura HTTP: los tres scripts antes bloqueados ahora devuelven 200.

## Autorización de la clave pública para el dominio definitivo

Tras corregir Apache, el usuario obtuvo `auth/permission-denied-on-the-service`. Se comprobó rechazo 403 de la configuración pública de Authentication con Referer `https://app.vectaria.cl/`. La clave pública conservaba restricciones de navegador para localhost, Firebase Hosting y GitHub Pages, pero no incluía el nuevo dominio; Identity Toolkit y Secure Token estaban habilitados y autorizados como APIs.

Se añadió únicamente `https://app.vectaria.cl` y `https://app.vectaria.cl/*` a los referers permitidos, preservando los anteriores y la lista de APIs, usando el etag vigente. No se creó otra clave ni se sustituyó configuración frontend. Las copias anterior y actual se conservan en `tmp/prepublicacion-firebase`. Verificación posterior de configuración pública sin credenciales: HTTP 200 desde `app.vectaria.cl` y desde localhost. No se inició sesión ni se modificaron usuarios. Pendiente: usuario reintenta su inicio de sesión.
