# Validación: Administrador de Sucursal

Fecha: 29 de noviembre de 2026 (Chile). Código: b383e37.

## Alcance esperado

Administración limitada a su sucursal y consulta de información operativa autorizada.

## Comprobaciones realizadas

Pruebas de bloqueo de OT de otras sucursales, cambios de inventario y creación de OT. Las pruebas unitarias comprueban límites de administración de usuarios por empresa, sucursal y rol. Navegador de Inventario: Servicio de consulta sin creación o importación.

Resultado: sin fallos en las comprobaciones ejecutadas que cubren este perfil. Se reutiliza la ejecución de hoy de las suites completas: 249 pruebas unitarias y 203 de seguridad aprobadas; son totales compartidos, no cantidades por perfil. Se ejecutó además una matriz de permisos y declaración de rutas para los nueve perfiles. El ensayo de navegador extendido cubrió únicamente Inventario para Jefe, Planificador, Bodeguero y los dos administradores, con Firebase sustituido por datos de ensayo y lógica de Servicio real en memoria.

## Pendiente y límites

Pendientes altas y bajas de usuarios y recorrido de su panel en navegador con cuenta de ensayo.

No se validó el inicio de sesión real, el despliegue publicado ni los servicios de producción de este perfil. No se modificaron datos reales ni se desplegó código. Un resultado local correcto no equivale a aceptación completa de producción.

Registros: tmp/bodega-20261129-unit.log, tmp/bodega-20261129-rules.log, tmp/perfiles-20261129-ui.log y tmp/perfiles-20261129-matriz.json.
