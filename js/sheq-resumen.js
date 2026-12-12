export function agruparAlertasSheq({documentos=[],contratos=[],evaluaciones=[]}) {
  const entradas=new Map();
  for(const a of documentos)entradas.set(`doc:${a.id}`,a);
  for(const a of evaluaciones){
    if(a.documentoId&&entradas.has(`doc:${a.documentoId}`))continue;
    const clave=a.documentoId?`doc:${a.documentoId}`:`faltante:${a.tipoEntidad}:${a.entidadId}:${a.contratoId}:${a.requisito}`;
    if(!entradas.has(clave))entradas.set(clave,a);
  }
  for(const a of contratos)entradas.set(`contrato:${a.id}`,a);
  const prioridad=a=>['vencido','faltante'].includes(a.estado)?0:a.estado==='critico'?1:a.estado==='proximo'?2:3;
  const grupos=new Map();
  for(const alerta of entradas.values()){
    const clave=JSON.stringify([alerta.tipoEntidad,alerta.entidadId]);
    if(!grupos.has(clave))grupos.set(clave,{clave,nombre:alerta.nombre,tipo:alerta.tipoEntidad,alertas:[]});
    grupos.get(clave).alertas.push(alerta);
  }
  return [...grupos.values()].map(g=>({...g,alertas:g.alertas.sort((a,b)=>prioridad(a)-prioridad(b))})).sort((a,b)=>prioridad(a.alertas[0])-prioridad(b.alertas[0])||a.nombre.localeCompare(b.nombre,'es'));
}
