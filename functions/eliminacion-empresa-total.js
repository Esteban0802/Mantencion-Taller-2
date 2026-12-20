const crypto=require('node:crypto');
const {id,COLECCIONES,EXCLUIDAS,fail}=require('./respaldo-empresa-formato');
const RETIRAR=[...COLECCIONES,'mail','eventosStorage','limpiezasEvidencias','limpiezasSheq','limpiezasVehiculosSheq','limpiezasIdentidad'];
const ESPERA=11*60000,LEASE=10*60000;
const digest=v=>crypto.createHash('sha256').update(v).digest('hex');
async function politica(bucket,aceptaBorradoReversible=false){
 const [m]=await bucket.getMetadata();
 if((Number(m.softDeletePolicy?.retentionDurationSeconds||0)>0&&!aceptaBorradoReversible)||Number(m.retentionPolicy?.retentionPeriod||0)>0)fail('failed-precondition','El almacenamiento conserva objetos borrados por una política de retención o borrado reversible. Revisa esa política antes de confirmar una eliminación total; no se modificó automáticamente.');
 return Number(m.softDeletePolicy?.retentionDurationSeconds||0);
}
async function vaciarPrefijo(bucket,prefix,max=1000){
 let borrados=0;
 // Se consulta desde el principio tras cada lote: también se retiran versiones anteriores.
 while(borrados<max){
  const [files]=await bucket.getFiles({prefix,versions:true,autoPaginate:false,maxResults:Math.min(100,max-borrados)});
  if(!files.length)return true;
  for(const f of files)if(!f.name.startsWith(prefix)||!/^\d+$/.test(String(f.metadata?.generation||'')))fail('failed-precondition','No se pudo comprobar el ámbito y la versión de un archivo.');
  for(let i=0;i<files.length;i+=10)await Promise.all(files.slice(i,i+10).map(f=>bucket.file(f.name,{generation:String(f.metadata.generation)}).delete({ignoreNotFound:true})));
  borrados+=files.length;
 }
 const [resto]=await bucket.getFiles({prefix,versions:true,autoPaginate:false,maxResults:1});return resto.length===0;
}
async function eliminar({db,origen,respaldos,empresaId,confirmacion,aceptaRespaldos,aceptaBorradoReversible=false,inmediata=false,confirmacionInmediata="",uid,documentosDeEmpresa,eliminarCuentas,ahora=()=>Date.now()}){
 id(empresaId);if(inmediata===true&&confirmacionInmediata!=='ELIMINAR SIN PLAZO '+confirmacion)fail('invalid-argument','Confirma expresamente la eliminación sin el plazo de exportación.');if(aceptaRespaldos!==true)fail('invalid-argument','Confirma expresamente la eliminación de datos operativos y respaldos.');
 if(!respaldos?.name||respaldos.name===origen.name)fail('failed-precondition','Configura el almacenamiento privado de respaldos antes de eliminar la empresa.');
 const conservacionArchivosSegundos=await politica(origen,aceptaBorradoReversible===true);await politica(respaldos);
 if(db.listCollections){const conocidas=new Set(['empresas',...RETIRAR,...EXCLUIDAS]);for(const c of await db.listCollections())if(!conocidas.has(c.id)&&(await c.where('empresaId','==',empresaId).limit(1).get()).docs.length)fail('failed-precondition','Hay una colección de empresa pendiente de incorporar a la eliminación: '+c.id);}
 const empresa=db.collection('empresas').doc(empresaId),control=db.collection('recuperacionesEmpresas').doc(empresaId),backup=db.collection('respaldosEmpresas').doc(empresaId),lease=crypto.randomUUID();
 let tomado=false;
 try{
  const trabajo=await db.runTransaction(async tx=>{
   const [es,rs,bs]=await Promise.all([tx.get(empresa),tx.get(control),tx.get(backup)]),e=es.data(),r=rs.data(),b=bs.data();
   const anterior=r?.tipoBloqueo==='eliminacion_total'?r.eliminacionTotal:null;
   if(anterior?.completada){if(anterior.confirmacionHash!==digest(confirmacion))fail('failed-precondition','La confirmación no coincide.');return anterior;}
   if(!e&&!anterior)fail('not-found','La empresa no existe.');
   if((e?.nombre?digest(String(e.nombre).trim()):anterior?.confirmacionHash)!==digest(confirmacion))fail('failed-precondition','El nombre no coincide con la empresa.');
   if(e&&inmediata!==true&&anterior?.inmediata!==true){const limite=Date.parse(e.cancelacion?.fechaLimiteExportacion||'');if(!['periodo_exportacion','cancelacion_solicitada','pendiente_eliminacion','cancelada'].includes(e.suscripcion?.estado)||!e.cancelacion?.eliminacionManual||!Number.isFinite(limite)||limite>ahora())fail('failed-precondition','Primero deben finalizar los 30 días de salida registrados de esta empresa.');}
   if(r?.bloqueada&&!anterior)fail('failed-precondition','La empresa tiene una recuperación en curso.');
   if(anterior?.leaseHasta>ahora())fail('failed-precondition','La eliminación ya está trabajando. Actualiza más tarde antes de reintentar.');
   if(b?.mantenimiento&&b.mantenimientoHasta>ahora()&&!b.eliminando)fail('failed-precondition','Espera a que termine la limpieza de respaldos.');
   const captura=b?.activa?await tx.get(backup.collection('copias').doc(b.activa)):null;
   if(captura?.data()?.leaseHasta>ahora())fail('failed-precondition','Espera a que termine la captura de respaldo en curso.');
   const j={...(anterior||{inicioEn:ahora(),esperarHasta:ahora()+ESPERA,confirmacionHash:digest(confirmacion),usuarioId:uid,inmediata:inmediata===true,completada:false}),lease,leaseHasta:ahora()+LEASE};
   tx.set(control,{bloqueada:true,tipoBloqueo:'eliminacion_total',eliminacionTotal:j});
   tx.set(backup,{...(b||{}),eliminando:true,mantenimiento:true});return j;
  });
  if(trabajo.completada)return{ok:true,empresaId,repetido:true};tomado=true;
  const guardar=async cambio=>db.runTransaction(async tx=>{const s=await tx.get(control);if(s.data()?.eliminacionTotal?.lease!==lease)fail('aborted','Otro proceso está continuando esta eliminación.');tx.update(control,{eliminacionTotal:{...s.data().eliminacionTotal,...cambio},...(cambio.completada?{bloqueada:false}:{})});});
  if(trabajo.esperarHasta>ahora())return{ok:false,pendiente:true,fase:'espera',reintentarDesde:trabajo.esperarHasta,mensaje:'La empresa quedó bloqueada para eliminar. Espera al menos 11 minutos y vuelve a pulsar Eliminar para continuar.'};
  const asociados={};for(const c of RETIRAR)asociados[c]=await documentosDeEmpresa(c,empresaId);
  if(asociados.usuarios.some(d=>d.id===uid||d.data().rol==='super_admin'))fail('failed-precondition','Hay un perfil Super Admin atribuido a la empresa. Corrige su pertenencia antes de eliminar.');
  const prefijos=[`empresas/${empresaId}/`,`exportaciones/${empresaId}/`,...[...new Set([...asociados.ots,...asociados.otsPapelera,...asociados.otsEliminadas].map(d=>`ots/${id(d.id)}/`))].sort()];
  if(!trabajo.archivosOperativosRetirados){let cursor=trabajo.cursorArchivos||0;const fin=Math.min(prefijos.length,cursor+100);for(;cursor<fin;cursor++){if(!await vaciarPrefijo(origen,prefijos[cursor]))return{ok:false,pendiente:true,fase:'archivos',mensaje:'Continúa la retirada de archivos. Vuelve a pulsar Eliminar para completar los siguientes lotes.'};await guardar({cursorArchivos:cursor+1});}if(cursor<prefijos.length)return{ok:false,pendiente:true,fase:'archivos',mensaje:'Lote de archivos completado. Vuelve a pulsar Eliminar para continuar desde el siguiente lote.'};await guardar({archivosOperativosRetirados:true});}
  if(!trabajo.respaldosRetirados){if(!await vaciarPrefijo(respaldos,`empresas/${empresaId}/`))return{ok:false,pendiente:true,fase:'respaldos',mensaje:'Continúa la retirada de respaldos. Vuelve a pulsar Eliminar para completar los siguientes lotes.'};await guardar({respaldosRetirados:true});}
  // Los registros padre se conservan hasta verificar la retirada de todos los archivos.
  await eliminarCuentas(asociados.usuarios);
  for(const c of RETIRAR)for(const d of asociados[c])await db.recursiveDelete(d.ref);
  for(const c of RETIRAR)if((await documentosDeEmpresa(c,empresaId)).length)fail('failed-precondition','Todavía quedan registros operativos. Reintenta antes de dar por terminada la eliminación.');
  await db.recursiveDelete(backup);
  const hijos=await control.listCollections();for(const c of hijos)await db.recursiveDelete(c);
  await db.recursiveDelete(empresa);
  if((await empresa.get()).exists||(await backup.get()).exists)fail('failed-precondition','No se pudo verificar la retirada de los registros de empresa y respaldos.');
  await guardar({completada:true,finEn:ahora(),lease:null,leaseHasta:0});
  return{ok:true,empresaId,respaldosEliminados:true,conservacionArchivosSegundos,eliminados:Object.fromEntries(['usuarios','sucursales','clientes','equipos','ots'].map(c=>[c,asociados[c].length]))};
 }finally{
  if(tomado)await db.runTransaction(async tx=>{const s=await tx.get(control),j=s.data()?.eliminacionTotal;if(j?.lease===lease)tx.update(control,{eliminacionTotal:{...j,lease:null,leaseHasta:0}});});
 }
}
module.exports={eliminar,vaciarPrefijo,politica,ESPERA};
