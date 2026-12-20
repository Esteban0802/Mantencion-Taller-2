# Respaldos y recuperación desde Super Admin

## Implementación local

La nueva entrada **Respaldos y recuperación** aparece únicamente en el panel Super Admin. Usa la función invocable `gestionarRespaldosSistema`; el navegador no recibe credenciales administrativas de Google Cloud.

Permite consultar los respaldos de la base `(default)`, su programación y retención, PITR y protección contra eliminación. Las fechas se muestran en `America/Santiago`. La recuperación por instante exacto de PITR se mantiene en Google Cloud; el botón del panel restaura un respaldo programado seleccionado.

Los respaldos diarios siguen siendo automáticos. No se añade una exportación recurrente adicional ni un botón que prometa crear inmediatamente un respaldo administrado nuevo.

## Restauración

1. Elegir un respaldo disponible y no vencido de la base operativa.
2. Escribir un motivo de 10 a 600 caracteres, aceptar los cargos y escribir `RESTAURAR COPIA`.
3. Confirmar la contraseña actual. El servidor exige autenticación de los últimos cinco minutos, además de verificar el rol actual y activo de Super Admin.
4. El servidor genera un identificador `recuperacion-vectaria-…`, nunca `(default)`, y solicita una base nueva en el mismo proyecto y ubicación del respaldo. No admite un destino elegido por el navegador.
5. Actualizar el estado desde la fila de la solicitud. No hay sondeo automático ni tareas programadas nuevas.
6. Una copia lista queda pendiente de revisión. El enlace del panel abre el listado de bases de Google Cloud, donde el propietario puede seleccionar el nombre mostrado. Esto exige los permisos de su cuenta de Google Cloud, independientes del rol de Vectaria.

La aplicación continúa conectada a la base operativa. Este panel no sustituye automáticamente datos operativos, no importa archivos de Storage y no recupera cuentas ni contraseñas de Authentication. Si el usuario no puede iniciar sesión o se perdió su perfil en Firestore, la recuperación debe iniciarse desde Google Cloud con una cuenta administrativa externa a la aplicación.

## Limpieza y control de duplicados

Solo puede existir una solicitud/copia activa creada desde el panel. El bloqueo persiste también después de terminar la restauración para evitar acumular bases con costo. No controla copias creadas manualmente fuera del panel.

Cada formulario mantiene el mismo UUID al reintentar. El servidor devuelve la solicitud existente y no repite el POST de restauración. Un resultado de red incierto o un fallo al guardar la operación conserva el bloqueo hasta comprobar la base realmente creada. Cuando la API devuelve una operación basada en el UID de la base, el estado puede reconciliarse con sus metadatos de origen.

La eliminación solicita motivo, frase `ELIMINAR COPIA` y autenticación reciente. Solo se puede eliminar una copia que corresponda al identificador generado y al respaldo registrado en su solicitud. La protección contra borrado se desactiva únicamente para esa copia. El bloqueo se libera cuando se confirma su ausencia. Los respaldos originales no se borran.

Ante un fallo de limpieza se conserva la solicitud y puede reintentarse. Si una respuesta incierta no permite encontrar una base ni una operación, debe comprobarse el estado en Google Cloud antes de intervenir el registro de control; no se libera automáticamente por tiempo, porque eso podría crear otra copia facturable mientras la primera sigue en curso.

Las solicitudes y resoluciones se conservan en `recuperacionesSistema`; el bloqueo se guarda en `controlRecuperacionesSistema/copiaActiva`. Las reglas deniegan su lectura y escritura directa para todos los clientes, incluido Super Admin. La consulta y las mutaciones pasan por el servidor. Cada registro conserva motivo, usuario, aceptación del costo y fechas; la limpieza conserva responsable y motivo.

## Activación al publicar

Todavía no se desplegó esta función ni se cambiaron permisos de Google Cloud. Deben publicarse primero las reglas y el servidor, y después la web, respetando la instrucción de agrupar la publicación al terminar la sesión.

La identidad efectiva de ejecución de `gestionarRespaldosSistema` necesita permisos de Google Cloud adicionales a los permisos internos de Vectaria. Revisar sus roles existentes antes de añadir permisos; no otorgar permisos al navegador ni a todos los usuarios.

Permisos administrativos usados por los métodos REST:

- Consulta: `datastore.databases.getMetadata`, `datastore.backups.list`, `datastore.backups.get`, `datastore.backupSchedules.list`.
- Restauración y seguimiento: `datastore.backups.restoreDatabase`, `datastore.databases.create`, `datastore.operations.get`.
- Limpieza: `datastore.databases.update`, `datastore.databases.delete`.

El SDK Admin también necesita sus permisos habituales de lectura/escritura en la base operativa para verificar el perfil y registrar las solicitudes. La función usa credenciales de ejecución, no claves JSON almacenadas en el repositorio.

Usar roles personalizados o roles específicos de respaldos según la política del proyecto. Para la limpieza, evaluar y comprobar una condición IAM que limite las operaciones administrativas al prefijo `recuperacion-vectaria-` de las bases; no modificar la protección de `(default)`. `roles/datastore.restoreAdmin` cubre restauración y seguimiento, pero no debe suponerse que cubra por sí solo la programación de respaldos o la limpieza de bases.

Una vez desplegada, comprobar primero la consulta con la cuenta Super Admin. Un error de permisos muestra un mensaje de configuración y no debe resolverse dando roles administrativos a usuarios operativos. Una restauración real adicional se hará solo cuando se decida asumir su costo; las comprobaciones locales no prueban los permisos IAM de producción.

## Verificación local

- Pruebas unitarias de autorización, confirmaciones, bloqueo transaccional, reintentos, reconciliación y destino de eliminación.
- Emuladores Firestore/Storage: todos los roles, incluido Super Admin, tienen denegadas las escrituras directas a las colecciones de control.
- Navegador de escritorio y móvil: vista, modal, frase de confirmación, reautenticación, conservación del UUID tras error, bloqueo de nueva copia y limpieza. Respuestas de Google simuladas; no genera recursos de nube ni cargos de restauración.

## Referencias

- Restauración en base nueva y mismo proyecto: https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases/restore
- Respaldos programados: https://firebase.google.com/docs/firestore/backups
- Permisos por método: https://docs.cloud.google.com/firestore/native/docs/security/iam
- Administración y protección de bases: https://docs.cloud.google.com/firestore/native/docs/manage-databases
