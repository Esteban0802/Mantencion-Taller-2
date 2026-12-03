const fallo=(code,message)=>{throw Object.assign(new Error(message),{code});};
const texto=v=>typeof v==='string'?v.trim().slice(0,500):'';
const nombre=u=>u.nombreCompleto||u.nombre||'Usuario';
const ACCIONES=['solicitarCierre','aprobarCierre','rechazarCierre'];
function puedeSolicitarCierre(o){
 return Boolean(o?.items?.length && o.items.every(i=>Number.isSafeInteger(i.cantidad)&&i.cantidad>0&&i.recibido===i.cantidad&&i.retirado===i.recibido&&!(i.devueltoUtilizable||0)&&!(i.devueltoDanado||0)) && (!o.ultimaDevolucion || o.devolucionesAnuladas===true));
}
async function gestionarCierre({tx,db,ordenRef,orden,datos,usuario,ahora,coleccionMovimientos="inventarioServicioMovimientos",rolAprobador="planificador"}){
 const solicitar=datos.accion==='solicitarCierre';
 if(usuario.rol!==(solicitar?'bodeguero':rolAprobador))fallo('permission-denied','Este perfil no puede resolver esta solicitud.');
 if(!orden)fallo('not-found','La OS no existe.');
 if(typeof datos.solicitudId!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(datos.solicitudId))fallo('invalid-argument','La solicitud no es válida.');
 if(solicitar&&datos.confirmacionRetiro!==true)fallo('invalid-argument','Confirma que todos los repuestos fueron retirados.');
 const observacion=texto(datos.observacion);
 if(!observacion)fallo('invalid-argument','Agrega una observación o motivo.');
 const previo=orden.cierreSolicitud;
 const tipo=solicitar?'cierre_solicitado':datos.accion==='aprobarCierre'?'cierre_aprobado':'cierre_rechazado';
 const movimientoId=`${tipo}_${datos.solicitudId}`;
 const eventoRef=db.collection(coleccionMovimientos).doc(`${datos.ordenId}_${movimientoId}`);
 const historial=await tx.get(db.collection(coleccionMovimientos).doc(`${datos.ordenId}_cierre_solicitado_${datos.solicitudId}`));
 const evento=solicitar?historial:await tx.get(eventoRef);
 if(evento.exists&&(evento.data().ordenId!==datos.ordenId||evento.data().empresaId!==usuario.empresaId||evento.data().sucursalId!==usuario.sucursalId))fallo('permission-denied','El identificador de historial ya pertenece a otra orden.');
 if(solicitar&&historial.exists&&previo?.id!==datos.solicitudId)fallo('already-exists','Ese identificador ya se utilizó en otra solicitud.');
 if(solicitar){
  if(previo?.id===datos.solicitudId){
   if(previo.solicitadoPor!==usuario.uid||previo.observacion!==observacion)fallo('already-exists','El identificador corresponde a otra solicitud.');
   return {ok:true,repetido:true};
  }
  if(orden.cerrada||orden.cierreEstado==='pendiente')fallo('failed-precondition','La OS ya está cerrada o tiene una solicitud pendiente.');
  if(!puedeSolicitarCierre(orden))fallo('failed-precondition','Debe recibirse y retirarse todo lo esperado, sin devoluciones de ningún tipo.');
  tx.update(ordenRef,{cierreEstado:'pendiente',cierreResolucion:null,cierreInvalidacion:null,cierreSolicitud:{id:datos.solicitudId,solicitadoPor:usuario.uid,solicitadoPorNombre:nombre(usuario),fecha:ahora,observacion},version:orden.version+1,fechaActualizacion:ahora});
 }else{
  if(!previo||previo.id!==datos.solicitudId)fallo('failed-precondition','La solicitud cambió. Actualiza la OS.');
  const resolucion=orden.cierreResolucion;
  if(resolucion?.solicitudId===datos.solicitudId){
   if(resolucion.por===usuario.uid&&resolucion.accion===datos.accion&&resolucion.observacion===observacion&& (datos.accion!=='aprobarCierre'||datos.confirmacionExterna===true))return {ok:true,repetido:true};
   fallo('failed-precondition','Otro responsable ya resolvió esta solicitud.');
  }
  if(orden.cierreEstado!=='pendiente')fallo('failed-precondition','La solicitud ya no está pendiente.');
  const aprobar=datos.accion==='aprobarCierre';
  if(aprobar&&(!puedeSolicitarCierre(orden)||datos.confirmacionExterna!==true))fallo('failed-precondition','Confirma la verificación externa del trabajo y revisa que no existan devoluciones.');
  tx.update(ordenRef,{cierreEstado:aprobar?'aprobado':'rechazado',cerrada:aprobar,estado:aprobar?'Cerrada':orden.estado,cierreResolucion:{solicitudId:datos.solicitudId,accion:datos.accion,por:usuario.uid,porNombre:nombre(usuario),fecha:ahora,observacion,confirmacionExterna:aprobar},version:orden.version+1,fechaActualizacion:ahora});
 }
 tx.set(eventoRef,{ordenId:datos.ordenId,movimientoId,empresaId:usuario.empresaId,sucursalId:usuario.sucursalId,tipo,solicitudId:datos.solicitudId,observacion,confirmacionExterna:datos.accion==='aprobarCierre',registradoPor:usuario.uid,registradoPorNombre:nombre(usuario),fechaRegistro:ahora,lineas:[],evidencias:[]});
 return {ok:true};
}
module.exports={ACCIONES,puedeSolicitarCierre,gestionarCierre};
