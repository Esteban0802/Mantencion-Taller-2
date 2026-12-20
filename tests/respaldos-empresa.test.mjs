import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
const require=createRequire(import.meta.url);
const {crearServicio}=require('../functions/respaldos-empresa');
const {validarDocumento,validarPaquete,claveArchivo,hash,serializar,referenciasArchivos,prefijosEmpresa}=require('../functions/respaldo-empresa-formato');
const {crearAlmacen}=require('../functions/respaldo-empresa-almacen');
const {crearFuente}=require('../functions/respaldo-empresa-fuente');
const epoch=Date.parse('2026-12-12T18:00:00Z');
const doc=(ruta,campos={})=>({ruta,campos:structuredClone(campos)});
const companyField={empresaId:{stringValue:'empresa-a'}};
const file=(nombre='empresas/empresa-a/sheq/foto.png',generacion='1')=>{const f={nombre,generacion,crc32c:'crc',md5:'md5',bytes:123,contentType:'image/png',metadata:{}};f.clave=claveArchivo('empresa-a',f);return f;};
const packageBase=()=>({version:1,empresaId:'empresa-a',fechaCorte:new Date(epoch).toISOString(),bucketOrigen:'operativo',documentos:[doc('empresas/empresa-a'),doc('ots/ot-a',companyField),doc('ots/ot-a/historial/m1',{estado:{stringValue:'abierta'},fecha:{timestampValue:'2026-12-12T17:59:59.123456789Z'}})],archivos:[file()]});
test('una eliminación total impide nuevas capturas y la reanudación de capturas pendientes',async()=>{
 const db=dbMemoria({'empresas/empresa-a':{},'respaldosEmpresas/empresa-a':{eliminando:true,activa:'c'},'respaldosEmpresas/empresa-a/copias/c':{id:'c',empresaId:'empresa-a',estado:'pendiente'}});let capturas=0;const s=crearServicio({db,fuente:{capturar:async()=>{capturas++;}},almacen:{}});
 assert((await s.procesar('empresa-a','c')).omitido);assert.equal(capturas,0);await assert.rejects(s.solicitar('empresa-a','nueva',{uid:'super'}),{code:'failed-precondition'});
});
test('almacenamiento guarda paquetes inmutables y verifica bytes, páginas y generación de origen',async()=>{
 const objects=new Map(),copies=[];
 const destino={name:'privado',getMetadata:async()=>[{location:'US-CENTRAL1',iamConfiguration:{publicAccessPrevention:'enforced',uniformBucketLevelAccess:{enabled:true}}}],file:name=>({
  getMetadata:async()=>{if(!objects.has(name))throw Object.assign(Error('ausente'),{code:404});return[objects.get(name).meta];},
  save:async(bytes,options)=>{assert.equal(options.preconditionOpts.ifGenerationMatch,0);assert(!objects.has(name));objects.set(name,{bytes:Buffer.from(bytes),meta:{size:String(bytes.length),metadata:options.metadata.metadata}});},
  download:async()=>[objects.get(name).bytes]
 })};
 const origen={name:'operativo',file:(name,options)=>({copy:async(target,copyOptions)=>{copies.push({name,options,copyOptions});objects.set(p.archivos[0].clave,{meta:{size:'123',crc32c:'crc',md5Hash:'md5',metadata:copyOptions.metadata}});}})};
 const p=packageBase(),almacen=crearAlmacen({origen,destino});
 const saved=await almacen.guardar('empresa-a','copia-1',p);
 assert.deepEqual(await almacen.leer('empresa-a','copia-1',saved.sha256),p);
 assert.deepEqual(await almacen.recuperar('empresa-a','copia-1'),p);
 assert.deepEqual(await almacen.leerPagina('empresa-a','copia-1',0,saved.paginas[0].sha256),p.archivos);
 await almacen.guardar('empresa-a','copia-1',p);
 const altered=structuredClone(p);altered.fechaCorte='2026-12-12T17:00:00Z';await assert.rejects(almacen.guardar('empresa-a','copia-1',altered),{code:'already-exists'});
 await almacen.copiar('empresa-a',p.archivos[0]);await almacen.copiar('empresa-a',p.archivos[0]);assert.equal(copies.length,1);assert.equal(copies[0].options.generation,'1');assert.equal(copies[0].copyOptions.preconditionOpts.ifGenerationMatch,0);assert.equal(copies[0].copyOptions.metadata.firebaseStorageDownloadTokens,undefined);
 await almacen.verificar('empresa-a',p.archivos[0]);objects.get(p.archivos[0].clave).meta.crc32c='alterado';await assert.rejects(almacen.verificar('empresa-a',p.archivos[0]));
 objects.get('empresas/empresa-a/copias/copia-1/paquete.json.gz').bytes=Buffer.from('alterado');await assert.rejects(almacen.leer('empresa-a','copia-1',saved.sha256));
});
function database(){
 const db=dbMemoria({'empresas/empresa-a':{nombre:'Empresa A'},'empresas/empresa-b':{nombre:'Empresa B'}}),original=db.collection;
 const wrap=r=>({...r,doc:value=>wrap(r.doc(value)),collection:value=>wrap(r.collection(value)),orderBy:(field,direction='asc')=>{
  let limit=Infinity;const query={limit:n=>{limit=n;return query;},get:async()=>({docs:[...db.documentos.entries()].filter(([p])=>p.startsWith(r.ruta+'/')&&p.split('/').length===r.ruta.split('/').length+1).map(([p,d])=>({id:p.split('/').at(-1),data:()=>structuredClone(d)})).sort((a,b)=>(direction==='desc'?-1:1)*((a.data()[field]||0)-(b.data()[field]||0))).slice(0,limit)})};return query;}});
 db.collection=name=>wrap(original(name));return db;
}
function env(){
 const db=database(),state={now:epoch,paquete:packageBase(),copias:0,verificaciones:0,fallarArchivo:false},packages=new Map(),objects=new Set(),removed=[];
 const almacen={guardar:async(e,c,p)=>{const key=e+'/'+c;if(packages.has(key)&&hash(serializar(packages.get(key)))!==hash(serializar(p)))throw Error('Paquete distinto');packages.set(key,structuredClone(p));return{sha256:hash(serializar(p)),paginas:Array.from({length:Math.ceil(p.archivos.length/250)},(_,i)=>({sha256:'pagina-'+i,cantidad:Math.min(250,p.archivos.length-i*250)}))};},leer:async(e,c,digest)=>{const p=structuredClone(packages.get(e+'/'+c));assert.equal(hash(serializar(p)),digest);return p;},leerPagina:async(e,c,n)=>structuredClone(packages.get(e+'/'+c).archivos.slice(n*250,n*250+250)),copiar:async(e,f)=>{if(state.fallarArchivo)throw Error('Archivo no disponible');if(!objects.has(f.clave))state.copias++;objects.add(f.clave);},verificar:async(e,f)=>{state.verificaciones++;assert(objects.has(f.clave));},retirarPaquete:async(e,c)=>{packages.delete(e+'/'+c);removed.push(c);},recolectar:async(e,keep)=>{for(const k of objects)if(!keep.has(k))objects.delete(k);return{pendiente:false};}};
 const servicio=crearServicio({db,fuente:{capturar:async()=>structuredClone(state.paquete)},almacen,ahora:()=>state.now});
 const run=async(c='copia-1')=>{for(let i=0;i<20;i++){const r=await servicio.procesar('empresa-a',c);if(['verificado','incompleto','error'].includes(r.estado))return r;}throw Error('Bucle inesperado');};
 return{db,state,packages,objects,removed,servicio,run};
}
test('el formato conserva subcolecciones y precisión de fechas, y rechaza información de otra empresa',()=>{
 const p=packageBase(),r=validarPaquete(p,'empresa-a');assert.equal(r.documentos,3);assert.equal(r.archivos,1);assert.equal(p.documentos[2].campos.fecha.timestampValue,'2026-12-12T17:59:59.123456789Z');
 assert.throws(()=>validarDocumento(doc('ots/ajena',{empresaId:{stringValue:'empresa-b'}}),'empresa-a'),{code:'permission-denied'});
 p.documentos.push(doc('ots/ot-a/historial/ajeno',{empresaId:{stringValue:'empresa-b'}}));assert.throws(()=>validarPaquete(p,'empresa-a'),{code:'permission-denied'});
});
test('rechaza archivos ajenos, duplicados y subcolecciones sin padre',()=>{
 const p=packageBase();p.archivos[0].nombre='empresas/empresa-b/foto.png';assert.throws(()=>validarPaquete(p,'empresa-a'));
 const q=packageBase();q.documentos=q.documentos.filter(d=>d.ruta!=='ots/ot-a');assert.throws(()=>validarPaquete(q,'empresa-a'));
 const d=packageBase();d.documentos.push(d.documentos[1]);assert.throws(()=>validarPaquete(d,'empresa-a'));
});
test('detecta enlaces y rutas de plantillas ausentes y prohíbe enlazar archivos de otra empresa',()=>{
 const p=packageBase();p.documentos[1].campos.archivoRuta={stringValue:'ots/ot-a/plantilla.xlsx'};assert.deepEqual(validarPaquete(p,'empresa-a').faltantes,['ots/ot-a/plantilla.xlsx']);
 p.documentos[1].campos.archivoRuta={stringValue:'empresas/empresa-b/a.pdf'};assert.throws(()=>referenciasArchivos(p.documentos,'operativo',prefijosEmpresa('empresa-a',p.documentos)),{code:'permission-denied'});
});
test('una captura no se marca verificada hasta copiar y comprobar los archivos',async()=>{
 const e=env();await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});let r=await e.servicio.procesar('empresa-a','copia-1');assert.equal(r.estado,'copiando',r.mensaje);r=await e.servicio.procesar('empresa-a','copia-1');assert.equal(r.estado,'verificando');r=await e.servicio.procesar('empresa-a','copia-1');assert.equal(r.estado,'verificado');assert.equal(e.state.verificaciones,1);assert.equal((await e.servicio.consultar('empresa-a')).copiaActiva,null);
});
test('un archivo referenciado ausente deja la copia incompleta y bloquea preparar su recuperación',async()=>{
 const e=env();e.state.paquete.documentos[1].campos.archivoUrl={stringValue:'https://firebasestorage.googleapis.com/v0/b/operativo/o/ots%2Fot-a%2Fausente.jpg?alt=media&token=privado'};await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});const r=await e.run();assert.equal(r.estado,'incompleto');assert.equal(r.faltantes.length,1);await assert.rejects(e.servicio.preparar('empresa-a','copia-1'),{code:'failed-precondition'});
});
test('reintentar un ID no duplica y dos solicitudes simultáneas no generan dos capturas de la misma empresa',async()=>{
 const e=env();const r=await Promise.allSettled([e.servicio.solicitar('empresa-a','copia-1',{uid:'super'}),e.servicio.solicitar('empresa-a','copia-2',{uid:'super'})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});assert.equal([...e.db.documentos.keys()].filter(k=>k.includes('/copias/')).length,1);
});
test('una empresa no puede preparar un respaldo de otra y la vista previa no escribe datos operativos',async()=>{
 const e=env();await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});await e.run();const original=structuredClone(e.db.documentos.get('empresas/empresa-a'));const p=await e.servicio.preparar('empresa-a','copia-1');assert.equal(p.puedeAplicar,false);assert.deepEqual(e.db.documentos.get('empresas/empresa-a'),original);await assert.rejects(e.servicio.preparar('empresa-b','copia-1'),{code:'not-found'});
});
test('el mismo archivo sin cambios se reutiliza entre copias',async()=>{
 const e=env();await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});await e.run();e.state.now+=86400000;e.state.paquete.fechaCorte=new Date(e.state.now).toISOString();await e.servicio.solicitar('empresa-a','copia-2',{uid:'super'});await e.run('copia-2');assert.equal(e.state.copias,1);assert.equal(e.packages.size,2);
});
test('la limpieza preserva el último verificado y archivos todavía referenciados por copias vigentes',async()=>{
 const e=env();await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});await e.run();e.state.now+=86400000;await e.servicio.solicitar('empresa-a','copia-2',{uid:'super'});e.state.paquete.fechaCorte=new Date(e.state.now).toISOString();await e.run('copia-2');e.state.now+=14*86400000+1000;const r=await e.servicio.limpiar('empresa-a');assert.deepEqual(e.removed,['copia-1']);assert.equal(r.ultimoVerificadoConservado,'copia-2');assert.equal(e.objects.size,1);assert.equal((await e.servicio.preparar('empresa-a','copia-2')).fueraDeRetencion,true);await assert.rejects(e.servicio.preparar('empresa-a','copia-1'),{code:'failed-precondition'});
});
test('un fallo de archivo no se anuncia como éxito y no altera la empresa',async()=>{
 const e=env();e.state.fallarArchivo=true;await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});const r=await e.run();assert.equal(r.estado,'error');assert.equal(e.db.documentos.get('empresas/empresa-a').nombre,'Empresa A');assert.equal((await e.servicio.consultar('empresa-a')).copiaActiva,null);
});
test('el almacenamiento rechaza usar el bucket operativo y detecta paquetes manipulados',async()=>{
 assert.throws(()=>crearAlmacen({origen:{name:'mismo'},destino:{name:'mismo'}}),{code:'failed-precondition'});
 const almacen=crearAlmacen({origen:{name:'origen'},destino:{name:'privado',getMetadata:async()=>[{location:'US-CENTRAL1',iamConfiguration:{publicAccessPrevention:'enforced',uniformBucketLevelAccess:{enabled:true}}}],file:()=>({getMetadata:async()=>[{size:3}],download:async()=>[Buffer.from('otro')]})}});
 await assert.rejects(almacen.leer('empresa-a','copia-1','sha-incorrecto'),{code:'failed-precondition'});
});
test('la captura consulta todos los documentos con una misma fecha de corte y solo busca empresaId en raíces',async()=>{
 const calls=[],cut=new Date(epoch).toISOString(),root='projects/demo/databases/(default)/documents';
 const api=async(method,path,data)=>{calls.push({method,path,data});if(path==='projects/demo/databases/(default)')return{pointInTimeRecoveryEnablement:'POINT_IN_TIME_RECOVERY_ENABLED',earliestVersionTime:'2026-12-01T00:00:00Z'};if(method==='GET')return{name:root+'/empresas/empresa-a',fields:{}};if(path.endsWith('listCollectionIds'))return{collectionIds:[]};if(data.structuredQuery.from[0].collectionId==='ots')return[{document:{name:root+'/ots/ot-a',fields:companyField}}];return[];};
 const source=crearFuente({api,projectId:'demo',bucket:{name:'operativo',getFiles:async()=>[[],null]},ahora:()=>epoch});const p=await source.capturar('empresa-a',cut);assert.equal(p.documentos.length,2);for(const c of calls.filter(c=>c.data?.structuredQuery||c.path.endsWith('listCollectionIds')))assert.equal(c.data.readTime,cut);assert(calls.some(c=>c.path.includes('readTime=')));assert(calls.filter(c=>c.data?.structuredQuery).every(c=>c.data.structuredQuery.where.fieldFilter.value.stringValue==='empresa-a'));
});

test('procesa varias páginas y no marca verificado un inventario incompleto por paginación',async()=>{
 const e=env();e.state.paquete.archivos=Array.from({length:270},(_,i)=>file('empresas/empresa-a/sheq/foto-'+i+'.png'));
 await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});const r=await e.run();assert.equal(r.estado,'verificado');assert.equal(r.comprobados,270);assert.equal(e.state.verificaciones,270);
});
test('si se pierde una página, la captura queda fallida en vez de verificar parcialmente',async()=>{
 const e=env();await e.servicio.solicitar('empresa-a','copia-1',{uid:'super'});await e.servicio.procesar('empresa-a','copia-1');e.db.documentos.get('respaldosEmpresas/empresa-a/copias/copia-1').paginas=[];
 assert.equal((await e.servicio.procesar('empresa-a','copia-1')).estado,'error');
});
test('no acepta un bucket de respaldos público ni una región que genere transferencias no previstas',async()=>{
 for(const m of [{location:'US-CENTRAL1',iamConfiguration:{publicAccessPrevention:'inherited'}},{location:'EU',iamConfiguration:{publicAccessPrevention:'enforced',uniformBucketLevelAccess:{enabled:true}}}]){
  const a=crearAlmacen({origen:{name:'operativo'},destino:{name:'backup',getMetadata:async()=>[m]}});await assert.rejects(a.validarDestino(),{code:'failed-precondition'});
 }
});
test('no declara cobertura completa si aparece otra colección con datos de la empresa',async()=>{
 const api=async(method,path,data)=>{if(path.endsWith('/(default)'))return{pointInTimeRecoveryEnablement:'POINT_IN_TIME_RECOVERY_ENABLED'};if(path.endsWith(':listCollectionIds'))return{collectionIds:['moduloNuevo']};return[{document:{name:'projects/demo/databases/(default)/documents/moduloNuevo/a',fields:companyField}}];};
 const source=crearFuente({api,projectId:'demo',bucket:{name:'operativo'},ahora:()=>epoch});await assert.rejects(source.capturar('empresa-a',new Date(epoch).toISOString()),{code:'failed-precondition'});
});
