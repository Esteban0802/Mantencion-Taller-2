import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
const {gestionarTaller,idEspejo}=createRequire(import.meta.url)('../functions/inventario-taller');
function entorno(){
 const base={activo:true,empresaId:'e',sucursalId:'s'};
 const usuarios=Object.fromEntries(Object.entries({jefe:'jefe_taller',plan:'planificador',bodega:'bodeguero',tecnico:'tecnico',admin:'admin_empresa'}).map(([uid,rol])=>[uid,{...base,uid,rol,nombre:uid}]));
 const legado={empresaId:'e',sucursalId:'s',datos:{OS:'ANTIGUA'},recibido:true,estado:'Despachada'};
 const db=dbMemoria({'empresas/e':{activa:true,modulos:{inventario:true}},'sucursales/s':{empresaId:'e',activa:true},'inventarioItems/antiguo':legado,...Object.fromEntries(Object.values(usuarios).map(u=>['usuarios/'+u.uid,u]))});
 const bucket={name:'bucket',file:()=>({getMetadata:async()=>[{contentType:'image/jpeg',metadata:{creadoPorUid:'bodega',cuotaEmpresaId:'e',firebaseStorageDownloadTokens:'token'}}]})};
 const crear={accion:'crear',ordenId:'os1',cliente:'Cliente',os:'T-001',equipo:'GA',serie:'123',ubicacion:'A1',items:[{id:'f',np:'0001',descripcion:'Filtro',cantidad:3}]};
 const operar=(datos,rol='bodega')=>gestionarTaller({db,bucket,usuario:usuarios[rol],datos,ahora:Date.parse('2026-12-02T15:00:00Z')});
 const mover=(accion,id,cantidad,extra={})=>({accion,ordenId:'os1',movimientoId:id,lineas:[{itemId:'f',cantidad}],rutas:[`empresas/e/inventarioTaller/s/os1/${id}/foto.jpg`],fechaRecepcion:'2026-12-02',retiraId:'tecnico',...extra});
 const orden=()=>db.documentos.get('inventarioTaller/os1'),espejo=()=>db.documentos.get('inventarioItems/'+idEspejo('os1','f'));
 const preparar=async()=>{await operar(crear,'jefe');await operar(mover('recibir','r',3));await operar(mover('retirar','t',3));};
 const pedir={accion:'solicitarCierre',ordenId:'os1',solicitudId:'s1',observacion:'Todo entregado',confirmacionRetiro:true};
 const aprobar={accion:'aprobarCierre',ordenId:'os1',solicitudId:'s1',observacion:'Trabajo verificado',confirmacionExterna:true};
 return {db,usuarios,crear,operar,mover,orden,espejo,preparar,pedir,aprobar,legado};
}
test('Taller mantiene preparación en Jefe/Planificador y movimientos en Bodega',async()=>{
 const e=entorno();await assert.rejects(e.operar(e.crear),{code:'permission-denied'});await e.operar(e.crear,'plan');
 for(const rol of ['jefe','plan','admin','tecnico'])await assert.rejects(e.operar(e.mover('recibir','r',1),rol),{code:'permission-denied'});
 await assert.rejects(e.operar({...e.crear,accion:'editar',version:1}),{code:'permission-denied'});
 assert.equal(e.orden().recibido,0);
});
test('Taller sincroniza repuestos consultados por OT sin modificar registros anteriores',async()=>{
 const e=entorno();await e.operar(e.crear,'jefe');assert.equal(e.espejo().datos.NP,'0001');assert.equal(e.espejo().recibido,false);
 await e.operar(e.mover('recibir','r',2));assert.equal(e.espejo().cantidadRecibida,2);assert.equal(e.espejo().recibido,false);
 await e.operar(e.mover('recibir','r2',1));assert.equal(e.espejo().recibido,true);assert.equal(e.espejo().estado,'Completa');
 assert.deepEqual(e.db.documentos.get('inventarioItems/antiguo'),e.legado);
 assert.equal(e.db.documentos.has('inventarioServicio/os1'),false);
});
test('Taller registra retiros, devoluciones utilizables y dañadas y ubicación con saldo coherente',async()=>{
 const e=entorno();await e.preparar();await e.operar(e.mover('devolver','d1',1,{retiroId:'t',devuelveNombre:'Técnico',motivo:'Sobrante',estadoDevolucion:'utilizable',fechaDevolucion:'2026-12-02'}));
 await e.operar(e.mover('devolver','d2',1,{retiroId:'t',devuelveNombre:'Técnico',motivo:'Daño',estadoDevolucion:'danado',fechaDevolucion:'2026-12-02'}));
 assert.equal(e.orden().disponible,1);assert.equal(e.espejo().cantidadDisponible,1);assert.equal(e.orden().devueltoDanado,1);
 await e.operar({accion:'ubicar',ordenId:'os1',version:e.orden().version,ubicacion:'B2'});assert.equal(e.espejo().ubicacion,'B2');
 await assert.rejects(e.operar(e.pedir),{code:'failed-precondition'});
});
test('Solo Jefe de Taller resuelve cierres de Taller, con evidencia del historial y confirmación externa',async()=>{
 const e=entorno();await e.preparar();await e.operar(e.pedir);
 for(const rol of ['plan','bodega','admin'])await assert.rejects(e.operar(e.aprobar,rol),{code:'permission-denied'});
 await assert.rejects(e.operar({...e.aprobar,confirmacionExterna:false},'jefe'),{code:'failed-precondition'});
 await e.operar(e.aprobar,'jefe');assert.equal(e.orden().cerrada,true);assert.equal(e.orden().cierreResolucion.por,'jefe');
 assert.equal(e.db.documentos.get('inventarioTallerMovimientos/os1_cierre_aprobado_s1').registradoPor,'jefe');
 await assert.rejects(e.operar(e.mover('recibir','nuevo',1)),{code:'failed-precondition'});
});
test('Taller rechaza cierre pendiente, admite nueva solicitud y no duplica reintentos',async()=>{
 const e=entorno();await e.preparar();await e.operar(e.pedir);await e.operar({...e.aprobar,accion:'rechazarCierre',observacion:'Pendiente de verificar'},'jefe');
 assert.equal(e.orden().cerrada,false);await e.operar({...e.pedir,solicitudId:'s2'});await e.operar({...e.aprobar,solicitudId:'s2'},'jefe');
 assert.equal((await e.operar({...e.aprobar,solicitudId:'s2'},'jefe')).repetido,true);
});
test('Taller evita excesos concurrentes y duplicación de cantidades en la copia para OT',async()=>{
 const e=entorno();await e.operar(e.crear,'jefe');await e.operar(e.mover('recibir','r',3));
 const r=await Promise.allSettled([e.operar(e.mover('retirar','t1',2)),e.operar(e.mover('retirar','t2',2))]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
 const id=e.db.documentos.has('inventarioTallerMovimientos/os1_t1')?'t1':'t2';await e.operar(e.mover('retirar',id,2));assert.equal(e.espejo().cantidadDisponible,1);
});
test('Taller rechaza evidencia de Servicio y operaciones fuera de la sucursal asignada',async()=>{
 const e=entorno();await e.operar(e.crear,'jefe');await assert.rejects(e.operar(e.mover('recibir','r',1,{rutas:['empresas/e/inventarioServicio/s/os1/r/foto.jpg']})),{code:'permission-denied'});
 e.orden().sucursalId='otra';await assert.rejects(e.operar(e.mover('recibir','r',1)),{code:'permission-denied'});assert.equal(e.espejo().cantidadRecibida,0);
});
test('La edición previa a recepción elimina copias obsoletas y conserva las cantidades esperadas',async()=>{
 const e=entorno();await e.operar(e.crear,'plan');await e.operar({...e.crear,accion:'editar',version:1,items:[{id:'nuevo',np:'002',descripcion:'Otro',cantidad:2}]},'jefe');
 assert.equal(e.espejo(),undefined);assert.equal(e.db.documentos.get('inventarioItems/'+idEspejo('os1','nuevo')).datos.CANTIDAD,'2');
});
