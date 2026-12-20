const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fecha = value => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString("es-CL", { timeZone:"America/Santiago", dateStyle:"medium", timeStyle:"short" }) : "Sin información";
};
const estados = { solicitada:"Solicitud registrada", restaurando:"Restaurando", verificar:"Requiere verificación", lista:"Copia lista para revisar", eliminando:"Eliminando copia", eliminada:"Copia eliminada", error:"Restauración fallida", error_limpieza:"Limpieza pendiente" };
const activas = new Set(["solicitada","restaurando","verificar","lista","eliminando","error_limpieza"]);

export function montarRespaldosSistema({ contenedor, invocar, reautenticar }) {
  contenedor.innerHTML = '<section class="respaldos-panel" data-respaldos-root><p role="status">Consultando respaldos del sistema…</p></section>';
  const root = contenedor.firstElementChild;
  let data, busy = false, disposed = false, dialog;
  function error(message) {
    const box = root.querySelector('[data-mensaje]');
    if (box) { box.hidden=false; box.textContent=message; box.setAttribute("role","alert"); }
  }
  const mensajeError = e => e?.code === "functions/not-found" ? "La función de respaldos todavía no está publicada. El panel estará disponible después de desplegar el servidor y sus permisos." : e?.message || "No fue posible completar la operación. Actualiza el estado antes de reintentar.";
  function render() {
    const copies = data.recuperaciones || [];
    const active = Boolean(data.copiaActivaId) || copies.some(j => activas.has(j.estado));
    const daily = data.programaciones.find(s => s.diaria);
    const retention = daily ? Math.round(Number(String(daily.retencion).replace(/s$/, "")) / 86400) : null;
    const consola = 'https://console.cloud.google.com/firestore/databases?project=' + encodeURIComponent(data.projectId);
    root.innerHTML = `
      <header class="respaldos-hero"><div><span class="respaldos-eyebrow">CONTINUIDAD DE VECTARIA</span><h2>Respaldos y recuperación</h2><p>Consulta las copias de la base y recupera información en un destino separado.</p><small>Proyecto: ${escape(data.projectId)} · Actualizado: ${escape(fecha(data.consultadoEn))}</small></div><button class="btn-primary" data-accion="actualizar">Actualizar información</button></header>
      <p class="respaldos-mensaje" data-mensaje hidden></p>
      <div class="respaldos-metricas">
        <article><span>Respaldo automático</span><strong>${daily ? "Diario" : "Sin programación diaria"}</strong><small>${retention ? `${retention} días de conservación` : "Revisar configuración en Google Cloud"}</small></article>
        <article><span>Copias disponibles</span><strong>${data.respaldos.filter(b=>b.estado==="READY"&&Date.parse(b.vence)>Date.now()).length}</strong><small>Solo respaldos de la base operativa</small></article>
        <article><span>Recuperación reciente</span><strong>${data.pitr ? "PITR habilitado" : "PITR deshabilitado"}</strong><small>La recuperación por momento exacto se gestiona en Google Cloud</small></article>
        <article><span>Protección contra borrado</span><strong>${data.proteccion ? "Activada" : "Desactivada"}</strong><small>Estado de la base operativa</small></article>
      </div>
      <aside class="respaldos-alcance"><strong>Qué recupera este panel</strong><p>Datos e índices de Firestore en una base nueva del mismo proyecto. Los archivos de Storage y las cuentas y contraseñas de acceso requieren recuperación por separado.</p><p>La copia genera cargos de restauración y almacenamiento hasta que la elimines. Después de restaurar, revisa los datos antes de decidir una recuperación definitiva.</p><a href="${escape(consola)}" target="_blank" rel="noopener noreferrer">Abrir bases de datos en Google Cloud</a></aside>
      ${active ? '<p class="respaldos-aviso">Hay una copia activa o pendiente. Actualiza su estado y realiza su limpieza antes de solicitar otra.</p>' : ""}
      <section class="respaldos-seccion"><header><div><h3>Copias automáticas de la base</h3><p>Fechas mostradas en horario de Chile. Crear un nuevo respaldo diario no reemplaza los anteriores antes de su vencimiento.</p></div></header>
      <div class="respaldos-tabla"><table><thead><tr><th>Fecha del respaldo</th><th>Se conserva hasta</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${data.respaldos.map((b,i)=>`<tr><td>${escape(fecha(b.fecha))}</td><td>${escape(fecha(b.vence))}</td><td><span class="respaldos-badge">${b.estado==="READY" ? "Disponible" : escape(b.estado)}</span></td><td><button class="btn-secondary" data-accion="restaurar" data-index="${i}" ${active||b.estado!=="READY"||Date.parse(b.vence)<=Date.now()?"disabled":""}>Restaurar en copia nueva</button></td></tr>`).join("") || '<tr><td colspan="4">No hay respaldos disponibles de la base operativa.</td></tr>'}</tbody></table></div></section>
      <section class="respaldos-seccion"><header><div><h3>Recuperaciones y limpieza</h3><p>Historial de solicitudes realizadas desde este panel. No se eliminan copias automáticamente.</p></div></header><div class="respaldos-historial">${copies.map((j,i)=>`<article class="respaldos-copia"><div><span class="respaldos-badge">${escape(estados[j.estado]||j.estado)}</span><h4>${escape(j.databaseId)}</h4><p>Respaldo: ${escape(fecha(j.fechaRespaldo))} · Solicitada: ${escape(fecha(j.creadoEn))}</p><p>${escape(j.motivo)}</p><small>Por: ${escape(j.solicitadoPorNombre)}</small>${j.estado==='lista'?'<p class="respaldos-aviso">Copia restaurada, pendiente de revisión. La aplicación sigue usando la base operativa.</p>':""}${j.mensaje?`<p class="respaldos-aviso">${escape(j.mensaje)}</p>`:""}${j.motivoLimpieza?`<p>Motivo de limpieza: ${escape(j.motivoLimpieza)}</p>`:""}</div><div class="respaldos-acciones"><button class="btn-secondary" data-accion="estado" data-index="${i}">Actualizar estado</button>${["lista","error","error_limpieza","eliminando"].includes(j.estado)?`<button class="btn-danger" data-accion="eliminar" data-index="${i}">Eliminar copia temporal</button>`:""}</div></article>`).join("") || '<p class="respaldos-vacio">Aún no hay recuperaciones solicitadas desde este panel.</p>'}</div></section>`;
  }
  async function cargar() {
    if (busy || disposed) return;
    busy=true;
    root.querySelectorAll("button").forEach(b=>b.disabled=true);
    try { const response=await invocar({accion:"consultar"}); if(!disposed){data=response;render();} }
    catch(e){if(!disposed){if(!data)root.innerHTML='<p class="respaldos-mensaje" data-mensaje role="alert"></p><button class="btn-secondary" data-accion="actualizar">Reintentar</button>';error(mensajeError(e));if(data)renderControls();}}
    finally {busy=false;}
  }
  function renderControls(){root.querySelector('[data-accion="actualizar"]')?.removeAttribute('disabled');root.querySelectorAll('[data-accion="estado"]').forEach(b=>b.disabled=false);}
  function abrir(accion, item) {
    const restore=accion==="restaurar", phrase=restore?"RESTAURAR COPIA":"ELIMINAR COPIA";
    const requestId=restore?crypto.randomUUID():item.id;
    dialog=document.createElement("dialog");dialog.className="respaldos-dialog";
    dialog.innerHTML=`<form><header><div><span class="respaldos-eyebrow">RESPALDOS DEL SISTEMA</span><h3>${restore?"Restaurar en una base nueva":"Eliminar copia temporal"}</h3></div><button type="button" data-cerrar aria-label="Cerrar ventana">×</button></header><div class="respaldos-dialog-cuerpo"><p>${restore?`Se recuperará el respaldo del <strong>${escape(fecha(item.fecha))}</strong>. El destino tendrá un nombre generado por el servidor.`:`Se eliminará únicamente <strong>${escape(item.databaseId)}</strong>. Esta acción no elimina el respaldo de origen.`}</p><p>${restore?"La base operativa seguirá en uso. Esta copia contiene datos e índices; no recupera por sí sola archivos ni contraseñas.":"Después de eliminarla, para revisar esos datos tendrás que solicitar otra restauración."}</p><label>Motivo<textarea name="motivo" required minlength="10" maxlength="600" rows="3" placeholder="Explica el motivo de esta operación"></textarea></label>${restore?'<label class="respaldos-consentimiento"><input type="checkbox" name="costo" required> Entiendo que se generarán cargos y que debo eliminar la copia cuando termine de revisarla.</label>':""}<label>Escribe <strong>${phrase}</strong> para confirmar<input name="confirmacion" required autocomplete="off"></label><p class="respaldos-mensaje" data-error hidden role="alert"></p></div><footer><button type="button" class="btn-secondary" data-cerrar>Cancelar</button><button type="submit" class="${restore?'btn-primary':'btn-danger'}">${restore?"Confirmar restauración":"Confirmar eliminación"}</button></footer></form>`;
    document.body.append(dialog);dialog.showModal();
    const close=()=>{if(!busy){dialog?.close();dialog?.remove();dialog=null;}};
    dialog.querySelectorAll('[data-cerrar]').forEach(b=>b.addEventListener('click',close));
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelector('form').addEventListener('submit',async e=>{
      e.preventDefault();if(busy)return;
      const current=dialog,form=e.currentTarget,values=new FormData(form),box=current.querySelector('[data-error]');
      if(values.get('confirmacion')!==phrase){box.hidden=false;box.textContent=`Escribe exactamente ${phrase}.`;return;}
      busy=true;current.querySelectorAll('button').forEach(b=>b.disabled=true);
      try {
        // La confirmación de contraseña usa la ventana global de Vectaria.
        // Retira temporalmente el diálogo nativo de la capa modal del navegador.
        current.close();
        let identity;
        try { identity=await reautenticar(restore?'solicitar la recuperación de la base':'eliminar la copia temporal'); }
        finally { if(!disposed&&current.isConnected)current.showModal(); }
        if(!identity||disposed||!current.isConnected)return;
        await invocar({accion,solicitudId:requestId,...(restore?{respaldo:item.name,aceptaCosto:values.get('costo')==='on'}:{}),motivo:values.get('motivo'),confirmacion:values.get('confirmacion')});
        current.close();current.remove();if(dialog===current)dialog=null;
      } catch(e){box.hidden=false;box.textContent=mensajeError(e);}
      finally {busy=false;if(current.isConnected)current.querySelectorAll('button').forEach(b=>b.disabled=false);else await cargar();}
    });
  }
  root.addEventListener('click',async e=>{
    const button=e.target.closest('[data-accion]');if(!button||busy)return;
    const action=button.dataset.accion,index=Number(button.dataset.index);
    if(action==='actualizar'){await cargar();return;}
    if(action==='restaurar'){if(data?.respaldos[index])abrir(action,data.respaldos[index]);return;}
    const job=data?.recuperaciones[index];if(!job)return;
    if(action==='eliminar'){abrir(action,job);return;}
    if(action==='estado'){
      busy=true;button.disabled=true;
      try{await invocar({accion:'estado',solicitudId:job.id});}catch(e){error(mensajeError(e));busy=false;button.disabled=false;return;}
      busy=false;await cargar();
    }
  });
  void cargar();
  return ()=>{disposed=true;dialog?.close();dialog?.remove();dialog=null;};
}
