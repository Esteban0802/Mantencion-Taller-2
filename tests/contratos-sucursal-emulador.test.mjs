import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {randomUUID} from 'node:crypto';
const require=createRequire(new URL('../functions/index.js',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const {contrato,consumirOrden,guardarUsuario}=require('./contratos-sucursal'),{reservarCuota,actualizarReserva}=require('./cuota-storage');
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Estas pruebas solo se ejecutan con Firestore Emulator');
const app=initializeApp({projectId:'demo-overtrack'},'contratos-'+randomUUID()),db=getFirestore(app),eid='contrato-'+randomUUID(),a=eid+'-a',b=eid+'-b';
test('cupos transaccionales reales de sucursales y resistencia a concurrencia',async t=>{
 await db.doc('empresas/'+eid).set({activa:true,contratacionPorSucursal:true,storageCuotaVersion:1,storageUsadoBytes:0,storageReservadoBytes:0});
 for(const sid of [a,b])await db.doc('sucursales/'+sid).set({empresaId:eid,activa:true,contrato:contrato('esencial',{}, {maxOTMensuales:1,maxOSServicioMensuales:1,maxUsuarios:1,maxStorageGB:1}),storageCuotaVersion:1,storageUsadoBytes:1024**3-10,storageReservadoBytes:0});
 try{
 await t.test('solo una OT y una OS consumen el último cupo; otra sucursal no comparte contador',async()=>{
  const crear=(sid,id,tipo)=>db.runTransaction(async tx=>{const r=db.doc((tipo==='ot'?'ots/':'inventarioServicio/')+id),s=await tx.get(r);if(s.exists)return;const guardar=await consumirOrden({tx,db,sucursalId:sid,empresaId:eid,tipo,ahora:Date.parse('2026-12-14T18:00:00Z')});guardar();tx.set(r,{empresaId:eid,sucursalId:sid});});
  for(const tipo of ['ot','os']){const r=await Promise.allSettled(Array.from({length:4},(_,i)=>crear(a,eid+'-'+tipo+i,tipo)));assert.equal(r.filter(x=>x.status==='fulfilled').length,1);await crear(b,eid+'-b-'+tipo,tipo);}
  const c=(await db.doc('sucursales/'+a+'/consumosMensuales/2026-12').get()).data();assert.equal(c.otTaller,1);assert.equal(c.osServicio,1);
 });
 await t.test('dos altas simultáneas no superan una plaza; traslado a una sucursal llena falla',async()=>{
  const crear=(sid,id)=>guardarUsuario({db,empresaId:eid,usuarioId:id,crear:true,cambios:{rol:'tecnico',activo:true,sucursalId:sid}});
  const r=await Promise.allSettled([crear(a,eid+'-u1'),crear(a,eid+'-u2')]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);await crear(b,eid+'-ub');await assert.rejects(guardarUsuario({db,empresaId:eid,usuarioId:eid+'-ub',cambios:{sucursalId:a}}),{code:'resource-exhausted'});
 });
 await t.test('reserva de bytes y confirmación duplicada no exceden ni duplican uso',async()=>{
  const base={db,empresaId:eid,sucursalId:a,uid:'u',bytes:7,hash:'h'},r=await Promise.allSettled([reservarCuota({...base,ruta:eid+'-1'}),reservarCuota({...base,ruta:eid+'-2'})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);const id=r.find(x=>x.status==='fulfilled').value;await actualizarReserva({db,empresaId:eid,id});await actualizarReserva({db,empresaId:eid,id});assert.equal((await db.doc('sucursales/'+a).get()).data().storageUsadoBytes,1024**3-3);
 });
 }finally{await db.terminate();await deleteApp(app);}
});
