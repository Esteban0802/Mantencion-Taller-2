const {id,hash,validarPaquete,fail}=require('./respaldo-empresa-formato');
const {planificar,compararDocumentos}=require('./recuperacion-empresa-plan');
const LEASE=600000,ESPERA=11*60000,FINALES=new Set(['completada','cancelada','revertida']);
function crearRecuperador({db,almacen,fuente,destino,respaldos,ahora=()=>Date.now(),habilitada=false}){
 const control=e=>db.collection('recuperacionesEmpresas').doc(id(e));
 const ref=(e,s)=>control(e).collection('solicitudes').doc(id(s));
 const backup=(e,c)=>db.collection('respaldosEmpresas').doc(id(e)).collection('copias').doc(id(c));
 const publico=j=>j?({id:j.id,empresaId:j.empresaId,copiaId:j.copiaId,fechaCorte:j.fechaCorte,estado:j.estado,mensaje:j.mensaje||'',fase:j.fase||'',inicioEn:j.inicioEn,finEn:j.finEn||null,noAntesDe:j.noAntesDe,previaId:j.previaId,mutaciones:!!j.mutaciones,revision:j.revision,cursor:j.cursor||0,total:j.total||0,reversion:!!j.reversion}):null;
 async function estado(e){const c=await control(e).get();return c.data()?.solicitudId?publico((await ref(e,c.data().solicitudId).get()).data()):null;}
 async function paquete(e,c){const snap=await backup(e,c).get(),b=snap.data();if(!b||b.empresaId!==e||b.estado!=='verificado')fail('failed-precondition','El respaldo seleccionado no está verificado.');const p=await almacen.leer(e,c,b.sha256);if(validarPaquete(p,e).faltantes.length)fail('failed-precondition','El respaldo tiene archivos faltantes.');return{p,b};}
 async function solicitar(e,s,datos,usuario){
  id(e);id(s);id(datos.copiaId);
  if(!habilitada)fail('failed-precondition','La recuperación por empresa aún no está habilitada en este servidor.');
  if(datos.confirmacion!=='RECUPERAR '+e||datos.aceptaReemplazo!==true||typeof datos.motivo!=='string'||datos.motivo.trim().length<10||datos.motivo.length>1000)fail('invalid-argument','Confirma la empresa, el reemplazo de datos y un motivo de al menos 10 caracteres.');
  // El mismo identificador devuelve la solicitud previa, incluso si se perdió la respuesta.
  const old=await ref(e,s).get();if(old.exists){if(old.data().copiaId!==datos.copiaId)fail('already-exists','La solicitud ya corresponde a otra copia.');return publico(old.data());}
  await fuente.validarConfiguracion?.();
  const {p,b}=await paquete(e,datos.copiaId);if(datos.sha256!==b.sha256)fail('failed-precondition','Vuelve a revisar el respaldo antes de confirmar.');
  await db.runTransaction(async tx=>{
   const [lock,capture,company,prev,selected]=await Promise.all([tx.get(control(e)),tx.get(db.collection('respaldosEmpresas').doc(e)),tx.get(db.collection('empresas').doc(e)),tx.get(ref(e,s)),tx.get(backup(e,datos.copiaId))]);
   if(prev.exists)return;
   if(!company.exists||lock.data()?.bloqueada||capture.data()?.activa||(capture.data()?.mantenimiento&&capture.data()?.mantenimientoHasta>ahora()))fail('failed-precondition','La empresa no existe o tiene otra operación en curso.');
   if(selected.data()?.estado!=='verificado'||selected.data()?.sha256!==b.sha256)fail('failed-precondition','El respaldo cambió antes de confirmar.');
   tx.set(control(e),{...(lock.data()||{}),bloqueada:true,solicitudId:s,inicioEn:ahora()});
   tx.set(ref(e,s),{id:s,empresaId:e,copiaId:datos.copiaId,sha256:b.sha256,fechaCorte:p.fechaCorte,inicioEn:ahora(),noAntesDe:ahora()+ESPERA,estado:'esperando',revision:1,leaseHasta:0,previaId:'previa-'+hash(s).slice(0,32),solicitadoPor:usuario.uid,motivo:datos.motivo.trim(),mutaciones:false,cursor:0});
  });return estado(e);
 }
 async function cambiar(e,s,lease,datos){
  await db.runTransaction(async tx=>{const [snap,lock]=await Promise.all([tx.get(ref(e,s)),tx.get(control(e))]);const j=snap.data();if(j?.lease!==lease||lock.data()?.solicitudId!==s||!lock.data()?.bloqueada)fail('aborted','Otro proceso controla esta recuperación.');
   tx.update(ref(e,s),{...datos,lease:null,leaseHasta:0,intentosPaso:0,revision:j.revision+1,actualizadoEn:ahora()});
   if(FINALES.has(datos.estado))tx.update(control(e),{bloqueada:false,finEn:datos.finEn,restauradaHasta:datos.finEn});
  });
 }
 async function procesar(e,s){
  const lease=hash(String(ahora())+Math.random());
  const j=await db.runTransaction(async tx=>{const [snap,lock]=await Promise.all([tx.get(ref(e,s)),tx.get(control(e))]);const v=snap.data();
   if(!v||FINALES.has(v.estado)||v.estado==='error'||v.leaseHasta>ahora()||(['esperando','cancelando'].includes(v.estado)&&v.noAntesDe>ahora()))return null;
   if(v.empresaId!==e||lock.data()?.solicitudId!==s||!lock.data()?.bloqueada)fail('permission-denied','No coincide el control de empresa.');
   tx.update(ref(e,s),{lease,leaseHasta:ahora()+LEASE,intentosPaso:(v.intentosPaso||0)+1});return v;
  });if(!j)return{omitido:true};
  try{
   if((j.intentosPaso||0)>=3)fail('resource-exhausted','Esta etapa se interrumpió varias veces sin confirmar un avance. Revisa la causa antes de reanudar.');
   if(j.estado==='cancelando'){
    if(!j.planCancelacion){
      const actual=await fuente.capturar(e,new Date(ahora()).toISOString()),plan=planificar(actual,actual);
      await cambiar(e,s,lease,{estado:'cancelando',planCancelacion:await almacen.guardarEstado(e,s,plan),cursor:0,total:plan.documentos.filter(d=>d.ruta==='empresas/'+e||d.ruta.includes('/reservasAlmacenamiento/')||(/^sucursales\/[^/]+$/.test(d.ruta)&&d.campos.contrato)).length});
    }else{
      const plan=await almacen.leerEstado(e,j.planCancelacion),docs=plan.documentos.filter(d=>d.ruta==='empresas/'+e||d.ruta.includes('/reservasAlmacenamiento/')||(/^sucursales\/[^/]+$/.test(d.ruta)&&d.campos.contrato)),lote=docs.slice(j.cursor,j.cursor+25);
      await destino.lote(e,lote.map(documento=>({documento,borrar:false})));
      const cursor=j.cursor+lote.length;
      if(cursor<docs.length)await cambiar(e,s,lease,{estado:'cancelando',cursor});
      else{compararDocumentos(plan,await fuente.capturar(e,new Date(ahora()).toISOString()));await cambiar(e,s,lease,{estado:'cancelada',finEn:ahora(),mensaje:'Cancelación finalizada. Se conservaron los trabajos y se comprobó el uso de archivos.'});}
    }
   }else if(j.estado==='esperando'){
    await respaldos.solicitar(e,j.previaId,{uid:j.solicitadoPor},'previa_recuperacion');
    await cambiar(e,s,lease,{estado:'protegiendo',cursor:0});
   }else if(j.estado==='protegiendo'){
    const b=(await backup(e,j.previaId).get()).data();
    if(['error','incompleto','vencido'].includes(b?.estado))fail('failed-precondition','La copia de seguridad previa no pudo verificarse. No se han reemplazado datos.');
    if(b?.estado!=='verificado'){await cambiar(e,s,lease,{estado:'protegiendo',esperandoCopia:true});return estado(e);}
    await cambiar(e,s,lease,{estado:'comprobando',cursor:0,esperandoCopia:false});
   }else if(j.estado==='comprobando'){
    const {p}=await paquete(e,j.copiaId),lote=p.archivos.slice(j.cursor,j.cursor+50);
    for(let i=0;i<lote.length;i+=5)await Promise.all(lote.slice(i,i+5).map(f=>almacen.verificar(e,f)));
    const cursor=j.cursor+lote.length;await cambiar(e,s,lease,{estado:cursor<p.archivos.length?'comprobando':'planificando',cursor:cursor<p.archivos.length?cursor:0,total:p.archivos.length});
   }else if(j.estado==='planificando'){
    const {p}=await paquete(e,j.copiaId),prev=(await paquete(e,j.previaId)).p;
    const actual=j.reversion?await fuente.capturar(e,new Date(ahora()).toISOString()):prev;
    const plan=planificar(p,actual);
    if(j.reversion&&j.plan){
      const anterior=await almacen.leerEstado(e,j.plan),conservar=new Set(p.archivos.map(f=>f.nombre)),retirados=new Set(plan.retirar.map(f=>f.nombre));
      const extras=anterior.archivos.filter(f=>!conservar.has(f.nombre)&&!retirados.has(f.nombre));
      plan.retirar.push(...await destino.archivosActuales(extras.map(f=>f.nombre)));
    }
    const descriptor=await almacen.guardarEstado(e,s,plan);
    await cambiar(e,s,lease,{estado:'ambito',plan:descriptor,cursor:0,total:plan.documentos.length});
   }else{
    const plan=await almacen.leerEstado(e,j.plan);if(plan.empresaId!==e)fail('permission-denied','Plan de otra empresa.');
    if(j.estado==='ambito'){
     await destino.validarAmbito(e,plan.documentos.slice(j.cursor,j.cursor+50));
     const cursor=j.cursor+50;await cambiar(e,s,lease,{estado:cursor<plan.documentos.length?'ambito':'usuarios',cursor:cursor<plan.documentos.length?cursor:0,total:plan.documentos.filter(d=>/^usuarios\/[^/]+$/.test(d.ruta)).length});
    }else if(j.estado==='usuarios'){
     const usuarios=plan.documentos.filter(d=>/^usuarios\/[^/]+$/.test(d.ruta));await destino.validarUsuarios(usuarios.slice(j.cursor,j.cursor+50));
     const cursor=j.cursor+50;await cambiar(e,s,lease,{estado:cursor<usuarios.length?'usuarios':'reclamando',cursor:cursor<usuarios.length?cursor:0,total:plan.documentos.filter(d=>d.ruta.split('/').length===2).length});
    }else if(j.estado==='reclamando'){
     // Ocupar primero los identificadores propios evita copiar archivos de OT a un ID libre
     // que otra empresa pudiera crear simultáneamente. Las precondiciones evitan sobrescribirla.
     const raices=plan.documentos.filter(d=>d.ruta.split('/').length===2),lote=raices.slice(j.cursor,j.cursor+5);
     await marcarMutaciones(e,s,lease);await destino.lote(e,lote.map(documento=>({documento,borrar:false})));
     const cursor=j.cursor+lote.length;await cambiar(e,s,lease,{estado:cursor<raices.length?'reclamando':'archivos',cursor:cursor<raices.length?cursor:0,total:plan.archivos.length});
    }else if(j.estado==='archivos'){
     // Marcar antes de la primera escritura: una respuesta de red perdida también cuenta como cambio.
     await marcarMutaciones(e,s,lease);
     const lote=plan.archivos.slice(j.cursor,j.cursor+25);for(let i=0;i<lote.length;i+=5)await Promise.all(lote.slice(i,i+5).map(f=>destino.restaurarArchivo(e,s,f)));
     const cursor=j.cursor+lote.length;await cambiar(e,s,lease,{estado:cursor<plan.archivos.length?'archivos':'borrando',cursor:cursor<plan.archivos.length?cursor:0,total:plan.borrar.length});
    }else if(j.estado==='borrando'||j.estado==='escribiendo'){
     const borrar=j.estado==='borrando',docs=borrar?plan.borrar:plan.documentos,lote=[];let bytes=0;
     for(const d of docs.slice(j.cursor,j.cursor+25)){const size=Buffer.byteLength(JSON.stringify(d));if(lote.length&&bytes+size>6*1024**2)break;lote.push(d);bytes+=size;}
     await marcarMutaciones(e,s,lease);await destino.lote(e,lote.map(documento=>({documento,borrar})));
     const cursor=j.cursor+lote.length,siguiente=borrar?'escribiendo':'retirando';await cambiar(e,s,lease,{estado:cursor<docs.length?j.estado:siguiente,cursor:cursor<docs.length?cursor:0,total:cursor<docs.length?docs.length:(borrar?plan.documentos.length:plan.retirar.length)});
    }else if(j.estado==='retirando'){
     const lote=plan.retirar.slice(j.cursor,j.cursor+25);await Promise.all(lote.map(f=>destino.retirarArchivo(f)));
     const cursor=j.cursor+lote.length;await cambiar(e,s,lease,{estado:cursor<plan.retirar.length?'retirando':'validando',cursor:cursor<plan.retirar.length?cursor:0,total:plan.documentos.length});
    }else if(j.estado==='validando'){
     const actual=await fuente.capturar(e,new Date(ahora()).toISOString());compararDocumentos(plan,actual);
     await cambiar(e,s,lease,{estado:j.reversion?'revertida':'completada',finEn:ahora(),mensaje:'Datos y archivos comprobados. Mantenimiento de recuperación finalizado.'});
    }else fail('failed-precondition','Fase de recuperación desconocida.');
   }
  }catch(error){if(error.code==='aborted')throw error;await cambiar(e,s,lease,{estado:'error',fase:j.estado,mensaje:String(error.message||'La recuperación requiere revisión.').slice(0,1000)});}
  return estado(e);
 }
 async function marcarMutaciones(e,s,lease){await db.runTransaction(async tx=>{const snap=await tx.get(ref(e,s));if(snap.data()?.lease!==lease)fail('aborted','Otro proceso continúa.');tx.update(ref(e,s),{mutaciones:true});});}
 async function continuar(e,s){
  await db.runTransaction(async tx=>{const [snap,c]=await Promise.all([tx.get(ref(e,s)),tx.get(control(e))]);const j=snap.data();if(!j||c.data()?.solicitudId!==s||!c.data()?.bloqueada)fail('failed-precondition','No hay recuperación pendiente.');if(j.leaseHasta>ahora())fail('failed-precondition','El servidor ya está procesando esta recuperación.');tx.update(ref(e,s),{estado:j.estado==='error'?j.fase:j.estado,mensaje:'',revision:j.revision+1});});return estado(e);
 }
 async function cancelar(e,s){await db.runTransaction(async tx=>{const [snap,c]=await Promise.all([tx.get(ref(e,s)),tx.get(control(e))]);const j=snap.data();if(!j||c.data()?.solicitudId!==s||!c.data()?.bloqueada||j.mutaciones||j.leaseHasta>ahora())fail('failed-precondition','No se puede cancelar: ya hubo cambios o el servidor está trabajando.');tx.update(ref(e,s),{estado:'cancelando',mensaje:'Cancelación solicitada. Se comprobarán los contadores antes de liberar el mantenimiento.',revision:j.revision+1});});return estado(e);}
 async function revertir(e,s){
  const j=(await ref(e,s).get()).data();if(!j||!j.mutaciones||j.estado!=='error')fail('failed-precondition','Solo se puede revertir una recuperación interrumpida después de realizar cambios.');
  const {b,p}=await paquete(e,j.previaId);
  await db.runTransaction(async tx=>{const [snap,c]=await Promise.all([tx.get(ref(e,s)),tx.get(control(e))]);const v=snap.data();if(v.estado!=='error'||v.leaseHasta>ahora()||c.data()?.solicitudId!==s||!c.data()?.bloqueada)fail('failed-precondition','La recuperación cambió de estado.');tx.update(ref(e,s),{objetivoOriginal:v.objetivoOriginal||v.copiaId,copiaId:v.previaId,sha256:b.sha256,fechaCorte:p.fechaCorte,reversion:true,estado:'comprobando',cursor:0,mensaje:'',revision:v.revision+1});});return estado(e);
 }
 return{estado,solicitar,procesar,continuar,cancelar,revertir};
}
module.exports={crearRecuperador,ESPERA};
