const crypto = require('node:crypto');
const {gestionarServicio} = require('./inventario-servicio');

// La copia por repuesto mantiene las consultas existentes de OT. El saldo y
// su historial solo se modifican mediante la operación transaccional de Taller.
const idEspejo = (ordenId,itemId) => 'taller_'+crypto.createHash('sha256').update(JSON.stringify([ordenId,itemId])).digest('hex');
async function gestionarTaller({db,bucket,usuario,datos,ahora=Date.now()}) {
  if(Array.isArray(datos.items)&&datos.items.length>100)throw Object.assign(new Error('Agrega como máximo 100 repuestos.'),{code:'invalid-argument'});
  const adaptador = {
    async leer(tx,orden,solicitud) {
      if (!['crear','editar','recibir','retirar','devolver','ubicar','corregir'].includes(solicitud.accion)) return [];
      const preparar=['crear','editar'].includes(solicitud.accion);
      const ids = new Set(preparar
        ? [...(orden?.items || []),...(Array.isArray(solicitud.items)?solicitud.items:[])].map(i=>i.id)
        : solicitud.accion==='ubicar' ? orden?.items.map(i=>i.id)||[] : solicitud.lineas.map(i=>i.itemId));
      const refs=[...ids].map(id=>({id,ref:db.collection('inventarioItems').doc(idEspejo(datos.ordenId,id))}));
      const snaps=await Promise.all(refs.map(r=>tx.get(r.ref)));
      refs.forEach((r,n)=>{
        const previo=snaps[n].data();
        if(previo && (previo.empresaId!==usuario.empresaId || previo.sucursalId!==usuario.sucursalId || previo.inventarioTallerId!==datos.ordenId)) {
          throw Object.assign(new Error('El repuesto pertenece a otra orden o sucursal.'),{code:'permission-denied'});
        }
        r.previo=previo;
      });
      return refs;
    },
    escribir(tx,refs,orden) {
      for(const r of refs) {
        const i=orden.items.find(i=>i.id===r.id);
        if(!i) { if(r.previo)tx.delete(r.ref);continue; }
        tx.set(r.ref,{
          empresaId:usuario.empresaId,sucursalId:usuario.sucursalId,inventarioTallerId:datos.ordenId,itemTallerId:i.id,
          datos:{CLIENTE:orden.cliente,OS:orden.os,EQUIPO:orden.equipo,SERIE:orden.serie,NP:i.np,DESCRIPCION:i.descripcion,CANTIDAD:String(i.cantidad)},
          recibido:i.recibido===i.cantidad,estado:i.recibido===i.cantidad?'Completa':'Parcial',
          cantidadRecibida:i.recibido,cantidadRetirada:i.retirado,cantidadDisponible:i.recibido-i.retirado+(i.devueltoUtilizable||0),
          ubicacion:orden.ubicacion||'',creadoPor:r.previo?.creadoPor||usuario.uid,
          fechaCreacion:r.previo?.fechaCreacion||new Date(ahora),fechaActualizacion:new Date(ahora)
        });
      }
    }
  };
  return gestionarServicio({db,bucket,usuario,datos,ahora,configuracion:{area:'taller',adaptador}});
}
module.exports={gestionarTaller,idEspejo};
