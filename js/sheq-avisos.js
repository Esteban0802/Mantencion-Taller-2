import {revisionDocumentoSheq} from "./sheq-documentos-consulta.js?v=20261211-1";
const fechaLocal = fecha => `${fecha.getFullYear()}-${String(fecha.getMonth()+1).padStart(2,'0')}-${String(fecha.getDate()).padStart(2,'0')}`;
function diasRestantes(valor, hoy) {
  const texto = typeof valor === 'string' ? valor.slice(0,10) : valor?.toDate ? fechaLocal(valor.toDate()) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const [y,m,d] = texto.split('-').map(Number);
  const destino = new Date(Date.UTC(y,m-1,d));
  if (destino.toISOString().slice(0,10)!==texto) return null;
  return Math.round((destino-Date.UTC(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()))/86400000);
}
export function prepararAvisosSheq({documentos=[],contratos=[]}, hoy=new Date()) {
  return [...documentos.map(item=>({tipo:'documento',item,fecha:item.fechaVencimiento})),...contratos.map(item=>({tipo:'contrato',item,fecha:item.fechaTermino}))]
    .map(aviso=>({...aviso,dias:diasRestantes(aviso.fecha,hoy)}))
    .filter(aviso=>aviso.dias!==null&&aviso.dias<=90)
    .sort((a,b)=>a.dias-b.dias||String(a.item.id).localeCompare(String(b.item.id)));
}
export function claveAvisosSheq(usuario,empresaId) {
  return 'vectaria:sheq:avisos:'+JSON.stringify([usuario.uid,empresaId,usuario.rol,usuario.sucursalId||'empresa']);
}
export function prepararPendientesSheq({documentos=[]}) {
  return documentos.filter(d=>revisionDocumentoSheq(d).key==='pendiente');
}
export function iniciarAvisosSheq({usuario,empresaId,datos,nombreEntidad,nombreContrato,ambito,puedeEditar=false,abrirDocumento,verDocumentos}) {
  const clave=claveAvisosSheq(usuario,empresaId);
  let ventana,cambiarSeccion;
  const elemento=(tag,clase,texto)=>{const n=document.createElement(tag);if(clase)n.className=clase;if(texto!==undefined)n.textContent=texto;return n;};
  function abrir(seccion='vencimientos',automatico=false) {
    if(ventana?.open){cambiarSeccion(seccion);return;}
    const base=datos(),avisos=prepararAvisosSheq(base),pendientes=prepararPendientesSheq(base);
    if(automatico&&!avisos.length&&!pendientes.length)return;
    if(automatico&&!avisos.length)seccion='revision';
    const anterior=document.activeElement,dialogo=elemento('dialog','sheq-avisos');ventana=dialogo;
    dialogo.setAttribute('aria-labelledby','tituloAvisosSheq');
    const cabecera=elemento('header','sheq-avisos-header'),titulos=elemento('div');
    titulos.append(elemento('small','','SHEQ · RESUMEN DEL DÍA'));
    const titulo=elemento('h2','','Avisos SHEQ');titulo.id='tituloAvisosSheq';titulos.append(titulo,elemento('p','',ambito));
    const cerrar=elemento('button','sheq-avisos-x','×');cerrar.type='button';cerrar.setAttribute('aria-label','Cerrar avisos');cerrar.onclick=()=>dialogo.close();cabecera.append(titulos,cerrar);
    const cuerpo=elemento('div','sheq-avisos-body'),nav=elemento('div','sheq-avisos-secciones');nav.setAttribute('role','group');nav.setAttribute('aria-label','Tipo de avisos');
    const botones={};
    for(const [id,texto] of [['vencimientos',`Vencimientos (${avisos.length})`],['revision',`Pendientes de revisión (${pendientes.length})`]]){
      const b=elemento('button','',texto);b.type='button';b.onclick=()=>cambiarSeccion(id);botones[id]=b;nav.append(b);
    }
    const contenido=elemento('div'),pie=elemento('footer'),nota=elemento('small','','Se muestra una vez al día por usuario en este navegador. Puedes abrirlo nuevamente desde «Ver avisos».');
    const acciones=elemento('div'),salir=elemento('button','btn-sheq-secondary','Cerrar'),ver=elemento('button','btn-sheq-primary','Ver todos los vencimientos');salir.type=ver.type='button';salir.onclick=()=>dialogo.close();acciones.append(salir,ver);pie.append(nota,acciones);
    cambiarSeccion=id=>{
      contenido.replaceChildren();Object.entries(botones).forEach(([key,b])=>b.setAttribute('aria-pressed',String(key===id)));
      ver.hidden=true;
      if(id==='revision'){
        contenido.append(elemento('h3','',`${pendientes.length} documento(s) pendientes de revisión`));
        contenido.append(elemento('p','sheq-avisos-explicacion','Documentos que todavía requieren validación de SHEQ, independientemente de su vencimiento.'));
        const lista=elemento('div','sheq-avisos-lista');
        for(const d of pendientes){
          const fila=elemento('article','sheq-avisos-fila'),info=elemento('div');
          info.append(elemento('strong','',nombreEntidad(d.entidadTipo,d.entidadId)),elemento('small','',`${d.tipoDocumento} · ${nombreContrato(d.contratoId)}`));
          const accion=elemento('button','btn-sheq-secondary',puedeEditar?'Revisar documento':'Ver documentos');accion.type='button';
          accion.onclick=()=>{dialogo.close();setTimeout(()=>puedeEditar?abrirDocumento?.(d.id):verDocumentos?.(d.entidadTipo,d.entidadId),0);};
          fila.append(info,accion);lista.append(fila);
        }
        if(!pendientes.length)lista.append(elemento('p','','No hay documentos pendientes de revisión.'));contenido.append(lista);
      }else{
        const resumen=elemento('div','sheq-avisos-resumen');
        for(const [clase,texto,filtrar] of [['rojo','Vencidos',a=>a.dias<0],['naranja','Vencen en 0–15 días',a=>a.dias>=0&&a.dias<=15],['ambar','Vencen en 16–30 días',a=>a.dias>15&&a.dias<=30],['azul','Vencen en 31–90 días',a=>a.dias>30]]){
          const tarjeta=elemento('article',clase);tarjeta.append(elemento('strong','',String(avisos.filter(filtrar).length)),elemento('span','',texto));resumen.append(tarjeta);
        }
        contenido.append(resumen,elemento('h3','',avisos.length?'Prioridad de atención':'Sin vencimientos pendientes'));
        const lista=elemento('div','sheq-avisos-lista');
        for(const a of avisos){
          const fila=elemento('article','sheq-avisos-fila'),info=elemento('div');
          info.append(elemento('strong','',a.tipo==='documento'?nombreEntidad(a.item.entidadTipo,a.item.entidadId):`${a.item.cliente} · ${a.item.ubicacion||a.item.faena||a.item.nombre||'Contrato'}`),elemento('small','',a.tipo==='documento'?`${a.item.tipoDocumento} · ${nombreContrato(a.item.contratoId)}`:'Término de contrato o faena'));
          const texto=a.dias<0?`Venció hace ${Math.abs(a.dias)} día(s)`:a.dias===0?'Vence hoy':`Vence en ${a.dias} día(s)`;
          fila.append(info,elemento('span',a.dias<0?'rojo':a.dias<=30?'naranja':'azul',texto));lista.append(fila);
        }
        if(!avisos.length)lista.append(elemento('p','','No hay documentos ni contratos vencidos o por vencer en los próximos 90 días.'));
        Array.from(lista.children).slice(6).forEach(n=>n.hidden=true);contenido.append(lista);
        ver.hidden=avisos.length<=6;ver.onclick=()=>{Array.from(lista.children).forEach(n=>n.hidden=false);ver.hidden=true;};
      }
    };
    cambiarSeccion(seccion);cuerpo.append(nav,contenido);dialogo.append(cabecera,cuerpo,pie);document.body.append(dialogo);
    dialogo.addEventListener('close',()=>{dialogo.remove();anterior?.focus();},{once:true});dialogo.showModal();cerrar.focus();
    try{localStorage.setItem(clave,fechaLocal(new Date()));}catch{}
  }
  document.getElementById('btnAvisosSheq').addEventListener('click',()=>abrir());
  document.getElementById('btnPendientesRevision').addEventListener('click',()=>abrir('revision'));
  let mostrado=false;try{mostrado=localStorage.getItem(clave)===fechaLocal(new Date());}catch{}
  if(!mostrado){const inicio=Date.now();const mostrar=()=>{
    if(document.querySelector('#overtrackLoadingOverlay.is-visible')&&Date.now()-inicio<15000){setTimeout(mostrar,100);return;}
    if(document.querySelector('.sheq-modal:not([hidden]),dialog[open]'))return;abrir('vencimientos',true);
  };setTimeout(mostrar,250);}
  return {abrirPendientes:()=>abrir('revision')};
}
