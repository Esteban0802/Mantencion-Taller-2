import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
const require=createRequire(import.meta.url);
const {crearRecuperador,ESPERA}=require('../functions/recuperacion-empresa');
const {crearDestino}=require('../functions/recuperacion-empresa-destino');
const {planificar,compararDocumentos}=require('../functions/recuperacion-empresa-plan');
const {hash,serializar,claveArchivo}=require('../functions/respaldo-empresa-formato');
const {exigirDisponible,omitirEvento}=require('../functions/guardia-recuperacion');
const str=stringValue=>({stringValue}),company={empresaId:str('a')};
const doc=(ruta,campos)=>({ruta,campos:structuredClone(campos)});
const epoch=Date.parse('2026-12-12T18:00:00Z');
const file=(nombre='ots/ot-a/foto.jpg',gen='10',crc='viejo')=>{const f={nombre,generacion:gen,crc32c:crc,bytes:5,md5:'md5-'+crc,metadata:{firebaseStorageDownloadTokens:'token-'+crc},contentType:'image/jpeg'};f.clave=claveArchivo('a',f);return f;};
const paquete=()=>({version:1,empresaId:'a',fechaCorte:new Date(epoch-86400000).toISOString(),bucketOrigen:'operativo',documentos:[doc('empresas/a',{nombre:str('Empresa A'),plan:str('antiguo')}),doc('usuarios/u',{...company,correo:str('u@ejemplo.test'),rol:str('tecnico'),activo:{booleanValue:true}}),doc('ots/ot-a',{...company,estado:str('INGRESO')}),doc('ots/ot-a/historial/h1',{fecha:{timestampValue:'2026-12-11T12:00:00.123456789Z'},estado:str('INGRESO')})],archivos:[file()]});
test('recuperar conserva contratos y consumo comercial actual; recalcula bytes de cada sucursal',()=>{
 const original=paquete(),actual=paquete(),c={mapValue:{fields:{version:{integerValue:'1'},planId:str('esencial')}}};
 original.documentos[0].campos.pruebaGratuita={mapValue:{fields:{estado:str('activa')}}};actual.documentos[0].campos.pruebaGratuita={mapValue:{fields:{estado:str('convertida')}}};
 actual.documentos.push(doc('empresas/a/historialPrueba/h1',{accion:str('contratar')}));
 original.documentos.push(doc('sucursales/s',{...company,contrato:c,nombre:str('Antes')}),doc('sucursales/s/consumosMensuales/2026-12',{otTaller:{integerValue:'1'}}));
 actual.documentos.push(doc('sucursales/s',{...company,contrato:{mapValue:{fields:{...c.mapValue.fields,maxUsuarios:{integerValue:'20'}}}},versionContrato:{integerValue:'2'},nombre:str('Ahora')}),doc('sucursales/s/consumosMensuales/2026-12',{otTaller:{integerValue:'8'}}),doc('sucursales/s/historialContrato/h1',{motivo:str('Ampliación')}),doc('sucursales/nueva',{...company,contrato:c}));
 original.archivos[0].metadata.cuotaSucursalId='s';
 const p=planificar(original,actual),b=p.documentos.find(d=>d.ruta==='sucursales/s').campos;
 assert.equal(p.documentos.find(d=>d.ruta==='empresas/a').campos.pruebaGratuita.mapValue.fields.estado.stringValue,'convertida');assert(p.documentos.some(d=>d.ruta==='empresas/a/historialPrueba/h1'));
 assert.equal(b.nombre.stringValue,'Antes');assert.equal(b.contrato.mapValue.fields.maxUsuarios.integerValue,'20');assert.equal(b.storageUsadoBytes.integerValue,'5');assert.equal(b.storageReservadoBytes.integerValue,'0');assert.equal(p.documentos.find(d=>d.ruta==='sucursales/s/consumosMensuales/2026-12').campos.otTaller.integerValue,'8');assert(p.documentos.some(d=>d.ruta==='sucursales/nueva'));assert(p.documentos.some(d=>d.ruta==='sucursales/s/historialContrato/h1'));assert(!p.borrar.some(d=>d.ruta==='sucursales/nueva'));
});
function entorno({habilitada=true}={}){
 const db=dbMemoria({'empresas/a':{nombre:'Empresa A'},'empresas/b':{nombre:'Empresa B'}}),state={now:epoch,fallo:false,missingAuth:false,commits:0,version:1};
 const objetivo=paquete(),operativo=new Map(objetivo.documentos.map(d=>[d.ruta,structuredClone(d.campos)]));
 operativo.get('empresas/a').plan=str('actual');operativo.get('ots/ot-a').estado=str('PRUEBAS');
 operativo.set('ots/nueva',{...company,estado:str('DESPACHO')});operativo.set('ots/nueva/historial/h2',{estado:str('DESPACHO')});
 operativo.set('empresas/a/pagos/actual',{monto:{integerValue:'99000'}});operativo.set('ots/ajena',{empresaId:str('b'),estado:str('AJENA')});
 const versions=new Map([...operativo.keys()].map(k=>[k,'v0']));
 function bucket(name){const objects=new Map();return{name,objects,file:(nombre,opts={})=>({name:nombre,getMetadata:async()=>{const m=objects.get(nombre);if(!m)throw Object.assign(Error('no existe'),{code:404});return[structuredClone(m)];},delete:async()=>{const m=objects.get(nombre);if(m&&opts.generation!==m.generation)throw Object.assign(Error('generación'),{code:412});objects.delete(nombre);},copy:async(target,options)=>{
   if(state.fallo)throw Error('Fallo simulado de archivo');const m=objects.get(nombre);assert(m);if(opts.generation)assert.equal(opts.generation,m.generation);
   const t=target._bucket.objects,current=t.get(target.name);assert.equal(String(options.preconditionOpts.ifGenerationMatch),String(current?.generation||0));
   t.set(target.name,{...structuredClone(m),generation:String(++state.version),contentType:options.contentType||m.contentType,metadata:structuredClone(options.metadata)});
 },_bucket:null})};}
 const origen=bucket('operativo'),archivo=bucket('privado');
 for(const b of [origen,archivo]){const original=b.file;b.file=(...args)=>{const f=original(...args);f._bucket=b;return f;};}
 const metadata=f=>({generation:f.generacion,size:String(f.bytes),crc32c:f.crc32c,md5Hash:f.md5,contentType:f.contentType,metadata:f.metadata});
 origen.objects.set('ots/ot-a/foto.jpg',metadata(file(undefined,'20','nuevo')));origen.objects.set('ots/nueva/nueva.jpg',metadata(file('ots/nueva/nueva.jpg','21','extra')));
 archivo.objects.set(objetivo.archivos[0].clave,metadata(objetivo.archivos[0]));
 const packages=new Map([['elegido',objetivo]]),plans=new Map();
 db.documentos.set('respaldosEmpresas/a/copias/elegido',{id:'elegido',empresaId:'a',estado:'verificado',sha256:hash(serializar(objetivo))});
 const api=async(method,path,body)=>{
  const ruta=decodeURIComponent(path.split('/documents/')[1]||'');
  if(method==='GET'){if(!operativo.has(ruta))throw Object.assign(Error('no existe'),{code:'not-found'});return{fields:structuredClone(operativo.get(ruta)),updateTime:versions.get(ruta)};}
  assert(path.endsWith('/documents:commit'));state.commits++;
  for(const w of body.writes){const name=(w.delete||w.update.name).split('/documents/')[1];if(w.currentDocument.exists===false)assert(!operativo.has(name));else assert.equal(versions.get(name),w.currentDocument.updateTime);}
  for(const w of body.writes){const name=(w.delete||w.update.name).split('/documents/')[1];if(w.delete){operativo.delete(name);versions.delete(name);}else{operativo.set(name,structuredClone(w.update.fields));versions.set(name,'v'+(++state.version));}}
  return{};
 };
 const fuente={capturar:async(e,fecha)=>{
  const docs=[...operativo].filter(([r,c])=>r==='empresas/a'||r.startsWith('empresas/a/')||c.empresaId?.stringValue===e||r.startsWith('ots/ot-a/')||r.startsWith('ots/nueva/')).map(([ruta,campos])=>doc(ruta,campos));
  const files=[...origen.objects].map(([nombre,m])=>{const f={nombre,generacion:m.generation,bytes:Number(m.size),crc32c:m.crc32c,md5:m.md5Hash,metadata:m.metadata,contentType:m.contentType};f.clave=claveArchivo(e,f);return f;});
  return{...paquete(),fechaCorte:fecha,documentos:docs,archivos:files};
 }};
 const almacen={leer:async(e,c,digest)=>{const p=packages.get(c);assert(p);assert.equal(hash(serializar(p)),digest);return structuredClone(p);},verificar:async(e,f)=>{assert.equal(archivo.objects.get(f.clave)?.crc32c,f.crc32c);},guardarEstado:async(e,s,p)=>{const key=hash(serializar(p));plans.set(key,structuredClone(p));return{nombre:key,sha256:key};},leerEstado:async(e,key)=>structuredClone(plans.get(key.sha256))};
 const respaldos={solicitar:async(e,c)=>{const p=await fuente.capturar(e,new Date(state.now).toISOString());packages.set(c,p);for(const f of p.archivos)archivo.objects.set(f.clave,metadata(f));db.documentos.set('respaldosEmpresas/a/copias/'+c,{id:c,empresaId:e,estado:'verificado',sha256:hash(serializar(p))});}};
 const destino=crearDestino({api,projectId:'demo-prueba',auth:{getUser:async()=>{if(state.missingAuth)throw Error('no existe');return{email:'u@ejemplo.test'};}},origen,archivo});
 const gestor=crearRecuperador({db,almacen,fuente,destino,respaldos,ahora:()=>state.now,habilitada});
 const datos={copiaId:'elegido',sha256:hash(serializar(objetivo)),confirmacion:'RECUPERAR a',aceptaReemplazo:true,motivo:'Recuperar registros perdidos'};
 const solicitar=()=>gestor.solicitar('a','solicitud-1',datos,{uid:'super'});
 const run=async(hasta='completada')=>{for(let i=0;i<80;i++){await gestor.procesar('a','solicitud-1');const s=await gestor.estado('a');if([hasta,'error'].includes(s.estado))return s;}throw Error('No terminó');};
 return{db,state,operativo,versions,gestor,datos,solicitar,run,origen,archivo,packages,objetivo,fuente,destino};
}
test('recuperación completa: copia previa, archivos y subcolecciones, retiro posterior y aislamiento de otra empresa',async()=>{
 const e=entorno();await e.solicitar();await e.gestor.procesar('a','solicitud-1');assert.equal((await e.gestor.estado('a')).estado,'esperando');assert.equal(e.state.commits,0);
 e.state.now+=ESPERA;const result=await e.run();assert.equal(result.estado,'completada',result.mensaje);
 assert.equal(e.operativo.get('ots/ot-a').estado.stringValue,'INGRESO');assert.equal(e.operativo.get('ots/ot-a/historial/h1').fecha.timestampValue,'2026-12-11T12:00:00.123456789Z');
 assert(!e.operativo.has('ots/nueva'));assert(!e.operativo.has('ots/nueva/historial/h2'));assert.equal(e.operativo.get('ots/ajena').estado.stringValue,'AJENA');assert.equal(e.operativo.get('empresas/a').plan.stringValue,'actual');assert(e.operativo.has('empresas/a/pagos/actual'));
 assert.equal(e.origen.objects.size,1);assert.equal(e.origen.objects.get('ots/ot-a/foto.jpg').crc32c,'viejo');assert.equal(e.origen.objects.get('ots/ot-a/foto.jpg').metadata.firebaseStorageDownloadTokens,'token-viejo');
 assert.equal(e.packages.get(result.previaId).documentos.find(d=>d.ruta==='ots/ot-a').campos.estado.stringValue,'PRUEBAS');assert.equal(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada,false);
});
test('idempotencia y bloqueo por empresa; una segunda solicitud no reemplaza la activa',async()=>{
 const e=entorno();const a=await e.solicitar(),b=await e.solicitar();assert.equal(a.id,b.id);
 await assert.rejects(e.gestor.solicitar('a','otra',e.datos,{uid:'super'}),{code:'failed-precondition'});assert.equal(e.state.commits,0);
 await assert.rejects(exigirDisponible(e.db,'a'),{code:'failed-precondition'});await exigirDisponible(e.db,'b');
});
test('restauración repara tokens y tipo MIME aunque los bytes y el identificador ya coincidan',async()=>{
 const e=entorno(),f=e.objetivo.archivos[0];
 await e.destino.restaurarArchivo('a','mismo-trabajo',f);
 const m=e.origen.objects.get(f.nombre);m.metadata={vectariaRecuperacion:'mismo-trabajo'};m.contentType='application/octet-stream';
 await e.destino.restaurarArchivo('a','mismo-trabajo',f);
 const reparado=e.origen.objects.get(f.nombre);assert.equal(reparado.contentType,'image/jpeg');assert.equal(reparado.metadata.firebaseStorageDownloadTokens,'token-viejo');
 const generation=reparado.generation;await e.destino.restaurarArchivo('a','mismo-trabajo',f);assert.equal(e.origen.objects.get(f.nombre).generation,generation);
});
test('cancelar durante la espera conserva trabajos y comprueba contadores antes de liberar el mantenimiento',async()=>{
 const e=entorno();e.operativo.get('empresas/a').storageUsadoBytes={integerValue:'99999'};
 await e.solicitar();await e.gestor.cancelar('a','solicitud-1');assert.equal((await e.gestor.estado('a')).estado,'cancelando');await e.gestor.procesar('a','solicitud-1');assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);
 e.state.now+=ESPERA;const j=await e.run('cancelada');assert.equal(j.estado,'cancelada',j.mensaje);assert.equal(e.operativo.get('ots/ot-a').estado.stringValue,'PRUEBAS');assert(e.operativo.has('ots/nueva'));assert.equal(e.operativo.get('empresas/a').storageUsadoBytes.integerValue,'10');assert.equal(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada,false);
});
test('una configuración de captura inválida se rechaza antes de bloquear la empresa',async()=>{
 const e=entorno();e.fuente.validarConfiguracion=async()=>{throw Object.assign(Error('Falta PITR'),{code:'failed-precondition'});};
 await assert.rejects(e.solicitar(),{code:'failed-precondition'});assert(!e.db.documentos.has('recuperacionesEmpresas/a'));
});
test('configuración, frase, motivo, revisión y copia verificada son obligatorios',async()=>{
 await assert.rejects(entorno({habilitada:false}).solicitar(),{code:'failed-precondition'});
 for(const change of [{confirmacion:'RECUPERAR b'},{motivo:'corto'},{aceptaReemplazo:false},{sha256:'otro'},{copiaId:'no-existe'}]){const e=entorno();await assert.rejects(e.gestor.solicitar('a','s',{...e.datos,...change},{uid:'super'}));assert(!e.db.documentos.has('recuperacionesEmpresas/a'));}
});
test('falla de copia previa conserva registros, deja mantenimiento y permite cancelar sin aplicar',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;await e.gestor.procesar('a','solicitud-1');const j=await e.gestor.estado('a');e.db.documentos.get('respaldosEmpresas/a/copias/'+j.previaId).estado='incompleto';
 await e.gestor.procesar('a','solicitud-1');assert.equal((await e.gestor.estado('a')).estado,'error');assert.equal(e.state.commits,0);assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);
 await e.gestor.cancelar('a','solicitud-1');await e.run('cancelada');assert.equal(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada,false);
});
test('no empieza a reemplazar cuando falta una cuenta de acceso o un ID pertenece a otra empresa',async()=>{
 for(const mode of ['cuenta','ajena']){const e=entorno();if(mode==='cuenta')e.state.missingAuth=true;else e.operativo.get('ots/ot-a').empresaId=str('b');await e.solicitar();e.state.now+=ESPERA;const r=await e.run();assert.equal(r.estado,'error');assert.equal(e.state.commits,0);assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);}
});
test('fallo durante reemplazo no desbloquea, no permite cancelar y reanuda sin duplicar',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;e.state.fallo=true;const j=await e.run();assert.equal(j.estado,'error');assert(j.mutaciones);assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);
 await assert.rejects(e.gestor.cancelar('a','solicitud-1'),{code:'failed-precondition'});e.state.fallo=false;await e.gestor.continuar('a','solicitud-1');const done=await e.run();assert.equal(done.estado,'completada',done.mensaje);
});
test('reversión de un reemplazo interrumpido usa la copia previa y recupera también los registros posteriores',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;e.state.fallo=true;await e.run();e.state.fallo=false;
 await e.gestor.revertir('a','solicitud-1');const done=await e.run('revertida');assert.equal(done.estado,'revertida',done.mensaje);assert.equal(e.operativo.get('ots/ot-a').estado.stringValue,'PRUEBAS');assert(e.operativo.has('ots/nueva'));assert.equal(e.origen.objects.size,2);assert.equal(e.origen.objects.get('ots/ot-a/foto.jpg').crc32c,'nuevo');
});
test('reversión después de retirar registros y archivos posteriores recupera esos contenidos',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;await e.run('validando');assert(!e.operativo.has('ots/nueva'));assert.equal(e.origen.objects.size,1);
 e.operativo.get('ots/ot-a').estado=str('CAMBIO EXTERNO');await e.gestor.procesar('a','solicitud-1');await e.gestor.revertir('a','solicitud-1');const done=await e.run('revertida');
 assert.equal(done.estado,'revertida',done.mensaje);assert(e.operativo.has('ots/nueva/historial/h2'));assert(e.origen.objects.has('ots/nueva/nueva.jpg'));assert.equal(e.operativo.get('ots/ot-a').estado.stringValue,'PRUEBAS');
});
test('una respuesta perdida después de borrar un lote permite reintentar sin borrar otra empresa',async()=>{
 const e=entorno(),original=e.destino.lote;let fallar=true;
 e.destino.lote=async(empresa,ops)=>{await original(empresa,ops);if(fallar&&ops.some(o=>o.borrar)){fallar=false;throw Error('Respuesta perdida después del commit');}};
 await e.solicitar();e.state.now+=ESPERA;const interrupted=await e.run();assert.equal(interrupted.estado,'error');assert(!e.operativo.has('ots/nueva'));
 await e.gestor.continuar('a','solicitud-1');const done=await e.run();assert.equal(done.estado,'completada',done.mensaje);assert.equal(e.operativo.get('ots/ajena').estado.stringValue,'AJENA');
});
test('verificación final detecta diferencias y mantiene el bloqueo',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;await e.run('validando');e.operativo.get('ots/ot-a').estado=str('CAMBIO EXTERNO');await e.gestor.procesar('a','solicitud-1');assert.equal((await e.gestor.estado('a')).estado,'error');assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);
});
test('plan no acepta superadministradores y comparación no acepta registros extra',()=>{
 const p=paquete(),q=paquete();p.documentos.find(d=>d.ruta==='usuarios/u').campos.rol=str('super_admin');assert.throws(()=>planificar(p,q),{code:'permission-denied'});
 const plan=planificar(q,q);assert.throws(()=>compararDocumentos(plan,{...q,documentos:[...q.documentos,doc('ots/extra',company)]}));
});
test('comparación final rechaza archivos con bytes correctos y enlaces o tipo MIME perdidos',()=>{
 const p=paquete(),plan=planificar(p,p),captura={...p,documentos:plan.documentos};
 for(const change of [{metadata:{}},{contentType:'application/octet-stream'}]){
  const alterada=structuredClone(captura);Object.assign(alterada.archivos[0],change);
  assert.throws(()=>compararDocumentos(plan,alterada),{code:'failed-precondition'});
 }
 assert.equal(compararDocumentos(plan,captura),true);
});
test('eventos retrasados previos al resultado verificado se omiten; los nuevos siguen funcionando',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;await e.run();assert(await omitirEvento(e.db,'a',new Date(epoch-86400000).toISOString()));assert.equal(await omitirEvento(e.db,'a',new Date(e.state.now+1000).toISOString()),false);
});
test('un bloqueo de trabajador no vence con el tiempo y no permite continuar con otro identificador',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=86400000;await assert.rejects(exigirDisponible(e.db,'a'));await assert.rejects(e.gestor.continuar('a','otra'));assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);
});
test('detiene reintentos automáticos tras varias interrupciones sin progreso',async()=>{
 const e=entorno();await e.solicitar();e.state.now+=ESPERA;
 e.db.documentos.get('recuperacionesEmpresas/a/solicitudes/solicitud-1').intentosPaso=3;
 await e.gestor.procesar('a','solicitud-1');const j=await e.gestor.estado('a');assert.equal(j.estado,'error');assert.match(j.mensaje,/interrumpió varias veces/);assert(e.db.documentos.get('recuperacionesEmpresas/a').bloqueada);assert.equal(e.state.commits,0);
});
