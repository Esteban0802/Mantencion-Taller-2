# Eliminación sin plazo de exportación

Super Admin puede solicitar `inmediata: true` con una confirmación adicional exacta `ELIMINAR SIN PLAZO <nombre>`. El servidor conserva la comprobación de Super Admin y autenticación reciente. Solo se omite el periodo comercial de 30 días; se conserva la espera operativa de 11 minutos, el bloqueo, la retirada por empresa, el control de capturas en curso y la protección de cuentas Super Admin.

La interfaz agrega «Eliminar sin plazo», aviso de pérdida de cuentas, datos, archivos y respaldos, nombre exacto y confirmación adicional. Se preparó el ZIP `outputs/publicacion/super-admin-eliminacion-20261217-003850.zip` para instalar en HostGator. Las 8 pruebas de eliminación pasaron, incluida la excepción sin plazo y conservación de otra empresa.

## Empresa Piloto

Usuario autorizó expresamente retirar Empresa Piloto OverTrack, incluyendo respaldos. La revisión administrativa identificó 4 cuentas de empresa y verificó que Super Admin es independiente. La ejecución se detuvo antes de bloquear o borrar la empresa porque el almacenamiento operativo tiene borrado reversible de 604800 segundos (7 días). El almacenamiento privado de respaldos tiene 0 segundos. No se modificaron políticas ni fechas de cancelación para evadir comprobaciones.

El usuario aceptó expresamente conservar la protección de 7 días. Se implementó y probó `aceptaBorradoReversible: true`: permite retirar archivos activos con esa conservación temporal, informa su duración al finalizar y no modifica la política general. Una política de retención obligatoria sigue bloqueando la operación. Los respaldos deben seguir sin borrado reversible para su retirada definitiva.

La función `eliminarEmpresaCompleta` fue desplegada correctamente. ZIP final: `outputs/publicacion/super-admin-eliminacion-final-20261217-004112.zip` (reemplaza el paquete anterior). El proceso puntual de Empresa Piloto pasó las comprobaciones, bloqueó la empresa e inició la espera real de 11 minutos; el resultado se guarda sin credenciales en `tmp/eliminacion-piloto-resultado.json`. La retirada no se declarará completa hasta recibir y verificar el resultado final. Nueve pruebas específicas pasaron.

## Resultado final verificado

El 17 de diciembre de 2026 a las 03:55:28 UTC terminó con `ok: true`: 4 usuarios, 1 sucursal y 3 OT retirados, además de los demás datos y respaldos de empresa. El servidor verificó la ausencia de los documentos de empresa y respaldos y de registros operativos asociados. La consulta posterior por nombre ya no encuentra la Empresa Piloto. El script comprobó que la cuenta `admin@vectaria.cl` de Super Admin sigue existiendo. Los archivos borrados mantienen la conservación reversible de 604800 segundos (7 días); la política general no se modificó. Las 422 pruebas unitarias pasaron antes de la ejecución.
