const crypto=require('node:crypto');
const fallo=(code,message)=>{throw Object.assign(new Error(message),{code});};
const idValido=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const lineasVigentes=m=>m.lineasVigentes||m.lineas;
function validarCorreccion(datos){
 if(!idValido(datos.movimientoId)||!idValido(datos.correccionId)||!Number.isSafeInteger(datos.version))fallo('invalid-argument','La corrección no es válida. Reabre el movimiento.');
 if(typeof datos.motivo!=='string'||!datos.motivo.trim()||datos.motivo.trim().length>500)fallo('invalid-argument','Indica un motivo breve para la corrección.');
 if(!Array.isArray(datos.lineas)||!datos.lineas.length||datos.lineas.length>100||new Set(datos.lineas.map(l=>l?.itemId)).size!==datos.lineas.length||datos.lineas.some(l=>!idValido(l?.itemId)||!Number.isSafeInteger(l.cantidad)||l.cantidad<0||l.cantidad>1000000))fallo('invalid-argument','Usa cantidades enteras entre 0 y 1.000.000, sin repetir repuestos.');
}
async function corregirMovimiento({tx,db,ordenRef,orden,datos,usuario,ahora,movimientos,resumir,sincronizar}){
 if(usuario.rol!=='bodeguero')fallo('permission-denied','Solo Bodega puede corregir movimientos.');
 if(!orden)fallo('not-found','La OS no existe.');
 const motivo=datos.motivo.trim(),lineas=datos.lineas.map(l=>({itemId:l.itemId,cantidad:l.cantidad})).sort((a,b)=>a.itemId.localeCompare(b.itemId));
 const huella=crypto.createHash('sha256').update(JSON.stringify({movimientoId:datos.movimientoId,lineas,motivo,version:datos.version})).digest('hex');
 const eventoId=`correccion_${datos.correccionId}`,eventoRef=db.collection(movimientos).doc(`${datos.ordenId}_${eventoId}`),movRef=db.collection(movimientos).doc(`${datos.ordenId}_${datos.movimientoId}`);
 const [eventoSnap,movSnap]=await Promise.all([tx.get(eventoRef),tx.get(movRef)]);
 const corresponde=m=>m.ordenId===datos.ordenId&&m.empresaId===usuario.empresaId&&m.sucursalId===usuario.sucursalId;
 if(eventoSnap.exists){
  const previo=eventoSnap.data();
  if(!corresponde(previo)||previo.huella!==huella||previo.registradoPor!==usuario.uid)fallo('already-exists','El identificador corresponde a otra corrección.');
  return {ok:true,repetido:true,ordenId:datos.ordenId};
 }
 if(orden.cerrada)fallo('failed-precondition','La OS está cerrada y no admite correcciones.');
 if(datos.version!==orden.version)fallo('failed-precondition','La OS cambió. Actualiza el detalle y vuelve a abrir la corrección.');
 if(!movSnap.exists||!corresponde(movSnap.data()))fallo('permission-denied','El movimiento no pertenece a esta OS y sucursal.');
 const mov=movSnap.data();
 if(!['recepcion','retiro','devolucion'].includes(mov.tipo))fallo('invalid-argument','Selecciona una recepción, un retiro o una devolución.');
 const actuales=lineasVigentes(mov);
 if(!Array.isArray(actuales)||lineas.some(l=>!actuales.some(a=>a.itemId===l.itemId)))fallo('invalid-argument','Solo puedes corregir los repuestos incluidos en el movimiento original.');
 let retiroRef,retiro,devueltas;
 if(mov.tipo==='devolucion'){
  if(!idValido(mov.retiroId)||!['utilizable','danado'].includes(mov.estadoDevolucion))fallo('failed-precondition','No se pudo verificar el retiro de origen.');
  retiroRef=db.collection(movimientos).doc(`${datos.ordenId}_${mov.retiroId}`);
  const snap=await tx.get(retiroRef);retiro=snap.data();
  if(!snap.exists||!corresponde(retiro)||retiro.tipo!=='retiro')fallo('permission-denied','El retiro de origen no corresponde a esta OS.');
  devueltas={...(retiro.cantidadesDevueltas||{})};
 }
 const items=orden.items.map(i=>({...i})),nuevas=actuales.map(l=>({...l})),cambios=[];
 for(const l of lineas){
  const anterior=actuales.find(a=>a.itemId===l.itemId),diferencia=l.cantidad-anterior.cantidad;
  if(!diferencia)continue;
  const item=items.find(i=>i.id===l.itemId);
  if(!item)fallo('failed-precondition','El repuesto ya no pertenece a esta OS.');
  const campo=mov.tipo==='recepcion'?'recibido':mov.tipo==='retiro'?'retirado':mov.estadoDevolucion==='utilizable'?'devueltoUtilizable':'devueltoDanado';
  item[campo]=(item[campo]||0)+diferencia;
  const u=item.devueltoUtilizable||0,d=item.devueltoDanado||0;
  if(![item.recibido,item.retirado,u,d].every(Number.isSafeInteger)||item.recibido<0||item.recibido>item.cantidad||item.retirado<0||u<0||d<0||u+d>item.retirado||item.recibido-item.retirado+u<0)fallo('failed-precondition','La corrección deja cantidades incompatibles con lo recibido, retirado o disponible. Revisa los movimientos relacionados.');
  if(mov.tipo==='retiro'&&(mov.cantidadesDevueltas?.[l.itemId]||0)>l.cantidad)fallo('failed-precondition','No puedes reducir un retiro por debajo de las unidades ya devueltas. Corrige primero la devolución.');
  if(retiro){
   const origen=lineasVigentes(retiro).find(a=>a.itemId===l.itemId);
   devueltas[l.itemId]=(devueltas[l.itemId]||0)+diferencia;
   if(!origen||devueltas[l.itemId]<0||devueltas[l.itemId]>origen.cantidad)fallo('failed-precondition','La devolución corregida supera las unidades retiradas.');
  }
  nuevas.find(a=>a.itemId===l.itemId).cantidad=l.cantidad;
  cambios.push({itemId:item.id,np:item.np,descripcion:item.descripcion,cantidad:diferencia,cantidadAnterior:anterior.cantidad,cantidadNueva:l.cantidad});
 }
 if(!cambios.length)fallo('invalid-argument','Modifica al menos una cantidad para guardar la corrección.');
 const responsable=usuario.nombreCompleto||usuario.nombre||'Usuario';
 sincronizar({...orden,items});
 if(retiroRef)tx.update(retiroRef,{cantidadesDevueltas:devueltas});
 tx.update(movRef,{lineasVigentes:nuevas,versionCorreccion:(mov.versionCorreccion||0)+1,ultimaCorreccion:{id:eventoId,fecha:ahora,por:usuario.uid,porNombre:responsable,motivo}});
 tx.update(ordenRef,{items,...resumir(items),tieneMovimientos:true,version:orden.version+1,fechaActualizacion:ahora,actualizadoPor:usuario.uid,
  ...(mov.tipo==='devolucion'?{devolucionesAnuladas:items.every(i=>!(i.devueltoUtilizable||0)&&!(i.devueltoDanado||0))}:{}),
  ...(orden.cierreEstado==='pendiente'?{cierreEstado:'invalidada',cierreInvalidacion:{solicitudId:orden.cierreSolicitud.id,fecha:ahora,motivo:'Corrección de cantidades',por:usuario.uid}}:{})});
 tx.set(eventoRef,{ordenId:datos.ordenId,movimientoId:eventoId,empresaId:usuario.empresaId,sucursalId:usuario.sucursalId,tipo:'correccion',movimientoOrigenId:datos.movimientoId,tipoMovimientoOriginal:mov.tipo,motivo,lineas:cambios,evidencias:[],registradoPor:usuario.uid,registradoPorNombre:responsable,fechaRegistro:ahora,huella});
 return {ok:true,ordenId:datos.ordenId,movimientoId:eventoId};
}
module.exports={validarCorreccion,corregirMovimiento,lineasVigentes};
