const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v&&Number.isFinite(new Date(v).getTime())?new Date(v).toLocaleString('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'}):'—';
const size=v=>Number(v)>=1024**3?(Number(v)/1024**3).toFixed(2)+' GiB':(Number(v||0)/1024**2).toFixed(2)+' MiB';
const labels={pendiente:'Capturando datos',copiando:'Copiando archivos',verificando:'Verificando archivos',verificado:'Verificado',incompleto:'Incompleto',error:'Requiere revisión',vencido:'Vencido'};
const fases={esperando:'Pausa de seguridad',protegiendo:'Creando copia de seguridad previa',comprobando:'Comprobando el respaldo elegido',planificando:'Preparando el reemplazo',ambito:'Comprobando pertenencia de los registros',usuarios:'Comprobando cuentas de usuario',reclamando:'Preparando registros propios',archivos:'Recuperando archivos',borrando:'Retirando registros posteriores',escribiendo:'Recuperando registros',retirando:'Retirando archivos posteriores',validando:'Verificando el resultado',error:'Recuperación interrumpida',completada:'Recuperación completada',cancelada:'Recuperación cancelada',revertida:'Estado previo recuperado'};
fases.cancelando='Comprobando la cancelación';
export function abrirRespaldosEmpresa({empresaId,nombre,invocar,reautenticar,ui=window.OverTrackUI}){
 const dialog=document.createElement('dialog');dialog.className='respaldos-dialog respaldos-empresa-dialog';
 dialog.innerHTML=`<header><div><span class="respaldos-eyebrow">RESPALDOS POR EMPRESA</span><h3>${esc(nombre)}</h3></div><button type="button" data-close aria-label="Cerrar respaldos de empresa">×</button></header><div class="respaldos-empresa-body"><p role="status">Consultando copias de esta empresa…</p></div>`;
 document.body.append(dialog);dialog.showModal();let busy=false,closed=false,pendingId=null,pendingRestore=null,previewData=null;
 const body=dialog.querySelector('.respaldos-empresa-body');
 function close(){if(busy)return;closed=true;dialog.close();dialog.remove();}
 dialog.querySelector('[data-close]').addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 const invoke=data=>invocar({...data,empresaId});
 const message=e=>e?.code==='functions/not-found'?'La función de respaldos por empresa todavía no está publicada.':e.message||'No se pudo completar la consulta.';
 async function cargar(){
  if(closed)return;busy=true;
  try{
   const r=await invoke({accion:'consultar'});if(closed)return;
   const latest=r.copias.find(c=>c.estado==='verificado');
   body.innerHTML=`<div class="respaldos-empresa-toolbar"><div><strong>Historial de respaldos · conservación de ${esc(r.retencionDias)} días</strong><p>OT, avances, documentos, programación y bodega de esta empresa y sus sucursales.</p></div><button class="btn-secondary" data-action="actualizar">Actualizar</button><button class="btn-primary" data-action="generar" ${r.copiaActiva||r.mantenimiento?'disabled':''}>Generar respaldo ahora</button></div><div class="respaldos-metricas"><article><span>Último respaldo verificado</span><strong>${latest?esc(date(latest.fechaCorte)):'Todavía no hay uno'}</strong><small>Estado de la empresa a la fecha de corte</small></article><article><span>Archivos de esa copia</span><strong>${latest?esc(latest.archivos):'—'}</strong><small>${latest?esc(size(latest.bytes)):'Se comprobarán al generar el respaldo'}</small></article></div><p class="respaldos-aviso">Los archivos se guardan en un destino independiente. Una copia incompleta no se presenta como verificada. Se conserva siempre la última copia verificada mientras se revisan posibles fallos.</p><p class="respaldos-mensaje" data-error hidden></p><div class="respaldos-historial">${r.copias.map(c=>`<article class="respaldos-copia"><div><span class="respaldos-badge">${esc(labels[c.estado]||c.estado)}</span><h4>Fecha de corte: ${esc(date(c.fechaCorte))}</h4><p>${esc(c.documentos)} documentos · ${esc(c.archivos)} archivos · ${esc(size(c.bytes))}</p><small>Conservación prevista hasta ${esc(date(c.venceEn))}</small>${c.estado==='copiando'?`<p>${esc(c.copiados)} de ${esc(c.archivos)} archivos copiados.</p>`:''}${c.estado==='verificando'?`<p>${esc(c.comprobados)} de ${esc(c.archivos)} archivos comprobados.</p>`:''}${c.mensaje?`<p class="respaldos-aviso">${esc(c.mensaje)}</p>`:''}${c.faltantes.length?`<details><summary>Archivos pendientes de resolver</summary><ul>${c.faltantes.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></details>`:''}</div><div class="respaldos-acciones">${c.estado==='verificado'?`<button class="btn-secondary" data-action="preparar" data-id="${esc(c.id)}">Verificar y ver contenido</button>`:!['error','incompleto','vencido'].includes(c.estado)?`<button class="btn-secondary" data-action="continuar" data-id="${esc(c.id)}">Comprobar continuidad</button>`:''}</div></article>`).join('')||'<p class="respaldos-vacio">Esta empresa todavía no tiene copias generadas con el nuevo formato.</p>'}</div><section class="respaldos-alcance" data-preview hidden></section>`;
   if(r.recuperacion){
    const j=r.recuperacion,terminada=['completada','cancelada','revertida'].includes(j.estado),section=document.createElement('section');section.className='respaldos-recuperacion';
    section.innerHTML=`<span class="respaldos-badge">${esc(fases[j.estado]||j.estado)}</span><h4>Recuperación de esta empresa</h4><p>Respaldo elegido: ${esc(date(j.fechaCorte))}</p>${j.estado==='esperando'?`<p>La pausa permite terminar las operaciones anteriores. El proceso podrá continuar desde ${esc(date(j.noAntesDe))}.</p>`:''}<p>${terminada?'El mantenimiento de recuperación finalizó.':'La empresa permanece en mantenimiento. Las demás empresas siguen trabajando.'}</p>${j.mensaje?`<p role="status">${esc(j.mensaje)}</p>`:''}${j.total?`<p>Avance de esta etapa: ${esc(Math.min(j.cursor,j.total))} de ${esc(j.total)}.</p>`:''}${j.previaId?`<small>Copia de seguridad previa: ${esc(j.previaId)}</small>`:''}${!terminada?`<div class="respaldos-acciones"><button class="btn-secondary" data-action="continuarRecuperacion" data-id="${esc(j.id)}">Reanudar / comprobar</button>${!j.mutaciones?`<button class="btn-secondary" data-action="cancelarRecuperacion" data-id="${esc(j.id)}">Cancelar antes de reemplazar</button>`:j.estado==='error'?`<button class="btn-secondary" data-action="revertirRecuperacion" data-id="${esc(j.id)}">Volver al estado previo</button>`:''}</div>`:''}`;
    body.querySelector('.respaldos-historial').before(section);
    if(j.estado==='cancelando')section.querySelector('[data-action="cancelarRecuperacion"]')?.setAttribute('disabled','');
    if(!terminada){body.querySelector('[data-action="generar"]').disabled=true;body.querySelectorAll('[data-action="preparar"]').forEach(b=>b.disabled=true);}
   }
  }catch(e){if(!closed)body.innerHTML=`<p class="respaldos-mensaje" role="alert">${esc(message(e))}</p><button class="btn-secondary" data-action="actualizar">Reintentar</button>`;}
  finally{busy=false;}
 }
 body.addEventListener('click',async e=>{
  const button=e.target.closest('[data-action]');if(!button||busy)return;const action=button.dataset.action;
  if(action==='actualizar'){await cargar();return;}
  busy=true;button.disabled=true;
  try{
   if(action==='generar'){
    dialog.close();let authorized=false;
    try{
      const yes=await ui.confirmarAccion({titulo:'Generar respaldo de empresa',mensaje:`Se generará una copia de ${nombre}, con sus datos y archivos. La operación tiene costo de procesamiento y almacenamiento. La empresa podrá seguir trabajando; si un archivo cambia o falta, la copia se marcará como incompleta.`,textoConfirmar:'Generar respaldo',textoCancelar:'Cancelar'});
      if(yes)authorized=await reautenticar('generar un respaldo de esta empresa');
    }finally{if(!closed&&dialog.isConnected)dialog.showModal();}
    if(!authorized||closed)return;
    pendingId ||= crypto.randomUUID();
    await invoke({accion:'generar',copiaId:pendingId,confirmacion:'GENERAR RESPALDO',aceptaCosto:true});pendingId=null;
   }else if(['recuperar','continuarRecuperacion','cancelarRecuperacion','revertirRecuperacion'].includes(action)){
    const recuperar=action==='recuperar';if(recuperar&&!previewData?.puedeAplicar)return;
    const motivo=recuperar?body.querySelector('[data-motivo]')?.value.trim():'';
    const frase=recuperar?body.querySelector('[data-frase]')?.value.trim():'';
    if(recuperar&&(motivo.length<10||frase!=='RECUPERAR '+empresaId))throw Error('Escribe un motivo de al menos 10 caracteres y la frase de confirmación exacta.');
    dialog.close();let authorized=false;
    try{
      const yes=await ui.confirmarAccion({titulo:recuperar?'Recuperar empresa':action==='revertirRecuperacion'?'Volver al estado previo':action==='cancelarRecuperacion'?'Cancelar recuperación':'Continuar recuperación',mensaje:recuperar?`Se reemplazarán los datos operativos de ${nombre} por los del ${date(previewData.fechaCorte)}. Los cambios posteriores se retirarán. La empresa quedará temporalmente en mantenimiento y se creará antes una copia de seguridad. Esta operación tiene costo de procesamiento y almacenamiento.`:action==='revertirRecuperacion'?'Se aplicará la copia de seguridad tomada antes del reemplazo. La empresa seguirá en mantenimiento hasta verificar el resultado.':action==='cancelarRecuperacion'?'Solo se cancelará si el servidor confirma que todavía no comenzó el reemplazo.':'Se comprobará el estado y se continuará desde el último paso confirmado.',textoConfirmar:recuperar?'Confirmar recuperación':'Continuar',textoCancelar:'Volver'});
      if(yes)authorized=await reautenticar('administrar la recuperación de esta empresa');
    }finally{if(!closed&&dialog.isConnected)dialog.showModal();}
    if(!authorized||closed)return;
    if(recuperar){pendingRestore ||= crypto.randomUUID();await invoke({accion:action,solicitudId:pendingRestore,copiaId:previewData.copiaId,sha256:previewData.sha256,motivo,confirmacion:frase,aceptaReemplazo:true});pendingRestore=null;previewData=null;}
    else await invoke({accion:action,solicitudId:button.dataset.id,confirmacion:'REVERTIR '+empresaId});
   }else if(action==='continuar')await invoke({accion:'continuar',copiaId:button.dataset.id});
   else if(action==='preparar'){
    const preview=body.querySelector('[data-preview]');previewData=null;preview.hidden=true;preview.replaceChildren();
    const p=await invoke({accion:'preparar',copiaId:button.dataset.id});preview.hidden=false;
    previewData=p;
    preview.innerHTML=`<strong>Contenido del respaldo · ${esc(date(p.fechaCorte))}</strong><p>${esc(p.documentos)} documentos y ${esc(p.archivos)} archivos.</p><ul>${Object.entries(p.porColeccion).map(([k,v])=>`<li>${esc(k)}: ${esc(v)}</li>`).join('')}</ul><p>${esc(p.mensaje)}</p>${p.puedeAplicar?`<div class="respaldos-confirmacion-empresa"><label>Motivo de la recuperación<textarea data-motivo maxlength="1000" rows="3" placeholder="Describe el problema que necesitas corregir"></textarea></label><label>Escribe RECUPERAR ${esc(empresaId)}<input data-frase autocomplete="off" spellcheck="false"></label><button class="btn-primary" data-action="recuperar">Recuperar esta empresa</button></div>`:''}`;preview.scrollIntoView({block:'nearest'});return;
   }
  }catch(e){let box=body.querySelector('[data-error]');if(!box){box=document.createElement('p');box.className='respaldos-mensaje';body.prepend(box);}box.hidden=false;box.textContent=message(e);box.setAttribute('role','alert');box.scrollIntoView({block:'nearest'});return;}
  finally{busy=false;if(button.isConnected)button.disabled=false;}
  await cargar();
 });
 void cargar();return close;
}
