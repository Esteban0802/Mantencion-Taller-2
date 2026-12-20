# Ensayo de recuperación en Vectaria Pruebas

## Alcance y destinos

- Origen operativo: `overtrack-42387`, base `(default)`.
- Proyecto aislado de ensayo: `vectaria-pruebas` (876417599894).
- Destino de datos: `projects/vectaria-pruebas/databases/(default)`.
- Destino de archivos: `vectaria-pruebas.firebasestorage.app`.
- Región comprobada mediante API en ambos destinos: `us-central1`.
- Base intermedia: `projects/overtrack-42387/databases/ensayo-recuperacion-20261212`.

La restauración administrada debe crear una base nueva en el mismo proyecto del respaldo. La base intermedia permite exportar posteriormente la copia recuperada hacia el proyecto de ensayo. No se cambia la conexión de la aplicación operativa ni se sobrescribe su base.

## Evidencia inicial

El usuario creó el proyecto, la aplicación web, Authentication por correo/contraseña, Firestore y Storage. Vinculó Blaze con un presupuesto de aviso de 1.000 CLP. El presupuesto avisa; no limita automáticamente el gasto.

Consulta del 12 de diciembre a las 19:39 UTC: Firestore de destino sin colecciones y bucket de destino sin objetos. Aplicación web verificada por CLI: `1:876417599894:web:a95f38b3f7d29ee928f5b7`.

Respaldo seleccionado en estado READY:

`projects/overtrack-42387/locations/us-central1/backups/e9100989-8767-41cf-ab9c-dee391d5d518`

Fecha del respaldo: 2026-12-12 18:49:14 UTC (15:49 en Chile). Vencimiento: 2026-12-26. Restauración iniciada el 12 de diciembre a las 19:40 UTC (16:40 en Chile) y finalizada correctamente antes de iniciar la exportación a las 19:52 UTC.

Se trasladaron 9 objetos de la exportación con comprobación de tamaño y CRC32C. Importación en `vectaria-pruebas/(default)` confirmada `SUCCESSFUL` a las 19:57:26 UTC: 543 documentos.

Se copiaron además 151 archivos operativos actuales (47.924.830 bytes, aproximadamente 45,7 MiB) conservando sus rutas relativas. Los 151 coinciden en tamaño, CRC32C y MD5 cuando este último está disponible. Se verificó la generación de origen y se evitó sobrescribir objetos de destino mediante condición de generación. La copia no demuestra la disponibilidad histórica de los archivos al instante del respaldo de Firestore.

Se generó una copia local de la web en `tmp/web-recuperacion-20261212`, con configuración exclusiva de `vectaria-pruebas`, títulos identificados y franja visible de pruebas. No se publicó ni se cambió `js/firebase-config.js` o el proyecto predeterminado de la CLI. Esta copia aún no está lista para prueba funcional completa: faltan cuentas, referencias de archivos, reglas, índices y funciones.

Comparación final del traslado a las 20:09:25 UTC: 543 documentos en origen restaurado y 543 en destino, incluyendo subcolecciones y recorriendo también documentos padre ausentes. Se ordenaron rutas y campos para comparar SHA-256 del contenido completo, excluyendo metadatos de creación/actualización del servicio. Ambos hashes coinciden: `ff112f20688372c0eecb8cd5909113ccf857eee5b531be5ef3993e4a4559ec5c`. Evidencia: `tmp/comparacion-completa-recuperacion-20261212.json`. Esto valida el traslado de datos; no sustituye las pruebas de permisos y funcionamiento.

Evidencias locales ignoradas por Git:

- `tmp/preparacion-recuperacion-20261212.json`
- `tmp/operacion-recuperacion-20261212.json`
- `tmp/exportacion-recuperacion-20261212.json` (cuando comience la exportación).

## Validación pendiente

### Preparación del acceso y enlaces

Se desplegaron las reglas de Firestore y Storage y las definiciones de índices únicamente en `vectaria-pruebas` mediante `firebase.ensayo.json`. No se cambió `.firebaserc` ni la configuración operativa. Las reglas compilaron correctamente; los avisos de compilación existentes no equivalen a una validación funcional de todas las reglas.

Se crearon 11 cuentas ficticias de Authentication con el mismo UID de sus perfiles recuperados, correos `@example.invalid` y contraseñas nuevas. Las claves permanecen en `tmp/accesos-PRIVADOS-ensayo-20261212.json`, ignorado por Git. No se exportaron ni recuperaron las contraseñas originales. En las copias de perfiles se cambiaron los correos y se desactivó el cambio obligatorio de contraseña para facilitar el ensayo.

Se adaptaron 58 documentos de pruebas: referencias al bucket de destino, perfiles y desactivación de correos de programación. La igualdad por hash documentada antes corresponde a la copia anterior a estas adaptaciones deliberadas.

Verificación real por API: las 11 cuentas autentican por contraseña y leen su propio perfil con las reglas desplegadas; la consulta anónima del perfil se deniega. Verificación con navegador real: los nueve roles abren su destino inicial desde la copia local sin errores de JavaScript ni peticiones a producción. Esto no valida todavía todos sus flujos, escrituras o aislamiento entre distintas empresas y sucursales.

Se verificaron por descarga real los enlaces de archivos: 67 URLs únicas en los documentos recuperados; 66 disponibles con tamaño y MD5 correctos. Una URL histórica de la OT `onKldWLZ0LYPkM9V8yxO`, archivo `ingreso_1793411672313.jpg`, referencia un objeto que ya no estaba activo en el origen al copiar. Sus referencias se encuentran en versiones históricas de validación de comentarios y una reserva de almacenamiento, no en los documentos principales de la OT. No se afirmó su recuperación ni se eliminó el historial.

La copia local de funciones se preparó con tres tareas programadas omitidas (`conciliarReservasAlmacenamiento`, `limpiarPapeleraOT`, `limpiarExportacionesExpiradas`), cola de correo desactivada y reintentos automáticos desactivados. El primer intento de despliegue se detuvo por la política de reintentos; el segundo por permisos de cuentas de servicio. Se añadieron únicamente los cuatro permisos técnicos solicitados por Firebase a las cuentas de servicio del proyecto de pruebas, conservando las demás vinculaciones IAM y su etag. El despliegue posterior está pendiente de verificar.

Actualización posterior: el repositorio inicial de imágenes y la propagación de permisos de Eventarc ocasionaron fallos parciales. Se consultó el registro de compilación para confirmar la causa y se reintentaron solo las 24 funciones fallidas. Despliegue completado y consulta independiente confirmó las 34 funciones en estado `ACTIVE`, sin las tres funciones programadas. Se estableció limpieza de imágenes de compilación tras un día en el repositorio `gcf-artifacts` de pruebas. No se aplica a los archivos operativos.

La primera consulta invocable recibió HTTP 401 de la capa de Cloud Run, antes del manejador. Se está configurando la recepción HTTPS de los servicios invocables exclusivamente en pruebas, manteniendo la validación de sesión y rol en los manejadores. Pendiente verificar nuevamente la consulta real y la denegación por rol; no se interpreta `ACTIVE` como prueba de funcionamiento completo.

Comprobación final completada: los 34 servicios siguen `ACTIVE`; no se encontraron las tres funciones programadas. Tras establecer los permisos de recepción HTTPS y verificar por la ruta invocable de Firebase, `obtenerDesgloseAlmacenamiento` devuelve HTTP 200 con el desglose al administrador de empresa y HTTP 403 `PERMISSION_DENIED` al Técnico. Evidencia: `tmp/verificacion-funciones-ensayo-20261212.json`. La consulta no modifica contadores ni datos operativos. El acceso directo inicial a la dirección interna de Cloud Run no se utiliza como evidencia de funcionamiento del protocolo invocable de Firebase.

La preparación del servidor de pruebas queda completada. Pendientes: operaciones completas de escritura, carga/retiro/devolución de inventario, OT y SHEQ, verificación exhaustiva de aislamiento con empresas/sucursales distintas, ensayo desde URL hospedada y eventual prueba separada de recuperación de cuentas Authentication. El ensayo no certifica todavía esas capacidades. No se ha publicado la web operativa ni la web de pruebas. Se conservan recursos temporales hasta acordar su limpieza.

### Operaciones reales verificadas después de la preparación

Se ejecutaron 47 pasos de ensayo, incluyendo preparación de registros y aserciones de resultado, mediante Authentication, reglas, Storage y funciones reales de `vectaria-pruebas`. La prueba usa tokens de los usuarios ficticios para las operaciones de negocio; el acceso administrativo se limitó a preparar cuatro registros de aislamiento. No se usaron mocks para las respuestas de estas operaciones.

| Área | Resultado observado |
| --- | --- |
| Servicio | Bodega crea una OS, recibe tres unidades con evidencia, retira las tres y solicita cierre. Planificador aprueba; Jefe de Taller recibe `PERMISSION_DENIED`. El saldo final es cero y la OS queda cerrada. |
| Reintento de recepción | Repetir la misma operación de recepción devuelve `repetido: true` y mantiene tres unidades recibidas, sin duplicar cantidades. La primera versión del arnés intentó volver a subir el archivo de un movimiento ya registrado y el servidor lo denegó correctamente; se corrigió el arnés para repetir solo la operación. |
| Taller con devoluciones | Jefe de Taller crea la orden; Bodega recibe tres unidades, retira dos, registra una devolución utilizable y una dañada. Saldo disponible dos, devueltas utilizables una y dañadas una. Solicitar cierre se rechaza por las devoluciones/pendientes. Bodega no puede crear la orden de Taller. |
| Cierre de Taller | En otra orden ficticia se reciben y retiran las tres unidades sin devoluciones. Bodega solicita cierre; Planificador no puede aprobarlo y Jefe de Taller sí puede. |
| OT | Administrador de sucursal crea una plantilla mínima de ensayo. Jefe de Taller crea la OT. El cierre prematuro se deniega. Técnico marca actividad, agrega comentario y sube/vincula una imagen real; completa la etapa. Técnico no puede cerrar; Jefe de Taller cierra y el resumen coincide en el estado cerrado. |
| Plantillas recuperadas | Las dos plantillas importadas del respaldo se leen por la función real. Se comprobaron etapas y actividades no vacías, incluida la lectura y conversión del Excel de la plantilla antigua desde el bucket de pruebas. |
| SHEQ | SHEQ carga una imagen, registra documento pendiente y lo aprueba. Técnico no puede cambiar su revisión. El documento aprobado puede descargarse y su contenido coincide byte por byte. |
| Aislamiento | SHEQ y Planificador no pueden leer documentos ficticios de otra sucursal ni de otra empresa. Bodega no puede leer ni modificar las OS ficticias de ninguno de esos ámbitos. Los registros ajenos existen, de modo que no son pruebas basadas en documentos inexistentes. |

Registros de negocio identificados con `ENSAYO-RECUPERACION-1b38953c`; OT ficticia `b0351a985c5b0562f6ca17c0ba16e0705efa0dca`. Los archivos de evidencia de estas operaciones son imágenes de prueba sin valor operativo. Los registros quedan disponibles para revisión dentro del proyecto aislado; no se eliminaron datos recuperados para efectuar el ensayo.

Evidencia detallada: `tmp/operaciones-recuperacion-20261212.json` y arnés `tmp/probar-operaciones-recuperacion-20261212.cjs`. El informe privado contiene enlaces de descarga de prueba y permanece ignorado por Git.

Pendientes tras estas comprobaciones: prueba desde una URL hospedada, prueba funcional de Programación y sus publicaciones, casos no cubiertos (por ejemplo correcciones y renovaciones), aislamiento exhaustivo de los demás módulos y recuperación de Authentication con credenciales originales. Las cuentas ficticias certifican continuidad funcional con los perfiles recuperados, no recuperación de las contraseñas reales. Continúa pendiente resolver la referencia histórica de archivo ausente documentada arriba. Se mantiene la instrucción de no publicar la web hasta terminar la sesión.

### Programación: publicación y confirmación verificadas

Se añadieron 16 pasos reales de Programación, sumando 63 pasos completados en el arnés. Se eligió la semana ficticia del lunes 6 de enero de 2031 para evitar modificar cualquier semana recuperada; primero se comprobó que no figuraba en la copia del respaldo. La asignación está identificada con `ENSAYO-RECUPERACION-1b38953c-PROGRAMACION` y carece de valor operativo.

- Planificador crea el borrador. Bodega puede consultarlo, pero no editarlo. Técnico no puede leer el borrador ni publicar.
- Planificador publica. La función confirma primera publicación, un cambio, modo de prueba y cero destinatarios en cola.
- Técnico consulta su copia personal con una asignación. Planificador no puede leer esa copia personal; SHEQ sí puede consultar la semana pública conforme a sus permisos.
- Técnico confirma la revisión. Republicar sin cambios informa cero cambios, mantiene una sola asignación y conserva su confirmación.
- Planificador modifica el borrador y publica el cambio. La copia del Técnico contiene el nuevo contenido y no se encolan correos.
- Una lectura administrativa independiente confirma que la confirmación anterior fue eliminada; el Técnico puede confirmar de nuevo.

La publicación se ejecutó exclusivamente en `vectaria-pruebas`, con correos forzados a desactivado tanto en la empresa como en la copia del servidor. Estos resultados sustituyen el pendiente funcional de Programación mencionado anteriormente. Permanecen pendientes la URL hospedada y los casos adicionales expresamente no cubiertos.

### Comprobación desde internet completada

Se publicó exclusivamente la copia aislada en `https://vectaria-pruebas.web.app`, usando `tmp/firebase-web-ensayo-20261212.json`. El paquete contenía 148 archivos (8.129.937 bytes); se comprobó la configuración de Firebase de destino y que no incluyera los archivos privados de credenciales ni los informes con documentos recuperados. No se publicó el sitio original ni se cambió su configuración.

Un navegador real inició sesión por HTTPS con cada uno de los nueve roles y abrió su destino inicial. No hubo errores de JavaScript ni peticiones al proyecto operativo; el arnés bloqueaba y contaba estas últimas. La franja de entorno de pruebas se mostró en cada página. En dos comprobaciones adicionales se invocó `obtenerDesgloseAlmacenamiento` mediante el SDK de Firebase desde la página HTTPS: Administración recibió el desglose y Técnico recibió `functions/permission-denied`.

Evidencia local: `tmp/verificacion-web-hospedada-ensayo-20261212.json`, `tmp/verificacion-web-callable-hospedada-ensayo-20261212.json` e imágenes `tmp/web-hospedada-ensayo-*-20261212.png`. Los 63 pasos de negocio del arnés se ejecutaron mediante API y funciones reales; no se afirma que todos esos pasos se repitieran manualmente con formularios en la web hospedada.

El ensayo demuestra la restauración e importación de los 543 documentos con igualdad de contenido antes de adaptaciones, la copia verificada de los 151 archivos activos, continuidad de los flujos expresamente probados con cuentas ficticias y acceso desde una URL HTTPS aislada. No sustituye la recuperación de contraseñas originales, pruebas exhaustivas de cada funcionalidad ni la resolución de la referencia histórica de archivo ausente.

### Propuesta de limpieza, aún no ejecutada

Antes de realizarla se presentarán los destinos al usuario para su aprobación:

1. Eliminar el proyecto completo `vectaria-pruebas` (876417599894), incluidos su sitio de Hosting, base de datos, bucket, cuentas ficticias, funciones y repositorio de imágenes de compilación.
2. Eliminar únicamente la base temporal `projects/overtrack-42387/databases/ensayo-recuperacion-20261212`. Su protección contra borrado deberá desactivarse solo para esta base temporal antes de eliminarla.
3. Eliminar únicamente los objetos de exportación con prefijo `ensayos-recuperacion/20261212/firestore/` del bucket `overtrack-42387.firebasestorage.app`. No se eliminarán los archivos operativos del bucket.
4. Conservar este informe y las evidencias locales mientras sean necesarias. No incluir archivos privados en Git. No modificar la base `(default)` del proyecto original, sus usuarios, su web, PITR ni sus respaldos programados.

Los recursos eliminados pueden seguir sujetos a retención o eliminación recuperable y los cargos ya incurridos pueden aparecer posteriormente. No se promete que una eliminación revierta el uso ya facturado.

### Limpieza autorizada y verificada

El usuario autorizó expresamente pasar a la limpieza. Se comprobó la identidad del proyecto temporal por ID y número antes de solicitar su eliminación y la identidad de la base temporal por el respaldo del que procedía.

Resultado verificado el 12 de diciembre de 2026 a las 20:58 UTC:

- `vectaria-pruebas` quedó en `DELETE_REQUESTED`, pendiente del proceso de eliminación de Google Cloud. Una consulta independiente de Cloud Billing confirmó `billingEnabled: false`.
- Firebase Hosting todavía servía la copia tras solicitar la eliminación del proyecto, por lo que se desactivó explícitamente solo el sitio `vectaria-pruebas`. Se confirmó posteriormente HTTP 404 en `https://vectaria-pruebas.web.app`.
- La base `ensayo-recuperacion-20261212` dejó de existir. La protección contra borrado se desactivó únicamente en esa base temporal.
- Se eliminaron los nueve objetos de exportación previstos en `ensayos-recuperacion/20261212/firestore/`, con condición de generación para cada objeto. El prefijo quedó sin objetos activos. Se respetó la protección de eliminación recuperable del bucket original; esos objetos pueden permanecer sujetos a su retención de siete días.
- La base `(default)` de `overtrack-42387` conservó el mismo UID, protección contra borrado y PITR habilitados. Se preservaron los 14 respaldos y la programación diaria con retención de 1.209.600 segundos (14 días).
- Los 151 archivos operativos del bucket original conservan sus nombres, generaciones, tamaños y CRC32C: el hash del manifiesto anterior y posterior coincide.
- Se eliminó el archivo local de contraseñas ficticias `tmp/accesos-PRIVADOS-ensayo-20261212.json`. Se conservaron los informes y evidencias locales, ignorados por Git cuando contienen información privada. Los arneses de inicio de sesión no podrán repetirse sin preparar cuentas nuevas.

Evidencias: `tmp/limpieza-recuperacion-20261212.json` y `tmp/cierre-ensayo-recuperacion-20261212.json`. No se modificó la cuenta de facturación compartida ni se desactivó la facturación del proyecto operativo.

### Opciones actuales desde los perfiles de Vectaria

La revisión de `super-admin.html` y `js/super-admin.js` no encontró un botón para crear o restaurar los respaldos administrados de Firestore. Esas tareas se gestionan en Firebase/Google Cloud con permisos IAM, distintos del rol `super_admin` definido dentro de la aplicación.

En Administrador de Empresa, Configuración → Exportación y respaldo, existe `Generar respaldo ZIP`. `generarExportacionEmpresa` valida que quien lo solicita sea `admin_empresa` de esa misma empresa; no admite el rol Super Admin. El ZIP está destinado a exportación/entrega de información y no hay un importador de restauración completa de ese ZIP. No debe equipararse con una recuperación de Firestore, Storage y Authentication de toda la plataforma.

La automatización conservada cubre la base Firestore. Los archivos tienen eliminación recuperable de siete días, no una copia diaria independiente del bucket. Los respaldos de Firestore no incluyen contraseñas/cuentas de Authentication ni el contenido de los archivos de Storage.

Evidencias adicionales: `tmp/adaptacion-recuperacion-20261212.json`, `tmp/verificacion-accesos-ensayo-20261212.json`, `tmp/verificacion-web-real-ensayo-20261212.json`, `tmp/verificacion-enlaces-ensayo-20261212.json`, `tmp/permisos-servicios-ensayo-20261212.json`.

### Lista general (completada parcialmente según evidencias anteriores)

1. Confirmar restauración exitosa y exportar únicamente la base intermedia.
2. Trasladar la exportación e importarla en el destino vacío.
3. Comparar documentos y subcolecciones entre la base intermedia y el destino antes de adaptar referencias. Comprobar índices por separado.
4. Copiar archivos, verificar tamaños y hashes; adaptar enlaces al bucket de ensayo. Una copia actual de archivos no equivale a recuperar su estado histórico al momento del respaldo.
5. Preparar cuentas de ensayo con UID coherentes con los perfiles recuperados. Los perfiles de Firestore no restauran cuentas ni contraseñas de Authentication.
6. Preparar una copia local de la web con configuración de pruebas y un aviso visible. No modificar el destino predeterminado de producción.
7. Publicar reglas y funciones únicamente en pruebas cuando se haya verificado la configuración. Mantener desactivados correos y tareas automáticas durante el ensayo.
8. Verificar permisos por empresa/sucursal y operaciones de OT, inventario, programación y SHEQ en el entorno aislado. Después, comprobar el mismo entorno en una URL de ensayo.
9. Registrar resultados reales y limitaciones antes de dar la recuperación por validada.
10. Acordar la limpieza de recursos temporales al terminar; no eliminar la base intermedia durante verificaciones.

La web operativa y los cambios visuales locales de SHEQ no se publican como parte de esta preparación.

## Referencias

- https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases/restore
- https://firebase.google.com/docs/firestore/manage-data/export-import
