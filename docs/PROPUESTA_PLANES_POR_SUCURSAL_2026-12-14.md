# Propuesta comercial por sucursal — revisión del 14 de diciembre de 2026

Documento de trabajo. No modifica el catálogo, los contratos, los permisos ni las cuotas en producción. Los importes son propuestas netas mensuales en CLP; no se ha comprobado aceptación comercial con clientes reales.

Actualización: se implementaron localmente los planes y controles por sucursal; ver [alcance y funcionamiento](PLANES_IMPLEMENTADOS_2026-12-14.md). Sigue pendiente publicarlos y medir costos con el piloto. Las estimaciones económicas de este documento no son costos observados.

## 1. Modelo propuesto

Cada sucursal contrata su propio plan, sin compartir cupos con otras sucursales de la empresa. Todos los niveles incluyen todos los módulos y funcionalidades. La propuesta actual limita las OS nuevas de Servicio en Bodega a 100/200/400 mensuales, sin limitar sus movimientos; los archivos también consumen almacenamiento. Los trabajadores registrados solo para SHEQ no son necesariamente usuarios facturables: hay que separar personas documentadas y cuentas activas.

| Plan | Usuarios activos | OT nuevas de Taller/mes | OS nuevas de Servicio en Bodega/mes | Almacenamiento operativo | Acompañamiento incluido/mes | Precio neto mensual |
|---|---:|---:|---:|---:|---:|---:|
| Esencial | 10 | 75 | 100 | 25 GB | 2 horas | $390.000 |
| Profesional | 30 | 180 | 200 | 75 GB | 4 horas | $790.000 |
| Operación | 60 | 300 | 400 | 150 GB | 6 horas | $1.200.000 |

Se conservan como referencia los importes anteriores, pero **cambia el alcance comercial**: Profesional incluía dos sucursales y Operación tres; aquí cada importe corresponde a una sola sucursal con sus propias capacidades completas. No es una simple corrección de etiquetas ni debe aplicarse automáticamente a contratos existentes. Dos sucursales Esencial sumarían $780.000/mes, cada una con 10 usuarios, 75 OT y 25 GB independientes. Corporativo requeriría cotización individual, también desglosada por sucursal.

El usuario ajustó los cupos propuestos a 10/30/60 usuarios. Para el caso informado (20 usuarios, 100 OS de Bodega y dos OT de Taller mensuales), corresponde Profesional por número de usuarios, o Esencial con una ampliación de diez usuarios si se define su precio. SHEQ y Programación se incluyen en todos los niveles; no determinan por sí solos el plan.

La reducción de usuarios no reduce automáticamente las reservas económicas: se mantienen las hipótesis intensivas de consultas, cómputo y descargas, porque los cupos de OT y almacenamiento permanecen iguales. Los costos son provisiones conservadoras, no una medición del consumo de estos nuevos cupos.

Cada OS de Servicio cuenta una sola vez al crearse/importarse; recepción, retiro, devolución, corrección y cierre no consumen otra OS. El cupo mensual no bloquea movimientos de órdenes existentes. Los repuestos de Taller vinculados a una OT no se cuentan adicionalmente como una OS independiente de Servicio. El caso informado de 100 OS mensuales ocuparía exactamente el cupo Esencial; un mes superior requiere ampliación o un nivel mayor.

## 2. Qué se puede y qué no se puede estimar

El cupo de OS mejora el control del volumen, pero no establece un máximo absoluto de costo: no limita consultas, descargas, movimientos, ítems por OS ni automatizaciones. Los cupos de usuarios, OT, OS y GB no bastan para deducirlo. Esta propuesta usa escenarios intensivos con cupos completos, no una garantía de factura máxima ni una prueba de carga.

Las cuotas indicadas como GB en la aplicación se calculan actualmente en GiB (1.024³ bytes). La tabla comercial conserva la denominación visible, pero los cálculos usan GiB. Se asumen 100 archivos de 1 MB por OT de Taller y cinco fotos de 0,3 MB por OS de Bodega; archivos mayores cambian los resultados.

| Supuesto intensivo mensual | Esencial | Profesional | Operación |
|---|---:|---:|---:|
| Usuarios y OT | Cupos completos | Cupos completos | Cupos completos |
| Stock operativo de archivos | 25 GiB | 75 GiB | 150 GiB |
| OS nuevas de Servicio en Bodega, cupo propuesto completo | 100 | 200 | 400 |
| Archivos nuevos de Taller+Bodega | 8.000 | 19.000 | 32.000 |
| Descargas de archivos | 75 GiB | 375 GiB | 1.200 GiB |
| Lecturas Firestore, incluyendo copias y margen para reglas | 5 millones | 12 millones | 24 millones |
| Escrituras | 500.000 | 1.200.000 | 2.400.000 |
| Borrados | 100.000 | 250.000 | 500.000 |
| Datos e índices | 1 GiB | 2 GiB | 4 GiB |
| Solicitudes de funciones/tareas | 80.000 | 200.000 | 400.000 |
| Tiempo equivalente por solicitud a 1 vCPU y 1 GiB | 2 segundos | 2 segundos | 2 segundos |

El tiempo equivalente es un presupuesto de cómputo agregado, no la duración prometida de una copia. No se midió concurrencia. Las descargas son supuestos de carga y deben contrastarse en el piloto; no hay hoy un control que las limite a esas cifras. Los cupos de Bodega se implementaron localmente y siguen pendientes de publicación. Se mantuvieron los presupuestos de consultas, solicitudes y descargas anteriores: la reducción de OS no se tradujo en una reducción inventada proporcional de todos los consumos, y apenas cambia el costo estimado de archivos históricos a stock operativo completo.

## 3. Costos técnicos y reservas

Tarifas consultadas en `us-central1`: lecturas 0,03 USD/100.000; escrituras 0,09; borrados 0,01; datos y PITR aproximadamente 0,15 USD/GiB-mes cada uno. Storage aproximadamente 0,02 USD/GiB-mes y descarga a Chile 0,12 USD/GiB. Cloud Run: 0,000024 USD/vCPU-segundo, 0,0000025 USD/GiB-segundo y 0,40 USD/millón de solicitudes.

Se presupuesta aproximadamente otra copia del stock de archivos, más archivos históricos equivalentes a 14 días de nuevas cargas retiradas. No se multiplican los archivos sin cambios por 14. Se agregan reservas para operaciones Storage (1/3/6 USD) y servicios técnicos compartidos (3/5/8 USD). Sin créditos ni cuotas gratuitas compartidas.

| Resultado técnico | Esencial | Profesional | Operación |
|---|---:|---:|---:|
| Costo modelado USD/mes | 20,60 | 72,15 | 196,24 |
| Reserva técnica CLP/mes | $60.000 | $150.000 | $350.000 |

Conversión de planificación: 1 USD = 1.000 CLP, no cotización observada. La reserva técnica agrega margen sobre el modelo; no constituye un techo de facturación. No incluye un precio especial de proveedor de correo, SMS, IA ni otras integraciones futuras. Una recuperación excepcional puede añadir operaciones y horas de intervención.

Fuentes: [Storage](https://cloud.google.com/storage/pricing), [Firestore](https://cloud.google.com/firestore/pricing), [Cloud Run](https://cloud.google.com/run/pricing). Modelo reproducible local en `tmp/calcular-planes-sucursal.cjs`; resultados en `tmp/modelo-planes-sucursal.json`.

## 4. Acompañamiento y soporte propuestos

- Consultas de uso, capacitación y acompañamiento administrativo: bolsa de 2/4/6 horas mensuales no acumulables. El costo interno supuesto es $30.000/hora; es una decisión de presupuesto, no una tarifa de mercado comprobada.
- Atención mediante canal escrito y sesiones coordinadas en horario laboral. Antes de contratar se deben confirmar disponibilidad, canal y tiempos de primera respuesta. No se promete atención continua, solución inmediata ni un SLA de disponibilidad en este documento.
- Los fallos atribuibles al producto no consumen la bolsa de acompañamiento: se atienden con la provisión de mantenimiento. El trabajo de desarrollo personalizado, migración y limpieza masiva de datos se cotiza aparte.
- Respaldos diarios y funcionalidad de recuperación incluidos en todos los niveles. La intervención humana extraordinaria por errores del cliente se cubre dentro de la bolsa; si se excede, se cotiza antes de intervenir, salvo incidencias imputables al producto.
- No se promete una recuperación en un plazo fijo: hay una pausa mínima de seguridad de 11 minutos, más copia previa, aplicación y verificación. La recuperación existente opera por empresa, incluyendo sus sucursales; no se debe anunciar recuperación independiente de una sucursal mientras no se implemente.
- Incorporación, configuración y capacitación inicial: cotización única separada por alcance y horas. No se establece aquí una tarifa plana ni se supone que su costo sea cero.

## 5. Saldo después de provisiones

Además de infraestructura y acompañamiento, se propone reservar 3% de la venta para cobranza/gestión comercial (no es una comisión bancaria contratada) y 80.000/120.000/180.000 CLP para mantenimiento/evolución y gastos compartidos del producto.

| Presupuesto mensual CLP | Esencial | Profesional | Operación |
|---|---:|---:|---:|
| Venta neta propuesta | $390.000 | $790.000 | $1.200.000 |
| Reserva técnica | $60.000 | $150.000 | $350.000 |
| Costo interno de acompañamiento | $60.000 | $120.000 | $180.000 |
| Provisión comercial 3% | $11.700 | $23.700 | $36.000 |
| Fondo de producto/gastos compartidos | $80.000 | $120.000 | $180.000 |
| **Saldo presupuestado** | **$178.300** | **$376.300** | **$454.000** |
| Saldo sobre venta | 45,7% | 47,6% | 37,8% |

Este saldo NO es utilidad neta ni un costo real observado. Impuestos, remuneraciones y gastos no cubiertos por las provisiones deben deducirse. Los fondos de producto no prueban que se financie todo el desarrollo: hay que contrastar el gasto fijo total y el número de sucursales contratadas. Con pocos clientes puede no alcanzarse el punto de equilibrio aunque cada contrato tenga saldo positivo. Tampoco se valida aquí el descuento de los planes anuales antiguos.

## 6. Almacenamiento a plena actividad

Con las cargas supuestas y los nuevos cupos de usuarios y OS, sin eliminar archivos, los cupos se alcanzarían aproximadamente en 3,5 / 4,4 / 5,2 meses. El historial de OT y sus evidencias no se borra al cumplir los 14 días del respaldo.

Se debe ofrecer ampliación o exportación y retiro autorizado de información. No eliminar evidencias automáticamente para acomodarlas al plan. La prueba de uso alto también debe comprobar los límites actuales de captura: 100.000 documentos, 150 MiB de documentos, paquete de 180 MiB y captura inicial de 420 segundos. Un cupo de almacenamiento no garantiza por sí mismo que toda combinación de número de archivos y documentos cumpla esos límites.

## 7. Seguimiento de implementación y publicación

1. Trasladar contrato, cupos, extras y contadores a cada sucursal manteniendo empresa y sucursal como entidades separadas. Implementado localmente para nuevas empresas; las antiguas mantienen sus contratos.
2. Añadir todos los módulos a todos los niveles y actualizar conjuntamente plantillas de servidor, cliente y los registros de catálogo pertinentes. No modificar contratos existentes sin una decisión explícita.
3. Confirmar e implementar el contador mensual de OT de Taller en servidor: la búsqueda de `maxOTMensuales` solo encontró configuración/plantillas, no una comprobación del cupo en la creación de OT. Bodega queda fuera de ese contador de OT. Añadir un contador separado, por sucursal y mes, para OS nuevas de Servicio, incluyendo importaciones e idempotencia; no descontar movimientos ni contar dos veces la misma orden en un reintento.
4. Medir transferencias, funciones, lecturas y duración de copias en un piloto; definir gestión de uso anómalo sin anunciar un máximo inexistente ni aplicar cargos sorpresa.
5. Confirmar capacidad de atención y presupuesto de incorporación. Revisar condiciones comerciales y tributarias antes de publicar precios.
6. Validar comercialmente Esencial a $390.000 con clientes reales. Un margen modelado favorable no demuestra disposición a pagar.

Los puntos 1 a 3 cuentan con implementación local descrita en PLANES_IMPLEMENTADOS_2026-12-14.md. Su publicación está pendiente; no se han alterado contratos de clientes existentes. Los puntos 4 a 6 requieren el piloto y decisiones comerciales posteriores.
