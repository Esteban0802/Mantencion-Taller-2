const crypto = require('node:crypto');
const VERSION = 1;
const COLECCIONES = Object.freeze([
  'usuarios','sucursales','clientes','equipos','ots','otsResumen','otsPapelera','otsEliminadas',
  'plantillasMantenimiento','plantillasSucursal','inventarioItems','inventarioConfiguraciones',
  'inventarioServicio','inventarioServicioMovimientos','inventarioTaller','inventarioTallerMovimientos',
  'programaciones','programacionSemanas','programacionPublicadaUsuarios','programacionHistorial',
  'programacionAusencias','programacionConfirmaciones','sheqContratos','sheqVehiculos','sheqDocumentos','logsSistema'
]);
const EXCLUIDAS = Object.freeze(['configuracionGlobal','planes','mail','eventosStorage','limpiezasEvidencias','limpiezasSheq','limpiezasVehiculosSheq','limpiezasIdentidad','recuperacionesSistema','controlRecuperacionesSistema','respaldosEmpresas','recuperacionesEmpresas']);
const fail = (code,message) => { throw Object.assign(Error(message),{code}); };
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
function id(value) { if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(value))fail('invalid-argument','Identificador de empresa o copia no válido.');return value; }
function rutaValida(value) { return typeof value==='string'&&value.length<=6000&&value.split('/').every(p=>p&&!['.','..'].includes(p)); }
function canonical(value) { if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value; }
function serializar(value) { return Buffer.from(JSON.stringify(canonical(value))); }
function validarDocumento(documento,empresaId,ancestro=null) {
  id(empresaId);
  if(!documento||!rutaValida(documento.ruta)||documento.ruta.split('/').length%2!==0||!documento.campos||typeof documento.campos!=='object')fail('failed-precondition','Documento inválido en la captura.');
  const parts=documento.ruta.split('/'),company=documento.campos.empresaId?.stringValue;
  if(ancestro){if(!documento.ruta.startsWith(ancestro+'/')||documento.ruta.split('/').length!==ancestro.split('/').length+2)fail('permission-denied','La subcolección no pertenece al documento capturado.');}
  else if(parts.length!==2||!(parts[0]==='empresas'?parts[1]===empresaId:COLECCIONES.includes(parts[0])&&company===empresaId))fail('permission-denied','El documento no pertenece a la empresa.');
  if(company!==undefined&&company!==empresaId)fail('permission-denied','Se detectó información de otra empresa en la captura.');
  return documento;
}
function prefijosEmpresa(empresaId,documentos) {
  const prefixes=new Set(['empresas/'+id(empresaId)+'/']);
  for(const d of documentos)if(/^(ots|otsPapelera|otsEliminadas)\/[^/]+$/.test(d.ruta))prefixes.add('ots/'+d.ruta.split('/')[1]+'/');
  return [...prefixes];
}
function referenciasArchivos(documentos,bucket,prefijos) {
  const references=new Set();
  function visit(v,context=''){
    if(typeof v==='string'){
      let name;
      if(v.startsWith('https://firebasestorage.googleapis.com/')){let u;try{u=new URL(v);}catch{return;}const prefix='/v0/b/'+bucket+'/o/';if(u.pathname.startsWith(prefix)){try{name=decodeURIComponent(u.pathname.slice(prefix.length));}catch{fail('failed-precondition','Hay un enlace de archivo mal formado.');}}else fail('failed-precondition','Hay un archivo de otro almacenamiento que requiere revisión antes de completar el respaldo.');}
      else if(v.startsWith('gs://'+bucket+'/'))name=v.slice(('gs://'+bucket+'/').length);
      else if(['archivoRuta','rutaArchivo','logoRuta','portadaRuta','ruta'].includes(context)&&/^(ots|empresas)\//.test(v))name=v;
      if(name){if(!rutaValida(name)||!prefijos.some(p=>name.startsWith(p)))fail('permission-denied','Un archivo enlazado queda fuera de esta empresa.');references.add(name);}
    } else if(Array.isArray(v))v.forEach(x=>visit(x,context));else if(v&&typeof v==='object')Object.entries(v).forEach(([k,x])=>visit(x,k==='stringValue'?context:k));
  }
  documentos.filter(d=>!d.ruta.includes('/reservasAlmacenamiento/')).forEach(d=>visit(d.campos));return [...references].sort();
}
function claveArchivo(empresaId,archivo) {
  if(!rutaValida(archivo.nombre)||!/^\d+$/.test(archivo.generacion||'')||!archivo.crc32c)fail('failed-precondition','Faltan datos para verificar el archivo.');
  return 'empresas/'+id(empresaId)+'/archivos/'+hash(serializar({ruta:archivo.nombre,generacion:archivo.generacion,crc32c:archivo.crc32c}));
}
function validarPaquete(paquete,empresaId) {
  if(paquete?.version!==VERSION||paquete.empresaId!==id(empresaId)||!Number.isFinite(Date.parse(paquete.fechaCorte))||!Array.isArray(paquete.documentos)||!Array.isArray(paquete.archivos))fail('failed-precondition','El formato de respaldo no es válido para esta empresa.');
  const owned=new Set(),duplicates=new Set();
  for(const d of [...paquete.documentos].sort((a,b)=>a.ruta.split('/').length-b.ruta.split('/').length)){
    if(duplicates.has(d.ruta))fail('failed-precondition','Hay rutas duplicadas en el respaldo.');duplicates.add(d.ruta);
    const parent=d.ruta.split('/').slice(0,-2).join('/');
    if(parent&&!owned.has(parent))fail('failed-precondition','Una subcolección perdió su documento padre.');
    validarDocumento(d,empresaId,parent||null);owned.add(d.ruta);
  }
  if(!owned.has('empresas/'+empresaId))fail('failed-precondition','Falta la empresa en el respaldo.');
  const prefixes=prefijosEmpresa(empresaId,paquete.documentos),names=new Set();
  for(const f of paquete.archivos){
    if(!rutaValida(f.nombre)||!prefixes.some(p=>f.nombre.startsWith(p))||f.clave!==claveArchivo(empresaId,f)||names.has(f.nombre)||!Number.isSafeInteger(f.bytes)||f.bytes<0)fail('permission-denied','Archivo inválido o ajeno a la empresa.');
    names.add(f.nombre);
  }
  const missing=referenciasArchivos(paquete.documentos,paquete.bucketOrigen,prefixes).filter(p=>!names.has(p));
  return {documentos:owned.size,archivos:names.size,bytes:paquete.archivos.reduce((n,f)=>n+f.bytes,0),faltantes:missing,porColeccion:paquete.documentos.reduce((r,d)=>{const c=d.ruta.split('/')[0];r[c]=(r[c]||0)+1;return r;},{})};
}
module.exports={VERSION,COLECCIONES,EXCLUIDAS,id,rutaValida,hash,serializar,validarDocumento,prefijosEmpresa,referenciasArchivos,claveArchivo,validarPaquete,fail};
