# Inventario: Taller y Servicio

## Presentación de Taller

Taller adopta la presentación de Servicio mediante una hoja de estilos propia y encabezados/iconos en el HTML: ficha de búsqueda, indicadores, tablas claras, modales azules con cierre SVG de 44 píxeles y adaptación móvil. Los identificadores de formularios, botones y campos permanecen iguales. No se cambian JavaScript de operaciones, reglas, funciones ni permisos.

Ensayo de navegador con cinco perfiles comprobó que Jefe de Taller y Planificador conservan agregar/importar/editar, Bodega conserva recepción y cambio de estados, y Administrador de Empresa y Administrador de Sucursal siguen en consulta/exportación. La edición y recepción permanecen deshabilitadas para los perfiles correspondientes. Apertura/cierre de ventanas y los flujos de Servicio continúan correctos. Capturas de computador y móvil revisadas. Construcción de producción correcta; solo requiere publicar la web.

## Solicitudes de cierre de Servicio

Bodega puede solicitar cierre con observación y confirmación expresa de que todos los repuestos salieron a terreno. El servidor comprueba línea por línea: cantidad esperada positiva, recepción completa, retiro completo y ninguna devolución utilizable o dañada, además de verificar usuario activo, empresa operativa y sucursal activa. No se cambia Taller ni se relaciona automáticamente el trabajo con los estados de Programación.

El Planificador de esa misma empresa y sucursal ve Solicitudes de cierre con contador y bandeja en Programación y en Inventario → Servicio. La consulta en vivo lee únicamente las OS con cierreEstado pendiente; no recorre inventario histórico ni descarga evidencias. El contador distingue la carga inicial y los errores de conexión de un resultado vacío. Si no está conectado, la solicitud persiste y aparece al volver a entrar. No se envían correos ni notificaciones fuera de la aplicación.

Puede abrir el detalle, rechazar con motivo o autorizar con observación y la confirmación obligatoria Verifiqué externamente que el trabajo en terreno fue realizado. No se considera realizada una tarea por su fecha ni se marcan repuestos consumidos. Se registra solicitante, responsable de resolución, fechas, observaciones y confirmación; cada solicitud y decisión genera un registro de historial sin cantidades ni archivos ficticios.

Las transacciones evitan doble resolución y reintentos duplicados. Una devolución registrada después de solicitar cierre invalida la solicitud y conserva su motivo. Antes de aprobar se comprueban otra vez todas las condiciones. Una OS cerrada bloquea ediciones, ubicación, movimientos y cargas nuevas; conserva lectura, historial, exportaciones y evidencias. Sale del listado activo y aparece con el filtro Cerrada. No se implementaron reapertura, ajustes de cantidades ni cierre de servicios con devoluciones: requieren una definición posterior.

Validación local: 266 pruebas unitarias y 204 pruebas de reglas aprobadas; incluye identidad de empresa/sucursal, roles, confirmaciones, devolución posterior, doble resolución y carrera entre aprobación y devolución. Ensayo de navegador con sesiones independientes: solicitud de Bodega, contador actualizado, bandeja desde Programación, rechazo con motivo, nueva solicitud, confirmación externa obligatoria y cierre que oculta movimientos; flujos anteriores correctos. Se usaron datos ficticios. Servidor activado el 1 de diciembre de 2026 (Chile): gestionarInventarioServicio y subirArchivoEmpresa verificadas ACTIVE, índice de empresa/sucursal/cierreEstado verificado READY. Las reglas de acceso permanecen sin cambios. La interfaz se publica mediante GitHub Pages en esta actualización.

## Presentación del modal

Se conserva el encabezado azul de Servicio y se ordena el detalle en ficha de cliente/equipo/serie/ubicación, resumen de existencias, tabla y acciones agrupadas. Las acciones de consulta y exportación quedan separadas de recepción y retiro. El historial usa una línea de tiempo con marcas por tipo de movimiento. El encabezado permanece visible mientras se desplaza el cuerpo. Diseño adaptable a móvil y tabla desplazable horizontalmente, sin cambiar datos, permisos, cálculos ni consultas.

Validación: construcción de producción y ensayo completo de navegador con cinco perfiles de Inventario, importación, recepciones, retiros, devoluciones, actualización, exportaciones, comprobante PDF y vista móvil correctos. Capturas de computador y celular revisadas visualmente. Este cambio solo requiere publicación de la web, sin despliegue Firebase.

## Mejoras operativas del 1 de diciembre de 2026

Filtros combinables por estado, cliente y ubicación. La búsqueda incluye OS, equipo, serie, cliente, ubicación, NP y descripción, sin distinguir acentos. Mientras se escribe solo filtra los registros cargados. Buscar en todas las OS completa el inventario de la sucursal en bloques de 100, usando el índice existente y sin descargar evidencias; es cancelable y no reutiliza resultados de otra sucursal. El resumen indica su alcance y muestra OS pendientes de completar recepción, unidades disponibles y devoluciones dañadas históricas. No equivale a un conteo físico ni a un balance de consumo en terreno.

Descargar plantilla genera Excel con encabezados compatibles, sin registros ficticios. Exportar inventario consulta el ámbito completo cuando hace falta, aplica los filtros y exporta existencias por repuesto conservando códigos de texto. Desde el detalle se puede exportar todo el historial de esa OS, paginado por bloques de 100, con nombres de evidencias sin tokens de descarga.

Cada retiro incluye Comprobante PDF, disponible para los perfiles autorizados a leer ese inventario. Contiene marca Vectaria, identificación de la OS, repuestos, cantidades, fecha y responsables guardados en el retiro. No declara consumo ni firma del trabajador. Las bibliotecas PDF/Excel se cargan solo al solicitarlas; producción utiliza las copias locales preparadas por el constructor.

La importación sin errores cierra su formulario y muestra un resumen de confirmación. Si hay errores, permanece abierto con resultados por OS para poder reintentar. El cierre de OS, ajustes autorizados y registro de consumo se dejaron expresamente para otra instancia por decisión del usuario.

Validación local: 259 pruebas unitarias correctas, sintaxis de Functions y construcción de producción correctas. Navegador: filtro por repuesto de la última página, consulta completa, exclusión de otra sucursal, filtros combinados, descarga y lectura de plantilla/Excel de inventario y movimientos, comprobante PDF, cierre automático, fallo de importación mantenido en pantalla y reintento, junto con todos los flujos anteriores y vista móvil. Las reglas no cambiaron; GitHub Actions las comprueba nuevamente al publicar. No se usaron registros reales en estos ensayos.

## Optimización local del 1 de diciembre de 2026

- Consultas de detalle e historial reutilizadas hasta 15 segundos, con máximo 40 entradas en memoria y claves por empresa, sucursal, OS, versión y página. No se guardan en disco. Actualizar, cambiar de ámbito, ocultar la página o completar operaciones invalida la caché. Los errores no quedan cacheados. Botón Actualizar detalle para consultar cambios de otros usuarios inmediatamente. Los saldos de cada movimiento siguen comprobándose en transacciones del servidor.
- La lista vuelve a consultar al entrar a Servicio si pasaron 15 segundos, en lugar de conservar indefinidamente el listado. Las páginas de 20 registros y la carga bajo demanda del historial permanecen.
- Recepción, retiro, devolución y llegada comparten validación y compresión. Se detectan archivos idénticos por SHA-256 antes y después de optimizar y se suben una sola vez dentro de una selección. Las rutas de evidencias usan hash de contenido y conservan el ámbito del movimiento. No se comparten archivos entre movimientos distintos ni se borran duplicados históricos, porque una evidencia respalda una operación concreta y sus permisos e inmutabilidad deben conservarse.
- Evidencias nuevas de Servicio: cabecera privada de caché de navegador durante una hora. No se cambia la visibilidad ni se cachean públicamente. Los archivos históricos conservan sus metadatos; no se hizo migración. La reducción efectiva de transferencias depende del navegador, su caché y las consultas reales.
- Se conserva calidad JPEG 0,72 y ancho máximo 1280; solo Servicio agrega altura máxima 1920 para evitar imágenes verticales desproporcionadas. No se modifica un archivo si el resultado pesa más, ni se alteran PDF. No se agregan miniaturas: el historial presenta enlaces y descarga la imagen al abrirla, por lo que generarlas ahora añadiría almacenamiento y procesamiento sin ahorrar una descarga de galería.

Validación local: 256 pruebas unitarias, sintaxis de Functions y construcción correctas. Navegador con datos ficticios confirmó reapertura sin nuevas consultas, actualización manual, selección duplicada sin doble carga, fotografía vertical optimizada y los flujos anteriores (Excel, recepción, retiro, devolución utilizable/dañada y reintentos). No se cambian reglas ni índices, no se borran evidencias y no se modifican datos reales. Servidor activado el 1 de diciembre de 2026 (Chile): subirArchivoEmpresa verificada ACTIVE, mínimo 0, máximo 10 instancias, 512 MiB y 120 segundos, sin cambiar sus límites anteriores. La interfaz se publica por GitHub Pages en esta actualización. El ahorro monetario no se cuantificó con tráfico real.

## Ampliación local del 29 de noviembre de 2026

Ubicación física por OS, opcional en el alta y Excel (columna Ubicación). Cada OS usa una ubicación común; se rechazan ubicaciones distintas dentro de la misma OS importada. Bodega puede cambiarla después de registrar movimientos, con control de versión y registro de la ubicación anterior, responsable y fecha del último cambio. No se modifica el saldo. Los registros anteriores se muestran sin ubicación hasta completarla.

El listado muestra ubicación y responsable del último retiro nuevo. Los retiros anteriores conservan responsable y evidencias en el historial; no se inventa su resumen. El detalle de repuestos distingue devoluciones utilizables y dañadas, además de disponibilidad.

Cada retiro del historial ofrece a Bodega Registrar devolución. El formulario identifica OS y retiro original, quién devuelve (nombre, precargado desde quien retiró), fecha, motivo, estado utilizable o dañado, cantidades y entre 1 y 10 evidencias. El usuario receptor queda tomado del perfil autenticado. Una devolución solo puede incluir líneas de ese retiro, no superar lo entregado menos las devoluciones previas ni ser anterior al retiro o posterior al día actual de Chile. Registrar por separado las cantidades utilizables y dañadas.

Las devoluciones utilizables aumentan disponibilidad; las dañadas quedan contabilizadas por separado. Los retiros permanecen como cantidades históricas acumuladas. Fórmula: disponible = recibido - retirado + devuelto utilizable. Por ello, después de devolver y volver a entregar, el total histórico retirado puede superar lo recibido inicialmente. La transacción añade el movimiento de devolución y actualiza saldos y contadores de devolución del retiro original; no reemplaza sus responsables, líneas ni evidencias. El mismo identificador permite reintentar sin duplicar. Los errores definitivos descartan el intento de devolución; las respuestas inciertas conservan el intento para confirmar su resultado.

Permisos: devolución y cambio de ubicación solo Bodeguero, siempre dentro de su empresa y sucursal activa. Taller y los permisos de Técnico/Supervisor permanecen iguales. No se agregan colecciones, reglas ni índices. Servidor actualizado con autorización el 29 de noviembre de 2026 (Chile): gestionarInventarioServicio verificada ACTIVE, máximo 10 instancias, mínimo 0, memoria 256 MiB y tiempo máximo de 60 segundos. Publicar la interfaz mediante el flujo de GitHub Pages después de este despliegue.

Validación: 252 pruebas unitarias correctas, sintaxis de Functions y construcción de producción correctas. Navegador con datos ficticios: controles de cinco perfiles de Inventario, llegada, Excel, retiros, ubicación posterior a movimientos, devolución utilizable, devolución dañada, pérdida de respuesta/reintento sin duplicar y presentación móvil; sin errores de página. No se usaron datos reales durante las pruebas. El despliegue del servidor se realizó posteriormente con autorización. No se repitió la suite de reglas, aprobada previamente hoy (203 casos), porque estas reglas no cambiaron.

Implementación del 22 de noviembre de 2026. Despliegue autorizado únicamente en Firebase completado ese día (hora de Chile): seis funciones activas, reglas de Firestore y Storage verificadas contra los archivos locales y dos índices listos. No se subieron cambios a GitHub ni se publicó GitHub Pages. La interfaz nueva permanece local.

Ampliación posterior autorizada y desplegada el 22 de noviembre de 2026 (hora de Chile): formulario de llegada e importación Excel para Bodeguero respaldados por `gestionarInventarioServicio`, verificada ACTIVE. Se actualizó únicamente esa función; conserva máximo 10 instancias, mínimo 0, memoria 256 MiB y tiempo máximo de 60 segundos. No se cambiaron reglas ni índices. La interfaz permanece local y la web continúa sin publicar.

## Alcance

Taller conserva sus registros, importación Excel, estados y vinculación con las OT. Servicio utiliza colecciones separadas (`inventarioServicio` e `inventarioServicioMovimientos`); sus repuestos no se incorporan al flujo de Taller. No se migran ni borran datos existentes.

Servicio permite preparar una OS con cliente, número de OS, equipo, serie y hasta 100 líneas de repuestos: NP, descripción y cantidad esperada. Las cantidades son unidades enteras. Al registrar la OS, el servidor guarda la fecha de ingreso al sistema.

Cada recepción registra fecha real de llegada, cantidad por línea, quién recibe, fecha de registro y entre 1 y 10 fotografías o PDF. Cada retiro registra cantidades, trabajador que retira, usuario que registra la entrega, fecha y respaldos. Se permiten varios movimientos parciales. Las fotografías siguen la optimización de imágenes y todos los archivos utilizan la cuota compartida de empresa.

Los saldos se actualizan mediante transacciones del servidor. No se puede recibir más de lo esperado ni retirar más de lo disponible. El identificador de cada movimiento permite reintentar solicitudes sin duplicar cantidades; ante una respuesta perdida se conserva el intento en la sesión del navegador. Los respaldos confirmados y movimientos no se pueden editar o eliminar desde el módulo. No se implementa papelera ni borrado operativo de Servicio.

Si una carga de varios archivos falla antes de enviarse el movimiento, se intenta retirar lo ya cargado; los errores de red pueden dejar archivos pendientes de conciliación manual. No se informa un movimiento como guardado hasta recibir la confirmación del servidor. El cierre de pestaña o navegador durante una carga puede interrumpirla; no hay una tarea nueva de eliminación automática de archivos huérfanos.

## Perfiles

- Jefe de Taller y Planificador preparan y corrigen la OS antes de su primera recepción. Después se conservan los datos para proteger el historial.
- Bodeguero puede crear OS de Servicio y registrar sus llegadas desde un único formulario: cliente, OS, equipo, serie, fecha real de recepción, quién recibe automáticamente, repuestos y evidencias. La OS se guarda antes de subir los archivos; si una carga falla queda pendiente la recepción, sin saldos ficticios. Puede corregir la OS antes de sus movimientos, y registrar recepciones y retiros. Selecciona para retiro un Técnico, Supervisor o Jefe de Taller activo de esa misma sucursal. No obtiene creación ni edición de repuestos en Taller.
- Administrador de sucursal consulta los registros de su sucursal. Administrador de empresa consulta sus sucursales mediante el selector.
- Técnico, Supervisor, SHEQ y Super Admin no obtienen acceso operativo a esta pestaña.

Las reglas impiden escrituras directas a órdenes, saldos y movimientos, y restringen la lectura a la empresa y sucursal autorizadas. La callable comprueba perfil, módulo, empresa, sucursal, cantidades y propiedad de las evidencias. La exportación completa de empresa y su eliminación incluyen las dos colecciones; el desglose de almacenamiento atribuye los archivos de Servicio a su sucursal.

## Pantalla

Pestañas Taller y Servicio dentro de Inventario. Servicio carga 20 OS por página, con búsqueda sobre los registros cargados y botón para actualizar. El detalle muestra esperados, recibidos, retirados, disponibles e historial paginado. Las imágenes utilizan visor dentro de la aplicación; los PDF se abren aparte.

En Servicio, Bodeguero dispone además de “Cargar Excel”: .xlsx/.xls de hasta 5 MB, 500 filas y 100 OS por importación. Puede elegir cualquier hoja y la fila de encabezados, asociar columnas y revisar una vista previa. Siete columnas obligatorias: cliente, OS, equipo, serie, NP, descripción y cantidad. Las cantidades numéricas usan el valor original de la celda para no confundir formatos de miles; los textos ambiguos se rechazan. Las referencias históricas de recepción, ingreso, quién recibió, retiro y quién retiró se conservan en “Origen Excel”, separadas del historial confirmado. La importación no crea recepciones ni retiros sin evidencia. Reimportar el mismo contenido con el mismo usuario utiliza identificadores estables; si una OS ya existe con otros datos se informa el conflicto y no se sobrescribe. Un lote puede completarse parcialmente por OS; el resultado muestra errores y permite reintentar sin duplicar lo ya guardado.

## Activación y validación

Antes de publicar la web, autorizar y desplegar los índices nuevos, las reglas de Firestore y Storage y las funciones `gestionarInventarioServicio`, `subirArchivoEmpresa`, `eliminarArchivoEmpresa`, `obtenerDesgloseAlmacenamiento`, `eliminarEmpresaCompleta` y `generarExportacionEmpresa`. Las dos últimas incluyen las nuevas colecciones en exportación y cancelación. Esperar índices listos y publicar después la web.

Prueba de aceptación: preparar una OS con tres unidades, recibirlas con evidencia, retirar dos para un técnico de la sucursal y comprobar una disponible y ambos movimientos. Repetir con retiros simultáneos y otra sucursal; comprobar que Taller no mezcla sus registros. Para correcciones de movimientos ya confirmados, definir un proceso de ajuste trazable antes de permitir borrados o cambios de saldos.

Validación local completada: 246 pruebas unitarias, 203 pruebas de reglas de Firestore y Storage, sintaxis de Functions y construcción de producción correctas. Ensayo de navegador con datos ficticios: creación de OS, recepción con varios PDF, pérdida simulada de respuesta y reintento sin duplicados, retiro parcial, responsables e historial, presentación móvil sin desbordamiento de página y regreso a Taller conservando sus registros. No se utilizaron datos ni funciones de producción durante ese ensayo.

Validación de la ampliación: 249 pruebas unitarias y 203 pruebas de seguridad correctas. Ensayo de navegador con creación y recepción desde Bodeguero, importación de un Excel real con encabezados en fila 3 y hoja de nombre distinto de 2026, varias OS, cantidades con formato de miles y reimportación sin duplicados; conserva las pruebas anteriores de retiros, evidencias, pérdida de respuesta, móvil y Taller. Construcción final de producción y comprobación de formato correctas. La ampliación del servidor se desplegó y verificó posteriormente con autorización; no se publicó la web ni se subieron cambios a GitHub.


## Taller: movimientos y cierre (2 de diciembre de 2026)

Taller comparte la presentación y el control por cantidades con Servicio, con permisos propios:

| Perfil | Taller |
| --- | --- |
| Jefe de Taller | Preparar/importar OS, editar antes de recibir, consultar/exportar y aprobar o rechazar cierres con motivo y verificación externa del trabajo. |
| Planificador | Preparar/importar OS, editar antes de recibir y consultar/exportar. No autoriza cierres de Taller. |
| Bodeguero | Registrar recepciones, retiros parciales, ubicación y devoluciones con evidencias; solicitar cierre. No crea ni edita OS de Taller. |
| Administradores de empresa/sucursal | Consulta y exportación dentro del ámbito autorizado. |

La solicitud requiere todas las unidades esperadas recibidas y retiradas, sin devoluciones de ningún tipo. El aviso aparece en Inventario > Taller y en el panel Taller del Jefe de Taller. La aprobación requiere confirmar externamente que el trabajo se realizó. Las devoluciones posteriores a una solicitud la invalidan; una OS cerrada no admite nuevos movimientos.

Los registros nuevos se guardan en `inventarioTaller` y su historial en `inventarioTallerMovimientos`. La función sincroniza en la misma transacción una copia por repuesto en `inventarioItems`, conservando las consultas existentes de las OT. La recepción completa corresponde a todas las unidades esperadas recibidas; retirar material no borra ese dato histórico. Los movimientos actualizan únicamente las copias de los repuestos involucrados. Las copias están protegidas frente a escrituras por las rutas antiguas.

Los registros previos permanecen en **Registros anteriores de Taller**, con sus permisos y estados originales. Se consultan al desplegar esa sección. No se convierten automáticamente sus estados en cantidades retiradas, responsables ni evidencias. Los nuevos flujos de movimientos y cierre se aplican a las OS creadas en la nueva vista. No reimportar una OS anterior para intentar trasladarla: una conciliación o migración histórica requiere revisar sus saldos reales.

Las evidencias de Taller usan rutas separadas de Servicio, con validación de empresa/sucursal, autor, cuota e inmutabilidad. La exportación y eliminación de empresa incluyen ambas colecciones nuevas.

Validación: 274 pruebas de lógica, 207 pruebas de permisos; ensayo de navegador de cinco perfiles, recepción/retiro/cierre por Jefe, copia consultable por OT, presentación móvil y regresión completa de Servicio. Datos de ensayo aislados; no se generaron movimientos de prueba en producción.

## Límites de PDF y Excel (2 de diciembre de 2026)

Las nuevas cargas de PDF y Excel admiten hasta 3 MB por archivo (3 × 1024 × 1024 bytes). Se admite exactamente el límite y se rechaza cualquier tamaño superior antes de enviar el archivo. La validación se aplica en la interfaz y en las funciones de carga del servidor, sin reservar almacenamiento ni guardar bytes cuando se rechaza.

Inventario, checklists y plantillas de sucursal usan el límite de Excel. Las evidencias PDF de Inventario, OT y SHEQ usan el límite de PDF. Los formularios conservan los campos al mostrar el error para poder reemplazar el archivo. Las fotografías conservan sus límites y optimización; Word no cambia. Los archivos ya almacenados, incluidas las plantillas antiguas de hasta 5 MB, siguen disponibles y utilizables.

Validación: 279 pruebas de lógica y ensayo de navegador con rechazo de Excel/PDF pesados, ninguna carga realizada y cantidades conservadas; reemplazar el PDF por uno válido permite continuar el movimiento.


## Estética compartida de modales (2 de diciembre de 2026)

La cabecera azul oscuro, borde celeste, fondo claro, controles y cierre de Inventario se reutilizan en las ventanas de Programación, SHEQ, OT, administración, asistentes y confirmaciones mediante css/modales-vectaria.css. Las diez páginas principales cargan esta hoja después de sus estilos propios. Los tamaños y estructuras especiales de tablas, Carta Gantt e Inventario se conservan o se adaptan a la pantalla.

Los cierres nuevos de confirmaciones equivalen a cancelar y no autorizan la acción. Se conservan estados disabled, readonly, validaciones y acciones de riesgo. Los visores de evidencias mantienen navegación por teclado y presentan la imagen completa. La mejora no agrega consultas a Firebase ni cambia sus reglas o permisos.

Validación: 279 pruebas de lógica, regresión de Taller/Servicio con movimientos, cierres, importación y límite de archivos; 40 vistas de modales revisadas a 1440 y 390 px, incluyendo cabeceras, desplazamiento, cierre y restricciones de campos. Ensayos con datos ficticios.

## Correcciones directas de cantidades (2 de diciembre de 2026)

Bodega puede usar **Corregir cantidades** en una recepción, retiro o devolución de una OS abierta de su empresa y sucursal, tanto en Taller como en Servicio. Ingresa la cantidad correcta y un motivo obligatorio; guardar aplica el cambio inmediatamente, sin aprobación. Cero anula la cantidad registrada por error. No modifica responsables, fechas ni evidencias originales.

El historial conserva las cantidades originales y agrega quién corrigió, cuándo, el motivo y los valores anteriores y nuevos. Los saldos utilizan las cantidades vigentes. Las exportaciones incluyen cantidades originales y vigentes; los comprobantes reflejan la corrección. Se impiden saldos negativos, recepciones superiores a lo esperado, retiros inferiores a sus devoluciones y devoluciones superiores al retiro de origen. Los reintentos idénticos no duplican cambios; una versión desactualizada exige actualizar el detalle.

Las OS cerradas no admiten correcciones. Corregir invalida una solicitud de cierre pendiente; las autorizaciones de cierre mantienen sus responsables actuales. Una devolución completamente anulada por error deja de bloquear el cierre únicamente cuando sus cantidades vigentes son cero y se cumplen las demás condiciones. Una devolución real sigue bloqueándolo. Los registros anteriores de Taller conservan su funcionamiento.

Validación: 302 pruebas de lógica y ensayo de navegador de ambos ámbitos, con correcciones de recepción, retiro y devolución, motivo obligatorio, saldo negativo bloqueado, reintento sin duplicados, historial original, permisos e invalidación de solicitudes de cierre. Pruebas con datos aislados, sin movimientos ficticios en producción.

