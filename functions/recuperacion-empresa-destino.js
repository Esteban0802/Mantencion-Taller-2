const {validarDocumento,fail,serializar,hash}=require('./respaldo-empresa-formato');
function crearDestino({api,projectId,auth,origen,archivo}){
 const base='projects/'+projectId+'/databases/(default)/documents';
 const path=r=>base+'/'+r.split('/').map(encodeURIComponent).join('/');
 async function obtener(ruta){try{return await api('GET',path(ruta));}catch(e){if(e.code==='not-found')return null;throw e;}}
 async function validarUsuarios(documentos){
  for(const d of documentos.filter(d=>/^usuarios\/[^/]+$/.test(d.ruta))){
   const uid=d.ruta.split('/')[1],actual=await obtener(d.ruta);
   if(actual&&(actual.fields?.empresaId?.stringValue!==d.campos.empresaId?.stringValue||actual.fields?.rol?.stringValue==='super_admin'))fail('permission-denied','Un usuario cambió de empresa o es Super Admin: '+uid);
   let cuenta;try{cuenta=await auth.getUser(uid);}catch{fail('failed-precondition','Falta una cuenta de acceso del respaldo. Requiere revisión antes de recuperar: '+uid);}
   const correo=d.campos.correo?.stringValue;
   if(correo&&cuenta.email?.toLowerCase()!==correo.toLowerCase())fail('failed-precondition','El correo de acceso cambió desde el respaldo: '+uid);
  }
 }
 async function validarAmbito(empresa,documentos){
  for(const d of documentos){
   const root=d.ruta.split('/').slice(0,2).join('/'),actual=await obtener(root);
   if(actual&&root!=='empresas/'+empresa&&(actual.fields?.empresaId?.stringValue!==empresa||actual.fields?.rol?.stringValue==='super_admin'))fail('permission-denied','Existe un identificador de otra empresa: '+root);
  }
 }
 async function lote(empresa,operaciones){
  const writes=[];
  for(const op of operaciones){
   const d=op.documento,parent=d.ruta.split('/').slice(0,-2).join('/');
   validarDocumento(d,empresa,parent||null);
   const actual=await obtener(d.ruta);
   if(actual){
    const root=d.ruta.split('/').slice(0,2).join('/'),raiz=root===d.ruta?actual:await obtener(root);
    if(!raiz||(root!=='empresas/'+empresa&&raiz.fields?.empresaId?.stringValue!==empresa)||(actual.fields?.empresaId&&actual.fields.empresaId.stringValue!==empresa)||actual.fields?.rol?.stringValue==='super_admin')fail('permission-denied','El registro actual no pertenece a la empresa: '+d.ruta);
   }
   if(op.borrar&&!actual)continue;
   if(!op.borrar&&actual&&hash(serializar(actual.fields||{}))===hash(serializar(d.campos)))continue;
   const pre=actual?{updateTime:actual.updateTime}:{exists:false};
   writes.push({...op.borrar?{delete:base+'/'+d.ruta}:{update:{name:base+'/'+d.ruta,fields:d.campos}},currentDocument:pre});
  }
  if(writes.length)await api('POST',base+':commit',{writes});
 }
 async function meta(file){try{return(await file.getMetadata())[0];}catch(e){if(Number(e.code)===404)return null;throw e;}}
 async function restaurarArchivo(empresa,job,f){
  if(!f.clave.startsWith('empresas/'+empresa+'/archivos/'))fail('permission-denied','Archivo ajeno.');
  const source=archivo.file(f.clave),sm=await meta(source);
  if(!sm||sm.crc32c!==f.crc32c||Number(sm.size)!==f.bytes)fail('failed-precondition','El archivo del respaldo no coincide.');
  const target=origen.file(f.nombre),current=await meta(target);
  const metadata={...(f.metadata||{}),vectariaRecuperacion:job};
  const metadataCorrecta=m=>m?.contentType===f.contentType&&Object.entries(metadata).every(([k,v])=>m.metadata?.[k]===v);
  if(current?.metadata?.vectariaRecuperacion===job&&current.crc32c===f.crc32c&&Number(current.size)===f.bytes&&metadataCorrecta(current))return;
  await archivo.file(f.clave,{generation:sm.generation}).copy(target,{preconditionOpts:{ifGenerationMatch:current?.generation||0},contentType:f.contentType,cacheControl:'private, max-age=0',metadata});
  const result=await meta(target);
  if(!result||result.crc32c!==f.crc32c||Number(result.size)!==f.bytes||(f.md5&&result.md5Hash!==f.md5)||!metadataCorrecta(result))fail('failed-precondition','No se pudo verificar el archivo recuperado.');
 }
 async function retirarArchivo(f){
  const current=await meta(origen.file(f.nombre));if(!current)return;
  if(String(current.generation)!==f.generacion)fail('failed-precondition','Un archivo cambió durante el mantenimiento: '+f.nombre);
  await origen.file(f.nombre,{generation:current.generation}).delete({ignoreNotFound:true});
 }
 async function archivosActuales(nombres){
  const result=[];for(const nombre of nombres){const m=await meta(origen.file(nombre));if(m)result.push({nombre,generacion:String(m.generation)});}return result;
 }
 return {validarUsuarios,validarAmbito,lote,restaurarArchivo,retirarArchivo,archivosActuales};
}
module.exports={crearDestino};
