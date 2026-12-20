# Correos de programación desde Vectaria

Conexión desplegada: `publicarProgramacion` actualizado y `enviarCorreoProgramacion` creado correctamente en `overtrack-42387`. Se verificó la versión habilitada del secreto sin consultar su valor y se concedió acceso al servicio de ejecución. Configuración SMTP privada preparada. La empresa existente mantiene el envío desactivado (1 revisada, 0 activas). No se han enviado mensajes: falta acordar y ejecutar la prueba real de autenticación, recepción y respuesta. Las 32 pruebas específicas de correo y publicación pasaron.

- Remitente fijo: `notificaciones@vectaria.cl`, con el nombre de la empresa y Vectaria.
- Responder a: correo de Firebase Authentication del Planificador que publique, obtenido en el servidor. No se acepta una dirección indicada por el navegador.
- Destinatarios: usuarios de la empresa y sucursal de la publicación. Antes de enviar se vuelve a comprobar su estado, ámbito y correo de acceso.
- La publicación sigue disponible sin envío mientras no se activen tanto el servidor como la empresa.

## Configuración pendiente

Actualización del 17 de diciembre: la prueba real de envío y respuesta fue confirmada por el usuario. Empresa Piloto habilitada. Se agregó el valor `envioCorreosProgramacion: true` al alta de empresas y el control «Enviar programación por correo» en Super Admin → Empresas → Configurar. Las existentes no se modifican automáticamente. El administrador de empresa no tiene permisos para cambiar esta bandera; se usan las reglas actuales exclusivas de Super Admin. Se preparó un ZIP de actualización del panel para HostGator; su instalación corresponde al usuario. Activar la casilla solo afecta publicaciones futuras, no recorre mensajes históricos.

1. Crear el buzón dedicado `notificaciones@vectaria.cl` en Titan y comprobar su recepción y envío. No utilizar la contraseña de `admin@vectaria.cl`.
2. Habilitar el acceso de aplicaciones externas en Titan si corresponde. Si utiliza autenticación de dos pasos, emplear una contraseña de aplicación compatible.
3. Guardar la contraseña exclusivamente en Secret Manager, secreto `VECTARIA_SMTP_PASSWORD`, mediante la consola o `firebase functions:secrets:set VECTARIA_SMTP_PASSWORD --project overtrack-42387`. Introducirla localmente; nunca incluirla en chat, archivos públicos, Firestore ni código.
4. Configurar las variables privadas de Functions: `SMTP_HOST=smtp.titan.email`, `SMTP_PORT=465`, `SMTP_USER=notificaciones@vectaria.cl`, `CORREOS_INICIO_EN=<instante ISO de activación>` y `CORREOS_PROGRAMACION_ACTIVOS=true`. Conservar las demás variables existentes. Se admite 587 con STARTTLS.
5. Desplegar únicamente `publicarProgramacion` y `enviarCorreoProgramacion`. El consumidor solo se exporta cuando la variable global está activa; no realizar un despliegue general para activarlo.
6. Con el destinatario de prueba acordado, activar `envioCorreosProgramacion=true` únicamente en la empresa de prueba, publicar una semana controlada y verificar tanto recepción como respuesta al Planificador. La configuración actual no tiene un interruptor público para esta bandera.
7. Activar las demás empresas solo después de validar el envío y revisar los límites del plan de Titan. Para detener envíos, deshabilitar la bandera de la empresa; para detenerlos globalmente, desactivar la variable y volver a desplegar las funciones pertinentes, gestionando explícitamente el consumidor existente.

Referencia SMTP: https://support.titan.email/hc/en-us/articles/4405162224665-Configuring-Titan-on-Email-Scripts

## Operación

El consumidor procesa únicamente documentos nuevos de `mail`, del modelo `programacion-vectaria-v1`, con fecha posterior al corte de activación y antigüedad máxima de 24 horas. No recorre ni envía la cola histórica. Las reglas mantienen esta colección privada.

Una transacción reclama cada documento antes de llamar al proveedor. Los eventos duplicados no vuelven a enviarlo. Esto no deduplica dos publicaciones independientes creadas por el usuario.

Estados: `procesando`, `aceptado_proveedor`, `omitido`, `fallido` o `resultado_incierto`. La aceptación SMTP no garantiza entrega en bandeja de entrada. Un timeout después de iniciar la llamada queda incierto y no se reintenta automáticamente. Un proceso interrumpido puede dejar un documento procesando: revisar el proveedor antes de decidir cualquier reenvío. No restablecer estados en masa.

El identificador del mensaje es estable por documento. La conexión exige TLS, tiene tiempos máximos y no permite al proveedor de plantillas leer archivos locales ni direcciones externas.
