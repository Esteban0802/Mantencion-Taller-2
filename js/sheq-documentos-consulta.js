import {estadoDocumentoAcreditacion} from './sheq-acreditacion.js?v=20261007-1';
export function revisionDocumentoSheq(documento) {
  if(documento.validacionExplicita!==true)return {key:'anterior',texto:'Sin validación explícita'};
  const textos={pendiente:'Pendiente',aprobado:'Aprobado / Apto',observado:'Observado / Apto con restricciones',rechazado:'Rechazado / No acreditado'};
  return textos[documento.estado]?{key:documento.estado,texto:textos[documento.estado]}:{key:'anterior',texto:'Sin validación explícita'};
}
export function vigenciaDocumentoSheq(documento,hoy=new Date()) {
  if(!documento.fechaVencimiento)return documento.sinVencimiento===true?{key:'vigente',texto:'Sin vencimiento'}:{key:'sin-fecha',texto:'Sin fecha registrada'};
  return estadoDocumentoAcreditacion({...documento,validacionExplicita:false},hoy);
}
