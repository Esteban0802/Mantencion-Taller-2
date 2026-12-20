# Ensayo aislado de respaldo y recuperación por empresa

Estado: preparado, pendiente de autorización para crear recursos en la nube y habilitar facturación por uso. Ningún recurso se ha creado como parte de este plan.

## Comprobaciones previas

- El proyecto anterior `vectaria-pruebas` permanece en `DELETE_REQUESTED`, con facturación desactivada, según consulta de solo lectura del 13 de diciembre de 2026.
- Las 369 pruebas locales de lógica pasan nuevamente.
- El proyecto principal `overtrack-42387` no será destino de despliegues, escrituras, copias ni recuperaciones durante este ensayo.

## Entorno propuesto

Crear un proyecto temporal nuevo, con nombre previsto `vectaria-ensayo-20261213` sujeto a disponibilidad. Usar dos empresas ficticias, una sucursal por empresa y cuentas de prueba sin correos enviados. Preparar una muestra pequeña de registros y archivos nuevos; no copiar datos reales de clientes ni credenciales de producción.

Configurar Firestore con PITR, un bucket operativo y otro privado de respaldo, Authentication y las funciones necesarias en la misma región prevista por el código. Publicar exclusivamente la web de ensayo para comprobar la operación desde Super Admin. Mantener las copias diarias desactivadas; habilitar solamente la continuidad necesaria para completar las recuperaciones de prueba. Registrar cada recurso creado para su limpieza posterior.

## Casos y criterios de aceptación

1. Crear datos en OT e historial, SHEQ, programación, inventario de Servicio y Taller; cargar evidencias ficticias. Registrar el contenido y las sumas de verificación de archivos de las dos empresas.
2. Generar y verificar un respaldo de la empresa A mediante el servicio real. Comprobar que no incluya documentos ni archivos de B.
3. Cambiar estados, avances y documentos de A, crear registros y archivos posteriores y cambiar sus condiciones comerciales. Conservar una referencia del estado anterior a la recuperación.
4. Solicitar recuperación desde Super Admin con motivo y autenticación reciente. Comprobar mantenimiento, rechazo de escrituras operativas y funcionamiento de la empresa B.
5. Esperar la pausa de seguridad real, verificar la copia previa y comprobar que el proceso avance con la ventana cerrada.
6. Comparar los registros recuperados, archivos y enlaces con el respaldo elegido. Comprobar retiro de datos posteriores, conservación de condiciones comerciales vigentes y ausencia de cambios en B.
7. Ensayar cancelación previa al reemplazo, archivo ausente, interrupción controlada, reanudación y reversión. No liberar mantenimiento manualmente para forzar resultados. Comprobar eventos retrasados y contadores de almacenamiento.
8. Verificar limpieza de copias y archivos compartidos con fechas controladas exclusivamente en los registros ficticios del ensayo, sin cambiar los plazos ni el reloj del proyecto principal.

La prueba se considera aprobada solamente después de comprobar los resultados de los servicios reales. Si aparece un fallo, conservar evidencia y corregir localmente antes de repetir el caso afectado. No habilitar recuperación en producción como consecuencia automática del ensayo.

## Costos y cierre

Este ensayo requiere recursos de Google Cloud con facturación por uso. No se promete costo cero ni un tope automático mediante alertas. Se usarán muestras pequeñas, escalado limitado y automatizaciones mínimas.

Al finalizar, retirar Hosting, funciones y tareas, archivos y buckets temporales, base de datos y cuentas ficticias según lo permita cada servicio; desvincular facturación y solicitar eliminación del proyecto temporal. Verificar el resultado y documentar cualquier recurso o retención que impida eliminación inmediata. La limpieza no debe tocar el proyecto principal ni los respaldos reales. Conservar únicamente el informe y evidencias locales sin contraseñas.
