# Estimación de costos por sucursal — escenario informado

Modelo de planificación, no medición de producción ni cotización garantizada. Tarifas públicas consultadas el 14 de diciembre de 2026 para `us-central1`. Sin créditos ni cuotas gratuitas para no asignar el mismo beneficio a cada sucursal. No se cambió configuración, planes ni precios de Vectaria.

## Datos del usuario

- 20 usuarios; jornada de ocho horas. Se asumen 22 días laborables al mes.
- Bodega: 100 OS/mes, diez ítems y cinco fotos por OS en total: 1.000 líneas de repuestos y 500 fotos mensuales. No son cinco fotos por ítem.
- SHEQ: se interpreta que los 20 trabajadores y diez vehículos tienen 20 documentos cada uno: 600 archivos de carga inicial, no 600 archivos nuevos todos los meses.
- Taller: se interpretan las dos OS mensuales como dos OT de Taller, con 100 archivos por OT: 200 archivos nuevos mensuales.
- Para estimar renovaciones, se supone reemplazo del 10% de los documentos SHEQ al mes (60 archivos). No crecen indefinidamente los archivos activos si se reemplazan; las versiones retiradas pueden permanecer en los respaldos durante su conservación.

## Lo comprobado en el código

- Bodega pagina listas y movimientos en grupos de 20 y reutiliza consultas recientes durante 15 segundos. El plazo de caché no es un temporizador que consulte automáticamente cada 15 segundos.
- Las fotografías compatibles se reducen, por defecto, a 1.280 píxeles de ancho y JPEG con calidad 0,72. Si la optimización falla o no reduce peso, se conserva el original. No existe un peso final garantizado para cada fotografía.
- PDF y Excel tienen límite de 3 MiB; no se presupone que todos ocupen ese máximo.
- Los ítems de una OS de Servicio se guardan en su registro; diez ítems no equivalen necesariamente a diez documentos leídos cada vez.
- Las copias diarias reutilizan archivos por ruta, generación y comprobaciones; no duplican físicamente cada archivo sin cambios 14 veces. Sí crecen los paquetes de datos y las versiones de archivos que cambian.
- El historial operativo no se elimina al cumplir los 14 días del respaldo. Cerrar una OS tampoco equivale a eliminar sus evidencias.

## Supuestos de volumen y gasto

Los siguientes consumos son presupuestos de escenario, no recuentos medidos ni consecuencias determinadas únicamente por tener 20 usuarios.

| Parámetro | Referencia | Exigente |
|---|---:|---:|
| Foto de Bodega almacenada, promedio | 0,3 MB | 1 MB |
| Archivo de SHEQ o Taller, promedio | 1 MB | 3 MB |
| Lecturas Firestore/mes, incluyendo margen para reglas y copias | 1.500.000 | 5.000.000 |
| Escrituras/mes | 100.000 | 300.000 |
| Borrados/mes | 50.000 | 100.000 |
| Base de datos con índices | 1 GiB | 2 GiB |
| Solicitudes de servidor/mes, incluyendo tareas y disparadores | 50.000 | 200.000 |
| Tiempo facturable equivalente por solicitud, a 1 vCPU | 1 segundo | 2 segundos |
| Memoria facturable equivalente | 0,5 GiB | 1 GiB |
| Descargas de archivos/mes | 30 GiB | 100 GiB |
| Reserva para operaciones Storage/mes | USD 0,50 | USD 2 |
| Reserva técnica compartida/mes | USD 2 | USD 5 |

La reserva compartida contempla una asignación para hosting, tareas, registros técnicos, artefactos y despliegues. Es una provisión, no una factura observada ni una cotización de dominio. Las duraciones equivalentes no significan que cada función, especialmente las copias, dure uno o dos segundos: representan el total presupuestado de CPU/memoria. No se midió concurrencia ni se realizó prueba de carga.

## Archivos activos y crecimiento

MB/GB decimales para expresar volumen; la factura se calcula en GiB.

| Volumen | Referencia | Exigente |
|---|---:|---:|
| Carga inicial SHEQ | 0,60 GB | 1,80 GB |
| Nuevos archivos de Bodega/mes | 0,15 GB | 0,50 GB |
| Nuevos archivos de Taller/mes | 0,20 GB | 0,60 GB |
| Crecimiento mensual de archivos activos | 0,35 GB | 1,10 GB |
| Archivos activos al terminar mes 1 | 0,95 GB | 2,90 GB |
| Archivos activos al terminar mes 12, sin eliminaciones | 4,80 GB | 15,00 GB |

Para el costo del mes 12 se reserva aproximadamente otra copia completa de los archivos activos en el destino privado, más las renovaciones SHEQ conservadas durante 14 días. Son unos 9,6 GB físicos en referencia y 30 GB en exigente, antes de paquetes JSON y pequeñas variaciones. El presupuesto de operaciones y gastos compartidos absorbe paquetes pequeños; un historial de datos grande requiere recalcularlos. El cálculo usa el volumen de fin de mes, conservador respecto de su promedio.

## Tarifas empleadas

- Firestore: USD 0,03 por 100.000 lecturas; 0,09 por 100.000 escrituras; 0,01 por 100.000 borrados. Base e historial PITR: aproximadamente USD 0,15/GiB-mes cada uno. [Tarifas Firestore](https://cloud.google.com/firestore/pricing).
- Storage Standard regional: aproximadamente USD 0,02/GiB-mes. Descarga a destinos como Chile: USD 0,12/GiB en el tramo inicial. Operaciones de clase A: 0,005/1.000; clase B: 0,0004/1.000. [Tarifas Storage](https://cloud.google.com/storage/pricing).
- Cloud Run por solicitudes: USD 0,000024/vCPU-segundo, 0,0000025/GiB-segundo y 0,40/millón de solicitudes. [Tarifas Cloud Run](https://cloud.google.com/run/pricing).
- Scheduler: USD 0,10 por tarea/mes antes de cuotas gratuitas. Las tareas de esta aplicación son compartidas por empresas, no una tarea nueva por sucursal. [Tarifas Scheduler](https://cloud.google.com/scheduler/pricing).

Ejemplos de fórmula: lecturas = cantidad / 100.000 × 0,03; cómputo = solicitudes × segundos × (0,000024 + memoriaGiB × 0,0000025) + solicitudes / 1.000.000 × 0,40. La copia por empresa es propia de Vectaria: sus lecturas, funciones y archivos se modelan aquí; no se le aplica adicionalmente una tarifa de restauración administrada de Firestore como si fuera el mismo servicio.

## Resultado técnico mensual orientativo al mes 12

| Componente | Referencia USD | Exigente USD |
|---|---:|---:|
| Lecturas, escrituras y borrados | 0,55 | 1,78 |
| Datos e historial PITR | 0,30 | 0,60 |
| Archivos y copia privada | 0,18 | 0,56 |
| Reserva operaciones Storage | 0,50 | 2,00 |
| Funciones y tareas, cómputo y solicitudes | 1,28 | 10,68 |
| Descargas de archivos | 3,60 | 12,00 |
| Reserva técnica compartida | 2,00 | 5,00 |
| **Total modelado** | **8,41** | **32,62** |

Para presupuestar, se propone redondear con reserva a **USD 15 y USD 40 por sucursal/mes**, respectivamente. No son máximos de facturación: archivos mayores, exportaciones frecuentes, más descargas, automatizaciones defectuosas o mayor concurrencia pueden superarlos. Las cuotas gratuitas compartidas pueden reducir el pago real inicial; no constituyen una garantía de costo al escalar.

Conversión exclusivamente de planificación: 1 USD = 1.000 CLP, no tipo de cambio observado. Reservas técnicas equivalentes: 15.000 y 40.000 CLP/mes. No incluyen impuestos, comisiones de cobro, incorporación del cliente, soporte humano, desarrollo/mantenimiento, gastos generales ni proveedores adicionales no presupuestados. Una recuperación extraordinaria necesita presupuesto de operaciones y atención; no se supone una restauración mensual por cliente.

## Lo pendiente antes de fijar precio

Medir pesos de archivos tras optimización, descargas, lecturas y tiempo facturable en un piloto; confirmar renovación SHEQ y si hay más archivos por contrato/faena. Separar gastos fijos compartidos de costos variables para evitar imputarlos íntegramente a cada sucursal. Definir horas de soporte y su costo interno, incorporación, cobranza y margen. Revisar el crecimiento a 24–36 meses: la retención de respaldos no limita el historial operativo.

Un costo técnico bajo no obliga a fijar un precio bajo: el precio también remunera el valor del producto, su desarrollo y la atención. Este documento no modifica ni ratifica los precios anteriores almacenados en el código.
