# Validación: Administrador de Empresa

Fecha: 29 de noviembre de 2026 (Chile). Código: b383e37.

## Alcance esperado

Administración de su empresa y consulta de sus sucursales; lectura de OT, Inventario, Programación y SHEQ.

## Comprobaciones realizadas

Pruebas de consulta de OT de varias sucursales de la misma empresa y bloqueo de cambios de plan, módulos y límites. Matriz de OT: sin creación ni trabajo de checklist. Navegador de Inventario: Servicio sin botones de creación o importación.

Resultado: sin fallos en las comprobaciones ejecutadas que cubren este perfil. Se reutiliza la ejecución de hoy de las suites completas: 249 pruebas unitarias y 203 de seguridad aprobadas; son totales compartidos, no cantidades por perfil. Se ejecutó además una matriz de permisos y declaración de rutas para los nueve perfiles. El ensayo de navegador extendido cubrió únicamente Inventario para Jefe, Planificador, Bodeguero y los dos administradores, con Firebase sustituido por datos de ensayo y lógica de Servicio real en memoria.

## Pendiente y límites

Pendientes panel administrativo, altas de usuarios y sucursales y exportación con cuenta de ensayo; no se recorrieron en navegador.

No se validó el inicio de sesión real, el despliegue publicado ni los servicios de producción de este perfil. No se modificaron datos reales ni se desplegó código. Un resultado local correcto no equivale a aceptación completa de producción.

Registros: tmp/bodega-20261129-unit.log, tmp/bodega-20261129-rules.log, tmp/perfiles-20261129-ui.log y tmp/perfiles-20261129-matriz.json.
