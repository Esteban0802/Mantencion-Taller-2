import {db,app} from './firebase-config.js';
import {collection,query,where,onSnapshot} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';
import {escaparHtml as esc} from './html-seguro.js';

export function puedeSolicitarCierreServicio(o){return Boolean(!o.cerrada&&o.cierreEstado!=='pendiente'&&(!o.ultimaDevolucion||o.devolucionesAnuladas===true)&&o.items?.length&&o.items.every(i=>i.cantidad>0&&i.recibido===i.cantidad&&i.retirado===i.recibido&&!(i.devueltoUtilizable||0)&&!(i.devueltoDanado||0)));}
export function crearDialogoCierre(titulo,contenido,area="servicio"){
 const d=document.createElement('dialog');d.className='servicio-dialog servicio-inventario';
 const id='cierre-'+crypto.randomUUID();d.setAttribute('aria-labelledby',id);
 d.innerHTML=`<div class="servicio-dialog-header"><div><small>INVENTARIO · ${area==="taller"?"TALLER":"SERVICIO"}</small><h3 id="${id}">${esc(titulo)}</h3></div><button type="button" class="servicio-cerrar" aria-label="Cerrar" title="Cerrar ventana"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="servicio-dialog-body">${contenido}<p data-error role="alert" class="servicio-error"></p></div>`;
 document.body.append(d);d.querySelector('.servicio-cerrar').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.showModal();return d;
}
export function iniciarBandejaCierres({usuario,empresaId,sucursalId,onAbrirOrden,onResuelto,area="servicio"}){
 const taller=area==="taller",coleccion=taller?"inventarioTaller":"inventarioServicio";
 const guardar=httpsCallable(getFunctions(app,"us-central1"),taller?"gestionarInventarioTaller":"gestionarInventarioServicio");
 const crearDialogo=(titulo,contenido)=>crearDialogoCierre(titulo,contenido,area);
 let root,pendientes=[],error=null,destruida=false,dialogo,cargada=false;
 if(usuario.rol!==(taller?'jefe_taller':'planificador')||!empresaId||!sucursalId)return {montar(){},cerrar(){}};
 function pintar(){
  if(!root||destruida)return;
  root.innerHTML=`<button type="button" class="btn-secondary-inventario servicio-aviso-cierre">Solicitudes de cierre <span aria-live="polite">${error?'No disponible':!cargada?'Consultando…':pendientes.length}</span></button>`;
  root.querySelector('button').onclick=abrir;
 }
 function abrir(){
  dialogo?.close();dialogo=crearDialogo('Solicitudes de cierre','<div data-bandeja></div>');pintarLista();
 }
 function pintarLista(){
  if(!dialogo?.open)return;const lista=dialogo.querySelector('[data-bandeja]');
  if(error){lista.textContent='No se pudieron consultar las solicitudes. Revisa tu conexión o recarga la página.';return;}
  if(!cargada){lista.textContent='Consultando solicitudes de tu sucursal…';return;}
  lista.innerHTML=pendientes.length?pendientes.map(o=>`<article class="servicio-movimiento"><h4>${esc(o.os)}</h4><p>${esc(o.cliente)} · ${esc(o.equipo)} · Serie ${esc(o.serie)}</p><p>Solicita: ${esc(o.cierreSolicitud.solicitadoPorNombre)} · ${esc(new Date(o.cierreSolicitud.fecha).toLocaleString('es-CL'))}</p><p>${esc(o.cierreSolicitud.observacion)}</p><div class="servicio-acciones"><button type="button" class="btn-secondary-inventario" data-ver="${esc(o.id)}">Ver repuestos y movimientos</button><button type="button" class="btn-primary-inventario" data-resolver="${esc(o.id)}">Revisar solicitud</button></div></article>`).join(''):'<p class="servicio-ayuda">No hay solicitudes de cierre pendientes en tu sucursal.</p>';
  lista.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{dialogo.close();if(onAbrirOrden)onAbrirOrden(b.dataset.ver);else window.location.href=`inventario.html?area=${area}&orden=${encodeURIComponent(b.dataset.ver)}`;});
  lista.querySelectorAll('[data-resolver]').forEach(b=>b.onclick=()=>{const o=pendientes.find(o=>o.id===b.dataset.resolver);dialogo.close();resolver(o);});
 }
 function resolver(o){
  const d=crearDialogo('Revisar cierre de OS',`<h4>${esc(o.os)} · ${esc(o.cliente)}</h4><p>Recibidos: ${o.recibido} · Retirados: ${o.retirado} · Disponibles: ${o.disponible}</p><p>Solicitud de ${esc(o.cierreSolicitud.solicitadoPorNombre)}: ${esc(o.cierreSolicitud.observacion)}</p><form><label>Observación o motivo<textarea name="observacion" maxlength="500" required></textarea></label><label class="servicio-confirmacion"><input name="confirmacionExterna" type="checkbox">Verifiqué externamente que el trabajo ${taller?"en Taller":"en terreno"} fue realizado.</label><div class="servicio-acciones"><button type="submit" name="accion" value="rechazarCierre" class="btn-secondary-inventario">Rechazar solicitud</button><button type="submit" name="accion" value="aprobarCierre" class="btn-primary-inventario">Autorizar cierre</button></div></form>`);
  d.querySelector('[name=confirmacionExterna]').onchange=()=>{d.querySelector('[data-error]').textContent='';};
  d.querySelector('form').onsubmit=async e=>{
   e.preventDefault();const form=e.target,accion=e.submitter?.value;if(!accion)return;d.querySelector('[data-error]').textContent='';
   if(accion==='aprobarCierre'&&!form.elements.confirmacionExterna.checked){d.querySelector('[data-error]').textContent='Debes confirmar la verificación externa del trabajo.';return;}
   const controles=[...d.querySelectorAll('input,textarea,button')];controles.forEach(n=>n.disabled=true);const cancelar=e=>e.preventDefault();d.addEventListener('cancel',cancelar);
   try{await guardar({accion,ordenId:o.id,solicitudId:o.cierreSolicitud.id,observacion:form.elements.observacion.value,confirmacionExterna:form.elements.confirmacionExterna.checked});d.close();await onResuelto?.();await window.OverTrackUI.mostrarMensaje({titulo:accion==='aprobarCierre'?'OS cerrada':'Solicitud rechazada',mensaje:'Se guardó el responsable, la fecha y la observación.',tipo:'exito'});}
   catch(e){d.querySelector('[data-error]').textContent=(e.message||'No se pudo resolver')+'. Actualiza la bandeja si otro responsable ya la revisó.';}
   finally{controles.forEach(n=>n.disabled=false);d.removeEventListener('cancel',cancelar);}
  };
 }
 const desuscribir=onSnapshot(query(collection(db,coleccion),where('empresaId','==',empresaId),where('sucursalId','==',sucursalId),where('cierreEstado','==','pendiente')),snap=>{
  if(destruida)return;cargada=true;error=null;pendientes=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.cierreSolicitud.fecha-b.cierreSolicitud.fecha);pintar();pintarLista();
 },e=>{error=e;pintar();pintarLista();});
 const cerrar=()=>{destruida=true;desuscribir();dialogo?.close();};window.addEventListener('pagehide',e=>{if(!e.persisted)cerrar();});
 return {montar(nodo){root=nodo;pintar();},cerrar};
}
