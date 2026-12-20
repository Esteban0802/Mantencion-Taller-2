const {getApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getStorage}=require('firebase-admin/storage');
const {crearApi}=require('./respaldos-sistema');
const {crearFuente}=require('./respaldo-empresa-fuente');
const {crearAlmacen}=require('./respaldo-empresa-almacen');
const {crearServicio}=require('./respaldos-empresa');
const {crearRecuperador}=require('./recuperacion-empresa');
const {crearDestino}=require('./recuperacion-empresa-destino');
const {getAuth}=require('firebase-admin/auth');
function componentes(){
 const app=getApp(),config=JSON.parse(process.env.FIREBASE_CONFIG||'{}');
 const projectId=app.options.projectId||process.env.GCLOUD_PROJECT||config.projectId;
 const origen=getStorage().bucket(),nombre=process.env.RESPALDOS_EMPRESA_BUCKET;
 if(!nombre||nombre===origen.name)throw Object.assign(Error('Falta configurar el almacenamiento privado de respaldos por empresa. Esta función aún no está activada.'),{code:'failed-precondition'});
 const destino=getStorage().bucket(nombre);
 const api=crearApi({token:()=>app.options.credential.getAccessToken()});
 return {db:getFirestore(),fuente:crearFuente({api,projectId,bucket:origen}),almacen:crearAlmacen({origen,destino}),destino:crearDestino({api,projectId,auth:getAuth(),origen,archivo:destino}),habilitada:process.env.RECUPERACION_EMPRESA_ACTIVA==='true'};
}
function servicioRuntime(permitirRecuperacion=null){const c=componentes();return crearServicio({...c,permitirRecuperacion,recuperacionHabilitada:c.habilitada});}
function recuperacionRuntime(){const c=componentes();return crearRecuperador({...c,respaldos:{solicitar:async(e,copia,usuario,origen)=>{const lock=await c.db.collection('recuperacionesEmpresas').doc(e).get();return crearServicio({...c,permitirRecuperacion:lock.data()?.solicitudId}).solicitar(e,copia,usuario,origen);}}});}
module.exports={servicioRuntime,recuperacionRuntime};
