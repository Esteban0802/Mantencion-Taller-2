# Ensayo real de respaldo y recuperación por empresa — 13 de diciembre de 2026

Estado: **ensayo completado y recursos temporales retirados**. La recuperación continúa sin activar en producción.

## Entorno y alcance

Proyecto temporal exclusivo: `vectaria-ensayo-20261213`, número `132044058671`, en `us-central1`. No se desplegaron cambios ni se escribieron datos en el proyecto principal. La web de ensayo bloqueó cualquier solicitud que contuviera el identificador del proyecto principal; no detectó solicitudes de ese tipo.

Se crearon dos empresas ficticias principales, con 61 documentos, 14 archivos y nueve cuentas ficticias en total. La muestra incluyó OT e historial, resúmenes, sucursales y plantillas, clientes, equipos, programación y sus copias, SHEQ, inventarios de Servicio y Taller y movimientos. Los archivos fueron PDF, Excel e imágenes nuevos, sin documentación de clientes reales. Una tercera empresa mínima permitió probar referencia ausente, cancelación y retención sin modificar la empresa B de control.

## Resultados observados

- El respaldo base de A quedó **verificado**, con 32 documentos y siete archivos.
- Un usuario sin rol Super Admin no pudo consultar la administración de respaldos.
- La recuperación bloqueó la empresa A; la empresa B conservó acceso de su propio usuario. Se rechazaron accesos entre empresas.
- La petición anónima a la función y la descarga anónima de un archivo del archivo privado fueron rechazadas. El bucket de respaldos tiene acceso uniforme y prevención de acceso público obligatoria.
- La continuación automática ejecutó la copia previa después de la pausa de seguridad real. No se modificó el reloj ni se acortó ese plazo en el código del ensayo.
- Un archivo ficticio con protección temporal contra borrado provocó un fallo real durante la retirada de archivos posteriores. La empresa permaneció bloqueada y no se permitió cancelar liberando datos parcialmente reemplazados.
- Tras retirar esa protección de prueba, la **reversión** recuperó y comparó 36 documentos y ocho archivos con la copia previa. La OT volvió al estado anterior `PRUEBAS` y se recuperaron los registros posteriores.
- Una copia con una referencia documental ausente quedó **incompleta** y no pudo prepararse para recuperación. Tras corregir la referencia se obtuvo una copia verificada.
- La cancelación en la empresa mínima conservó los trabajos y liberó el mantenimiento después de comprobar contadores.
- Con vencimientos controlados exclusivamente en los registros ficticios, la limpieza retiró una copia vencida y conservó la última verificada y el único archivo compartido. No se esperaron 14 días reales para ese caso.
- La web temporal permitió iniciar sesión y abrir la ventana real de respaldos en escritorio y móvil, sin errores de página ni desbordamiento horizontal.
- La segunda recuperación se solicitó desde la pantalla real de Super Admin, con revisión de contenido, motivo y confirmación de la empresa.
- La confirmación de identidad se probó en una sesión real de más de cinco minutos: solicitó nuevamente la contraseña y el servidor aceptó la continuación.
- Tras corregir los metadatos, se ejecutó otra recuperación completa con la pausa real de 11 minutos. Finalizó correctamente a las 13:26 de Chile: **33 documentos y siete archivos**, con comparación independiente y descarga de los **siete enlaces originales**, comprobados por SHA-256 contra los archivos iniciales. La empresa B quedó intacta, el mantenimiento se liberó y se conservaron el límite vigente de 35 usuarios y el pago creado después del respaldo.

## Correcciones realizadas durante el ensayo

1. El panel global consultaba directamente la colección de OT, pese a que las reglas excluyen al Super Admin de la operación. Se retiró esa lectura; el panel carga empresas sin ampliar permisos. El indicador de OT sin datos autorizados muestra `—`.
2. El bloqueo de mantenimiento ahora devuelve un error HTTPS reconocido por Firebase, en lugar de transformarse en un error interno genérico al ejecutarse antes del manejador.
3. La confirmación de identidad de respaldos usa cinco minutos, igual que el servidor. El plazo general de otras acciones sigue siendo de 15 minutos.
4. Al elegir otro respaldo se retira la vista previa anterior mientras llega la nueva, evitando mantener un formulario antiguo visible durante la consulta.
5. La copia de archivos usaba una estructura de opciones incorrecta para `File.copy` del SDK de Storage. Los bytes se recuperaban, pero faltaban el tipo MIME y los tokens originales de descarga. Se corrigió la estructura de copia y se comprueban estos metadatos al restaurar, al reintentar y en la comparación final. Una prueba real con contenido reemplazado confirmó bytes y enlace original; el flujo integral repetido con la corrección también pasó.

Estas correcciones permanecen locales en el proyecto principal. Solo se publicaron las copias necesarias en el entorno temporal autorizado. Se añadieron pruebas de regresión para la carga del panel, el plazo de autenticación y los metadatos de descarga.

Validación local final: **373 pruebas unitarias**, revisión de sintaxis de funciones, construcción de producción y revisión de diferencias correctas. Las reglas ya contaban con 210 casos de emulador; los casos de permisos descritos arriba también se comprobaron contra el proyecto temporal real.

## Control de aislamiento

La primera comparación automática de B detectó una diferencia en la marca de inicialización de medición de almacenamiento usada al preparar la prueba. Se contrastó una captura PITR anterior a cualquier recuperación con el estado actual: documentos y archivos coincidieron exactamente. Al quitar únicamente esa marca de la captura histórica se reprodujo el hash original del instrumento de prueba. Se corrigió la referencia local de comparación conservando el hash original y la evidencia; no se modificaron datos de B para hacer pasar la comprobación.

## Límites de esta validación

El ensayo usa una muestra pequeña y controlada; no mide una empresa de 25 GB ni constituye una garantía de tiempos o costos para ese volumen. No valida recuperación de contraseñas ni cuentas Auth eliminadas, subcolecciones huérfanas o colecciones fuera del catálogo documentado. La recuperación de las condiciones comerciales se excluye deliberadamente.

Se observaron advertencias `MaxListenersExceededWarning` del SDK de almacenamiento al leer paquetes; no impidieron las comparaciones de esta muestra. Debe observarse memoria y comportamiento con volúmenes mayores antes de comprometer rendimiento comercial.

Los errores iniciales de preparación de Eventarc y del repositorio de contenedores se resolvieron en el proyecto nuevo antes de completar los casos. Se habilitó el transporte HTTPS de las funciones invocables conservando la autenticación y permisos en sus manejadores.

## Cierre

El 13 de diciembre a las 13:31 de Chile se comprobó: **cero funciones, servicios Cloud Run, disparadores Eventarc, tareas Scheduler, buckets y repositorios**; base de datos ausente y web temporal con respuesta 404. Se eliminaron las nueve cuentas ficticias y 90 objetos, incluidas generaciones internas de despliegue; la última etapa retiró cuatro buckets y una etapa anterior ya había retirado otros recursos de almacenamiento.

Después se confirmó `billingEnabled: false` y `projectState: DELETE_REQUESTED`: la facturación quedó desvinculada y Google recibió la solicitud de eliminación del proyecto. El estado de eliminación pendiente es el ciclo de vida de Google, no un entorno operativo conservado. El consumo ya realizado durante el ensayo puede aparecer posteriormente en la facturación; no se afirma costo histórico cero.

Se eliminó también el archivo local de contraseñas ficticias y se comprobó su ausencia. Las evidencias técnicas restantes están en `tmp/`, excluido de Git. No se publicaron cambios, ni se generó commit o push al proyecto principal.

Antes de activar en producción: revisar permisos y configuración del bucket definitivo, desplegar conjuntamente las guardas, reglas, funciones y web, y medir una muestra representativa del volumen comercial. El ensayo pequeño acredita los casos observados, no rendimiento garantizado para empresas de gran tamaño.
