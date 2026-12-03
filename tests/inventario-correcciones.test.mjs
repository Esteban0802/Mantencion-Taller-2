import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
import {filasMovimientosServicio} from '../js/inventario-servicio-informes.js';
const require=createRequire(import.meta.url);
const {gestionarServicio}=require('../functions/inventario-servicio');
const {gestionarTaller,idEspejo}=require('../functions/inventario-taller');
function entorno(area){
 const c=area==='taller'?'inventarioTaller':'inventarioServicio',base={activo:true,empresaId:'e',sucursalId:'s'};
 const usuarios=Object.fromEntries(Object.entries({bodega:'bodeguero',jefe:'jefe_taller',plan:'planificador',tecnico:'tecnico',admin:'admin_empresa'}).map(([uid,rol])=>[uid,{...base,uid,rol,nombre:uid}]));
 const db=dbMemoria({'empresas/e':{activa:true,modulos:{inventario:true}},'sucursales/s':{empresaId:'e',activa:true},...Object.fromEntries(Object.values(usuarios).map(u=>['usuarios/'+u.uid,u]))});
 const bucket={name:'ensayo',file:()=>({getMetadata:async()=>[{contentType:'image/jpeg',metadata:{creadoPorUid:'bodega',cuotaEmpresaId:'e',firebaseStorageDownloadTokens:'token'}}]})};
 const operar=(datos,rol='bodega')=>(area==='taller'?gestionarTaller:gestionarServicio)({db,bucket,usuario:usuarios[rol],datos,ahora:Date.parse('2026-12-02T15:00:00Z')});
 const crear=()=>operar({accion:'crear',ordenId:'o',cliente:'Cliente',os:'OS-1',equipo:'GA',serie:'001',items:[{id:'f',np:'0001',descripcion:'Filtro',cantidad:3}]},'jefe');
 const orden=()=>db.documentos.get(c+'/o'),mov=id=>db.documentos.get(c+'Movimientos/o_'+id);
 const mover=(accion,id,cantidad,extra={})=>operar({accion,ordenId:'o',movimientoId:id,lineas:[{itemId:'f',cantidad}],rutas:[`empresas/e/${c}/s/o/${id}/foto.jpg`],fechaRecepcion:'2026-12-02',retiraId:'tecnico',...extra});
 const devolver=(id,cantidad,estado='utilizable')=>mover('devolver',id,cantidad,{retiroId:'t',devuelveNombre:'Trabajador',motivo:'Sobrante',estadoDevolucion:estado,fechaDevolucion:'2026-12-02'});
 const correccion=(id,movimientoId,cantidad,extra={})=>({accion:'corregir',ordenId:'o',movimientoId,correccionId:id,version:orden().version,lineas:[{itemId:'f',cantidad}],motivo:'Error de digitación',...extra});
 const preparar=async()=>{await crear();await mover('recibir','r',3);await mover('retirar','t',3);};
 const solicitar=()=>operar({accion:'solicitarCierre',ordenId:'o',solicitudId:'s1',observacion:'Todo retirado',confirmacionRetiro:true});
 return {c,db,usuarios,operar,crear,orden,mov,mover,devolver,correccion,preparar,solicitar};
}
for(const area of ['taller','servicio']){
 test(`${area}: Bodega corrige en el acto y conserva cantidades, evidencia y autoría originales`,async()=>{
  const e=entorno(area);await e.crear();await e.mover('recibir','r',3);const evidencia=structuredClone(e.mov('r').evidencias);
  await e.operar(e.correccion('c1','r',2));assert.equal(e.orden().recibido,2);assert.equal(e.mov('r').lineas[0].cantidad,3);assert.equal(e.mov('r').lineasVigentes[0].cantidad,2);assert.deepEqual(e.mov('r').evidencias,evidencia);
  assert.equal(e.mov('correccion_c1').registradoPor,'bodega');assert.equal(e.mov('correccion_c1').lineas[0].cantidadAnterior,3);assert.equal(e.mov('correccion_c1').lineas[0].cantidadNueva,2);
  await e.operar(e.correccion('c2','r',1));assert.equal(e.mov('r').lineas[0].cantidad,3);assert.equal(e.mov('r').lineasVigentes[0].cantidad,1);assert.equal(e.mov('correccion_c2').lineas[0].cantidadAnterior,2);
  if(area==='taller')assert.equal(e.db.documentos.get('inventarioItems/'+idEspejo('o','f')).cantidadRecibida,1);
 });
 test(`${area}: recepciones no pueden superar lo esperado ni dejar saldo negativo`,async()=>{
  const e=entorno(area);await e.preparar();await assert.rejects(e.operar(e.correccion('exceso','r',4)),{code:'failed-precondition'});await assert.rejects(e.operar(e.correccion('negativo','r',2)),{code:'failed-precondition'});assert.equal(e.orden().recibido,3);assert.equal(e.mov('correccion_exceso'),undefined);
 });
 test(`${area}: las devoluciones respetan la cantidad vigente del retiro corregido`,async()=>{
  const e=entorno(area);await e.preparar();await e.operar(e.correccion('c1','t',1));assert.equal(e.orden().disponible,2);
  await assert.rejects(e.devolver('d2',2),{code:'failed-precondition'});await e.devolver('d',1);
  await assert.rejects(e.operar(e.correccion('c2','t',0)),{code:'failed-precondition'});assert.equal(e.mov('t').cantidadesDevueltas.f,1);
 });
 test(`${area}: corregir una devolución actualiza lo pendiente y bloquea retirar disponibilidad ya utilizada`,async()=>{
  const e=entorno(area);await e.preparar();await e.devolver('d',2);await e.operar(e.correccion('c1','d',1));assert.equal(e.mov('t').cantidadesDevueltas.f,1);assert.equal(e.orden().disponible,1);
  await e.mover('retirar','t2',1);await assert.rejects(e.operar(e.correccion('c2','d',0)),{code:'failed-precondition'});assert.equal(e.orden().devueltoUtilizable,1);
 });
 test(`${area}: la corrección de dañados conserva su separación y los límites de devolución`,async()=>{
  const e=entorno(area);await e.preparar();await e.devolver('d',3,'danado');await e.operar(e.correccion('c1','d',2));assert.equal(e.orden().devueltoDanado,2);assert.equal(e.orden().disponible,0);assert.equal(e.mov('t').cantidadesDevueltas.f,2);
  await assert.rejects(e.operar(e.correccion('c2','d',4)),{code:'failed-precondition'});await e.devolver('d2',1,'danado');assert.equal(e.orden().devueltoDanado,3);
 });
 test(`${area}: dos reintentos simultáneos aplican una sola corrección y el identificador no se reutiliza`,async()=>{
  const e=entorno(area);await e.crear();await e.mover('recibir','r',3);const datos=e.correccion('c','r',2),r=await Promise.all([e.operar(datos),e.operar(datos)]);assert.equal(r.filter(x=>x.repetido).length,1);assert.equal(e.orden().recibido,2);
  await assert.rejects(e.operar({...datos,motivo:'Otro motivo'}),{code:'already-exists'});await assert.rejects(e.operar({...datos,correccionId:'otra'}),{code:'failed-precondition'});
 });
 test(`${area}: corregir cantidades invalida el cierre pendiente y las OS cerradas siguen protegidas`,async()=>{
  const e=entorno(area);await e.preparar();await e.solicitar();await e.operar(e.correccion('c1','t',2));assert.equal(e.orden().cierreEstado,'invalidada');
  e.orden().cerrada=true;await assert.rejects(e.operar(e.correccion('c2','t',1)),{code:'failed-precondition'});assert.equal(e.mov('t').lineasVigentes[0].cantidad,2);
 });
 test(`${area}: anular por error una devolución permite cerrar solo cuando no quedan devoluciones efectivas`,async()=>{
  const e=entorno(area);await e.preparar();await e.devolver('d',1);await e.operar(e.correccion('c1','d',0));assert.equal(e.orden().devolucionesAnuladas,true);assert.equal(e.orden().disponible,0);
  await e.solicitar();assert.equal(e.orden().cierreEstado,'pendiente');await e.devolver('d2',1);assert.equal(e.orden().devolucionesAnuladas,false);assert.equal(e.orden().cierreEstado,'invalidada');
 });
 test(`${area}: anular una recepción no habilita borrar o cambiar repuestos que tienen historial`,async()=>{
  const e=entorno(area);await e.crear();await e.mover('recibir','r',3);await e.operar(e.correccion('c1','r',0));assert.equal(e.orden().recibido,0);
  await assert.rejects(e.operar({accion:'editar',ordenId:'o',version:e.orden().version,cliente:'Cliente',os:'OS-1',equipo:'GA',serie:'001',items:[{id:'otro',np:'02',descripcion:'Otro',cantidad:1}]},'jefe'),{code:'failed-precondition'});
 });
 test(`${area}: valida motivo, cantidades enteras, repuestos originales y cambios efectivos`,async()=>{
  const e=entorno(area);await e.crear();await e.mover('recibir','r',3);
  for(const extra of [{motivo:''},{lineas:[{itemId:'f',cantidad:-1}]},{lineas:[{itemId:'f',cantidad:1.5}]},{lineas:[{itemId:'f',cantidad:2},{itemId:'f',cantidad:1}]},{lineas:[{itemId:'otro',cantidad:1}]},{lineas:[{itemId:'f',cantidad:3}]}])await assert.rejects(e.operar(e.correccion('c','r',2,extra)),{code:'invalid-argument'});
  assert.equal(e.mov('r').lineasVigentes,undefined);
 });
 test(`${area}: otros perfiles y sucursales no pueden corregir cantidades`,async()=>{
  const e=entorno(area);await e.crear();await e.mover('recibir','r',3);
  for(const rol of ['jefe','plan','tecnico','admin'])await assert.rejects(e.operar(e.correccion('c','r',2),rol),{code:'permission-denied'});
  e.mov('r').sucursalId='otra';await assert.rejects(e.operar(e.correccion('c','r',2)),{code:'permission-denied'});assert.equal(e.orden().recibido,3);
 });
}
test('la exportación distingue la cantidad original, la vigente y el antes/después de cada corrección',()=>{
 const filas=filasMovimientosServicio({os:'OS1'},[{tipo:'retiro',movimientoId:'t',fechaRegistro:1,lineas:[{itemId:'f',np:'001',cantidad:3}],lineasVigentes:[{itemId:'f',np:'001',cantidad:2}],evidencias:[]},{tipo:'correccion',movimientoId:'c',movimientoOrigenId:'t',fechaRegistro:2,lineas:[{itemId:'f',np:'001',cantidad:-1,cantidadAnterior:3,cantidadNueva:2}],evidencias:[]}]);
 assert.equal(filas[1][6],2);assert.equal(filas[1][13],3);assert.equal(filas[1][14],2);assert.equal(filas[2][13],3);assert.equal(filas[2][14],2);assert.equal(filas[2][15],'t');
});
