const fallo=(code,message)=>{throw Object.assign(Error(message),{code});};
const PLANES=Object.freeze({
 esencial:{nombre:'Esencial',maxUsuarios:10,maxOTMensuales:75,maxOSServicioMensuales:100,maxStorageGB:25,precioMensualNeto:390000,horasAcompanamiento:2},
 profesional:{nombre:'Profesional',maxUsuarios:30,maxOTMensuales:180,maxOSServicioMensuales:200,maxStorageGB:75,precioMensualNeto:790000,horasAcompanamiento:4},
 operacion:{nombre:'Operación',maxUsuarios:60,maxOTMensuales:300,maxOSServicioMensuales:400,maxStorageGB:150,precioMensualNeto:1200000,horasAcompanamiento:6}
});
const EXTRAS=Object.freeze({usuarios:{campo:'maxUsuarios',cantidad:5,precio:40000},ot:{campo:'maxOTMensuales',cantidad:25,precio:35000},os:{campo:'maxOSServicioMensuales',cantidad:50,precio:25000},storage:{campo:'maxStorageGB',cantidad:25,precio:40000}});
function entero(v,max=1000000){if(!Number.isSafeInteger(v)||v<0||v>max)fallo('invalid-argument','Los cupos y paquetes deben ser enteros no negativos.');return v;}
function contrato(planId,extras={},ajustes={},plantilla={}){
 let base=PLANES[planId];if(!base)fallo('invalid-argument','Selecciona Esencial, Profesional u Operación.');
 base={...base};if(plantilla.modeloContratacion==='sucursal_v1')for(const k of ['maxUsuarios','maxOTMensuales','maxOSServicioMensuales','maxStorageGB','precioMensualNeto'])if(plantilla[k]!==undefined)base[k]=entero(plantilla[k],100000000);
 const c={...base,base:{...base,modeloContratacion:'sucursal_v1'},version:1,planId,extras:{},ajustes:{},precioMensualNeto:base.precioMensualNeto};
 for(const [k,def] of Object.entries(EXTRAS)){const n=entero(extras[k]??0,1000);c.extras[k]=n;c[def.campo]+=n*def.cantidad;c.precioMensualNeto+=n*def.precio;}
 for(const campo of ['maxUsuarios','maxOTMensuales','maxOSServicioMensuales','maxStorageGB','precioMensualNeto'])if(ajustes[campo]!==undefined){c[campo]=entero(ajustes[campo],100000000);c.ajustes[campo]=c[campo];}
 return c;
}
function mesChile(ahora){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit'}).formatToParts(new Date(ahora));return p.find(x=>x.type==='year').value+'-'+p.find(x=>x.type==='month').value;}
function desdePlan(planId,p={},extras={},ajustes={}){if(p.activo===false)fallo('failed-precondition','El plan está inactivo.');return contrato(planId,extras,ajustes,p);}
async function consumirOrden({tx,db,sucursalId,empresaId,tipo,ahora}){
 if(!['ot','os'].includes(tipo))fallo('invalid-argument','Contador no válido.');
 const branch=db.collection('sucursales').doc(sucursalId),s=await tx.get(branch),c=s.data()?.contrato;
 if(!s.exists||s.data().empresaId!==empresaId)fallo('permission-denied','La sucursal no pertenece a la empresa.');
 if(!c){const e=await tx.get(db.collection('empresas').doc(empresaId));if(e.data()?.contratacionPorSucursal)fallo('failed-precondition','Super Admin debe configurar el contrato de esta sucursal.');return()=>{};}
 if(c.version!==1)fallo('failed-precondition','Contrato de sucursal no válido.');
 const periodo=mesChile(ahora),ref=branch.collection('consumosMensuales').doc(periodo),snap=await tx.get(ref),d=snap.data()||{},campo=tipo==='ot'?'otTaller':'osServicio',limite=entero(c[tipo==='ot'?'maxOTMensuales':'maxOSServicioMensuales']);
 const usado=entero(d[campo]??0);if(usado>=limite)fallo('resource-exhausted',`La sucursal agotó su cupo de ${limite} ${tipo==='ot'?'OT de Taller':'OS nuevas de Servicio'} de ${periodo}. Solicita una ampliación; los trabajos existentes pueden continuar.`);
 // Todas las lecturas se completan antes de ejecutar esta escritura en el mismo commit que crea la orden.
 return()=>tx.set(ref,{...d,empresaId,sucursalId,periodo,[campo]:usado+1,actualizadoEn:ahora});
}
async function guardarUsuario({db,empresaId,usuarioId,cambios,crear=false}){
 return db.runTransaction(async tx=>{
  const er=db.collection('empresas').doc(empresaId),ur=db.collection('usuarios').doc(usuarioId),[es,us]=await Promise.all([tx.get(er),tx.get(ur)]);
  if(!es.exists||require('./prueba-gratuita').vencida(es.data())||es.data().activa===false)fallo('failed-precondition','La empresa no está disponible.');
  const anterior=us.data()||{};if(us.exists&&anterior.empresaId!==empresaId)fallo('permission-denied','Usuario de otra empresa.');if(crear&&us.exists)fallo('already-exists','El usuario ya existe.');
  const siguiente={...anterior,...cambios,empresaId},bill=siguiente.sucursalId||siguiente.sucursalFacturacionId;
  const all=await tx.get(db.collection('usuarios').where('empresaId','==',empresaId));
  const activo=u=>u.rol!=='super_admin'&&(u.activo!==false||u.suspendidoPorSucursal===true);
  let br=null,bs=null;if(bill){br=db.collection('sucursales').doc(bill);bs=await tx.get(br);if((bs.exists&&bs.data().empresaId!==empresaId)||(!bs.exists&&activo(siguiente)))fallo('permission-denied','La sucursal no pertenece a la empresa.');}
  if(es.data().contratacionPorSucursal&&activo(siguiente)&&!bs?.data()?.contrato)fallo('failed-precondition','Asigna una sucursal con contrato para esta cuenta.');
  const scoped=!!bs?.data()?.contrato;
  if(activo(siguiente)){
   if(scoped&&bs.data().activa===false)fallo('failed-precondition','La sucursal está inactiva.');
   const limite=Number(scoped?bs.data().contrato.maxUsuarios:es.data().maxUsuarios||0);
   if(!Number.isSafeInteger(limite)||limite<0||(scoped&&bs.data().contrato.version!==1))fallo('failed-precondition','El cupo de usuarios no es válido.');
   const usados=all.docs.filter(d=>d.id!==usuarioId&&activo(d.data())&&(!scoped||(d.data().sucursalId||d.data().sucursalFacturacionId)===bill)).length;
   if((scoped||limite>0)&&usados>=limite)fallo('resource-exhausted',`El cupo de ${limite} usuarios activos está completo${scoped?' en esta sucursal':''}.`);
  }
  if(scoped)tx.update(br,{cupoUsuariosVersion:Number(bs.data().cupoUsuariosVersion||0)+1});else tx.update(er,{cupoUsuariosVersion:Number(es.data().cupoUsuariosVersion||0)+1});
  if(crear)tx.set(ur,siguiente);else{if(!us.exists)fallo('not-found','El usuario no existe.');tx.update(ur,cambios);}
 });
}
module.exports={PLANES,EXTRAS,contrato,desdePlan,mesChile,consumirOrden,guardarUsuario};
