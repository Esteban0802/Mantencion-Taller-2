# Validación: Planificador

Fecha: 29 de noviembre de 2026 (Chile). Código: b383e37.

## Alcance esperado

Planificación de su sucursal, publicación de semanas y preparación de inventario; consulta operativa y SHEQ autorizada.

## Comprobaciones realizadas

Pruebas de publicación usan la sucursal del perfil y rechazan participantes de otra sucursal. Matriz de OT: consulta sin creación ni checklist. Navegador de Inventario: ofrece preparar OS de Servicio y no ofrece importación Excel de Bodega.

Resultado: sin fallos en las comprobaciones ejecutadas que cubren este perfil. Se reutiliza la ejecución de hoy de las suites completas: 249 pruebas unitarias y 203 de seguridad aprobadas; son totales compartidos, no cantidades por perfil. Se ejecutó además una matriz de permisos y declaración de rutas para los nueve perfiles. El ensayo de navegador extendido cubrió únicamente Inventario para Jefe, Planificador, Bodeguero y los dos administradores, con Firebase sustituido por datos de ensayo y lógica de Servicio real en memoria.

## Pendiente y límites

No se recorrió Programación en navegador en esta ejecución. Pendientes crear, modificar y publicar semana y comprobarla en sesión de trabajador.

No se validó el inicio de sesión real, el despliegue publicado ni los servicios de producción de este perfil. No se modificaron datos reales ni se desplegó código. Un resultado local correcto no equivale a aceptación completa de producción.

Registros: tmp/bodega-20261129-unit.log, tmp/bodega-20261129-rules.log, tmp/perfiles-20261129-ui.log y tmp/perfiles-20261129-matriz.json.
