# Respaldos y recuperación por empresa — implementación local

Estado: captura manual, consulta, recuperación y copias diarias habilitadas en Firebase principal. El primer respaldo manual y la primera ejecución de la tarea diaria terminaron verificados: 335 documentos y 69 archivos cada uno. No se aplicó ninguna recuperación en la empresa principal y la web pública no se publicó. Véase [la activación del 14 de diciembre](ACTIVACION_RESPALDOS_EMPRESA_2026-12-14.md). El ensayo anterior de recuperación global es independiente; los resultados del ensayo de este formato están en [el informe del 13 de diciembre](ENSAYO_RESPALDO_EMPRESA_2026-12-13.md). Ver el procedimiento en `RECUPERACION_POR_EMPRESA.md`.

## Uso previsto

En Empresas, el botón **Respaldos** abre el historial de esa empresa. Permite solicitar una captura manual, consultar su avance y comprobar el contenido de una copia verificada. Generar requiere Super Admin activo, confirmación del costo y autenticación reciente. El navegador no descarga el paquete ni accede directamente a sus archivos.

La automatización preparada genera una copia diaria, en la primera ejecución disponible desde las 03:00 de Chile. Conserva 14 días y protege siempre la última copia verificada, incluso si supera ese plazo cuando fallan las nuevas. Los archivos sin cambios se reutilizan entre copias; la limpieza retira solamente archivos que ninguna copia conservada necesita. La limpieza de archivos puede continuar en varias ejecuciones.

## Contenido y consistencia

Incluye el documento de empresa, sus sucursales, perfiles de usuarios, clientes, equipos, OT y avances, papelera, plantillas, inventarios y movimientos, programación, contratos, vehículos, documentos SHEQ y registros asociados. Captura recursivamente las subcolecciones de los documentos propios encontrados y los archivos de sus rutas. El catálogo exacto está en `functions/respaldo-empresa-formato.js`.

Firestore se lee con una fecha de corte única y PITR habilitado. Se conservan los tipos de datos y la precisión de las fechas. Los archivos se copian por generación y se comprueban mediante tamaño y sumas de verificación; los paquetes comprimidos llevan SHA-256. Un archivo referenciado ausente impide declarar la copia verificada. Una colección nueva que tenga datos de empresa y no esté cubierta detiene la captura para revisión.

Storage no ofrece aquí una instantánea histórica coordinada con Firestore: si un archivo cambia o desaparece alrededor del corte, la captura puede quedar incompleta o fallar. Se debe resolver y repetir; no se inventa contenido anterior. Un archivo histórico que ya faltaba en el origen seguirá faltando.

No incluye contraseñas ni cuentas del servicio Firebase Authentication, configuración global, planes, correo pendiente, permisos de infraestructura, código ni reglas desplegadas. Los perfiles operativos sí se incluyen. No atribuye subcolecciones huérfanas cuyo documento padre ya no existe: requieren una auditoría independiente. No reemplaza el respaldo administrado global.

## Configuración de activación

1. Crear un bucket independiente y privado en `us-central1`, con prevención de acceso público obligatoria y acceso uniforme por IAM. No reutilizar el bucket operativo. Revisar retención, versiones y borrado reversible del bucket porque también afectan el costo y el plazo real de eliminación física.
2. Configurar `RESPALDOS_EMPRESA_BUCKET` en el servidor. Conceder a la identidad de ejecución lectura de Firestore/PITR y metadatos, listado y lectura de archivos de origen; lectura, creación y eliminación de objetos únicamente en el destino de respaldos. Evitar permisos públicos y privilegios amplios de propietario.
3. Desplegar funciones, reglas y web cuando se autorice la publicación. La programación permanece desactivada salvo que `RESPALDOS_EMPRESA_DIARIO` sea exactamente `true`.
4. Primero probar una captura manual en un entorno aislado: aislamiento entre empresas, documentos, archivos, reanudación, fallos y limpieza. Medir tiempos y costo antes de habilitar la programación.
5. Ensayar la aplicación de recuperación en el entorno aislado: mantenimiento exclusivo, copia previa, recuperación, interrupciones y reversión. El servidor devuelve `puedeAplicar: false` mientras `RECUPERACION_EMPRESA_ACTIVA` no sea exactamente `true`. Publicar la web por sí solo no habilita el reemplazo de datos.

La programación omite empresas inactivas. Se preparó localmente la [eliminación manual conjunta de datos operativos y respaldos por empresa](ELIMINACION_CONJUNTA_EMPRESA_2026-12-15.md), después del plazo de salida de 30 días, pendiente de publicación. Esa baja definitiva retira también la última copia verificada; la conservación de la última copia continúa aplicándose a la limpieza ordinaria. No hay eliminación automática por baja ni por vencimiento de prueba.

## Límites y pruebas

Primera versión: hasta 100.000 documentos y 150 MiB de documentos capturados; paquete total máximo 180 MiB; captura inicial limitada a 420 segundos. Un exceso produce error y requiere particionar la captura antes de habilitar esa empresa. Copia y comprobación de archivos se procesan por lotes, con bloqueo y reanudación; ninguna captura fallida se anuncia como utilizable.

Pruebas locales: formato, separación de empresas, referencias ausentes, idempotencia, archivos compartidos, retención, páginas y fases; reglas en emuladores; interfaz en escritorio y móvil. Se añadió el ensayo autorizado con servicios reales en un proyecto temporal, usando una muestra pequeña de datos ficticios. No sustituye una prueba de volumen ni permite prometer tiempos o costos para empresas grandes. El informe detalla también la limpieza de los recursos de pago utilizados.
