# Recuperación de una empresa desde Super Admin

Funciones y controles publicados en Firebase principal, con recuperación y respaldos diarios habilitados; web pública sin actualizar. Los primeros respaldos manual y diario están verificados: 335 documentos y 69 archivos cada uno; véase [la activación del 14 de diciembre](ACTIVACION_RESPALDOS_EMPRESA_2026-12-14.md). No se aplicó una recuperación a la empresa principal. El ensayo con servicios reales y datos ficticios está registrado en [el informe del 13 de diciembre](ENSAYO_RESPALDO_EMPRESA_2026-12-13.md); consultar allí los resultados, correcciones y límites de la muestra antes de ofrecer este servicio comercialmente.

## Qué hará el Super Admin

1. Entrar a **Empresas → Respaldos** en la empresa afectada.
2. Elegir una copia **Verificada** y pulsar **Verificar y ver contenido**. Revisar la fecha de corte y el contenido.
3. Escribir un motivo y la frase exacta `RECUPERAR <ID de empresa>`, confirmar el reemplazo y el costo, y confirmar nuevamente su identidad.
4. La empresa entra en mantenimiento. Los cambios operativos quedan bloqueados en reglas y servidor. Las otras empresas siguen trabajando.
5. Hay una espera mínima de 11 minutos para dejar terminar peticiones anteriores. La tarea de continuidad revisa cada 5 minutos, por lo que el siguiente paso puede empezar después de esos 11 minutos. No es una estimación de duración total.
6. Se genera una copia nueva del estado actual, con identificador `previa-…`. Si no puede verificarse, no comienza el reemplazo.
7. Se comprueban nuevamente archivos, pertenencia de registros y cuentas de acceso; luego se recuperan registros y archivos por lotes. Los registros y archivos posteriores que no figuran en la copia se retiran.
8. El sistema compara el resultado completo. Solo al finalizar correctamente libera el mantenimiento.

El botón **Actualizar** consulta el avance. **Reanudar / comprobar** permite continuar desde el último paso confirmado cuando no hay otro proceso trabajando. No es necesario mantener la ventana abierta para que avance.

## Si se interrumpe

- Antes del primer reemplazo se puede **Cancelar antes de reemplazar**, siempre que el servidor confirme que no hay un paso ejecutándose. La cancelación espera el cierre de operaciones anteriores y comprueba los contadores de archivos antes de liberar el mantenimiento; conserva los trabajos actuales.
- Desde el primer intento de escritura, incluso si se perdió la respuesta de red, se considera que hubo cambios. No se permite cancelar y liberar una empresa posiblemente inconsistente.
- En estado de error se puede reanudar o **Volver al estado previo**, usando la copia de seguridad creada antes del reemplazo. La reversión también necesita verificación; si falla, conserva el mantenimiento y requiere revisión técnica.
- Un bloqueo de mantenimiento nunca desaparece por un simple timeout. Los permisos de ejecución temporal sí caducan para poder reanudar un trabajador interrumpido.
- Después de varias interrupciones sin confirmar un avance, la etapa se detiene para revisión en lugar de reintentarse indefinidamente.

No se deben desbloquear controles manualmente desde la consola para intentar resolver un error. Primero revisar el motivo y reanudar o revertir.

## Alcance y límites

Se recuperan los registros cubiertos por el catálogo del respaldo y sus archivos: OT, estados y avances, programación, inventarios y movimientos, personal operativo, SHEQ y subcolecciones alcanzables. Se mantienen las rutas de los archivos y sus tokens originales para conservar los enlaces de la copia.

La recuperación mantiene **las condiciones comerciales vigentes** de la empresa: plan, módulos, límites, estado de suscripción y pagos actuales. Recalcula el uso de almacenamiento conforme a los archivos recuperados y concilia las reservas pendientes de la copia. No ejecuta un rollback comercial.

Las cuentas y contraseñas de Firebase Authentication no forman parte de este respaldo. No cambia claves, correos ni el estado habilitado/deshabilitado de esas cuentas. Si falta una cuenta del respaldo, cambió de empresa o su correo de acceso ya no coincide, detiene el proceso antes del reemplazo para revisión. No puede modificar perfiles Super Admin. Un perfil creado después de la copia puede retirarse junto a los otros registros posteriores; su cuenta Auth no se elimina, pero carecerá de perfil operativo autorizado.

El mantenimiento bloquea escrituras operativas e impide consultar OT, inventario y SHEQ mediante sus permisos normales. No revoca enlaces de descarga que alguien ya conocía ni elimina datos previamente descargados o almacenados en el dispositivo. La aplicación avisa al verificar la sesión; una pestaña ya abierta puede conservar una vista anterior, aunque sus escrituras serán rechazadas.

Las funciones de limpieza y contabilización ignoran eventos de recuperación, incluidos eventos retrasados anteriores al último resultado aplicado. Se hace una comparación final de registros, cantidad, sumas de verificación, tipo de archivo y metadatos originales de descarga. Los lotes Firestore usan precondiciones de versión para detenerse si aparece un cambio concurrente.

Aplican los límites de captura descritos en `RESPALDOS_POR_EMPRESA.md`, la cobertura del catálogo y la limitación de subcolecciones huérfanas. Un archivo que ya faltaba antes de respaldar no se puede reconstruir. El proceso depende de que no existan herramientas externas con permisos administrativos escribiendo directamente en el proyecto durante el mantenimiento; si las hay, detenerlas antes del ensayo o la recuperación.

## Configuración de activación

- Bucket privado independiente configurado con `RESPALDOS_EMPRESA_BUCKET`, PITR activo y permisos de lectura de Firestore y del origen, más acceso a los archivos del archivo privado.
- La identidad de recuperación necesita además escritura y eliminación de documentos operativos y creación, reemplazo y eliminación de archivos en el bucket operativo. Los permisos de los usuarios finales no se amplían.
- `RECUPERACION_EMPRESA_ACTIVA=true` habilita solicitudes y la revisión de continuidad. Deben desplegarse conjuntamente reglas, funciones de recuperación, funciones existentes con sus guardas, programación de continuidad y web. No activar parcialmente ni dejar revisiones antiguas recibiendo solicitudes.
- `RESPALDOS_EMPRESA_DIARIO=true` habilita las capturas y su limpieza periódica. Los planes privados de recuperaciones terminadas se limpian al cumplir 14 días mediante esa misma limpieza; se conserva el registro breve de auditoría. Empresas inactivas y automatización deshabilitada requieren una política explícita de limpieza.
- Revisar versiones y borrado reversible de Cloud Storage: pueden retener físicamente objetos retirados y aumentar el costo. El proceso no modifica esas políticas.
- Los costos incluyen lectura y escritura de registros, copia previa, verificación, operaciones y almacenamiento. El ensayo autorizado utilizó servicios de pago en un proyecto temporal; su retirada y desvinculación de facturación se registran en el informe. La activación posterior de Firebase principal figura en el informe del 14 de diciembre.

## Validación antes de producción

El ensayo aislado del 13 de diciembre comprobó recuperación, enlaces, permisos, aislamiento, cancelación, un fallo real con mantenimiento conservado, reversión y limpieza controlada por vencimiento. Sus resultados y límites están en el informe enlazado al inicio. La pérdida de respuesta y cuenta ausente también se cubren en pruebas locales; no deben presentarse como casos ejecutados contra la nube si el informe no los registra. Falta medir duración y consumo con un volumen representativo de clientes antes de comprometer tiempos comerciales. La activación actual está autorizada y documentada; no equivale a una prueba de rendimiento para grandes volúmenes.
