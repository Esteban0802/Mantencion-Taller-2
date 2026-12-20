const {contrato}=require('./contratos-sucursal');
const DIA=86400000;
const fallo=(code,message)=>{throw Object.assign(Error(message),{code});};
function vencida(empresa={},ahora=Date.now()){
 const p=empresa.pruebaGratuita;if(!p)return false;
 return ['vencida','finalizada'].includes(p.estado)||(p.estado==='activa'&&(!Number.isFinite(p.finEn)||ahora>=p.finEn));
}
function exigirOperacion(empresa,ahora=Date.now()){if(vencida(empresa,ahora))fallo('failed-precondition','La prueba gratuita terminó. Puedes consultar y exportar la información; contacta a Super Admin para contratar.');}
function inicial(ahora,uid){return{estado:'activa',inicioEn:ahora,finEn:ahora+30*DIA,version:1,creadoPor:uid};}
function contratoPrueba(){return contrato('esencial',{}, {precioMensualNeto:0});}
function vencimientoAutomatico(e,ahora){
 if(e?.pruebaGratuita?.estado!=='activa'||!vencida(e,ahora))return null;
 const cambios={pruebaGratuita:{...e.pruebaGratuita,estado:'vencida',version:e.pruebaGratuita.version+1}};
 if(['prueba','activa','por_vencer'].includes(e.suscripcion?.estado))cambios.suscripcion={...e.suscripcion,estado:'prueba_finalizada'};
 return cambios;
}
async function gestionar({db,uid,datos,ahora=Date.now()}){
 const config=db.collection('configuracionGlobal').doc('sistema');
 if(datos.accion==='consultar'){const s=await config.get();return{ofertaActiva:s.data()?.pruebaGratisHabilitada===true};}
 if(datos.accion==='oferta'){
  if(typeof datos.activa!=='boolean')fallo('invalid-argument','Indica si la oferta está habilitada.');
  await config.set({pruebaGratisHabilitada:datos.activa,pruebaGratisActualizadaPor:uid,pruebaGratisActualizadaEn:ahora},{merge:true});return{ofertaActiva:datos.activa};
 }
 if(!['activar','ampliar','finalizar','contratar'].includes(datos.accion))fallo('invalid-argument','Acción no válida.');
 if(typeof datos.empresaId!=='string'||!datos.empresaId||datos.empresaId.includes('/'))fallo('invalid-argument','Selecciona una empresa.');
 if(typeof datos.motivo!=='string'||datos.motivo.trim().length<10)fallo('invalid-argument','Indica un motivo de al menos 10 caracteres.');
 const er=db.collection('empresas').doc(datos.empresaId);
 return db.runTransaction(async tx=>{
  const [es,cs,branches]=await Promise.all([tx.get(er),tx.get(config),tx.get(db.collection('sucursales').where('empresaId','==',datos.empresaId))]);
  if(!es.exists)fallo('not-found','La empresa no existe.');const e=es.data(),p=e.pruebaGratuita;
  if(e.activa===false||['cancelacion_solicitada','periodo_exportacion','pendiente_eliminacion','cancelada'].includes(e.suscripcion?.estado))fallo('failed-precondition','La empresa no permite modificar la prueba.');
  if(!e.contratacionPorSucursal||branches.docs.length!==1)fallo('failed-precondition','La prueba requiere una empresa nueva con una sola sucursal.');
  const br=branches.docs[0].ref,b=branches.docs[0].data();let siguiente,c;
  if(datos.accion==='activar'){
   if(cs.data()?.pruebaGratisHabilitada!==true)fallo('failed-precondition','La oferta de pruebas está deshabilitada.');
   if(p||e.pruebaElegible!==true||!(e.pruebaElegibleHasta>ahora))fallo('failed-precondition','Esta empresa ya utilizó la prueba o no es elegible. Solo puede iniciarse durante las primeras 24 horas de un alta nueva.');
   const usuarios=await tx.get(db.collection('usuarios').where('empresaId','==',datos.empresaId));
   if(usuarios.docs.filter(u=>u.data().rol!=='super_admin'&&(u.data().activo!==false||u.data().suspendidoPorSucursal===true)).length>10||Number(b.storageUsadoBytes||0)+Number(b.storageReservadoBytes||0)>25*1024**3)fallo('failed-precondition','El uso actual supera la capacidad de la prueba Esencial. Revisa usuarios y almacenamiento antes de activarla.');
   siguiente=inicial(ahora,uid);c=contratoPrueba();
  }else{
   if(!p||p.estado==='convertida')fallo('failed-precondition','No existe una prueba pendiente de contratación.');
   if(p.version!==datos.version)fallo('failed-precondition','La prueba cambió. Actualiza la información.');
   siguiente={...p,version:p.version+1};
   if(datos.accion==='ampliar'){
    if(!Number.isSafeInteger(datos.dias)||datos.dias<1||datos.dias>30)fallo('invalid-argument','La ampliación debe ser de 1 a 30 días.');
    siguiente={...siguiente,estado:'activa',finEn:Math.max(ahora,p.finEn)+datos.dias*DIA};
   }
   if(datos.accion==='finalizar')siguiente={...siguiente,estado:'finalizada',finEn:Math.min(p.finEn,ahora)};
   if(datos.accion==='contratar'){
    if(datos.aceptaContratacion!==true)fallo('invalid-argument','Confirma que el cliente aceptó contratar.');
    const plan=await tx.get(db.collection('planes').doc(datos.planId||'_invalido'));
    c=require('./contratos-sucursal').desdePlan(datos.planId,plan.data()||{},datos.extras||{});
    siguiente={...siguiente,estado:'convertida',contratadaEn:ahora};
   }
  }
  const sub={...(e.suscripcion||{}),estado:datos.accion==='contratar'?'activa':siguiente.estado==='activa'?'prueba':'prueba_finalizada',diasGracia:datos.accion==='contratar'?5:0};
  if(datos.accion==='contratar'){sub.fechaInicio=new Date(ahora).toISOString().slice(0,10);sub.fechaVencimiento=new Date(ahora+30*DIA).toISOString().slice(0,10);}else sub.fechaVencimiento=new Date(siguiente.finEn).toISOString().slice(0,10);
  tx.update(er,{pruebaGratuita:siguiente,pruebaElegible:false,suscripcion:sub,...(datos.accion==='contratar'?{plan:datos.planId}:{})});
  if(c){tx.update(br,{contrato:c,versionContrato:Number(b.versionContrato||0)+1,contratoActualizadoPor:uid,contratoActualizadoEn:ahora});tx.set(br.collection('historialContrato').doc(),{empresaId:datos.empresaId,anterior:b.contrato||{},actual:c,motivo:datos.motivo.trim().slice(0,500),usuarioId:uid,fecha:ahora});}
  tx.set(er.collection('historialPrueba').doc(),{accion:datos.accion,anterior:p||null,actual:siguiente,motivo:datos.motivo.trim().slice(0,500),usuarioId:uid,fecha:ahora});
  return{prueba:siguiente};
 });
}
module.exports={DIA,vencida,exigirOperacion,inicial,contratoPrueba,gestionar,vencimientoAutomatico};
