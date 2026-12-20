# Prueba gratuita de Vectaria — 30 días

Implementación local del 15 de diciembre de 2026. Pendiente de publicación. No se activaron ofertas ni pruebas en producción y no se crearon clientes reales.

## Oferta

Super Admin → Planes muestra «Prueba gratuita · 30 días · $0». El interruptor permite habilitar o deshabilitar pruebas nuevas; está deshabilitado mientras no se active explícitamente. Cambiar la oferta no modifica pruebas en curso.

La prueba incluye una sucursal y todos los módulos, con la capacidad estándar Esencial: 10 usuarios activos, 75 OT nuevas de Taller por mes calendario de Chile, 100 OS nuevas de Servicio por mes calendario y 25 GB acumulados. Los movimientos de órdenes existentes no consumen órdenes nuevas. Los límites de archivo y permisos por rol continúan aplicándose. El contrato de la sucursal indica $0 durante la prueba.

Incluye una explicación inicial coordinada, sin costo, de hasta una hora para orientar la configuración de sucursal, usuarios, permisos y módulos principales. Se acuerda dentro del horario de soporte de 18:30 a 20:30, hora de Chile. No se añade un cargo de incorporación. La coordinación de la sesión se realiza manualmente; no se creó un sistema de reservas. La carga masiva de inventarios o documentos y la organización de archivos históricos se acuerdan por separado si el cliente las solicita.

## Activación y gestión

- En el asistente de nueva empresa, seleccionar «Prueba gratuita». El servidor comprueba la oferta y crea de forma conjunta empresa, sucursal, administrador y prueba.
- En Empresas → Prueba gratuita se puede ampliar de 1 a 30 días por intervención, finalizar inmediatamente o contratar Esencial, Profesional u Operación. Estas acciones exigen identidad reciente y motivo. Cambios simultáneos se controlan con versión.
- Una empresa nueva creada inicialmente sin prueba solo puede activarla desde ese panel durante sus primeras 24 horas, si conserva una única sucursal y la elegibilidad inicial. Empresas anteriores no son convertidas ni habilitadas automáticamente.
- Una empresa que ya utilizó la prueba no puede reiniciarla. Una prueba finalizada puede ampliarse por decisión explícita de Super Admin; queda registro.
- Durante la prueba no se pueden contratar otras sucursales. Primero se debe convertir la empresa a un plan pagado.

Los 30 días equivalen a 30 períodos de 24 horas desde la activación. El panel muestra el término en hora de Chile. No se agregan días de gracia automáticamente.

## Vencimiento y avisos

Los usuarios ven un aviso con días restantes, advertencia cuando faltan cinco días o menos y estado de solo consulta al vencer. Las reglas de Firestore y el servidor comprueban la fecha exacta, de modo que las nuevas operaciones se bloquean aunque la tarea programada todavía no haya marcado el estado como vencido.

La tarea horaria actualiza el estado administrativo de hasta 100 pruebas vencidas por ejecución. La consulta y descarga mantienen los permisos de cada rol. El administrador de empresa conserva la exportación disponible de la empresa. Los controles de escritura pueden seguir visibles en alguna pantalla, pero el servidor y las reglas rechazan sus operaciones; el aviso explica el vencimiento.

No se borran datos, no se desactivan cuentas de acceso y no se aplican cobros automáticos por el vencimiento. La política de baja y eliminación sigue pendiente de acuerdo comercial.

## Contratación

Super Admin selecciona el plan y confirma que el cliente aceptó contratar. Se actualiza el contrato de la sucursal, se marca la prueba como convertida y se habilita la operación. La confirmación no procesa pagos. La fecha inicial de vencimiento de la suscripción pagada queda a 30 días y puede administrarse en el mecanismo de suscripción existente.

Se conservan documentos, archivos, órdenes, usuarios, historial y contadores. El uso de OT y OS durante la prueba no se reinicia al contratar dentro del mismo mes. Los archivos existentes siguen ocupando espacio. Si se requiere mayor capacidad se administran las ampliaciones desde el contrato de sucursal.

La recuperación por empresa conserva el estado y fechas actuales de prueba, su elegibilidad y el historial administrativo de prueba; no permite recuperar una copia antigua para reiniciar el período gratuito.

## Publicación posterior

Publicar conjuntamente web, funciones, reglas e índices. Incluye las funciones `gestionarPruebaGratuita` y `vencerPruebasGratuitas` y el índice de empresas por estado y fecha de término. Tras publicar, Super Admin decidirá cuándo habilitar la oferta; no se requiere crear un cuarto plan pagado ni modificar empresas existentes.

Validación local: 392 pruebas unitarias, 212 pruebas de reglas y 5 pruebas completas de funciones aprobadas con el proyecto ficticio `demo-overtrack`. Se comprobó además la escritura permitida antes del vencimiento, rechazada al vencer y permitida tras contratar; el formulario móvil se probó con contratación simulada. Paquete de producción generado. La tarea horaria conserva los estados de cancelación o suspensión que ya existan y no reemplaza una ampliación o contratación concurrente.
