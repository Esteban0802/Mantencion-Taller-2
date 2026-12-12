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
export function iniciarAvisosSheq({usuario,empresaId,datos,nombreEntidad,nombreContrato,ambito}) {
  const boton=document.getElementById('btnAvisosSheq');
  const clave=claveAvisosSheq(usuario,empresaId);
  let ventana;
  const elemento=(tag,clase,texto)=>{const n=document.createElement(tag);if(clase)n.className=clase;if(texto!==undefined)n.textContent=texto;return n;};
  function abrir(automatico=false) {
    if(ventana?.open)return;
    const avisos=prepararAvisosSheq(datos());
    if(automatico&&!avisos.length)return;
    const anterior=document.activeElement;
    ventana=elemento('dialog','sheq-avisos');ventana.setAttribute('aria-labelledby','tituloAvisosSheq');
    const cabecera=elemento('header','sheq-avisos-header'),titulos=elemento('div');
    titulos.append(elemento('small','','SHEQ · RESUMEN DEL DÍA'));
    const titulo=elemento('h2','','Avisos de vencimiento');titulo.id='tituloAvisosSheq';
    titulos.append(titulo,elemento('p','',ambito));
    const cerrar=elemento('button','sheq-avisos-x','×');cerrar.type='button';cerrar.setAttribute('aria-label','Cerrar avisos');cerrar.addEventListener('click',()=>ventana.close());
    cabecera.append(titulos,cerrar);
    const cuerpo=elemento('div','sheq-avisos-body'),resumen=elemento('div','sheq-avisos-resumen');
    for(const [clase,texto,filtrar] of [['rojo','Vencidos',a=>a.dias<0],['naranja','Vencen en 0–15 días',a=>a.dias>=0&&a.dias<=15],['ambar','Vencen en 16–30 días',a=>a.dias>15&&a.dias<=30],['azul','Vencen en 31–90 días',a=>a.dias>30]]) {
      const tarjeta=elemento('article',clase);tarjeta.append(elemento('strong','',String(avisos.filter(filtrar).length)),elemento('span','',texto));resumen.append(tarjeta);
    }
    cuerpo.append(resumen,elemento('h3','',avisos.length?'Prioridad de atención':'Sin vencimientos pendientes'));
    const lista=elemento('div','sheq-avisos-lista');
    function mostrarFilas() {
      lista.replaceChildren();
      for(const a of avisos){
        const fila=elemento('article','sheq-avisos-fila'),info=elemento('div');
        const nombre=a.tipo==='documento'?nombreEntidad(a.item.entidadTipo,a.item.entidadId):`${a.item.cliente} · ${a.item.ubicacion||a.item.faena||a.item.nombre||'Contrato'}`;
        info.append(elemento('strong','',nombre),elemento('small','',a.tipo==='documento'?`${a.item.tipoDocumento} · ${nombreContrato(a.item.contratoId)}`:'Término de contrato o faena'));
        const texto=a.dias<0?`Venció hace ${Math.abs(a.dias)} día(s)`:a.dias===0?'Vence hoy':`Vence en ${a.dias} día(s)`;
        fila.append(info,elemento('span',a.dias<0?'rojo':a.dias<=30?'naranja':'azul',texto));lista.append(fila);
      }
      if(!avisos.length)lista.append(elemento('p','','No hay documentos ni contratos vencidos o por vencer en los próximos 90 días.'));
    }
    // El resumen inicial muestra los seis casos más urgentes; el detalle conserva todos.
    mostrarFilas();Array.from(lista.children).slice(6).forEach(n=>n.hidden=true);
    cuerpo.append(lista);
    const pie=elemento('footer'),nota=elemento('small','','Este aviso se muestra una vez al día por usuario en este navegador. Puedes abrirlo desde «Ver avisos».');
    const acciones=elemento('div'),salir=elemento('button','btn-sheq-secondary','Cerrar'),ver=elemento('button','btn-sheq-primary','Ver pendientes');
    salir.type=ver.type='button';salir.addEventListener('click',()=>ventana.close());
    ver.hidden=!avisos.length;
    ver.addEventListener('click',()=>{mostrarFilas();ver.hidden=true;nota.textContent=`Mostrando los ${avisos.length} avisos de vencimiento. La revisión y modificación se realizan en las secciones Documentos y Contratos y faenas.`;lista.scrollIntoView({block:'nearest'});});
    acciones.append(salir,ver);pie.append(nota,acciones);ventana.append(cabecera,cuerpo,pie);document.body.append(ventana);
    ventana.addEventListener('close',()=>{ventana.remove();anterior?.focus();},{once:true});
    ventana.showModal();cerrar.focus();
    try{localStorage.setItem(clave,fechaLocal(new Date()));}catch{/* El aviso sigue disponible si el navegador bloquea almacenamiento local. */}
  }
  boton.addEventListener('click',()=>abrir());
  let mostrado=false;try{mostrado=localStorage.getItem(clave)===fechaLocal(new Date());}catch{}
  if(!mostrado){
    const inicio=Date.now();
    const mostrar=()=>{
      if(document.querySelector('#overtrackLoadingOverlay.is-visible')&&Date.now()-inicio<15000){setTimeout(mostrar,100);return;}
      if(document.querySelector('.sheq-modal:not([hidden]),dialog[open]'))return;
      abrir(true);
    };
    setTimeout(mostrar,250);
  }
}
