import {app,db} from './firebase-config.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';
const api=httpsCallable(getFunctions(app,'us-central1'),'gestionarPruebaGratuita');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function ofertaPrueba(activa,reautenticar){if(!await reautenticar('modificar la oferta de pruebas gratuitas'))return;return(await api({accion:'oferta',activa})).data;}
export async function abrirPrueba(empresaId,{reautenticar,onSaved}={}){
 if(!document.getElementById('estiloPruebaGratuita')){const l=document.createElement('link');l.id='estiloPruebaGratuita';l.rel='stylesheet';l.href=new URL('../css/contrato-sucursal.css',import.meta.url).href;document.head.append(l);}
 const e=(await getDoc(doc(db,'empresas',empresaId))).data(),p=e?.pruebaGratuita;
 const dialog=document.createElement('dialog');dialog.className='contrato-sucursal-dialog';dialog.style.cssText='width:min(760px,94vw);max-height:90vh;overflow:auto;padding:24px;border:1px solid #bfd4e8;border-radius:20px;background:#f4f9ff;color:#15344e';
 const fecha=t=>new Date(t).toLocaleString('es-CL',{timeZone:'America/Santiago'});
 dialog.innerHTML=`<h2>Prueba gratuita · ${esc(e?.nombre)}</h2><p>${p?`Estado: ${esc(p.estado)} · término: ${esc(fecha(p.finEn))}`:'30 días, una sucursal y todos los módulos. Capacidad Esencial: 10 usuarios, 75 OT/mes, 100 OS/mes y 25 GB.'}</p>
 <p>Incluye una explicación inicial coordinada de hasta una hora, sin costo.</p><p>Al terminar se conserva la consulta y exportación, y se bloquean nuevas operaciones. No genera cobros ni elimina datos.</p>${p?.estado==='convertida'?'<p>Esta empresa ya contrató. La prueba no puede reiniciarse.</p>':`<form style="display:grid;gap:14px"><label>Acción<select name="accion">${!p?'<option value="activar">Activar 30 días gratis</option>':'<option value="ampliar">Ampliar duración</option><option value="finalizar">Finalizar ahora</option><option value="contratar">Contratar un plan pagado</option>'}</select></label>
 <label data-dias>Días adicionales (solo al ampliar)<input name="dias" type="number" min="1" max="30" value="7"></label>
 <label data-plan>Plan al contratar<select name="planId"><option value="esencial">Esencial</option><option value="profesional">Profesional</option><option value="operacion">Operación</option></select></label>
 <label data-aceptacion><input name="acepta" type="checkbox"> Confirmo que el cliente aceptó contratar. El cobro se gestiona por separado.</label>
 <label>Motivo<textarea name="motivo" minlength="10" maxlength="500" required></textarea></label><p role="alert"></p><button type="submit" class="btn-primary">Aplicar cambio</button></form>`}<button data-cerrar class="btn-secondary">Cerrar</button>`;
 document.body.append(dialog);dialog.showModal();const close=()=>{dialog.close();dialog.remove();};dialog.querySelector('[data-cerrar]').onclick=close;dialog.oncancel=ev=>{ev.preventDefault();close();};
 const f=dialog.querySelector('form');if(!f)return;
 const actualizar=()=>{for(const [selector,accion]of [['[data-dias]','ampliar'],['[data-plan]','contratar'],['[data-aceptacion]','contratar']])f.querySelector(selector).hidden=f.elements.accion.value!==accion;};f.elements.accion.onchange=actualizar;actualizar();
 f.onsubmit=async ev=>{ev.preventDefault();const b=f.querySelector('[type=submit]');b.disabled=true;try{
  const d=new FormData(f);if(d.get('accion')==='contratar'&&!d.get('acepta'))throw Error('Confirma la aceptación del cliente.');
  if(!await reautenticar('modificar la prueba gratuita'))return;
  await api({empresaId,accion:d.get('accion'),version:p?.version??null,dias:Number(d.get('dias')),planId:d.get('planId'),aceptaContratacion:d.get('acepta')==='on',motivo:d.get('motivo')});close();await onSaved?.();
 }catch(error){f.querySelector('[role=alert]').textContent=error.message;}finally{b.disabled=false;}};
}
export function mostrarAvisoPrueba(empresa){const p=empresa?.pruebaGratuita;if(!p||p.estado==='convertida')return;
 let banner=document.getElementById('avisoPruebaGratuita');if(!banner){banner=document.createElement('aside');banner.id='avisoPruebaGratuita';banner.setAttribute('role','status');banner.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:70px;max-width:90vw;padding:12px 18px;z-index:1500;border-radius:12px;background:#fff7df;color:#563900;border:1px solid #e8c16a;box-shadow:0 5px 20px #1233';document.body.append(banner);}
 const pintar=()=>{const dias=Math.max(0,Math.ceil((p.finEn-Date.now())/86400000)),fin=p.estado!=='activa'||Date.now()>=p.finEn;banner.textContent=fin?'Prueba finalizada · Solo consulta y exportación. Contacta al administrador para contratar.':`Prueba gratuita · ${dias} día(s) restantes${dias<=5?' · Próxima a vencer':''}`;};pintar();setInterval(pintar,60000);
}
