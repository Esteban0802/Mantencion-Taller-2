# Advertencias SHEQ por faena en Programación

Implementación local del 11 de diciembre de 2026. Pendiente de publicación al finalizar la sesión, según instrucción del propietario. No se realizaron push ni despliegues.

El Planificador puede seleccionar opcionalmente un contrato/faena SHEQ al crear o editar una asignación. El vínculo se conserva en `sheqContratoId`, separado del indicador de modalidad `contrato` y del texto libre de cliente. Las asignaciones anteriores no se vinculan por coincidencias de nombre.

Se reutiliza la evaluación de la matriz SHEQ para trabajadores, supervisor, asesor SHEQ y vehículo seleccionados, usando la fecha de asignación. Se advierten requisitos faltantes, pendientes/rechazados, observados y vencimientos. Documentos generales pueden satisfacer requisitos y los específicos de otro contrato no. Sin faena se mantiene la revisión general de documentos existentes. Una faena sin requisitos o ya no disponible se informa como no evaluable cuando corresponde; no se presume acreditación.

Las advertencias no agregan restricciones al guardado o publicación. Permanecen las validaciones operativas anteriores (roles, ausencias, fechas y conflictos). Los contratos se consultan en paralelo con documentos y vehículos, con filtros de empresa y sucursal existentes; no se consulta por cada cambio de selección. No se modificaron reglas de Firebase.

Verificación: 306 pruebas de lógica aprobadas; ensayo de interfaz con datos ficticios en 1440 y 390 px comprobó requisitos faltantes de persona y vehículo, guardado/publicación habilitados, revisión general sin faena y referencia histórica no disponible. Construcción de producción correcta. No se generaron datos de prueba en producción.
