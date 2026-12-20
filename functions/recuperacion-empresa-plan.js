const {validarPaquete,serializar,hash,fail}=require('./respaldo-empresa-formato');
const COMERCIALES=['activa','estado','suscripcion','plan','planId','maxUsuarios','maxOTMensuales','maxOSServicioMensuales','maxSucursales','maxStorageGB','maxModulosElegibles','modulosContratados','modulos','contratacionPorSucursal','sucursalFacturacionId','pruebaGratuita','pruebaElegible','pruebaElegibleHasta'];
function planificar(objetivo,actual){
 validarPaquete(objetivo,objetivo.empresaId);validarPaquete(actual,objetivo.empresaId);
 if(objetivo.bucketOrigen!==actual.bucketOrigen)fail('failed-precondition','La copia pertenece a otro almacenamiento operativo.');
 for(const d of [...objetivo.documentos,...actual.documentos])if(d.ruta.startsWith('usuarios/')&&d.campos.rol?.stringValue==='super_admin')fail('permission-denied','La recuperación no puede modificar perfiles Super Admin.');
 const documentos=structuredClone(objetivo.documentos),empresa=documentos.find(d=>d.ruta==='empresas/'+objetivo.empresaId);
 // Los pagos pertenecen a la relación comercial actual, no al estado de los trabajos.
 const pagos='empresas/'+objetivo.empresaId+'/pagos/';
 const historialPrueba='empresas/'+objetivo.empresaId+'/historialPrueba/';
 for(let i=documentos.length-1;i>=0;i--)if(documentos[i].ruta.startsWith(pagos)||documentos[i].ruta.startsWith(historialPrueba))documentos.splice(i,1);
 documentos.push(...structuredClone(actual.documentos.filter(d=>d.ruta.startsWith(pagos)||d.ruta.startsWith(historialPrueba))));
 const comercialSucursal=r=>/^sucursales\/[^/]+\/(consumosMensuales|historialContrato)\//.test(r);
 for(const d of actual.documentos.filter(d=>/^sucursales\/[^/]+$/.test(d.ruta)&&d.campos.contrato))if(!documentos.some(a=>a.ruta===d.ruta))documentos.push(structuredClone(d));
 for(let i=documentos.length-1;i>=0;i--)if(comercialSucursal(documentos[i].ruta))documentos.splice(i,1);
 const branches=new Set(documentos.filter(d=>/^sucursales\/[^/]+$/.test(d.ruta)).map(d=>d.ruta));
 documentos.push(...structuredClone(actual.documentos.filter(d=>comercialSucursal(d.ruta)&&branches.has(d.ruta.split('/').slice(0,2).join('/')))));
 for(const d of documentos.filter(d=>/^sucursales\/[^/]+$/.test(d.ruta))){const live=actual.documentos.find(a=>a.ruta===d.ruta);for(const k of ['contrato','versionContrato','contratoActualizadoPor','contratoActualizadoEn']){if(live?.campos[k])d.campos[k]=structuredClone(live.campos[k]);}
  if(d.campos.contrato){const bid=d.ruta.split('/')[1],arch=objetivo.archivos.filter(f=>f.metadata?.cuotaSucursalId===bid);d.campos.storageUsadoBytes={integerValue:String(arch.reduce((n,f)=>n+f.bytes,0))};d.campos.storageArchivos={integerValue:String(arch.length)};d.campos.storageReservadoBytes={integerValue:'0'};d.campos.storageCuotaVersion={integerValue:'1'};delete d.campos.storageRecalculando;}
 }
 const presente=actual.documentos.find(d=>d.ruta===empresa.ruta);
 // La recuperación de trabajos no modifica contratos comerciales actuales ni claves de acceso.
 for(const campo of COMERCIALES){delete empresa.campos[campo];if(presente.campos[campo])empresa.campos[campo]=structuredClone(presente.campos[campo]);}
 empresa.campos.storageUsadoBytes={integerValue:String(objetivo.archivos.reduce((n,f)=>n+f.bytes,0))};
 empresa.campos.storageArchivos={integerValue:String(objetivo.archivos.length)};
 empresa.campos.storageReservadoBytes={integerValue:'0'};empresa.campos.storageCuotaVersion={integerValue:'1'};
 delete empresa.campos.storageRecalculando;
 // Las reservas de cargas pendientes son operativas y no deben volver a reservar espacio.
 const archivos=new Set(objetivo.archivos.map(f=>f.nombre));
 for(const d of documentos)if(d.ruta.includes('/reservasAlmacenamiento/')&&d.campos.estado?.stringValue==='reservada')d.campos.estado={stringValue:archivos.has(d.campos.ruta?.stringValue)?'confirmada':'eliminada'};
 const rutas=new Set(documentos.map(d=>d.ruta)),nombres=new Set(objetivo.archivos.map(f=>f.nombre));
 const borrar=actual.documentos.filter(d=>!rutas.has(d.ruta)).sort((a,b)=>b.ruta.split('/').length-a.ruta.split('/').length||a.ruta.localeCompare(b.ruta));
 const escribir=documentos.sort((a,b)=>a.ruta.split('/').length-b.ruta.split('/').length||a.ruta.localeCompare(b.ruta));
 return {empresaId:objetivo.empresaId,documentos:escribir,borrar,archivos:objetivo.archivos,retirar:actual.archivos.filter(f=>!nombres.has(f.nombre)),sha256:hash(serializar({documentos:escribir,borrar,archivos:objetivo.archivos}))};
}
function compararDocumentos(plan,captura){
 const expected=new Map(plan.documentos.map(d=>[d.ruta,hash(serializar(d.campos))]));
 if(captura.documentos.length!==expected.size)fail('failed-precondition','La cantidad de registros recuperados no coincide.');
 for(const d of captura.documentos)if(expected.get(d.ruta)!==hash(serializar(d.campos)))fail('failed-precondition','No coincide el registro recuperado: '+d.ruta);
 const wanted=new Map(plan.archivos.map(f=>[f.nombre,f]));
 if(captura.archivos.length!==wanted.size)fail('failed-precondition','La cantidad de archivos recuperados no coincide.');
 for(const f of captura.archivos){const w=wanted.get(f.nombre);if(!w||f.bytes!==w.bytes||f.crc32c!==w.crc32c||(w.md5&&w.md5!==f.md5)||f.contentType!==w.contentType||Object.entries(w.metadata||{}).some(([k,v])=>k!=='vectariaRecuperacion'&&f.metadata?.[k]!==v))fail('failed-precondition','No coincide el archivo recuperado: '+f.nombre);}
 return true;
}
module.exports={planificar,compararDocumentos,COMERCIALES};
