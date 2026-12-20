# Baja definitiva: datos operativos y respaldos por empresa

Decisión del propietario del 15 de diciembre de 2026: al ejecutar la baja definitiva, retirar conjuntamente datos operativos y respaldos por empresa, sin añadir otros 14 días de conservación de esas copias.

Implementación local, pendiente de publicación. No se eliminaron empresas, cuentas ni archivos reales durante el desarrollo. Las pruebas utilizaron datos ficticios y archivos simulados.

## Procedimiento de Super Admin

1. Registrar la baja de la empresa y permitir el plazo de salida de 30 días ya aprobado.
2. Al finalizar el plazo, pulsar **Eliminar** en Empresas. La baja comprende a la empresa completa y todas sus sucursales.
3. Revisar la advertencia que incluye todas las copias por empresa, incluso la última verificada. Escribir el nombre exacto y confirmar la identidad.
4. Se establece un bloqueo persistente. Hay una espera mínima de 11 minutos para que terminen solicitudes anteriores; no se retiran archivos durante esa espera.
5. Volver a pulsar **Eliminar** después de la hora indicada para continuar. Se retiran archivos operativos, exportaciones y sus versiones; luego paquetes, archivos y planes de recuperación del almacenamiento privado de esa empresa.
6. Los lotes grandes pueden requerir continuar varias veces. La ventana informa «Eliminación pendiente» y conserva el avance; no presenta éxito mientras falten pasos.
7. Tras verificar los archivos, se eliminan cuentas de acceso, registros operativos y sus subcolecciones, correo y registros auxiliares atribuibles por empresa, metadatos de copias y solicitudes de recuperación. El documento de empresa se retira al final.

No es una transacción atómica entre servicios: es una sola operación administrativa con etapas y reintentos. Desde que se inicia no se ofrece cancelación; después de retirar archivos no se debe intentar recuperar con las copias que están siendo eliminadas. Ante un fallo se conserva el bloqueo y se reintenta la misma operación.

## Comprobaciones

- Solo Super Admin, con identidad reciente y confirmación expresa de datos y respaldos, puede iniciar o continuar.
- El servidor exige la baja registrada y el plazo de salida vencido. Un borrado directo del documento de empresa desde el navegador está bloqueado, también para Super Admin.
- Se rechaza una recuperación en curso o una captura con permiso de ejecución vigente. Durante la eliminación no se admiten nuevas capturas ni se procesan las pendientes.
- Las operaciones se restringen a registros cuyo `empresaId` corresponda y a prefijos completos de archivos, incluida la barra final del identificador. Se conservan otras empresas aunque compartan el bucket.
- Una colección nueva atribuible a la empresa, todavía no incorporada al catálogo, detiene el proceso para revisar su cobertura.
- Se retiran también las generaciones anteriores enumerables de los objetos; no se conserva la última copia verificada al ejecutar esta baja definitiva.
- Antes de iniciar se comprueban políticas de retención y borrado reversible de los buckets. Si mantienen los objetos eliminados, el proceso se detiene para revisión. No se cambia automáticamente una política compartida por otras empresas.
- Los eventos retrasados de limpieza y contabilización omiten la empresa eliminada para no recrear registros.

Se conserva únicamente un control mínimo del proceso y su auditoría administrativa, sin documentos ni archivos operativos. Este control permite reconocer un reintento después de perder la respuesta de éxito y evita reabrir el identificador eliminado.

## Alcance de infraestructura

La retirada conjunta cubre datos operativos de Vectaria y sus copias **por empresa**. Las copias generales de la base de datos y el historial técnico de recuperación de la infraestructura mantienen sus propias retenciones. No se borran respaldos globales compartidos con otras empresas para retirar una sola compañía. Tampoco se retiran exportaciones ya descargadas en dispositivos externos.

Antes de ofrecer una fecha de desaparición física de todas las capas se deben revisar esas retenciones del proyecto. No se presenta la finalización de la operación como un borrado instantáneo de copias generales o historial técnico del proveedor.

## Publicación y validación

Publicar conjuntamente la función `eliminarEmpresaCompleta`, las funciones que omiten eventos y capturas durante la eliminación, las reglas que bloquean el borrado directo y la interfaz. Se usa el bucket privado existente configurado en `RESPALDOS_EMPRESA_BUCKET`; no se crea otro destino ni se activa un borrado programado.

Pruebas locales: retirada de versiones y última copia, aislamiento de otra empresa y prefijos similares, espera, confirmación, recuperación/captura activa, políticas de retención, fallos y reanudación, protección de Super Admin y detección de colecciones nuevas. Se verificó además la operación con transacciones y borrado recursivo de Firestore emulado, manteniendo los archivos en memoria y sin acceder a almacenamiento real.

Resultado de verificación: 400 pruebas unitarias, 213 pruebas de reglas y 5 comprobaciones de contratos/eliminación con Firestore emulado aprobadas. Se generó el paquete de producción. No se desplegó ni se inició una eliminación real.
