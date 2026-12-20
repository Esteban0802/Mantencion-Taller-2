# Activación de respaldos por empresa en Firebase principal

Nota de seguimiento: este documento registra la primera etapa del 13 de diciembre. La recuperación y las copias diarias se habilitaron posteriormente; consultar [el resultado del 14 de diciembre](ACTIVACION_RESPALDOS_EMPRESA_2026-12-14.md).

Proyecto: `overtrack-42387`. La web pública no se publicó; el Super Admin continúa usando la interfaz local.

## Estado comprobado

- Almacenamiento independiente `overtrack-42387-respaldos-empresas`, región `us-central1`, acceso uniforme y prevención de acceso público obligatoria. Sin miembros públicos en su política de acceso. Versiones y borrado reversible desactivados para que no acumulen copias físicas adicionales a la conservación administrada por la aplicación.
- Configurado acceso de objetos para la identidad de ejecución existente; no se otorgó acceso directo a usuarios finales.
- Protección histórica de Firestore ya habilitada; no se cambió su configuración.
- Publicadas las cuatro funciones nuevas de respaldo y recuperación y actualizadas las 37 funciones existentes con los controles de mantenimiento. Las 41 figuran `ACTIVE`.
- Publicadas las reglas probadas. Antes se guardaron las reglas publicadas anteriores, que coincidían con las comprometidas en Git.
- La consulta HTTPS admite el origen `http://127.0.0.1:5500`. Sin sesión devuelve `401 / UNAUTHENTICATED`, no un error interno de función ausente.
- `RESPALDOS_EMPRESA_DIARIO=false`: no se publicaron ni habilitaron capturas diarias.
- `RECUPERACION_EMPRESA_ACTIVA=false`: no se permiten solicitudes de reemplazo todavía. La tarea de continuidad está desplegada, pero retorna sin procesar mientras esta opción permanezca desactivada.

## Validación

373 pruebas unitarias, 210 pruebas de reglas en emuladores y revisión de sintaxis correctas. El primer intento de iniciar los emuladores no pudo abrir el puerto local; la repetición autorizada terminó sin fallos.

La recuperación integral ya se había comprobado con datos ficticios en un proyecto aislado; véase [el ensayo](ENSAYO_RESPALDO_EMPRESA_2026-12-13.md). No se aplicó ninguna recuperación a la empresa principal durante esta activación.

## Primer respaldo comprobado

El usuario generó el primer respaldo manual desde su sesión real. El servidor confirmó el estado `verificado`: **335 documentos, 69 archivos copiados y comprobados**, sin referencias faltantes ni mensaje de error. La pantalla muestra 26,91 MiB y fecha de corte del 13 de diciembre de 2026 a las 21:45 de Chile. Copia `990eda07-978e-4bd7-bdbc-f2385b668d90`.

Siguen desactivadas la recuperación y las capturas diarias; su habilitación es el paso pendiente. Se puede revisar el contenido con «Verificar y ver contenido» sin aplicar el respaldo. La conservación automática periódica depende de habilitar su tarea; no debe anunciarse limpieza diaria activa en esta etapa manual.

No se realizó commit, push ni despliegue de Hosting. Los registros técnicos y las copias previas de configuración permanecen en `tmp/`, excluido de Git.
