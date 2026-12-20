const {id,hash,serializar,validarPaquete,fail}=require('./respaldo-empresa-formato');
const TERMINALES=new Set(['verificado','incompleto','error','vencido']);
const LEASE=10*60*1000;
function crearServicio({db,fuente,almacen,ahora=()=>Date.now(),permitirRecuperacion=null,recuperacionHabilitada=false}) {
  const control=empresa=>db.collection('respaldosEmpresas').doc(id(empresa));
  const ref=(empresa,copia)=>control(empresa).collection('copias').doc(id(copia));
  const publicJob=j=>({id:j.id,empresaId:j.empresaId,estado:j.estado,fechaCorte:j.fechaCorte,creadoEn:j.creadoEn,verificadoEn:j.verificadoEn||null,venceEn:j.venceEn,documentos:j.documentos||0,archivos:j.archivos||0,bytes:j.bytes||0,copiados:j.copiados||0,comprobados:j.comprobados||0,faltantes:j.faltantes||[],mensaje:j.mensaje||'',origen:j.origen});
  async function consultar(empresa){
    id(empresa);const [company,list,lock]=await Promise.all([db.collection('empresas').doc(empresa).get(),control(empresa).collection('copias').orderBy('creadoEn','desc').limit(30).get(),control(empresa).get()]);
    if(!company.exists)fail('not-found','La empresa no existe.');
    return{empresaId:empresa,nombre:company.data().nombre||empresa,retencionDias:14,copiaActiva:lock.data()?.activa||null,mantenimiento:!!lock.data()?.mantenimiento&&lock.data()?.mantenimientoHasta>ahora(),copias:list.docs.map(d=>publicJob(d.data()))};
  }
  async function solicitar(empresa,copia,usuario,origen='manual'){
    await almacen.validarDestino?.();
    id(empresa);id(copia);const company=await db.collection('empresas').doc(empresa).get();if(!company.exists)fail('not-found','La empresa no existe.');
    const corte=Math.floor(ahora()/60000)*60000;
    await db.runTransaction(async tx=>{
      const [old,lock,recovery]=await Promise.all([tx.get(ref(empresa,copia)),tx.get(control(empresa)),tx.get(db.collection('recuperacionesEmpresas').doc(empresa))]);
      if(old.exists){if(old.data().empresaId!==empresa)fail('permission-denied','La copia pertenece a otra empresa.');return;}
      if(lock.data()?.eliminando)fail('failed-precondition','La empresa se está eliminando con sus respaldos.');
      if(recovery.data()?.bloqueada&&recovery.data()?.solicitudId!==permitirRecuperacion)fail('failed-precondition','La empresa está en recuperación.');
      if(lock.data()?.activa||(lock.data()?.mantenimiento&&lock.data()?.mantenimientoHasta>ahora()))fail('failed-precondition','Ya hay una captura o limpieza en curso para esta empresa.');
      tx.set(ref(empresa,copia),{id:copia,empresaId:empresa,estado:'pendiente',revision:1,fechaCorte:new Date(corte).toISOString(),creadoEn:ahora(),venceEn:corte+14*86400000,solicitadoPor:usuario.uid,origen,intentos:0,copiados:0,comprobados:0});
      tx.set(control(empresa),{activa:copia,mantenimiento:false});
    });return publicJob((await ref(empresa,copia).get()).data());
  }
  async function actualizar(empresa,copia,datos,lease){
    await db.runTransaction(async tx=>{
      const [snap,lock]=await Promise.all([tx.get(ref(empresa,copia)),tx.get(control(empresa))]);const current=snap.data();
      if(current?.lease!==lease)fail('aborted','Otro proceso continúa esta copia.');
      tx.update(ref(empresa,copia),{...datos,lease:null,leaseHasta:0,revision:current.revision+1,actualizadoEn:ahora()});
      if(TERMINALES.has(datos.estado)&&lock.data()?.activa===copia)tx.set(control(empresa),{activa:null,mantenimiento:false});
    });
  }
  async function procesar(empresa,copia){
    id(empresa);id(copia);const lease=hash(String(ahora())+Math.random());
    const job=await db.runTransaction(async tx=>{
      const [snap,lock]=await Promise.all([tx.get(ref(empresa,copia)),tx.get(control(empresa))]);const j=snap.data();
      if(!j||lock.data()?.eliminando||TERMINALES.has(j.estado)||j.leaseHasta>ahora()||(lock.data()?.mantenimiento&&lock.data()?.mantenimientoHasta>ahora()))return null;
      if(j.empresaId!==empresa||j.id!==copia||lock.data()?.activa!==copia)fail('permission-denied','El control no coincide con esta captura.');
      tx.update(ref(empresa,copia),{lease,leaseHasta:ahora()+LEASE,intentos:j.intentos+1});return j;
    });
    if(!job)return{omitido:true};
    try{
      if(job.estado==='pendiente'){
        if(job.intentos>=3)fail('resource-exhausted','La captura se interrumpió varias veces. Requiere revisión técnica antes de reintentar.');
        const paquete=await almacen.recuperar?.(empresa,copia)||await fuente.capturar(empresa,job.fechaCorte);
        if(paquete.fechaCorte!==job.fechaCorte)fail('failed-precondition','El paquete previo no corresponde a la fecha de esta captura.');
        const resumen=validarPaquete(paquete,empresa);
        if(serializar(paquete).length>180*1024**2)fail('resource-exhausted','El respaldo supera el límite de captura de esta versión.');
        const saved=await almacen.guardar(empresa,copia,paquete);
        await actualizar(empresa,copia,{estado:'copiando',sha256:saved.sha256,paginas:saved.paginas||[],documentos:resumen.documentos,archivos:resumen.archivos,bytes:resumen.bytes,faltantes:resumen.faltantes.slice(0,100),totalFaltantes:resumen.faltantes.length,porColeccion:resumen.porColeccion},lease);
      }else{
        const verifying=job.estado==='verificando',position=verifying?job.comprobados:job.copiados;
        const numero=Math.floor(position/250),page=job.paginas?.[numero];
        const files=page?await almacen.leerPagina(empresa,copia,numero,page.sha256):[];
        const group=files.slice(position%250,position%250+100);
        if(position<job.archivos&&!group.length)fail('failed-precondition','Falta una página del inventario de archivos.');
        for(let i=0;i<group.length;i+=5)await Promise.all(group.slice(i,i+5).map(f=>verifying?almacen.verificar(empresa,f):almacen.copiar(empresa,f)));
        const cursor=position+group.length;
        const estado=cursor<job.archivos?job.estado:verifying?(job.totalFaltantes?'incompleto':'verificado'):'verificando';
        if(['verificado','incompleto'].includes(estado)){
          const packageData=await almacen.leer(empresa,copia,job.sha256),summary=validarPaquete(packageData,empresa);
          if(packageData.fechaCorte!==job.fechaCorte||summary.archivos!==job.archivos||summary.documentos!==job.documentos||summary.faltantes.length!==(job.totalFaltantes||0))fail('failed-precondition','El paquete no coincide con la captura inicial.');
        }
        await actualizar(empresa,copia,{estado,[verifying?'comprobados':'copiados']:cursor,...(estado==='verificado'?{verificadoEn:ahora(),mensaje:''}:estado==='incompleto'?{mensaje:'No se puede ofrecer una recuperación completa: faltan archivos referenciados en el origen.'}:{})},lease);
      }
    }catch(e){
      if(e.code==='aborted')throw e;
      await actualizar(empresa,copia,{estado:'error',mensaje:e.message||'La copia no pudo verificarse.'},lease);
    }
    return publicJob((await ref(empresa,copia).get()).data());
  }
  async function continuar(empresa,copia){
    const snap=await ref(empresa,copia).get();if(!snap.exists)fail('not-found','No existe esa captura.');
    const job=snap.data();if(TERMINALES.has(job.estado))return publicJob(job);
    if(job.leaseHasta>ahora())fail('failed-precondition','El servidor ya está trabajando en esta captura.');
    if(job.intentos>=20000)fail('resource-exhausted','La captura requiere revisión técnica por cantidad de pasos.');
    await db.runTransaction(async tx=>{const current=await tx.get(ref(empresa,copia));tx.update(ref(empresa,copia),{revision:current.data().revision+1});});
    return publicJob((await ref(empresa,copia).get()).data());
  }
  async function preparar(empresa,copia){
    const snap=await ref(empresa,copia).get();if(!snap.exists)fail('not-found','No existe ese respaldo.');const job=snap.data();
    if(job.estado!=='verificado'||job.empresaId!==empresa)fail('failed-precondition','Selecciona un respaldo verificado que no haya sido retirado.');
    const paquete=await almacen.leer(empresa,copia,job.sha256),summary=validarPaquete(paquete,empresa);
    if(summary.faltantes.length)fail('failed-precondition','El respaldo contiene referencias sin archivo.');
    // No se escribe en los registros operativos: es una comprobación y vista previa.
    return{empresaId:empresa,copiaId:copia,sha256:job.sha256,fechaCorte:paquete.fechaCorte,documentos:summary.documentos,archivos:summary.archivos,bytes:summary.bytes,porColeccion:summary.porColeccion,fueraDeRetencion:job.venceEn<ahora(),puedeAplicar:recuperacionHabilitada,mensaje:recuperacionHabilitada?'Recuperar reemplazará los datos operativos de esta empresa por los de esta fecha. Se conservarán su plan y condiciones comerciales actuales; las contraseñas no se modifican.':'La aplicación de la recuperación aún no está habilitada en este servidor.'};
  }
  async function limpiar(empresa){
    await almacen.validarDestino?.();
    const lease=hash(String(ahora())+Math.random());
    id(empresa);await db.runTransaction(async tx=>{const [c,r]=await Promise.all([tx.get(control(empresa)),tx.get(db.collection('recuperacionesEmpresas').doc(empresa))]);if(r.data()?.bloqueada||c.data()?.activa||(c.data()?.mantenimiento&&c.data()?.mantenimientoHasta>ahora()))fail('failed-precondition','Espera a que termine la captura, recuperación o limpieza.');tx.set(control(empresa),{activa:null,mantenimiento:true,mantenimientoLease:lease,mantenimientoHasta:ahora()+LEASE});});
    let pendiente=false;
    try{
      const list=await control(empresa).collection('copias').orderBy('creadoEn','desc').get();
      const jobs=list.docs.map(d=>d.data()),latest=jobs.find(j=>j.estado==='verificado'),keep=new Set(),expired=[];
      // Conserva siempre el último respaldo verificado, aunque fallen las nuevas capturas.
      for(const j of jobs){if(j.estado==='vencido')continue;const protect=j.id===latest?.id||j.venceEn>=ahora();if(!j.sha256){if(!protect)expired.push(j);continue;}const p=await almacen.leer(empresa,j.id,j.sha256);if(protect)p.archivos.forEach(f=>keep.add(f.clave));else expired.push(j);}
      for(const j of expired){await almacen.retirarPaquete(empresa,j.id);await db.runTransaction(async tx=>{await tx.get(ref(empresa,j.id));tx.update(ref(empresa,j.id),{estado:'vencido',eliminadoEn:ahora()});});}
      if(almacen.retirarEstados){
        const antiguas=await db.collection('recuperacionesEmpresas').doc(empresa).collection('solicitudes').where('finEn','<=',ahora()-14*86400000).get();
        let limpiados=0;
        for(const d of antiguas.docs){const j=d.data();if((!j.plan&&!j.planCancelacion)||j.planEliminado)continue;if(limpiados>=20){pendiente=true;break;}
          await almacen.retirarEstados(empresa,j.id);await db.runTransaction(async tx=>{await tx.get(refRecuperacion(empresa,j.id));tx.update(refRecuperacion(empresa,j.id),{plan:null,planCancelacion:null,planEliminado:true});});limpiados++;
        }
      }
      const gc=await almacen.recolectar(empresa,keep);pendiente=pendiente||!!gc?.pendiente;return{copiasVencidas:expired.length,ultimoVerificadoConservado:latest?.id||null,limpiezaPendiente:pendiente};
    }finally{await db.runTransaction(async tx=>{const c=await tx.get(control(empresa));if(c.data()?.mantenimientoLease===lease)tx.set(control(empresa),{activa:null,mantenimiento:false,limpiezaPendiente:pendiente});});}
  }
  const refRecuperacion=(empresa,solicitud)=>db.collection('recuperacionesEmpresas').doc(empresa).collection('solicitudes').doc(solicitud);
  return{consultar,solicitar,procesar,continuar,preparar,limpiar};
}
module.exports={crearServicio};
