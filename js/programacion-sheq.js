import {estadoDocumentoAcreditacion,evaluarEntidadEnContrato} from './sheq-acreditacion.js?v=20261007-1';

export function avisosSheqAsignacion({personas=[],vehiculo,documentos=[],contrato,hoy=new Date()}) {
  const entidades=[...personas.map(p=>({tipo:'persona',id:p.id,nombre:p.nombre})),...(vehiculo?[{tipo:'vehiculo',id:vehiculo.id,nombre:vehiculo.nombre}]:[])];
  return entidades.flatMap(entidad=>{
    const detalles=contrato
      ? evaluarEntidadEnContrato({tipo:entidad.tipo,entidadId:entidad.id,contrato,documentos,hoy}).detalles
      : documentos.filter(d=>d.entidadTipo===entidad.tipo&&d.entidadId===entidad.id).map(d=>({requisito:d.tipoDocumento,...estadoDocumentoAcreditacion(d,hoy)}));
    return detalles.filter(d=>d.key!=='vigente').map(d=>({...d,nombre:entidad.nombre,entidadId:entidad.id,tipo:entidad.tipo}));
  }).sort((a,b)=>({faltante:0,vencido:0,critico:1,proximo:2,aviso:3}[a.key]??4)-({faltante:0,vencido:0,critico:1,proximo:2,aviso:3}[b.key]??4));
}
