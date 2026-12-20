# Validación del perfil Bodeguero

Fecha: 29 de noviembre de 2026 (Chile). Código revisado: b383e37.

## Alcance y método

Se ejecutaron las pruebas unitarias, las reglas reales de Firestore y Storage en simuladores locales y un ensayo de navegador con la interfaz local y datos ficticios. El ensayo conecta la lógica real de Servicio a una base en memoria; sustituye autenticación, transporte Firebase y almacenamiento. No valida la sesión de Roger ni el despliegue de GitHub Pages o Firebase en producción. No se modificaron datos reales ni se desplegó código.

## Resultados

- 249 pruebas unitarias correctas, sin fallos.
- Suite de reglas de seguridad finalizada correctamente, sin fallos.
- Servicio en navegador: llegada registrada por Bodeguero con recepción, evidencias múltiples, retiro parcial, responsables e historial; correcto.
- Excel en navegador: selección de hoja, encabezados en fila 3, vista previa, varias OS, cantidad numérica con formato de miles y reimportación sin duplicados; correcto.
- Reintento tras pérdida simulada de respuesta, sin duplicar movimientos; correcto.
- Interfaz móvil, formulario de llegada y regreso a Taller conservando sus registros; correcto. Sin errores de página en el ensayo.
- Taller en reglas: lectura de su sucursal, confirmación de recepción y actualización de estado permitidas; creación, eliminación, modificación de datos o cantidades y falsificación de receptor rechazadas. No se ensayó la confirmación de Taller mediante clics con una cuenta real.
- Servicio: cantidades excesivas, retiros simultáneos que exceden saldo, movimientos sin evidencia, fechas futuras y referencias a otras empresas o sucursales rechazadas. Escrituras directas de saldos/movimientos y cambios de respaldos confirmados bloqueados.
- Programación: lectura editable para preparar repuestos comprobada en reglas. Revisión del código confirma consulta de su empresa/sucursal, borradores visibles y controles de edición/publicación ocultos. No se recorrió Programación en navegador en esta ejecución.

## Pendiente para cerrar la validación del despliegue

Probar con una cuenta de Bodeguero de ensayo en la web publicada: inicio/cierre de sesión, navegación a Programación, confirmación de recepción en Taller y un ciclo de Servicio con carga/descarga real de evidencia. Esa comprobación debe usar registros de ensayo identificables. Los resultados locales no garantizan que el despliegue, la sesión y la red reales tengan la misma configuración.

Registros de ejecución locales: `tmp/bodega-20261129-unit.log`, `tmp/bodega-20261129-rules.log` y `tmp/bodega-20261129-ui.log`.
