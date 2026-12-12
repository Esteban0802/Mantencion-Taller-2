export function validarDocumentoSheq({nombre,vigencia,fechaInicio='',fechaFinal='',archivo,archivoExistente=false}) {
  if (!nombre?.trim()) throw new Error('Indica el nombre del documento.');
  if (!archivo && !archivoExistente) throw new Error(`Adjunta un archivo para “${nombre}”.`);
  if (!['con-vencimiento','sin-vencimiento'].includes(vigencia)) throw new Error(`Indica si “${nombre}” tiene vencimiento o no.`);
  const fechaValida=valor=>/^\d{4}-\d{2}-\d{2}$/.test(valor)&&Number.isFinite(Date.parse(valor))&&new Date(valor).toISOString().slice(0,10)===valor;
  if(fechaInicio&&!fechaValida(fechaInicio))throw new Error(`La fecha de inicio de “${nombre}” no es válida.`);
  if(vigencia==='con-vencimiento') {
    if(!fechaValida(fechaFinal))throw new Error(`Indica una fecha de vencimiento válida para “${nombre}”.`);
    if(fechaInicio&&fechaFinal<fechaInicio)throw new Error(`La fecha final de “${nombre}” no puede ser anterior a la fecha de inicio.`);
  }
  return {sinVencimiento:vigencia==='sin-vencimiento',vigenciaExplicita:true,fechaVencimiento:vigencia==='sin-vencimiento'?'':fechaFinal};
}
