const {COLECCIONES,EXCLUIDAS,validarDocumento,prefijosEmpresa,claveArchivo,fail}=require('./respaldo-empresa-formato');
const esc = path => path.split('/').map(encodeURIComponent).join('/');
function crearFuente({api,projectId,bucket,ahora=()=>Date.now(),maxDocumentos=100000,maxBytes=150*1024**2}) {
  const call=api;
  const database='projects/'+projectId+'/databases/(default)',root=database+'/documents';
  async function capturar(empresaId,fechaCorte){
    const inicio=ahora();
    const api=(...args)=>{if(ahora()-inicio>420000)fail('resource-exhausted','La captura de datos superó el tiempo permitido; requiere particionar esta empresa antes de activarla.');return call(...args);};
    const meta=await api('GET',database);
    if(meta.pointInTimeRecoveryEnablement!=='POINT_IN_TIME_RECOVERY_ENABLED')fail('failed-precondition','Activa PITR antes de generar los respaldos por empresa.');
    if(Date.parse(fechaCorte)<Date.parse(meta.earliestVersionTime))fail('failed-precondition','La fecha de corte ya no está disponible.');
    // Una colección nueva con datos de empresa debe auditarse antes de declarar cobertura completa.
    let rootToken;
    do{
      const roots=await api('POST',root+':listCollectionIds',{readTime:fechaCorte,pageSize:100,...(rootToken?{pageToken:rootToken}:{})});
      for(const collection of roots.collectionIds||[])if(collection!=='empresas'&&!COLECCIONES.includes(collection)&&!EXCLUIDAS.includes(collection)){
        const check=await api('POST',root+':runQuery',{readTime:fechaCorte,structuredQuery:{from:[{collectionId:collection}],limit:1,where:{fieldFilter:{field:{fieldPath:'empresaId'},op:'EQUAL',value:{stringValue:empresaId}}}}});
        if(check.some(r=>r.document))fail('failed-precondition','Hay una colección pendiente de cubrir en el respaldo: '+collection);
      }
      rootToken=roots.nextPageToken;
    }while(rootToken);
    const documentos=[],seen=new Set();let bytes=0;
    async function add(raw,parent=null){
      if(!raw.name?.startsWith(root+'/'))fail('permission-denied','El documento proviene de otra base.');
      const ruta=raw.name.slice(root.length+1),d={ruta,campos:raw.fields||{}};
      if(seen.has(ruta))return;
      validarDocumento(d,empresaId,parent);seen.add(ruta);documentos.push(d);bytes+=Buffer.byteLength(JSON.stringify(d));
      if(documentos.length>maxDocumentos||bytes>maxBytes||ahora()-Date.parse(fechaCorte)>6*86400000)fail('resource-exhausted','La captura supera los límites de esta primera versión o venció su fecha de corte.');
      let token;
      do{
        const children=await api('POST',root+'/'+esc(ruta)+':listCollectionIds',{readTime:fechaCorte,pageSize:100,...(token?{pageToken:token}:{})});
        for(const collection of children.collectionIds||[])await query(ruta,collection,false);
        token=children.nextPageToken;
      }while(token);
    }
    async function query(parent,collection,filter){
      let cursor;
      do{
        const structuredQuery={from:[{collectionId:collection}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:50,...(filter?{where:{fieldFilter:{field:{fieldPath:'empresaId'},op:'EQUAL',value:{stringValue:empresaId}}}}:{}),...(cursor?{startAt:{values:[{referenceValue:cursor}],before:false}}:{})};
        const result=await api('POST',root+(parent?'/'+esc(parent):'')+':runQuery',{structuredQuery,readTime:fechaCorte});
        const page=result.filter(r=>r.document).map(r=>r.document);
        // Limita la concurrencia de metadatos de subcolecciones.
        for(let i=0;i<page.length;i+=5)await Promise.all(page.slice(i,i+5).map(raw=>add(raw,parent||null)));
        cursor=page.length===50?page.at(-1).name:null;
      }while(cursor);
    }
    const empresa=await api('GET',root+'/empresas/'+encodeURIComponent(empresaId)+'?readTime='+encodeURIComponent(fechaCorte));
    await add(empresa);
    for(const collection of COLECCIONES)await query('',collection,true);
    const archivos=[],prefijos=prefijosEmpresa(empresaId,documentos),names=new Set();
    for(const prefix of prefijos){
      let pageToken;
      do{
        const [files,next]=await bucket.getFiles({prefix,maxResults:500,autoPaginate:false,...(pageToken?{pageToken}:{})});
        for(const file of files){
          if(names.has(file.name)||file.name.endsWith('/'))continue;
          const m=file.metadata; if(!m?.generation||!m.crc32c)fail('failed-precondition','No se pudo verificar un archivo del origen.');
          if(!Number.isFinite(Date.parse(m.updated)))fail('failed-precondition','No se pudo comprobar la fecha del archivo.');
          if(Date.parse(m.updated)>Date.parse(fechaCorte))continue;
          const f={nombre:file.name,generacion:String(m.generation),bytes:Number(m.size),crc32c:m.crc32c,md5:m.md5Hash||null,contentType:m.contentType||'application/octet-stream',metadata:m.metadata||{}};
          f.clave=claveArchivo(empresaId,f);archivos.push(f);names.add(file.name);
        }
        pageToken=next?.pageToken;
      }while(pageToken);
    }
    documentos.sort((a,b)=>a.ruta.localeCompare(b.ruta));archivos.sort((a,b)=>a.nombre.localeCompare(b.nombre));
    return {version:1,empresaId,fechaCorte,bucketOrigen:bucket.name,documentos,archivos};
  }
  async function validarConfiguracion(){const m=await call('GET',database);if(m.pointInTimeRecoveryEnablement!=='POINT_IN_TIME_RECOVERY_ENABLED')fail('failed-precondition','Activa PITR antes de iniciar una recuperación.');}
  return {capturar,validarConfiguracion};
}
module.exports={crearFuente};
