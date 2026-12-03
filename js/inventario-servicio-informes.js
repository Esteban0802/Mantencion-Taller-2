export const textoBusquedaServicio=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
export function filtrarServicio(ordenes,{busqueda='',estado='',cliente='',ubicacion=''}={}){
 const b=textoBusquedaServicio(busqueda);
 return ordenes.filter(o=>(!estado?!o.cerrada:(estado==='Cerrada'?o.cerrada:estado==='Cierre pendiente'?o.cierreEstado==='pendiente':!o.cerrada&&o.cierreEstado!=='pendiente'&&o.estado===estado))&&(!cliente||o.cliente===cliente)&&(!ubicacion||o.ubicacion===ubicacion)&&textoBusquedaServicio([o.cliente,o.os,o.equipo,o.serie,o.ubicacion,...(o.items||[]).flatMap(i=>[i.np,i.descripcion])].join(' ')).includes(b));
}
export function resumenInventarioServicio(ordenes){
 return {os:ordenes.length,pendientes:ordenes.filter(o=>!o.cerrada && o.recibido<o.esperado).length,disponibles:ordenes.reduce((n,o)=>n+(o.disponible||0),0),danados:ordenes.reduce((n,o)=>n+(o.devueltoDanado||0)-(o.danadoResuelto||0),0)};
}
export function filasInventarioServicio(ordenes){
 return [['Cliente','OS','Equipo','Serie','NP','Descripción','Esperados','Recibidos','Retirados históricos','Devueltos utilizables','Devueltos dañados históricos','Disponibles','Ubicación','Estado'],...ordenes.flatMap(o=>o.items.map(i=>[o.cliente,o.os,o.equipo,o.serie,i.np,i.descripcion,i.cantidad,i.recibido,i.retirado,i.devueltoUtilizable||0,i.devueltoDanado||0,i.recibido-i.retirado+(i.devueltoUtilizable||0)+(i.ajusteDisponible||0),o.ubicacion||'',o.cerrada?'Cerrada':o.cierreEstado==='pendiente'?'Cierre pendiente':o.estado]))];
}
export function filasMovimientosServicio(orden,movimientos){
 return [['OS','Movimiento','Tipo','Fecha registro','NP','Descripción','Cantidad','Quién recibe / devuelve / retira','Registrado por','Motivo','Estado devolución','Retiro origen','Evidencias','Cantidad original','Cantidad vigente','Movimiento corregido'],...movimientos.flatMap(m=>((m.lineasVigentes||m.lineas)?.length?(m.lineasVigentes||m.lineas):[{}]).map(i=>[orden.os,m.movimientoId,m.tipo,new Date(m.fechaRegistro).toISOString(),i.np||'',i.descripcion||'',i.cantidad??'',m.devuelveNombre||m.retiraNombre||m.recibidoPorNombre||'',m.registradoPorNombre||'',m.motivo||m.observacion||'',m.estadoDevolucion||'',m.retiroId||'',(m.evidencias||[]).map(e=>e.nombre).join('; '),i.cantidadAnterior??m.lineas?.find(l=>l.itemId===i.itemId)?.cantidad??'',i.cantidadNueva??i.cantidad??'',m.movimientoOrigenId||'']))];
}
let promesaPDF;
export async function cargarPDFServicio(){
 if(window.jspdf?.jsPDF && window.jspdf.jsPDF.API.autoTable)return window.jspdf.jsPDF;
 if(!promesaPDF)promesaPDF=(async()=>{
  const config=document.querySelector('[data-pdf-servicio]');
  for(const src of [config?.dataset.pdfSrc,config?.dataset.pdfTableSrc]){
   if(!src)throw Error('No se encontró la configuración PDF.');
   await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('No se pudo cargar PDF. Revisa tu conexión.'));};document.head.append(s);});
  }
  return window.jspdf.jsPDF;
 })().catch(e=>{promesaPDF=null;throw e;});
 return promesaPDF;
}
export function crearComprobanteServicio(jsPDF,orden,m){
 if(m.tipo!=='retiro')throw Error('El comprobante corresponde a un retiro.');
 const pdf=new jsPDF();pdf.setFillColor(16,47,76);pdf.rect(0,0,210,26,'F');pdf.setTextColor(255);pdf.setFontSize(18);pdf.text('VECTARIA',14,17);
 pdf.setTextColor(25,45,65);pdf.setFontSize(14);pdf.text('Comprobante de entrega de repuestos',14,38);
 pdf.setFontSize(10);
 let y=47;
 for(const texto of [`OS: ${orden.os}`,`Cliente: ${orden.cliente}`,`Equipo: ${orden.equipo} / Serie: ${orden.serie}`,`Fecha: ${new Date(m.fechaRetiro).toLocaleString('es-CL')}`,`Retira: ${m.retiraNombre}`,`Entrega: ${m.registradoPorNombre}`,`Referencia: ${m.movimientoId}`,...(m.ultimaCorreccion?[`Cantidad corregida el ${new Date(m.ultimaCorreccion.fecha).toLocaleString("es-CL")} por ${m.ultimaCorreccion.porNombre}`,`Motivo: ${m.ultimaCorreccion.motivo}`]:[])]){
  const lines=pdf.splitTextToSize(texto,180);pdf.text(lines,14,y);y+=lines.length*5+2;
 }
 pdf.autoTable({startY:y,head:[['NP','Descripción','Cantidad']],body:(m.lineasVigentes||m.lineas).map(i=>[i.np,i.descripcion,i.cantidad]),headStyles:{fillColor:[16,47,76]},styles:{fontSize:10},margin:{bottom:30}});
 y=pdf.lastAutoTable.finalY+10;
 const texto='Respaldo del retiro registrado. No constituye confirmación de consumo ni firma del trabajador.';
 if(y>265){pdf.addPage();y=20;}pdf.setFontSize(9);pdf.text(pdf.splitTextToSize(texto,180),14,y);
 return pdf;
}
