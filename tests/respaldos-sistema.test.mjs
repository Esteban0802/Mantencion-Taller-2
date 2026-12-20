import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
const {autorizar,crearApi,crearGestor}=createRequire(import.meta.url)('../functions/respaldos-sistema.js');
const now=Date.parse('2026-12-12T20:00:00Z');
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const parent='projects/proyecto-seguro',original=parent+'/databases/(default)',backup=parent+'/locations/us-central1/backups/copia-1';
const user={uid:'super',rol:'super_admin',activo:true};
const input={solicitudId:id,respaldo:backup,motivo:'Ensayo de recuperación validado',confirmacion:'RESTAURAR COPIA',aceptaCosto:true};
function setup(){
 const db=dbMemoria({});
 const collection=db.collection;
 db.collection=name=>{
  const r=collection(name);
  r.orderBy=()=>({limit:n=>({get:async()=>({docs:[...db.documentos.entries()].filter(([p])=>p.startsWith(name+'/')).map(([,d])=>({data:()=>d})).sort((a,b)=>b.data().creadoEn-a.data().creadoEn).slice(0,n)})})});
  return r;
 };
 const calls=[],databases=new Map(),operations=new Map();
 const b={name:backup,database:original,state:'READY',snapshotTime:'2026-12-12T18:00:00Z',expireTime:'2026-12-26T18:00:00Z'};
 const env={db,calls,databases,operations,b,uncertain:false,failRestore:false};
 const api=async(method,path,data)=>{
  calls.push({method,path,data});
  if(path===original)return{locationId:'us-central1',deleteProtectionState:'DELETE_PROTECTION_ENABLED',pointInTimeRecoveryEnablement:'POINT_IN_TIME_RECOVERY_ENABLED'};
  if(path===backup)return structuredClone(b);
  if(path.endsWith('/backups'))return{backups:[b,{...b,name:backup+'-other',database:parent+'/databases/ajena'}]};
  if(path.endsWith('/backupSchedules'))return{backupSchedules:[{dailyRecurrence:{},retention:'1209600s'}]};
  if(method==='POST'&&path===parent+'/databases:restore'){
   if(env.uncertain)throw Object.assign(Error('Respuesta interrumpida'),{code:'unavailable',uncertain:true});
   if(env.failRestore)throw Object.assign(Error('Permiso insuficiente'),{code:'failed-precondition',httpStatus:403});
   const dbPath=parent+'/databases/'+data.databaseId,operation=dbPath+'/operations/restore';
   databases.set(dbPath,{uid:'33333333-3333-4333-8333-333333333333',sourceInfo:{backup:{backup},operation},deleteProtectionState:'DELETE_PROTECTION_ENABLED'});
   operations.set(operation,{name:operation,done:false,metadata:{progressPercentage:{completedWork:'20'}}});return{name:operation};
  }
  if(operations.has(path))return operations.get(path);
  if(method==='PATCH'){const target=path.split('?')[0];Object.assign(databases.get(target),data);return{done:true};}
  if(method==='DELETE'){databases.delete(path);return{name:path+'/operations/delete'};}
  if(databases.has(path))return databases.get(path);
  throw Object.assign(Error('Ausente'),{code:'not-found'});
 };
 const gestor=crearGestor({db,api,projectId:'proyecto-seguro',ahora:()=>now});
 return{...env,env,gestor,api};
}
const job=e=>e.db.documentos.get('recuperacionesSistema/'+id);
const complete=e=>{e.operations.get(job(e).operacion).done=true;};

test('solo un Super Admin activo puede acceder; restaurar y limpiar requieren autenticación reciente',()=>{
 assert.throws(()=>autorizar(user,{},true,now),{code:'unauthenticated'});
 for(const rol of ['admin_empresa','admin_sucursal','jefe_taller','planificador','sheq','bodeguero','tecnico','supervisor'])assert.throws(()=>autorizar({...user,rol},{auth:{uid:'u'}},false,now),{code:'permission-denied'});
 assert.throws(()=>autorizar({...user,activo:false},{auth:{uid:'super'}},false,now),{code:'permission-denied'});
 assert.throws(()=>autorizar(user,{auth:{uid:'super',token:{auth_time:now/1000-301}}},true,now),{code:'unauthenticated'});
 assert.doesNotThrow(()=>autorizar(user,{auth:{uid:'super',token:{auth_time:now/1000}}},true,now));
});
test('consulta devuelve solo respaldos operativos y conserva historial del panel',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);const r=await e.gestor.consultar();assert.equal(r.respaldos.length,1);assert.equal(r.proteccion,true);assert.equal(r.recuperaciones.length,1);assert.equal(r.programaciones[0].diaria,true);
});
test('destino controlado por servidor; ignora un destino operativo enviado por el cliente',async()=>{
 const e=setup();const r=await e.gestor.solicitar({...input,databaseId:'(default)',projectId:'ajeno'},user);assert.match(r.databaseId,/^recuperacion-vectaria-/);assert.notEqual(r.databaseId,'(default)');assert.equal(e.calls.find(c=>c.method==='POST').path,parent+'/databases:restore');
});
test('rechaza respaldos ajenos, vencidos, no listos y confirmaciones incompletas',async()=>{
 for(const patch of [{respaldo:'projects/ajeno/locations/us-central1/backups/1'},{confirmacion:'restaurar copia'},{aceptaCosto:false},{motivo:'corto'},{solicitudId:'../default'}]){const e=setup();await assert.rejects(e.gestor.solicitar({...input,...patch},user));assert.equal(e.calls.filter(c=>c.method==='POST').length,0);}
 for(const patch of [{state:'CREATING'},{expireTime:'2026-12-01T00:00:00Z'},{database:parent+'/databases/otra'}]){const e=setup();Object.assign(e.b,patch);await assert.rejects(e.gestor.solicitar(input,user),{code:'failed-precondition'});}
});
test('reintento de una solicitud no vuelve a iniciar la operación; no permite reutilizarla con otro motivo',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);await e.gestor.solicitar(input,user);assert.equal(e.calls.filter(c=>c.method==='POST').length,1);await assert.rejects(e.gestor.solicitar({...input,motivo:'Otro motivo de restauración'},user),{code:'already-exists'});
});
test('dos solicitudes simultáneas producen una sola copia, y una copia lista sigue bloqueando nuevas',async()=>{
 const e=setup();const r=await Promise.allSettled([e.gestor.solicitar(input,user),e.gestor.solicitar({...input,solicitudId:other},user)]);assert.equal(r.filter(v=>v.status==='fulfilled').length,1);assert.equal(e.calls.filter(c=>c.method==='POST').length,1);complete(e);await e.gestor.estado(id);assert.equal(job(e).estado,'lista');await assert.rejects(e.gestor.solicitar({...input,solicitudId:other},user),{code:'failed-precondition'});
});
test('respuesta incierta conserva el bloqueo y un reintento no crea otra copia',async()=>{
 const e=setup();e.env.uncertain=true;const r=await e.gestor.solicitar(input,user);assert.equal(r.estado,'verificar');await e.gestor.solicitar(input,user);assert.equal(e.calls.filter(c=>c.method==='POST').length,1);await assert.rejects(e.gestor.solicitar({...input,solicitudId:other},user),{code:'failed-precondition'});
});
test('un rechazo definitivo permite una nueva solicitud, conservando registro del error',async()=>{
 const e=setup();e.env.failRestore=true;await assert.rejects(e.gestor.solicitar(input,user));assert.equal(job(e).estado,'error');assert.equal(e.db.documentos.get('controlRecuperacionesSistema/copiaActiva').id,null);e.env.failRestore=false;await e.gestor.solicitar({...input,solicitudId:other},user);
});
test('no permite limpiar mientras restaura, ni sin frase y motivo',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);await assert.rejects(e.gestor.eliminar({solicitudId:id,confirmacion:'ELIMINAR COPIA',motivo:'Fin de la comprobación'},user),{code:'failed-precondition'});complete(e);await assert.rejects(e.gestor.eliminar({solicitudId:id,confirmacion:'SI',motivo:'Fin de la comprobación'},user),{code:'invalid-argument'});assert.equal(e.calls.filter(c=>c.method==='DELETE').length,0);
});
test('limpieza afecta solo a la copia creada, libera el bloqueo al confirmar ausencia y conserva historial',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);complete(e);await e.gestor.estado(id);await e.gestor.eliminar({solicitudId:id,confirmacion:'ELIMINAR COPIA',motivo:'Fin de la comprobación'},user);assert.equal(job(e).estado,'eliminando');await e.gestor.estado(id);assert.equal(job(e).estado,'eliminada');assert.equal(e.db.documentos.get('controlRecuperacionesSistema/copiaActiva').id,null);assert(e.calls.filter(c=>c.method==='PATCH'||c.method==='DELETE').every(c=>!c.path.includes('(default)')));await e.gestor.solicitar({...input,solicitudId:other},user);
});
test('no borra una base cuya procedencia cambió, ni acepta un historial con destino operativo',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);complete(e);await e.gestor.estado(id);const path=parent+'/databases/'+job(e).databaseId;e.databases.get(path).sourceInfo.backup.backup=backup+'-otro';await assert.rejects(e.gestor.eliminar({solicitudId:id,confirmacion:'ELIMINAR COPIA',motivo:'Fin de comprobación'},user));assert.equal(e.calls.filter(c=>c.method==='DELETE').length,0);job(e).databaseId='(default)';await assert.rejects(e.gestor.estado(id),{code:'failed-precondition'});
});
test('el cliente API diferencia permiso insuficiente de resultado incierto, sin devolver el token',async()=>{
 const token=async()=>({access_token:'privado'});const forbidden=crearApi({token,fetchImpl:async()=>({ok:false,status:403,json:async()=>({error:{message:'interno'}})})});await assert.rejects(forbidden('GET','projects/proyecto-seguro'),e=>e.code==='failed-precondition'&&!e.message.includes('privado'));
 const timeout=crearApi({token,fetchImpl:async()=>{throw Error('red')}});await assert.rejects(timeout('POST','projects/proyecto-seguro'),e=>e.uncertain===true);
});

test('si falla guardar la operación después de crear la copia, conserva el bloqueo y recupera su estado',async()=>{
 const e=setup(),transaction=e.db.runTransaction;let count=0;
 e.db.runTransaction=fn=>{if(++count===2)return Promise.reject(Error('Interrupción guardando el historial'));return transaction(fn);};
 await e.gestor.solicitar(input,user);assert.equal(job(e).estado,'verificar');assert.equal(e.db.documentos.get('controlRecuperacionesSistema/copiaActiva').id,id);
 const operation=[...e.operations.values()][0];operation.done=true;
 const recovered=await e.gestor.estado(id);assert.equal(recovered.estado,'lista');assert.equal(e.calls.filter(c=>c.method==='POST').length,1);
});
test('reconcilia una operación incierta cuyo nombre usa el UID de la base',async()=>{
 const e=setup();e.env.uncertain=true;await e.gestor.solicitar(input,user);
 const uid='33333333-3333-4333-8333-333333333333',operation=parent+'/databases/'+uid+'/operations/restaurar';
 e.databases.set(parent+'/databases/'+job(e).databaseId,{uid,sourceInfo:{backup:{backup},operation}});e.operations.set(operation,{done:true});
 assert.equal((await e.gestor.estado(id)).estado,'lista');
});
test('un fallo de restauración con base creada conserva el bloqueo hasta su limpieza',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);Object.assign(e.operations.get(job(e).operacion),{done:true,error:{code:13}});
 await e.gestor.estado(id);assert.equal(job(e).estado,'error');assert.equal(e.db.documentos.get('controlRecuperacionesSistema/copiaActiva').id,id);
 await assert.rejects(e.gestor.solicitar({...input,solicitudId:other},user),{code:'failed-precondition'});
 await e.gestor.eliminar({solicitudId:id,confirmacion:'ELIMINAR COPIA',motivo:'Limpieza del ensayo fallido'},user);await e.gestor.estado(id);assert.equal(job(e).estado,'eliminada');
});
test('la consulta mantiene visible una copia activa aunque no aparezca entre las veinte solicitudes recientes',async()=>{
 const e=setup();await e.gestor.solicitar(input,user);
 for(let i=0;i<25;i++)e.db.documentos.set('recuperacionesSistema/error-'+i,{id:'error-'+i,creadoEn:now+100+i,estado:'error'});
 const r=await e.gestor.consultar();assert.equal(r.copiaActivaId,id);assert(r.recuperaciones.some(j=>j.id===id));
});
