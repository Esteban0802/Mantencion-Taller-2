const {gzipSync,gunzipSync}=require('node:zlib');
const {hash,serializar,id,validarPaquete,fail}=require('./respaldo-empresa-formato');
function crearAlmacen({origen,destino}) {
  if(!destino?.name||destino.name===origen.name)fail('failed-precondition','Configura un bucket privado de respaldos separado del almacenamiento operativo.');
  const base=(empresa,copia)=>'empresas/'+id(empresa)+'/copias/'+id(copia)+'/paquete.json.gz';
  let checked;
  async function validarDestino(){
    if(!checked)checked=destino.getMetadata().then(([m])=>{
      if(m.iamConfiguration?.publicAccessPrevention!=='enforced'||m.iamConfiguration?.uniformBucketLevelAccess?.enabled!==true)fail('failed-precondition','El bucket de respaldos debe impedir acceso público y usar permisos uniformes.');
      if(m.location!=='US-CENTRAL1')fail('failed-precondition','El almacenamiento de respaldos debe estar en us-central1 para esta versión.');
    }).catch(e=>{checked=null;throw e;});
    await checked;
  }
  async function metadata(file){try{return(await file.getMetadata())[0];}catch(e){if(Number(e.code)===404)return null;throw e;}}
  async function guardar(empresa,copia,paquete){
    await validarDestino();
    validarPaquete(paquete,empresa);
    const paginas=[];
    for(let i=0;i<paquete.archivos.length;i+=250){
      const page=gzipSync(serializar(paquete.archivos.slice(i,i+250))),sha256=hash(page),numero=i/250;
      const target=destino.file('empresas/'+id(empresa)+'/copias/'+id(copia)+'/archivos-'+numero+'.json.gz');
      const oldPage=await metadata(target);
      if(oldPage){if(oldPage.metadata?.sha256!==sha256)fail('already-exists','La página de archivos ya contiene otro contenido.');}
      else await target.save(page,{resumable:false,preconditionOpts:{ifGenerationMatch:0},contentType:'application/gzip',metadata:{cacheControl:'private, no-store',metadata:{sha256,empresaId:empresa,backupFormato:'1'}}});
      paginas.push({sha256,cantidad:Math.min(250,paquete.archivos.length-i)});
    }
    const bytes=gzipSync(serializar(paquete)),digest=hash(bytes),file=destino.file(base(empresa,copia));
    const old=await metadata(file);
    if(old){if(old.metadata?.sha256!==digest)fail('already-exists','Ya existe otro paquete para esa copia.');return{sha256:digest,bytes:bytes.length,paginas};}
    await file.save(bytes,{resumable:false,preconditionOpts:{ifGenerationMatch:0},contentType:'application/gzip',metadata:{cacheControl:'private, no-store',metadata:{sha256:digest,empresaId:empresa,backupFormato:'1'}}});
    return {sha256:digest,bytes:bytes.length,paginas};
  }
  async function leerPagina(empresa,copia,numero,digest){
    await validarDestino();
    if(!Number.isInteger(numero)||numero<0||numero>10000)fail('invalid-argument','Página de archivos no válida.');
    const file=destino.file('empresas/'+id(empresa)+'/copias/'+id(copia)+'/archivos-'+numero+'.json.gz');
    const m=await metadata(file);if(!m||Number(m.size)>2*1024**2)fail('failed-precondition','No existe una página de archivos válida.');
    const [bytes]=await file.download();if(hash(bytes)!==digest)fail('failed-precondition','La página de archivos fue modificada.');
    const files=JSON.parse(gunzipSync(bytes,{maxOutputLength:4*1024**2}));
    if(!Array.isArray(files)||files.length>250)fail('failed-precondition','La página supera el tamaño permitido.');return files;
  }
  async function leer(empresa,copia,digest){
    await validarDestino();
    const file=destino.file(base(empresa,copia)),meta=await metadata(file);
    if(!meta||Number(meta.size)>180*1024**2)fail('failed-precondition','No se encuentra un paquete válido.');
    const [bytes]=await file.download();if(hash(bytes)!==digest)fail('failed-precondition','El paquete de datos no coincide con su verificación.');
    let paquete;try{paquete=JSON.parse(gunzipSync(bytes,{maxOutputLength:180*1024**2}));}catch{fail('failed-precondition','El paquete no se puede leer.');}
    validarPaquete(paquete,empresa);return paquete;
  }
  async function recuperar(empresa,copia){
    await validarDestino();const m=await metadata(destino.file(base(empresa,copia)));
    if(!m)return null;if(!m.metadata?.sha256)fail('failed-precondition','El paquete previo no tiene verificación.');
    return leer(empresa,copia,m.metadata.sha256);
  }
  async function copiar(empresa,archivo){
    await validarDestino();
    const keyPrefix='empresas/'+id(empresa)+'/archivos/';
    if(!archivo.clave.startsWith(keyPrefix))fail('permission-denied','Destino de archivo ajeno a la empresa.');
    const target=destino.file(archivo.clave);let meta=await metadata(target);
    if(!meta){
      try{await origen.file(archivo.nombre,{generation:archivo.generacion}).copy(target,{preconditionOpts:{ifGenerationMatch:0},cacheControl:'private, no-store',metadata:{empresaId:empresa,backupFormato:'1'}});}
      catch(e){if(Number(e.code)!==412)throw e;}
      meta=await metadata(target);
    }
    if(!meta||Number(meta.size)!==archivo.bytes||meta.crc32c!==archivo.crc32c||(archivo.md5&&meta.md5Hash!==archivo.md5))fail('failed-precondition','No coincide el archivo respaldado: '+archivo.nombre);
    if(meta.metadata?.firebaseStorageDownloadTokens)fail('failed-precondition','El destino de respaldos no debe exponer tokens de descarga.');
    return archivo.bytes;
  }
  async function verificar(empresa,archivo){
    if(!archivo.clave.startsWith('empresas/'+id(empresa)+'/archivos/'))fail('permission-denied','Archivo ajeno a la empresa.');
    const meta=await metadata(destino.file(archivo.clave));
    if(!meta||meta.crc32c!==archivo.crc32c||Number(meta.size)!==archivo.bytes||(archivo.md5&&meta.md5Hash!==archivo.md5))fail('failed-precondition','Falta un archivo o no coincide su contenido: '+archivo.nombre);
  }
  async function retirarPaquete(empresa,copia){
    const prefix='empresas/'+id(empresa)+'/copias/'+id(copia)+'/';let token;
    do{const [files,next]=await destino.getFiles({prefix,autoPaginate:false,maxResults:200,...(token?{pageToken:token}:{})});for(let i=0;i<files.length;i+=10)await Promise.all(files.slice(i,i+10).map(file=>destino.file(file.name,{generation:file.metadata.generation}).delete({ignoreNotFound:true})));token=next?.pageToken;}while(token);
  }
  async function recolectar(empresa,conservar){
    // El llamador debe mantener el bloqueo exclusivo de respaldos de esta empresa.
    const prefix='empresas/'+id(empresa)+'/archivos/';let token,retirados=0;
    do{const [files,next]=await destino.getFiles({prefix,autoPaginate:false,maxResults:200,...(token?{pageToken:token}:{})});
      const candidatos=files.filter(f=>!conservar.has(f.name));
      for(let i=0;i<candidatos.length;i+=10){
        const lote=candidatos.slice(i,i+10);
        await Promise.all(lote.map(file=>destino.file(file.name,{generation:file.metadata.generation}).delete({ignoreNotFound:true})));
        retirados+=lote.length;if(retirados>=1000)return{retirados,pendiente:true};
      }
      token=next?.pageToken;
    }while(token);
    return{retirados,pendiente:false};
  }
  async function guardarEstado(empresa,solicitud,estado){
    await validarDestino();const bytes=gzipSync(serializar(estado)),sha256=hash(bytes);
    const nombre='empresas/'+id(empresa)+'/recuperaciones/'+id(solicitud)+'/'+sha256+'.json.gz';
    const f=destino.file(nombre);if(!await metadata(f))await f.save(bytes,{resumable:false,preconditionOpts:{ifGenerationMatch:0},contentType:'application/gzip',metadata:{cacheControl:'private, no-store',metadata:{sha256,empresaId:empresa}}});
    return{nombre,sha256};
  }
  async function leerEstado(empresa,estado){
    await validarDestino();if(!estado?.nombre?.startsWith('empresas/'+id(empresa)+'/recuperaciones/'))fail('permission-denied','Plan de otra empresa.');
    const f=destino.file(estado.nombre),m=await metadata(f);if(!m||Number(m.size)>300*1024**2)fail('failed-precondition','No existe el plan de recuperación.');
    const [bytes]=await f.download();if(hash(bytes)!==estado.sha256)fail('failed-precondition','El plan fue modificado.');
    return JSON.parse(gunzipSync(bytes,{maxOutputLength:300*1024**2}));
  }
  async function retirarEstados(empresa,solicitud){
    const prefix='empresas/'+id(empresa)+'/recuperaciones/'+id(solicitud)+'/';let token;
    do{const [files,next]=await destino.getFiles({prefix,autoPaginate:false,maxResults:200,...(token?{pageToken:token}:{})});
      for(const f of files)await destino.file(f.name,{generation:f.metadata.generation}).delete({ignoreNotFound:true});
      token=next?.pageToken;
    }while(token);
  }
  return{validarDestino,guardar,leer,recuperar,leerPagina,copiar,verificar,retirarPaquete,recolectar,guardarEstado,leerEstado,retirarEstados};
}
module.exports={crearAlmacen};
