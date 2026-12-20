# Recuperación y respaldos diarios — 14 de diciembre de 2026

Estado: **recuperación y respaldos diarios habilitados y configuración comprobada**. Proyecto `overtrack-42387`; web pública sin publicar. No se ha solicitado ni aplicado ninguna recuperación.

El usuario autorizó habilitar la recuperación desde Super Admin y las copias diarias con conservación de 14 días. El primer respaldo manual ya había terminado verificado con 335 registros y 69 archivos.

## Preparación

Se comprobó que las 41 funciones de la primera etapa estuvieran activas, que el almacenamiento no tuviera miembros públicos y que los archivos de servidor coincidieran exactamente con los del despliegue probado. No se modificó lógica de aplicación; esta etapa cambia configuración y publica la tarea diaria existente.

Se actualizan primero los tres procesos internos y después la función de administración y la tarea diaria. La opción de recuperación permanece cerrada durante la primera etapa.

## Funcionamiento previsto

- `RECUPERACION_EMPRESA_ACTIVA=true`: permite solicitar una recuperación desde la pantalla con motivo, frase exacta y confirmación reciente de identidad. Activar esta opción no aplica una copia por sí solo.
- `RESPALDOS_EMPRESA_DIARIO=true`: habilita la tarea de copias. Revisa cada 30 minutos en `America/Santiago`, genera como máximo una copia diaria por empresa activa desde las 03:00 y continúa las capturas pendientes. Una activación después de las 03:00 puede generar la primera copia de ese mismo día, sin esperar a la madrugada siguiente.
- Conserva 14 días y protege siempre la última copia verificada. Reutiliza archivos sin cambios; retira los que ya no necesita ninguna copia conservada.
- La continuidad de recuperaciones revisa cada cinco minutos. Solo procesa solicitudes existentes; no inicia recuperaciones por su cuenta.

## Resultado comprobado

Las cinco funciones figuran `ACTIVE`, con el bucket privado correcto y ambas opciones en `true`. Las dos tareas figuran `ENABLED`, en `America/Santiago`, con revisión cada 30 minutos para copias y cada cinco minutos para continuidad de recuperaciones.

Se solicitó una ejecución inmediata de la tarea diaria como comprobación; no se esperó al siguiente horario regular. Su registro de ejecución terminó sin código de error. La copia `diario-2026-12-14`, de origen `diario`, terminó **verificada: 335 documentos, 69 archivos copiados y comprobados, cero faltantes y sin mensaje de error**. La copia manual anterior permanece verificada. No hay empresas bloqueadas por recuperación.

Se conservó la configuración habilitada en `functions/.env.overtrack-42387`, excluido de Git, para próximos despliegues locales. No se modificó lógica ni se repitieron pruebas de volumen: el código coincide con el validado en la etapa anterior (373 pruebas unitarias, 210 de reglas y ensayo de recuperación aislado). Esta comprobación adicional valida la ejecución real de la tarea diaria.

No se publicó Hosting, no se hizo commit/push y no se reemplazaron datos operativos de la empresa. La recuperación se habilitó como opción protegida; solo comenzará cuando el Super Admin solicite explícitamente una copia con las confirmaciones correspondientes.
