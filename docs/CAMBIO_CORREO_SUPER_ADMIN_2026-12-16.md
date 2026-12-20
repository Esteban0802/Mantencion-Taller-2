# Correo del Super Admin

El usuario creó `admin@vectaria.cl` en Titan Básico y confirmó envío y recepción. Se actualizó su cuenta existente de Firebase Authentication desde `superadmin@overtrack.cl` al nuevo correo, conservando el UID. No se creó ni eliminó ninguna cuenta, no se cambió la contraseña y no se modificaron contratos ni datos operativos.

El perfil `usuarios/{mismoUID}` tenía originalmente el campo `correo`, sin `email`. Se sincronizaron ambos campos con `admin@vectaria.cl` mediante máscara limitada a `correo` y `email` y precondición de fecha de actualización. No se enviaron campos de rol ni permisos en la actualización. El estado verificado conserva `rol=super_admin`, `activo=true`, cuenta habilitada y proveedor password.

La primera comparación de los campos restantes utilizaba serialización JSON y señaló `permisos`; se sustituyó por comparación estructural, que no depende del orden de las propiedades. La lectura posterior confirmó el nuevo correo en Authentication y ambos campos del perfil, mismo UID y rol activo. No se volvió a aplicar el cambio durante esa comprobación.

Copias mínimas y resultado en `tmp/cambio-correo-super-admin`, excluido de los paquetes públicos. No contiene contraseñas ni claves privadas. `scripts/cambiar-correo-super-admin.cjs --verificar` realiza comprobación de solo lectura. El modo `--aplicar` es una operación puntual para esta cuenta y no debe reutilizarse como herramienta genérica de gestión de usuarios.

Pendiente: el usuario cierra la sesión anterior e inicia sesión con `admin@vectaria.cl` y su contraseña actual de Vectaria. La contraseña del buzón Titan es independiente. La dirección nueva no se marcó como verificada por Firebase automáticamente.
