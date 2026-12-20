import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {randomUUID} from 'node:crypto';
const require=createRequire(new URL('../functions/index.js',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{eliminar,ESPERA}=require('./eliminacion-empresa-total');
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Solo se permite Firestore emulado');
test('eliminación conjunta con transacciones y borrado recursivo reales en Firestore emulado',async()=>{
 const app=initializeApp({projectId:'demo-overtrack'},'eliminacion-'+randomUUID()),db=getFirestore(app),eid='elim-'+randomUUID(),otro=eid+'-otra',uid=eid+'-u',ot=eid+'-ot',clock={t:Date.now()};
 const fakeBucket=name=>{const archivos=new Map([[`empresas/${eid}/archivo`,1],[`empresas/${otro}/archivo`,1]]);return{name,archivos,getMetadata:async()=>[{}],getFiles:async({prefix,maxResults})=>[[...archivos].filter(([n])=>n.startsWith(prefix)).slice(0,maxResults).map(([name,g])=>({name,metadata:{generation:String(g)}}))],file:n=>({delete:async()=>archivos.delete(n)})};};
 const origen=fakeBucket('origen'),respaldos=fakeBucket('privado'),cuentas=new Set([uid]);
 try{
  await db.doc('empresas/'+eid).set({nombre:'Empresa emulada',activa:false,suscripcion:{estado:'periodo_exportacion'},cancelacion:{eliminacionManual:true,fechaLimiteExportacion:new Date(clock.t-1000).toISOString()}});
  await db.doc('usuarios/'+uid).set({empresaId:eid,rol:'tecnico'});await db.doc('ots/'+ot).set({empresaId:eid});await db.doc('ots/'+ot+'/historial/h').set({estado:'INGRESO'});await db.doc('respaldosEmpresas/'+eid+'/copias/verificada').set({estado:'verificado'});await db.doc('mail/'+eid).set({empresaId:eid,to:'ficticio@example.test'});
  await db.doc('recuperacionesEmpresas/'+eid+'/solicitudes/anterior').set({plan:'ficticio'});
  await db.doc('empresas/'+otro).set({nombre:'Ajena'});
  const run=()=>eliminar({db,origen,respaldos,empresaId:eid,confirmacion:'Empresa emulada',aceptaRespaldos:true,uid:'super',ahora:()=>clock.t,documentosDeEmpresa:async(c,e)=>(await db.collection(c).where('empresaId','==',e).get()).docs,eliminarCuentas:async ds=>ds.forEach(d=>cuentas.delete(d.id))});
  assert((await run()).pendiente);clock.t+=ESPERA;const r=await run();assert(r.ok);assert(r.respaldosEliminados);assert(!(await db.doc('empresas/'+eid).get()).exists);assert(!(await db.doc('ots/'+ot+'/historial/h').get()).exists);assert(!(await db.doc('respaldosEmpresas/'+eid+'/copias/verificada').get()).exists);assert(!(await db.doc('recuperacionesEmpresas/'+eid+'/solicitudes/anterior').get()).exists);assert(!(await db.doc('mail/'+eid).get()).exists);assert((await db.doc('empresas/'+otro).get()).exists);assert(!cuentas.has(uid));assert.equal(respaldos.archivos.size,1);assert((await run()).repetido);
 }finally{await db.terminate();await deleteApp(app);}
});
