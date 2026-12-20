# Planes y límites por sucursal

Implementación local del 14 de diciembre de 2026. No publicada ni aplicada a datos de clientes existentes. El piloto se realizará con una empresa nueva después de publicar con dominio y hosting.

| Plan | Usuarios activos | OT nuevas de Taller/mes | OS nuevas de Servicio/mes | Almacenamiento | CLP netos/mes por sucursal |
|---|---:|---:|---:|---:|---:|
| Esencial | 10 | 75 | 100 | 25 GB | $390.000 |
| Profesional | 30 | 180 | 200 | 75 GB | $790.000 |
| Operación | 60 | 300 | 400 | 150 GB | $1.200.000 |

Todos incluyen los módulos completos. Los roles y el aislamiento entre empresas y sucursales se conservan. La capacidad de una sucursal no se comparte con otra. GB se contabiliza técnicamente como GiB (1.073.741.824 bytes).

## Alta y administración

- Super Admin crea una empresa con uno de los tres planes. Se crea su sucursal principal y un administrador de empresa, cuya cuenta ocupa una plaza de esa sucursal aunque conserva su acceso administrativo a la empresa.
- Super Admin puede contratar otra sucursal desde «Sucursales». Cada sucursal nueva tiene su propio contrato.
- «Plan y cupos» permite cambiar plan, paquetes y ajustes absolutos, incluso cero, con motivo obligatorio y verificación reciente de identidad. Los cambios se registran en el historial. Dos ediciones simultáneas del mismo contrato no se sobrescriben silenciosamente.
- Paquetes mensuales: 5 usuarios por $40.000; 25 OT por $35.000; 50 OS por $25.000; 25 GB por $40.000. Un ajuste absoluto reemplaza el resultado de plan más paquetes para el campo indicado. El catálogo editable establece valores iniciales; editarlo no modifica contratos ya creados.
- No existe cobro automático ni pasarela de pago añadida. Registrar el precio no factura. La bolsa de acompañamiento propuesta (2/4/6 horas) no tiene contador automático.
- Las empresas antiguas mantienen su modalidad. No hay migración automática ni conversión de sus archivos, usuarios o contratos. «Plan y cupos» lo informa expresamente. Una migración posterior requiere medir y atribuir sus datos antes de activar cuotas por sucursal.

## Cómo se controlan los límites

- Usuarios: altas, reactivaciones y traslados comprueban el cupo en una transacción del servidor. Cuentas desactivadas liberan plaza; las suspendidas por una sucursal inactiva conservan plaza para evitar sobreventa al reactivarla. Super Admin no ocupa plaza. Una cuenta central requiere sucursal de facturación.
- Órdenes: el mes se calcula en America/Santiago. Crear una OT de Taller consume una unidad de OT; crear una OS de Servicio consume una unidad de OS. Los reintentos de la misma creación no duplican el consumo. Las importaciones consumen por OS nueva, no por fila o repuesto. Las creaciones fallidas no consumen cupo.
- Ediciones, recepciones, retiros, devoluciones, correcciones y cierres de órdenes existentes no consumen nuevas órdenes. El inventario de Taller no vuelve a contar una OT. Borrar o restaurar una orden no devuelve ni consume otra plaza mensual.
- Al agotarse las órdenes se rechazan nuevas creaciones, permitiendo continuar las existentes. Reducir un límite no elimina información. Si se reduce por debajo del consumo, se impiden nuevas altas/cargas hasta liberar capacidad o ampliar el contrato.
- Almacenamiento: el servidor reserva bytes por sucursal antes de subir y confirma o libera de forma idempotente. Cuenta archivos operativos, incluyendo documentos SHEQ, evidencias, plantillas y archivos de papelera mientras existan. La identidad corporativa general se atribuye a la sucursal principal. El total de empresa es informativo; no actúa como bolsa compartida.
- Los límites de tamaño por archivo ya existentes se mantienen; contratar más espacio no los elimina. La capacidad contratada no implica un tope monetario de Firebase, descargas o consultas. El piloto medirá costos reales.
- Las reglas impiden que un cliente evite el contador creando directamente una OT del formato antiguo en una empresa nueva, o altere los contadores y el historial comercial.
- La recuperación por empresa preserva los contratos, ampliaciones y consumos comerciales actuales; reconstruye el uso de archivos por sucursal a partir de la copia. Recuperar trabajos no reinicia los cupos mensuales.

## Publicación posterior

Al terminar la revisión de la sesión, publicar conjuntamente las funciones, reglas y web. Hasta entonces, las funciones nuevas no están disponibles en producción y el catálogo mostrado en la web publicada conserva su versión anterior. No se ha creado una empresa piloto ni aplicado cargos.

Comprobaciones completadas: 386 pruebas unitarias, 211 pruebas de reglas, 4 pruebas de concurrencia con Firestore real emulado y 4 pruebas de funciones completas. Incluyen alta de empresa, contrato, sucursal adicional, rechazo por cupos de usuarios/OT/OS, reintentos y continuación de trabajos existentes. Proyecto ficticio `demo-overtrack`, sin datos de producción. Modal comprobado en escritorio y móvil con datos simulados, sin desbordes ni errores de JavaScript; paquete de producción generado correctamente.
