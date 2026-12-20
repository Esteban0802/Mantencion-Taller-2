# Vectaria — condiciones comerciales y operativas

Versión de trabajo del 15 de diciembre de 2026. Borrador para revisión del propietario, previo a la oferta y al piloto. Los apartados identificados como propuesta o pendientes aún no constituyen condiciones acordadas con clientes.

## 1. Servicio y contratación por sucursal

Vectaria permite gestionar órdenes de trabajo de Taller, Bodega e Inventario de Taller y Servicio, SHEQ y acreditaciones, Programación, seguimiento y reportes disponibles en la plataforma. Todos los planes incluyen los módulos actuales completos. Las acciones que puede realizar cada persona dependen del rol que tenga asignado.

Cada sucursal contrata su propio plan. Los trabajos, personas asignadas, órdenes, repuestos y archivos operativos mantienen su separación por empresa y sucursal conforme a los permisos del sistema. Los administradores de empresa conservan su alcance administrativo sobre las sucursales de su empresa.

Agregar una sucursal implica contratar otro plan para esa sucursal, aunque pertenezca a la misma empresa. Los cupos de usuarios, órdenes y almacenamiento no se suman en una bolsa compartida.

| Plan por sucursal | Usuarios activos | OT nuevas de Taller/mes | OS nuevas de Servicio en Bodega/mes | Almacenamiento operativo | Precio neto mensual CLP |
|---|---:|---:|---:|---:|---:|
| Esencial | 10 | 75 | 100 | 25 GB | $390.000 |
| Profesional | 30 | 180 | 200 | 75 GB | $790.000 |
| Operación | 60 | 300 | 400 | 150 GB | $1.200.000 |

Los importes son netos. El documento comercial de contratación deberá indicar el total a pagar y su tratamiento tributario antes de la aceptación. No se establece descuento anual en este borrador.

Ejemplo: una empresa con dos sucursales Esencial contrata $780.000 netos mensuales en total. Cada sucursal mantiene por separado sus 10 usuarios, 75 OT, 100 OS y 25 GB.

## 2. Cómo se contabilizan las capacidades

### Usuarios

El cupo corresponde a cuentas activas habilitadas para utilizar Vectaria. Las altas, reactivaciones y traslados comprueban el cupo de la sucursal de destino.

Una cuenta de administrador de empresa ocupa una plaza en su sucursal de facturación, aunque su función administrativa alcance a toda la empresa. La cuenta del proveedor como Super Admin no ocupa una plaza del cliente.

Las cuentas desactivadas liberan plaza. Las suspendidas por la desactivación de una sucursal mantienen su plaza reservada para su posterior reactivación. La documentación almacenada continúa ocupando espacio aunque se desactive la cuenta.

### Órdenes de Taller y Servicio

Los contadores utilizan el mes calendario en hora de Chile y tienen cupos independientes. Una OT nueva del módulo Taller consume una unidad del cupo de OT. Una OS nueva de Servicio en Bodega consume una unidad del cupo de OS.

| Operación | Consumo de nuevas órdenes |
|---|---|
| Crear una OT de Taller | 1 OT |
| Crear o importar una OS nueva de Servicio en Bodega | 1 OS, aunque contenga varios repuestos |
| Importar varias filas de repuestos agrupadas en una misma OS | 1 OS nueva |
| Reintentar la misma creación identificada por el sistema | No duplica el consumo |
| Editar, recibir, retirar, devolver, corregir o cerrar una orden existente | No consume otra orden |
| Registrar inventario de Taller asociado a una OT | No vuelve a consumir la OT ni una OS de Servicio |
| Eliminar o recuperar una orden existente | No devuelve ni consume otro cupo mensual |

Una creación fallida no consume cupo. Al alcanzar el límite de nuevas órdenes, las existentes pueden continuar operándose, siempre que se cumplan sus otros requisitos, incluido disponer de espacio para nuevas evidencias.

El cupo se renueva al comenzar el siguiente mes calendario. Los cupos no utilizados no se acumulan. El período de facturación se acuerda por separado: no debe confundirse con el mes de los contadores.

### Almacenamiento

El espacio es acumulado: no se reinicia cada mes. Incluye los archivos operativos conservados de la sucursal, como fotografías, evidencias, documentación SHEQ y plantillas. Los archivos de papelera siguen ocupando espacio mientras existan. La identidad corporativa general se atribuye a la sucursal principal.

Para contabilizar el espacio, cada GB indicado equivale a 1.073.741.824 bytes. Los límites de tamaño y formato de cada archivo continúan aplicándose aunque exista espacio disponible.

Al agotar el espacio se rechazan nuevas cargas que superen la capacidad. Las opciones son ampliar el espacio o gestionar el retiro de archivos mediante las funciones autorizadas. Alcanzar el límite no borra información automáticamente.

Las copias de seguridad del servicio se almacenan por separado y no descuentan el cupo de archivos operativos mostrado al cliente. La vigencia de 14 días del respaldo tampoco elimina el historial operativo.

## 3. Ampliaciones y cambios de plan

| Paquete adicional por sucursal | Precio neto mensual CLP |
|---|---:|
| 5 usuarios activos | $40.000 |
| 25 OT nuevas de Taller por mes | $35.000 |
| 50 OS nuevas de Servicio por mes | $25.000 |
| 25 GB de almacenamiento operativo | $40.000 |

Los paquetes pueden combinarse. El precio base más los paquetes define el importe mensual, salvo una condición particular acordada expresamente.

Ejemplo: Esencial con dos paquetes de usuarios ofrece 20 cuentas activas por $470.000 netos mensuales. Conserva 75 OT, 100 OS y 25 GB. Para una sucursal que normalmente crea 100 OS al mes, ese cupo queda completo; un mes con más OS requerirá una ampliación o cambio de plan.

Super Admin registra el plan y los ajustes de cada sucursal con un motivo. Reducir un límite por debajo del consumo existente conserva los datos y bloquea las nuevas altas o cargas afectadas hasta volver a disponer de capacidad.

Editar el catálogo de planes no cambia por sí solo los contratos ya creados. Una ampliación dentro del mismo plan conserva los valores base guardados de ese contrato.

**Propuesta comercial pendiente de aprobación:** activar ampliaciones después de la aceptación escrita del cliente; mantenerlas hasta el cambio acordado y revisarlas en cada renovación. La fecha efectiva y cualquier prorrateo deberán indicarse en la cotización. No se aplicarán ampliaciones ni cargos automáticos por exceso de uso.

La aplicación registra capacidades y precios. Actualmente la cobranza, los acuerdos de pago y la emisión de documentos comerciales se gestionan fuera de ese registro; modificar un precio en Super Admin no emite una factura ni realiza un cobro.

## 4. Soporte y acompañamiento

**Propuesta para revisión:** incluir una bolsa mensual de acompañamiento por sucursal de 2 horas en Esencial, 4 horas en Profesional y 6 horas en Operación, no acumulables.

Esta bolsa cubriría consultas de uso, capacitación adicional y ayuda administrativa solicitada por el cliente. Su seguimiento sería manual; la plataforma no lleva un contador de horas de soporte.

Los fallos atribuibles al producto se atenderían como mantenimiento del servicio, sin descontarlos de esa bolsa. El desarrollo a medida, la migración inicial, la carga o limpieza masiva de datos y las integraciones nuevas se cotizarían por separado. Las horas adicionales requerirían cotización y aceptación antes de ejecutarse.

**Incorporación inicial aprobada:** la prueba gratuita de 30 días incluye, sin costo adicional, una explicación inicial coordinada de hasta una hora para orientar la configuración de la sucursal, los usuarios y sus permisos, y el uso de los módulos principales. Se coordina dentro del horario de atención acordado. No se aplica un cargo inicial por esa explicación ni otro cargo de incorporación en esta oferta inicial.

La sesión inicial no incluye ingresar por cuenta del cliente inventarios completos, cargar masivamente documentos ni organizar archivos históricos. Si se solicita ese trabajo, su alcance y eventual cotización se acuerdan por separado antes de realizarlo. No se activa una tarifa de acompañamiento adicional con esta decisión.

### Atención acordada el 15 de diciembre de 2026

| Aspecto | Condición |
|---|---|
| Canal principal | Correo electrónico de soporte; dirección pendiente de habilitar e informar |
| Recepción de solicitudes | Cualquier día y hora |
| Atención | Todos los días, de 18:30 a 20:30, hora de Chile (America/Santiago) |
| Primera respuesta | Dentro de las 24 horas corridas siguientes a la recepción, durante un bloque de atención |
| Capacitación | Sesiones coordinadas previamente |
| Fallas atribuibles al producto | Se atienden sin descontar horas de acompañamiento |

La primera respuesta comprende la revisión inicial del caso y la indicación de los pasos siguientes. El plazo de solución depende del problema y se comunica después de evaluarlo; no se establece un tiempo garantizado de resolución.

Las solicitudes recibidas fuera del horario de atención se revisan en el siguiente bloque disponible. Una incidencia que ocurra durante la jornada laboral del cliente puede esperar hasta la atención de la tarde. Este horario y su alcance deben informarse antes de contratar, también para incidencias que impidan utilizar la plataforma.

La dirección de correo se creará cuando se disponga del dominio propio, según lo indicado por el propietario. Queda pendiente la tarifa de acompañamiento adicional. El horario y el plazo de primera respuesta no crean por sí solos un sistema automático de recepción o seguimiento de solicitudes.

## 5. Respaldos y recuperación

El servicio contempla respaldos automáticos diarios de las empresas activas, programados desde las 03:00 de Chile, con historial previsto de 14 días. La fecha disponible para recuperar corresponde a la última copia que haya terminado verificada. Si una copia nueva falla, se conserva la última verificada aunque supere ese plazo.

La captura incluye los datos cubiertos por el respaldo: OT y avances, programación, bodega y movimientos, documentación SHEQ, sucursales, perfiles operativos y archivos asociados. Los archivos deben existir y poder comprobarse al generar la copia; una copia incompleta no se presenta como verificada.

La recuperación la ejecuta Super Admin después de revisar con el cliente la empresa afectada, la fecha elegida y el reemplazo de datos. Se genera y verifica una copia previa, se aplica la recuperación y se comprueba el resultado antes de habilitar nuevamente el trabajo.

La operación recupera **la empresa completa, con sus sucursales**. No ofrece actualmente recuperación independiente de una sola sucursal o de un único documento. Durante el proceso la empresa afectada entra en mantenimiento; las otras empresas continúan operando.

Los registros y archivos operativos posteriores a la fecha elegida que no estén en esa copia se retiran al aplicar la recuperación. Por ello debe confirmarse el alcance del reemplazo antes de iniciarlo. Los planes, ampliaciones, pagos y contadores comerciales vigentes se conservan.

Las cuentas y contraseñas del servicio de acceso no forman parte de este respaldo y requieren tratamiento separado si presentan un problema. No se puede reconstruir un archivo que ya faltaba antes de la captura.

Una copia diaria permite volver al estado de una fecha de corte disponible; los cambios posteriores a esa fecha pueden perderse al recuperar. No se promete recuperación de cada cambio en tiempo real ni un plazo fijo de recuperación. El tiempo depende del volumen, las comprobaciones y la resolución de incidencias.

**Propuesta para revisión:** incluir la función de respaldo y recuperación en todos los planes. La intervención por incidencias atribuibles al producto se atendería como mantenimiento; una recuperación por un error del cliente utilizaría acompañamiento disponible y cualquier trabajo adicional se cotizaría previamente. No se fija aquí un precio extraordinario de recuperación.

El piloto debe comprobar la captura y recuperación con un volumen representativo antes de comprometer tiempos comerciales.

## 6. Activación, renovación y baja: decisiones pendientes

### Propuesta de pago y renovación para revisión

Las siguientes condiciones son una propuesta comercial pendiente de aprobación. No activan cobros, suspensiones ni automatizaciones en la aplicación.

| Aspecto | Propuesta |
|---|---|
| Modalidad | Pago mensual anticipado por cada sucursal contratada |
| Medio inicial | Transferencia bancaria, con verificación manual del pago |
| Inicio del servicio pagado | Fecha acordada con el cliente y pago confirmado; puesta en marcha según lo pactado |
| Renovación | Por un mes adicional, con importe y fechas informados antes de su inicio |
| Permanencia | Contratación mensual, sin compromiso anual obligatorio |
| Pago pendiente en una renovación | Aviso al contacto designado y hasta 5 días corridos de gracia |
| Vencido el plazo de gracia | Contacto y revisión manual por Super Admin antes de cualquier restricción del servicio |
| Cambios de precio | Comunicación y aceptación previas para una renovación futura; sin cambios retroactivos del período pagado |

Cada período deberá identificar fecha de inicio, fecha de término y total a pagar. La fecha de renovación se acordará con el cliente y se registrará por Super Admin. Los contadores de OT y OS mantienen su mes calendario de Chile aunque el período pagado comience otro día.

Se puede emitir una propuesta comercial conjunta para varias sucursales de una empresa, detallando por separado sus planes y ampliaciones. Esto no convierte sus cupos en capacidad compartida.

El plazo de gracia es una propuesta para renovaciones; no implica activar un cliente nuevo antes de confirmar su pago. Tampoco implica borrar datos o ejecutar una recuperación por falta de pago. El tratamiento de datos durante una suspensión o baja debe quedar acordado por separado.

### Propuesta de ampliaciones y reducciones

- Las ampliaciones solicitadas durante un período se cotizarán antes de activarse, indicando capacidad, fecha efectiva, importe adicional del período y precio de la siguiente renovación.
- Para evitar cálculos ambiguos, cualquier importe proporcional deberá figurar expresamente en esa cotización; este borrador no fija una fórmula automática de prorrateo.
- Las reducciones de plan o paquetes se programarían para la siguiente renovación. Antes de aplicarlas se revisará que el consumo y los archivos existentes sean compatibles con la capacidad solicitada.
- No se devolverían automáticamente importes del período ya pagado al reducir capacidad. Cualquier condición particular se acordaría previamente con el cliente.
- Super Admin registrará los cambios aceptados. Las capacidades y el precio del sistema no sustituyen la confirmación de pago ni el acuerdo comercial.

### Baja y salida de datos: plazo aprobado

El propietario aprobó el 15 de diciembre de 2026 un plazo de 30 días para la salida después de registrar expresamente la baja, seguido de revisión y eliminación manual por Super Admin. Este procedimiento se aplica a una empresa que no continúe después de la prueba gratuita o que termine su contratación. El vencimiento de la prueba por sí solo no registra una baja.

| Momento | Propuesta y alcance |
|---|---|
| Solicitud | El administrador de empresa solicita la baja o la coordina con Super Admin |
| Fecha efectiva | Se acuerda antes de registrar la baja en el sistema |
| Registro de baja de empresa | Inicia inmediatamente el modo de salida y el plazo de 30 días para exportación |
| Durante el plazo | El administrador de empresa conserva el acceso de salida y la exportación disponible; las operaciones normales quedan bloqueadas |
| Después del plazo | Super Admin revisa la eliminación y la ejecuta manualmente, con confirmación expresa |
| Si no se contrata después de la prueba | El vencimiento conserva consulta y exportación; la baja y su plazo de salida requieren un registro separado |

La solicitud de baja de una empresa completa afecta a todas sus sucursales. Si se quiere dejar de contratar únicamente una sucursal, debe tratarse por separado, revisando trabajos abiertos y datos antes de actuar. No se debe utilizar la baja de empresa para retirar una sola sucursal mientras las demás continúan operando. La exportación general disponible corresponde a la empresa; no se ofrece aquí una exportación selectiva automática por sucursal.

El registro actual de baja bloquea inmediatamente la operación. Para un cliente que quiera utilizar hasta el final un período pagado, se propone coordinar la baja efectiva para ese término y registrarla entonces. No se ha implementado una agenda automática de bajas futuras.

La exportación deberá solicitarse y descargarse dentro del plazo de salida. El enlace generado tiene una vigencia de 72 horas; si expira durante el período disponible, se puede generar otra exportación. El cliente deberá comprobar y conservar su descarga. Las posibilidades de importarla en otra herramienta dependen del formato y del sistema de destino.

El propietario aprobó retirar conjuntamente los datos operativos y las copias de seguridad por empresa al ejecutar la eliminación manual, sin añadir otros 14 días de conservación. La operación incluye la última copia verificada, utiliza etapas comprobadas y permite reintentos cuando se interrumpe. Su implementación está preparada localmente; véase [el procedimiento de eliminación conjunta](ELIMINACION_CONJUNTA_EMPRESA_2026-12-15.md).

Las copias generales y el historial técnico de infraestructura mantienen sus retenciones propias. No se borran copias globales que también contienen otras empresas. Las políticas de retención y borrado reversible de almacenamiento deben revisarse antes de comprometer una fecha de desaparición física en todas las capas.

La aprobación del plazo y de la retirada conjunta no activa bajas ni eliminaciones automáticas. Sigue pendiente el tratamiento económico de una cancelación anticipada del período pagado y la revisión de retenciones de infraestructura antes de comprometer una fecha de eliminación física total.

### Puntos restantes

- Aprobar o ajustar la propuesta de pago, renovación, gracia y cambios de capacidad descrita arriba.
- Definir, si se ofrece más adelante, la tarifa de acompañamiento adicional; la explicación inicial sin costo de la prueba ya está aprobada.
- Crear y comunicar el correo de soporte una vez disponible el dominio; el horario y la primera respuesta ya están acordados en el apartado 4.
- Publicar y revisar en el entorno correspondiente la retirada conjunta preparada; el plazo de salida de 30 días y la eliminación manual de datos operativos y copias por empresa ya están aprobados.

La política comercial de baja deberá comprobarse contra los mecanismos disponibles antes de prometer plazos al cliente. No se establece eliminación automática por impago ni por baja en este borrador.

## 7. Piloto y estado de publicación

Actualización del 15 de diciembre: se acordó ofrecer una prueba gratuita de 30 días, con una sucursal, todos los módulos y capacidad Esencial. Su activación y vencimiento se administran desde Super Admin. La oferta comienza deshabilitada y se habilitará después de publicar con dominio y hosting propios. No se ha creado un cliente piloto ni activado un cobro. Véase [el funcionamiento de la prueba](PRUEBA_GRATUITA_2026-12-15.md).

La prueba incluye una explicación inicial coordinada y sin costo, de hasta una hora, según el apartado 4.

Al finalizar la prueba se conserva la consulta y exportación según los permisos existentes. La contratación requiere aceptación expresa y conserva los datos. El uso de órdenes del mes y el espacio ocupado no se reinician al contratar. La oferta no elimina información ni genera cargos al vencer.

Su cotización deberá identificar sucursal, plan, ampliaciones, fechas y acompañamiento. Un primer mes permitirá obtener una medición inicial del uso; la revisión de costos deberá considerar también la acumulación posterior de archivos y los períodos de mayor actividad antes de convertir esa medición en una previsión estable.

Los planes y controles por sucursal están implementados y probados localmente. Siguen pendientes de publicación conjunta. Las empresas existentes conservan sus condiciones y requieren una migración explícita si se decide adoptar el nuevo modelo.

Referencias internas: [planes implementados](PLANES_IMPLEMENTADOS_2026-12-14.md), [propuesta y estimación económica](PROPUESTA_PLANES_POR_SUCURSAL_2026-12-14.md), [respaldos por empresa](RESPALDOS_POR_EMPRESA.md) y [recuperación por empresa](RECUPERACION_POR_EMPRESA.md).
