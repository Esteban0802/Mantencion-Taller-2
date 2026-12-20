import {app,db} from './firebase-config.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';
import {PLANES_FLEXIBLES_BASE,AMPLIACIONES_SUCURSAL} from './planes-flexibles.js?v=20261214-1';
const gestionar=httpsCallable(getFunctions(app,'us-central1'),'gestionarContratoSucursal');
if(!document.getElementById('contratoSucursalEstilo')){const l=document.createElement('link');l.id='contratoSucursalEstilo';l.rel='stylesheet';l.href=new URL('../css/contrato-sucursal.css',import.meta.url).href;document.head.append(l);}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const campos=[['maxUsuarios','Usuarios activos'],['maxOTMensuales','OT de Taller/mes'],['maxOSServicioMensuales','OS nuevas de Servicio/mes'],['maxStorageGB','Almacenamiento (GB)'],['precioMensualNeto','Precio mensual neto']];
const etiquetasExtras={usuarios:'Usuarios',ot:'OT de Taller',os:'OS de Servicio',storage:'GB de almacenamiento'};
export async function abrirContratoSucursal(sucursalId,{editar=false,reautenticar}={}){
 let r;try{r=(await gestionar({accion:'consultar',sucursalId})).data;}catch(e){await window.OverTrackUI.mostrarMensaje({titulo:'Contrato de sucursal',mensaje:e.code==='functions/not-found'?'El contrato estará disponible cuando se publique la actualización del servidor.':e.message,tipo:'error'});return;}
 const c=r.contrato,dialog=document.createElement('dialog');dialog.className='respaldos-dialog contrato-sucursal-dialog';dialog.style.cssText='width:min(880px,94vw);max-height:90vh;border:1px solid #b9cfdf;border-radius:18px;background:#f4f9ff;color:#123552;padding:0';
 dialog.innerHTML=`<header class="vectaria-modal-header"><div><h3>Plan y consumo de la sucursal</h3><p>Cupos independientes · ${esc(r.periodo)}</p></div><button class="vectaria-modal-close" aria-label="Cerrar">×</button></header><div style="padding:24px;overflow:auto;max-height:70vh">${!c?'<p>Esta sucursal conserva el modelo anterior. No se modificó su contrato. Las nuevas empresas se crean con contratación por sucursal.</p>':`
 <p><strong>${esc(c.nombre)}</strong> · $${Number(c.precioMensualNeto).toLocaleString('es-CL')} netos/mes · todos los módulos incluidos.</p>
 <ul><li>Usuarios activos: ${r.usuariosActivos} / ${c.maxUsuarios}</li><li>OT nuevas de Taller: ${r.consumos.otTaller||0} / ${c.maxOTMensuales}</li><li>OS nuevas de Servicio: ${r.consumos.osServicio||0} / ${c.maxOSServicioMensuales}</li><li>Almacenamiento: ${(r.storageUsadoBytes/1024**3).toFixed(2)} GB + ${(r.storageReservadoBytes/1024**3).toFixed(2)} GB en cargas / ${c.maxStorageGB} GB</li></ul>
 <p>Los cupos mensuales corresponden al mes de Chile. Los retiros, devoluciones y trabajos existentes pueden continuar al alcanzar el cupo de nuevas órdenes. Los archivos y cuentas existentes no se eliminan al reducir un límite.</p>
 ${editar?`<form><label>Plan<select name="planId">${PLANES_FLEXIBLES_BASE.map(p=>`<option value="${p.id}" ${p.id===c.planId?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select></label>
 <h4>Paquetes adicionales mensuales</h4>${Object.entries(AMPLIACIONES_SUCURSAL).map(([k,v])=>`<label>${esc(etiquetasExtras[k])} · ${v.cantidad} por $${v.precio.toLocaleString('es-CL')}<input name="extra_${k}" type="number" min="0" max="1000" step="1" value="${c.extras?.[k]||0}"></label>`).join('')}
 <h4>Ajustes directos de Super Admin</h4><p>En blanco = base del plan más paquetes. Cero = no permite nuevas altas/cargas de ese tipo.</p>${campos.map(([k,t])=>`<label>${t}<input name="ajuste_${k}" type="number" min="0" step="1" placeholder="Según plan y paquetes" value="${c.ajustes?.[k]??''}"></label>`).join('')}
 <label>Motivo obligatorio<textarea name="motivo" minlength="10" maxlength="500" required></textarea></label><p role="alert" data-error></p><button class="btn-primary" type="submit">Guardar contrato y límites</button></form>`:''}`}</div>`;
 document.body.append(dialog);dialog.showModal();const close=()=>{dialog.close();dialog.remove();};dialog.querySelector('button[aria-label]').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 const form=dialog.querySelector('form');if(form)form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
  try{if(reautenticar&&!await reautenticar('modificar el contrato y los cupos de esta sucursal'))return;
   const data=new FormData(form),extras={},ajustes={};for(const k of Object.keys(AMPLIACIONES_SUCURSAL))extras[k]=Number(data.get('extra_'+k));for(const [k] of campos)if(data.get('ajuste_'+k)!=='')ajustes[k]=Number(data.get('ajuste_'+k));
   await gestionar({accion:'guardar',sucursalId,versionContrato:r.versionContrato,planId:data.get('planId'),extras,ajustes,motivo:data.get('motivo')});close();await abrirContratoSucursal(sucursalId,{editar,reautenticar});
  }catch(err){form.querySelector('[data-error]').textContent=err.message;}finally{button.disabled=false;}
 });
}
export async function montarIndicadorContrato(usuario){
 const sid=usuario.sucursalId||usuario.sucursalFacturacionId;if(!sid||usuario.rol==='super_admin'||document.getElementById('planSucursalIndicador'))return;
 const s=await getDoc(doc(db,'sucursales',sid));if(!s.data()?.contrato)return;
 const r=(await gestionar({accion:'consultar',sucursalId:sid})).data,c=r.contrato;
 const lleno=[r.usuariosActivos/c.maxUsuarios,(r.consumos.otTaller||0)/c.maxOTMensuales,(r.consumos.osServicio||0)/c.maxOSServicioMensuales,(r.storageUsadoBytes+r.storageReservadoBytes)/(c.maxStorageGB*1024**3)].some(v=>!Number.isFinite(v)||v>=.8);
 const button=document.createElement('button');button.id='planSucursalIndicador';button.className='btn-secondary';button.style.cssText='position:fixed;bottom:14px;right:16px;z-index:1000;padding:10px;border-radius:12px;max-width:90vw;background:white;color:#123552;border:1px solid #9fbcd7';button.textContent=lleno?'Mi plan · revisar cupos':'Mi plan · '+c.nombre;button.onclick=()=>abrirContratoSucursal(sid);document.body.append(button);
}

export function abrirAltaSucursal(empresas,{reautenticar,onSaved}={}){
 const lista=empresas.filter(e=>e.contratacionPorSucursal);if(!lista.length){window.OverTrackUI.mostrarMensaje({titulo:'Contratar sucursal',mensaje:'Crea primero una empresa con los nuevos planes. Las empresas anteriores no se migran automáticamente.',tipo:'advertencia'});return;}
 const dialog=document.createElement('dialog');dialog.className='contrato-sucursal-dialog';dialog.style.cssText='width:min(700px,94vw);max-height:90vh;padding:24px;border-radius:18px;background:#f4f9ff;color:#123552';
 dialog.innerHTML=`<h3>Contratar otra sucursal</h3><p>Contrato independiente. No se comparte capacidad ni se cobra automáticamente.</p><form><label>Empresa<select name="empresaId">${lista.map(e=>`<option value="${esc(e.id)}">${esc(e.nombre)}</option>`).join('')}</select></label><label>Plan<select name="planId">${PLANES_FLEXIBLES_BASE.map(p=>`<option value="${p.id}">${esc(p.nombre)} · $${p.precioMensualNeto.toLocaleString('es-CL')} netos/mes</option>`).join('')}</select></label>${[['nombre','Nombre'],['codigo','Código único'],['ciudad','Ciudad']].map(([k,t])=>`<label>${t}<input name="${k}" maxlength="${k==='codigo'?40:100}" required></label>`).join('')}<p role="alert"></p><button type="button" data-close>Cancelar</button><button class="btn-primary" type="submit">Crear sucursal y contrato</button></form>`;
 document.body.append(dialog);dialog.showModal();const close=()=>{dialog.close();dialog.remove();};dialog.querySelector('[data-close]').onclick=close;
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;try{if(reautenticar&&!await reautenticar('contratar otra sucursal'))return;const data=Object.fromEntries(new FormData(e.target));await httpsCallable(getFunctions(app,'us-central1'),'crearSucursalEmpresa')(data);close();await onSaved?.();}catch(err){dialog.querySelector('[role=alert]').textContent=err.message;}finally{button.disabled=false;}};
}
