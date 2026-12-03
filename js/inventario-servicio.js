import {iniciarBandejaCierres,puedeSolicitarCierreServicio} from "./inventario-servicio-cierres.js?v=20261202-4";
import {filtrarServicio,resumenInventarioServicio,filasInventarioServicio,filasMovimientosServicio,cargarPDFServicio,crearComprobanteServicio} from "./inventario-servicio-informes.js?v=20261202-4";
import {crearCacheServicio,archivosUnicosServicio,huellaArchivoServicio} from "./inventario-servicio-cache.js?v=20261201-1";
import { app, db, storage } from "./firebase-config.js";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, startAfter, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { ref } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";
import { uploadBytes, deleteObject } from "./storage-seguro.js?v=20261202-2";
import { escaparHtml as esc, urlSegura } from "./html-seguro.js";
import { optimizarFotoParaCarga } from "./modulos/core/imagenes.js?v=20261201-1";
import { validarFirmaArchivo, validarPesoDocumento } from "./file-validation.js?v=20261202-2";
import { abrirVisorEvidencias } from "./visor-evidencias.js?v=20261202-4";
import { cargarExcel } from "./cargar-excel.js";
import { CAMPOS_SERVICIO_EXCEL, detectarColumnasServicio, detectarFilaServicio, analizarFilasServicio, prepararImportacionServicio } from "./inventario-servicio-excel.js?v=20261129-1";


const uuid = () => crypto.randomUUID();
const lineasVigentes=m=>m.lineasVigentes||m.lineas;
const fecha = valor => valor ? new Date(typeof valor === "string" && valor.length === 10 ? valor + "T12:00:00" : valor).toLocaleString("es-CL",typeof valor === "string" && valor.length === 10 ? {dateStyle:"medium"} : {dateStyle:"medium",timeStyle:"short"}) : "—";
const hoy = () => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const estadoVisible=o=>o.cerrada?"Cerrada":o.cierreEstado==="pendiente"?"Cierre pendiente":o.estado;
const claseEstado = estado => ["Retirado","Cerrada"].includes(estado) ? "retirado" : estado.includes("parcial")||estado==="Cierre pendiente" ? "parcial" : "";
const boton = (texto, atributo, secundario = false) => `<button type="button" class="btn-${secundario ? "secondary" : "primary"}-inventario" ${atributo}>${texto}</button>`;

export function iniciarInventarioServicio({ root, obtenerContexto, area="servicio" }) {
  const taller=area==="taller", etiqueta=taller?"Taller":"Servicio";
  const coleccion=taller?"inventarioTaller":"inventarioServicio", movimientos=coleccion+"Movimientos";
  const guardar=httpsCallable(getFunctions(app,"us-central1"),taller?"gestionarInventarioTaller":"gestionarInventarioServicio",{timeout:120000});
  const puedeImportar=()=>taller?puedeCrear():puedeMover();
  root.classList.add("servicio-inventario");
  let ordenes=[],cursor=null,hayMas=false,ambito="",busqueda="",solicitud=0,ocupado=false;
  let estadoFiltro="",clienteFiltro="",ubicacionFiltro="",listaCompleta=false,explorando=false;
  let bandejaCierres=null,ambitoBandeja="";
  const cache=crearCacheServicio();
  let fechaLista=0;
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cache.limpiar();});
  const contexto=()=>obtenerContexto();
  const puedeCrear=()=>(taller?["jefe_taller","planificador"]:["jefe_taller","planificador","bodeguero"]).includes(contexto().usuario.rol);
  const puedeMover=()=>contexto().usuario.rol === "bodeguero";
  const clavePendiente=id=>`vectaria_${area}_${contexto().usuario.uid}_${contexto().empresaId}_${contexto().sucursalId}_${id}`;
  const filtros=()=>[where("empresaId","==",contexto().empresaId),where("sucursalId","==",contexto().sucursalId)];
  function pendiente(id) { try { return JSON.parse(sessionStorage.getItem(clavePendiente(id)) || "null"); } catch { return null; } }
  function mostrarError(nodo,error){nodo.textContent=error.message || "No se pudo completar la operación. Intenta nuevamente.";}

  function render() {
    const lista=filtrarServicio(ordenes,{busqueda,estado:estadoFiltro,cliente:clienteFiltro,ubicacion:ubicacionFiltro});
    const resumen=resumenInventarioServicio(lista);
    const opciones=(campo,actual)=>[...new Set(ordenes.map(o=>o[campo]).filter(Boolean))].sort().map(v=>`<option value="${esc(v)}"${v===actual?' selected':''}>${esc(v)}</option>`).join('');
    root.innerHTML=`<div class="servicio-cabecera"><div><h3>${taller?"Repuestos para Taller":"Repuestos para servicio en terreno"}</h3><p>Recepción y entrega de repuestos, con respaldo de cada movimiento.</p></div><div class="servicio-acciones">${puedeImportar()?boton("Descargar plantilla","data-plantilla-servicio",true):""}${boton("Exportar inventario","data-exportar-servicio",true)}${puedeImportar()?boton("Cargar Excel","data-excel-servicio",true):""}${puedeCrear()?boton(puedeMover()?"+ Registrar llegada":"+ Preparar OS","data-crear-servicio"):""}</div></div>
      <div data-bandeja-cierres></div><div class="servicio-toolbar"><input type="search" data-buscar-servicio aria-label="Buscar OS, cliente, NP, descripción o serie" placeholder="Buscar OS, cliente, NP, descripción o serie…" value="${esc(busqueda)}">${boton("Buscar en todas las OS","data-busqueda-completa",true)}${boton("Actualizar","data-actualizar-servicio",true)}</div>
      <div class="servicio-filtros"><label>Estado<select data-filtro-estado><option value="">Todos</option>${["Pendiente de recepción","Disponible","Retiro parcial","Retirado","Cierre pendiente","Cerrada"].map(e=>`<option${e===estadoFiltro?" selected":""}>${e}</option>`).join("")}</select></label><label>Cliente<select data-filtro-cliente><option value="">Todos</option>${opciones("cliente",clienteFiltro)}</select></label><label>Ubicación<select data-filtro-ubicacion><option value="">Todas</option>${opciones("ubicacion",ubicacionFiltro)}</select></label></div>
      <p class="servicio-ayuda">${lista.length} OS coinciden · ${resumen.pendientes} pendientes de recepción · ${resumen.disponibles} unidades disponibles · ${resumen.danados} dañadas devueltas. Resumen de ${listaCompleta?"todas las OS consultadas":"las OS cargadas"}.</p>
      <p class="servicio-ayuda">${ordenes.length} OS ${listaCompleta?"consultadas en toda la sucursal":"cargadas"} · ${puedeMover()?"Registra los repuestos que llegan o abre una OS para recibir y entregar cantidades parciales.":puedeCrear()?"Prepara la OS y sus cantidades esperadas. Bodega registrará las recepciones y entregas.":"Consulta de repuestos de la sucursal seleccionada."}</p>
      <div class="servicio-lista">${lista.map(o=>`<article class="servicio-os"><div class="servicio-os-header"><div><h4>${esc(o.os)}</h4><p>${esc(o.cliente)} · ${esc(o.equipo)} · Serie ${esc(o.serie)}</p></div><span class="servicio-badge ${claseEstado(estadoVisible(o) || "")}">${esc(estadoVisible(o))}</span></div>
      <div class="servicio-os-footer"><div class="servicio-cantidades"><strong>${o.disponible || 0}</strong> disponibles · ${o.recibido || 0}/${o.esperado || 0} recibidos · ${o.retirado || 0} retirados<br><small>Ingreso al inventario: ${esc(fecha(o.fechaIngreso))}<br>Ubicación: ${esc(o.ubicacion || "Sin registrar")}<br>Último retiro: ${esc(o.ultimoRetiraNombre || "Ver historial")}</small></div>${boton("Ver repuestos y movimientos",`data-detalle-servicio="${esc(o.id)}"`,true)}</div></article>`).join("") || `<div class="servicio-vacio">${ordenes.length?'No hay OS que coincidan con la búsqueda y los filtros.':'No hay OS para mostrar en esta área.'}</div>`}</div>
      ${hayMas?`<div class="servicio-acciones">${boton("Cargar 20 OS más","data-mas-servicio",true)}</div>`:""}<p class="servicio-error" role="alert" data-error-lista></p>`;
    if(contexto().usuario.rol===(taller?'jefe_taller':'planificador') && contexto().sucursalId){
      if(ambitoBandeja!==ambito){bandejaCierres?.cerrar();bandejaCierres=iniciarBandejaCierres({area,usuario:contexto().usuario,empresaId:contexto().empresaId,sucursalId:contexto().sucursalId,onAbrirOrden:id=>{cache.limpiar();return detalle(id);},onResuelto:()=>cargar({forzar:true})});ambitoBandeja=ambito;}
      bandejaCierres.montar(root.querySelector('[data-bandeja-cierres]'));
    }
    root.querySelector("[data-buscar-servicio]").oninput=e=>{const inicio=e.target.selectionStart;busqueda=e.target.value;render();const campo=root.querySelector("[data-buscar-servicio]");campo.focus();if(campo.type!=="search")campo.setSelectionRange(inicio,inicio);};
    root.querySelector("[data-crear-servicio]")?.addEventListener("click",()=>abrirOrden());
    for(const [atributo,asignar] of [["estado",v=>estadoFiltro=v],["cliente",v=>clienteFiltro=v],["ubicacion",v=>ubicacionFiltro=v]])root.querySelector(`[data-filtro-${atributo}]`).onchange=e=>{asignar(e.target.value);render();};
    root.querySelector("[data-busqueda-completa]").onclick=()=>consultaCompleta();
    root.querySelector("[data-plantilla-servicio]")?.addEventListener("click",()=>plantilla());
    root.querySelector("[data-exportar-servicio]").onclick=()=>exportarInventario();
    root.querySelector("[data-excel-servicio]")?.addEventListener("click",abrirExcel);
    root.querySelector("[data-actualizar-servicio]").onclick=()=>cargar({forzar:true});
    root.querySelector("[data-mas-servicio]")?.addEventListener("click",()=>cargar({mas:true}));
    root.querySelectorAll("[data-detalle-servicio]").forEach(b=>b.onclick=()=>detalle(b.dataset.detalleServicio));
  }

  async function cargar({mas=false,forzar=false}={}) {
    const {empresaId,sucursalId}=contexto();
    if(!empresaId || !sucursalId){root.innerHTML=`<div class="servicio-vacio">Selecciona una sucursal para consultar ${etiqueta}.</div>`;ambito="";return;}
    const clave=`${empresaId}/${sucursalId}`;
    if(ambito===clave && !mas && !forzar && Date.now()-fechaLista<15000){render();return;}
    if(forzar || ambito!==clave)cache.limpiar();
    if((ocupado || explorando) && ambito===clave)return;
    const turno=++solicitud;ocupado=true;
    if(!mas || ambito!==clave){ordenes=[];cursor=null;hayMas=false;busqueda="";listaCompleta=false;estadoFiltro="";clienteFiltro="";ubicacionFiltro="";}
    if(ambito!==clave){bandejaCierres?.cerrar();bandejaCierres=null;ambitoBandeja="";}
    ambito=clave;
    root.innerHTML=`<div class="servicio-vacio" role="status">Cargando OS de ${etiqueta}…</div>`;
    try {
      const base=[...filtros(),orderBy("fechaActualizacion","desc"),...(mas&&cursor?[startAfter(cursor)]:[]),limit(20)];
      const snap=await getDocs(query(collection(db,coleccion),...base));
      if(turno!==solicitud)return;
      const mapa=new Map(ordenes.map(o=>[o.id,o]));snap.docs.forEach(d=>mapa.set(d.id,{id:d.id,...d.data()}));ordenes=[...mapa.values()];
      fechaLista=Date.now();cursor=snap.docs.at(-1) || cursor;hayMas=snap.size===20;listaCompleta=!hayMas;render();
    } catch(error){if(turno===solicitud){ambito="";root.innerHTML='<div class="servicio-vacio"><p role="alert" data-error-lista></p><button type="button" class="btn-secondary-inventario" data-reintentar>Reintentar</button></div>';mostrarError(root.querySelector("[data-error-lista]"),error);root.querySelector("[data-reintentar]").onclick=()=>cargar({forzar:true});}}
    finally{if(turno===solicitud)ocupado=false;}
  }

  async function consultaCompleta(){
    if(explorando || ocupado)return false;
    if(listaCompleta)return true;
    explorando=true;const scope=ambito,turno=solicitud;
    const d=dialogo("Buscar en todas las OS",null,'<p>Se consultará el inventario de esta sucursal por bloques. Las evidencias no se descargan.</p><p data-progreso role="status"></p>');
    const mapa=new Map(ordenes.map(o=>[o.id,o]));let ultimo=cursor;
    try{
      while(d.open){
        d.querySelector('[data-progreso]').textContent=`${mapa.size} OS consultadas… Puedes cerrar para cancelar.`;
        const snap=await getDocs(query(collection(db,coleccion),...filtros(),orderBy("fechaActualizacion","desc"),...(ultimo?[startAfter(ultimo)]:[]),limit(100)));
        if(scope!==ambito || turno!==solicitud || !d.open)return false;
        snap.docs.forEach(x=>mapa.set(x.id,{id:x.id,...x.data()}));ultimo=snap.docs.at(-1)||ultimo;
        if(snap.size<100){ordenes=[...mapa.values()];cursor=ultimo;hayMas=false;listaCompleta=true;fechaLista=Date.now();render();d.close();return true;}
      }
      return false;
    }catch(e){if(d.open)mostrarError(d.querySelector('[data-error]'),e);return false;}finally{explorando=false;}
  }
  async function guardarLibro(filas,nombre,hoja){
    const XLSX=await cargarExcel(),libro=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(filas);
    sheet['!cols']=filas[0].map((_,i)=>({wch:Math.min(48,Math.max(15,...filas.slice(0,100).map(f=>String(f[i]??'').length+2)))}));
    XLSX.utils.book_append_sheet(libro,sheet,hoja);XLSX.writeFile(libro,nombre);
  }
  async function plantilla(){
    try{await guardarLibro([['Cliente','OS','Equipo','Serie','NP','Descripción','Cantidad','Ubicación']],`Vectaria_Plantilla_${etiqueta}.xlsx`,etiqueta);}
    catch(e){mostrarError(root.querySelector('[data-error-lista]'),e);}
  }
  async function exportarInventario(){
    try{if(!await consultaCompleta())return;const lista=filtrarServicio(ordenes,{busqueda,estado:estadoFiltro,cliente:clienteFiltro,ubicacion:ubicacionFiltro});await guardarLibro(filasInventarioServicio(lista),`Vectaria_Inventario_${hoy()}.xlsx`,"Inventario");}
    catch(e){mostrarError(root.querySelector('[data-error-lista]'),e);}
  }
  async function exportarMovimientos(o){
    const d=dialogo('Exportar movimientos',o.os,'<p role="status">Consultando historial completo de esta OS…</p>');
    await ejecutarDialogo(d,async()=>{
      const scope=ambito,movs=[];let cursor;
      do{const snap=await getDocs(query(collection(db,movimientos),...filtros(),where('ordenId','==',o.id),orderBy('fechaRegistro','desc'),...(cursor?[startAfter(cursor)]:[]),limit(100)));
        if(scope!==ambito)throw Error('La sucursal cambió. Abre nuevamente la OS.');
        movs.push(...snap.docs.map(x=>x.data()));cursor=snap.size===100?snap.docs.at(-1):null;
      }while(cursor);
      await guardarLibro(filasMovimientosServicio(o,movs),`Vectaria_Movimientos_${o.os.replace(/[^a-z0-9_-]/gi,'_')}.xlsx`,'Movimientos');d.close();
    });
  }

  function dialogo(titulo,os,contenido) {
    const dialog=document.createElement("dialog");dialog.className="servicio-dialog servicio-inventario";
    const tituloId="servicio-dialog-"+uuid();dialog.setAttribute("aria-labelledby",tituloId);
    dialog.innerHTML=`<div class="servicio-dialog-header"><div><small>${esc(os || "INVENTARIO · ${etiqueta.toUpperCase()}")}</small><h3 id="${tituloId}">${esc(titulo)}</h3></div><button type="button" class="servicio-cerrar" aria-label="Cerrar" title="Cerrar ventana"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="servicio-dialog-body">${contenido}<p class="servicio-error" role="alert" data-error></p></div>`;
    document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove());
    dialog.querySelector(".servicio-cerrar").onclick=()=>dialog.close();
    dialog.showModal();return dialog;
  }
  async function ejecutarDialogo(dialog,operacion) {
    if(dialog.dataset.ocupado)return;
    dialog.dataset.ocupado="si";dialog.querySelector("[data-error]").textContent="";
    const controles=[...dialog.querySelectorAll("button,input,select,textarea")].map(n=>[n,n.disabled]);controles.forEach(([n])=>n.disabled=true);
    const cancelar=e=>e.preventDefault();dialog.addEventListener("cancel",cancelar);
    try{await operacion();}catch(error){mostrarError(dialog.querySelector("[data-error]"),error);}
    finally{controles.forEach(([n,previo])=>n.disabled=dialog.dataset.pendiente && n.matches("input,select,textarea") ? true : previo);delete dialog.dataset.ocupado;dialog.removeEventListener("cancel",cancelar);}
  }
  const filaRepuesto = i=>`<tr data-item="${esc(i.id || uuid())}"><td><input data-np aria-label="Número de parte" maxlength="100" required value="${esc(i.np || "")}"></td><td class="descripcion"><input data-descripcion aria-label="Descripción" maxlength="300" required value="${esc(i.descripcion || "")}"></td><td><input data-cantidad aria-label="Cantidad esperada" type="number" min="1" max="1000000" step="1" required value="${esc(i.cantidad || "")}"></td><td>${boton("Quitar","data-quitar",true)}</td></tr>`;

  async function prepararRespaldos(archivos) {
    if(!archivos.length || archivos.length>10)throw Error("Selecciona entre 1 y 10 evidencias.");
    archivos.forEach(a=>validarPesoDocumento(a));
    const preparados=[];
    for(const a of await archivosUnicosServicio(archivos)){
      const tipo=a.type || (a.name.toLowerCase().endsWith(".pdf")?"application/pdf":"");
      if(!["image/jpeg","image/png","image/webp","image/heic","image/heif","image/avif","application/pdf"].includes(tipo) || a.size>=20*1024*1024)throw Error(`Revisa el formato y tamaño de “${a.name}”.`);
      await validarFirmaArchivo(a,tipo);preparados.push((await optimizarFotoParaCarga(a,{maxWidth:1280,maxHeight:1920})).archivo);
    }
    return archivosUnicosServicio(preparados);
  }
  async function cargarRespaldos(archivos,ordenId,movimientoId,{preparados=false}={}) {
    const cargas=preparados?archivos:await prepararRespaldos(archivos),rutas=[];
    try{
      for(const a of cargas){
        const ruta=`empresas/${contexto().empresaId}/${coleccion}/${contexto().sucursalId}/${ordenId}/${movimientoId}/${await huellaArchivoServicio(a)}_${a.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120)}`;
        await uploadBytes(ref(storage,ruta),a,{contentType:a.type || "application/pdf"});rutas.push(ruta);
      }
    }catch(error){await Promise.allSettled(rutas.map(r=>deleteObject(ref(storage,r))));throw error;}
    return rutas;
  }

  function abrirOrden(orden=null) {
    if(!puedeCrear() || !contexto().sucursalId)return;
    const ordenId=orden?.id || uuid(),llegada=puedeMover()&&!orden,movimientoId=uuid();
    let ordenPreparada=null,payloadLlegada=null,archivosLlegada=[],archivosPreparados=false;
    const d=dialogo(orden?`Editar OS de ${etiqueta}`:llegada?"Registrar llegada de repuestos":`Preparar OS de ${etiqueta}`,orden?.os,`<p class="servicio-ayuda">${llegada?"Ingresa los repuestos que llegaron y adjunta el respaldo. Quién recibe y la fecha de ingreso al sistema se guardan automáticamente.":"Define los repuestos esperados. Las cantidades recibidas se registran después desde Bodega."}</p><form data-form-orden><div class="servicio-grid">${[["cliente","Cliente"],["os","OS"],["equipo","Equipo"],["serie","Serie"]].map(([k,label])=>`<label>${label}<input name="${k}" value="${esc(orden?.[k] || "")}" maxlength="180" required></label>`).join("")}<label>Ubicación<input name="ubicacion" value="${esc(orden?.ubicacion || "")}" maxlength="180" placeholder="Estante, nivel o caja"></label>${llegada?`<label>Fecha real de recepción<input name="fechaRecepcion" type="date" value="${hoy()}" max="${hoy()}" required></label><label>Quién recibe<input readonly value="${esc(contexto().usuario.nombreCompleto || contexto().usuario.nombre || "Usuario")}"></label>`:""}</div><div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>NP</th><th>Descripción</th><th>${llegada?"Cantidad recibida":"Cantidad esperada"}</th><th></th></tr></thead><tbody data-repuestos>${(orden?.items || [{}]).map(filaRepuesto).join("")}</tbody></table></div>${llegada?`<label class="servicio-campo-archivo">Evidencias de recepción<input name="evidenciasLlegada" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.pdf" required><small>De 1 a 10 archivos. PDF: máximo 3 MB por archivo. Fotografías: máximo 20 MB.</small></label><p class="servicio-ayuda">La fecha y el responsable del retiro se registrarán al entregar los repuestos.</p>`:""}<div class="servicio-acciones">${boton("+ Agregar repuesto","data-agregar",true)}<button type="submit" class="btn-primary-inventario">${llegada?"Guardar recepción":"Guardar OS"}</button></div></form>`);
    const tabla=d.querySelector("[data-repuestos]");
    if(llegada)d.querySelector("[name=evidenciasLlegada]").onchange=()=>{if(!ordenPreparada)archivosPreparados=false;};
    tabla.onclick=e=>{if(e.target.closest("[data-quitar]") && tabla.rows.length>1)e.target.closest("tr").remove();};
    d.querySelector("[data-agregar]").onclick=()=>{if(tabla.rows.length<100)tabla.insertAdjacentHTML("beforeend",filaRepuesto({}));};
    d.querySelector("form").onsubmit=e=>{
      e.preventDefault();const form=e.target;
      const datos={accion:orden?"editar":"crear",ordenId,version:orden?.version,ubicacion:form.elements.ubicacion.value.trim(),
        ...Object.fromEntries(["cliente","os","equipo","serie"].map(k=>[k,form.elements.namedItem(k).value.trim()])),
        items:[...tabla.rows].map(r=>({id:r.dataset.item,np:r.querySelector("[data-np]").value.trim(),descripcion:r.querySelector("[data-descripcion]").value.trim(),cantidad:Number(r.querySelector("[data-cantidad]").value)}))};
      const fechaRecepcion=llegada?form.elements.fechaRecepcion.value:null;
      if(llegada && !ordenPreparada && !archivosPreparados)archivosLlegada=[...form.elements.evidenciasLlegada.files];
      ejecutarDialogo(d,async()=>{
        if(llegada && !archivosPreparados){archivosLlegada=await prepararRespaldos(archivosLlegada);archivosPreparados=true;}
        if(!ordenPreparada){await guardar(datos);ordenPreparada=datos;}
        if(llegada){
          d.dataset.pendiente="si";
          if(!payloadLlegada){
            const rutas=await cargarRespaldos(archivosLlegada,ordenId,movimientoId,{preparados:true});
            payloadLlegada={accion:"recibir",ordenId,movimientoId,fechaRecepcion,lineas:ordenPreparada.items.map(i=>({itemId:i.id,cantidad:i.cantidad})),rutas};
            try{sessionStorage.setItem(clavePendiente(ordenId),JSON.stringify(payloadLlegada));}catch{}
          }
          try{await guardar(payloadLlegada);sessionStorage.removeItem(clavePendiente(ordenId));}
          catch(error){throw Error((error.message || "No se pudo confirmar la recepción")+". La OS está guardada; reintenta con este botón para no duplicar el movimiento.");}
        }
        d.close();await cargar({forzar:true});if(llegada)await detalle(ordenId);
      });
    };
  }

  function abrirExcel() {
    if(!puedeImportar() || !contexto().sucursalId)return;
    const d=dialogo(`Cargar inventario de ${etiqueta} desde Excel`,null,`<p class="servicio-ayuda">Importa las OS y sus repuestos desde un inventario existente. Primero podrás elegir la hoja, asociar sus columnas y revisar los datos.</p><label class="servicio-campo-archivo">Archivo Excel<input type="file" data-archivo-excel accept=".xlsx,.xls"><small>Máximo 3 MB, 500 filas y 100 OS por carga. Las columnas obligatorias son cliente, OS, equipo, serie, NP, descripción y cantidad.</small></label><div data-config-excel></div><div data-preview-excel></div><p class="servicio-ayuda">Las fechas y responsables que ya figuren en el archivo se conservarán como referencia de origen. Para dejar repuestos disponibles, confirma luego su recepción con evidencia; no se crearán retiros ni responsables ficticios.</p>`);
    let XLSX,libro,archivoNombre,filas=[],inicio=0,planes=null,seleccion="";
    const config=d.querySelector("[data-config-excel]"),preview=d.querySelector("[data-preview-excel]");
    d.querySelector("[data-archivo-excel]").onchange=e=>{
      const archivo=e.target.files[0];if(!archivo)return;
      ejecutarDialogo(d,async()=>{
        planes=null;preview.innerHTML="";config.innerHTML="";
        if(!/\.xlsx?$/i.test(archivo.name) || archivo.size>3*1024*1024)throw Error("Selecciona un Excel .xlsx o .xls de hasta 3 MB.");
        XLSX=await cargarExcel();libro=XLSX.read(await archivo.arrayBuffer(),{type:"array",sheetRows:1500});archivoNombre=archivo.name;
        if(!libro.SheetNames.length)throw Error("El archivo no contiene hojas.");
        config.innerHTML=`<div class="servicio-grid"><label>Hoja del inventario<select data-hoja-excel>${libro.SheetNames.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select></label><label>Fila de encabezados<input type="number" min="1" max="30" step="1" data-fila-excel value="1"></label></div>${boton("Leer hoja y columnas","data-leer-excel",true)}<div data-mapeo-excel></div>`;
        const selector=config.querySelector("[data-hoja-excel]"),entrada=config.querySelector("[data-fila-excel]");
        function leerHoja(auto=false){
          planes=null;preview.innerHTML="";seleccion=selector.value;
          const hoja=libro.Sheets[seleccion];
          if(hoja["!fullref"] && XLSX.utils.decode_range(hoja["!fullref"]).e.r>=1500)throw Error("La hoja es demasiado extensa. Copia las filas que deseas importar a un archivo de hasta 500 registros.");
          filas=XLSX.utils.sheet_to_json(hoja,{header:1,raw:false,defval:"",blankrows:true});
          if(auto)entrada.value=String(detectarFilaServicio(filas)+1);
          inicio=Number(entrada.value)-1;
          if(!Number.isInteger(inicio)||inicio<0||inicio>=30||!filas[inicio])throw Error("Selecciona una fila de encabezados válida entre 1 y 30.");
          const encabezados=filas[inicio],mapeo=detectarColumnasServicio(encabezados);
          config.querySelector("[data-mapeo-excel]").innerHTML=`<h4 class="servicio-subtitulo">Asocia las columnas</h4><p class="servicio-ayuda">Los siete primeros campos son obligatorios. Las columnas opcionales se conservan como referencia del archivo.</p><div class="servicio-grid">${CAMPOS_SERVICIO_EXCEL.map(([campo,label])=>`<label>${esc(label)}<select data-columna-excel="${campo}"><option value="-1">${CAMPOS_SERVICIO_EXCEL.slice(0,7).some(([c])=>c===campo)?"Seleccionar columna":"No incluida"}</option>${encabezados.map((n,i)=>`<option value="${i}"${mapeo[campo]===i?" selected":""}>${i+1}. ${esc(n || "Sin título")}</option>`).join("")}</select></label>`).join("")}</div><div class="servicio-acciones">${boton("Revisar datos","data-revisar-excel")}</div>`;
          config.querySelectorAll("[data-columna-excel]").forEach(n=>n.onchange=()=>{planes=null;preview.innerHTML="";});
          config.querySelector("[data-revisar-excel]").onclick=()=>ejecutarDialogo(d,async()=>{
            planes=null;preview.innerHTML="";
            const mapa=Object.fromEntries([...config.querySelectorAll("[data-columna-excel]")].map(n=>[n.dataset.columnaExcel,Number(n.value)]));
            const datosFilas=filas.slice(inicio+1).map((fila,i)=>{
              const copia=[...fila],celda=mapa.cantidad>=0?libro.Sheets[seleccion][XLSX.utils.encode_cell({r:inicio+1+i,c:mapa.cantidad})]:null;
              if(celda?.t==="n")copia[mapa.cantidad]=celda.v;
              return copia;
            });
            const analisis=analizarFilasServicio(datosFilas,mapa,{filaInicial:inicio+2});
            if(analisis.errores.length){
              preview.innerHTML=`<div class="servicio-error"><strong>${analisis.errores.length} filas requieren corrección. No se importó ningún registro.</strong><ul>${analisis.errores.slice(0,25).map(e=>`<li>Fila ${e.numero}: ${esc(e.mensaje)}</li>`).join("")}</ul><p>Corrige el Excel y vuelve a seleccionarlo.</p></div>`;return;
            }
            planes=await prepararImportacionServicio(analisis.validas,{empresaId:contexto().empresaId,sucursalId:contexto().sucursalId,archivo:archivoNombre,hoja:seleccion});
            preview.innerHTML=`<h4 class="servicio-subtitulo">Vista previa</h4><p class="servicio-ayuda">${planes.length} OS · ${analisis.validas.length} líneas de repuestos. Se muestra un máximo de 30 filas.</p><div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>Fila</th><th>Cliente / OS</th><th>Equipo / serie</th><th>NP / descripción</th><th>Cantidad</th><th>Recepción en el archivo</th></tr></thead><tbody>${analisis.validas.slice(0,30).map(r=>`<tr><td>${r.numero}</td><td>${esc(r.cliente)}<br><strong>${esc(r.os)}</strong></td><td>${esc(r.equipo)}<br>${esc(r.serie)}</td><td>${esc(r.np)}<br>${esc(r.descripcion)}</td><td>${r.cantidad}</td><td>${esc(r.fechaRecepcion || "—")}<br>${esc(r.recibio || "")}</td></tr>`).join("")}</tbody></table></div><div class="servicio-acciones">${boton("Importar OS y repuestos","data-importar-excel")}</div><p data-resultado-excel role="status"></p>`;
            preview.querySelector("[data-importar-excel]").onclick=()=>ejecutarDialogo(d,async()=>{
              if(!planes)throw Error("Revisa los datos antes de importar.");
              const resultado=preview.querySelector("[data-resultado-excel]");let nuevas=0,existentes=0;const errores=[];
              for(const [i,plan] of planes.entries()){
                resultado.textContent=`Procesando OS ${i+1} de ${planes.length}…`;
                try{const r=await guardar(plan);if(r.data?.repetido)existentes++;else nuevas++;}
                catch(error){errores.push({os:plan.os,mensaje:error.message || "No se pudo importar"});}
              }
              resultado.textContent=`Finalizado: ${nuevas} OS creadas, ${existentes} ya importadas y ${errores.length} con errores. Las recepciones deben confirmarse con evidencia desde el detalle de cada OS.`;
              if(errores.length)resultado.insertAdjacentHTML("beforeend",`<ul>${errores.slice(0,20).map(e=>`<li>${esc(e.os)}: ${esc(e.mensaje)}</li>`).join("")}</ul>`);
              await cargar({forzar:true});
              if(!errores.length){d.close();await window.OverTrackUI.mostrarMensaje({titulo:"Importación completada",mensaje:`${nuevas} OS creadas y ${existentes} ya importadas. Confirma las recepciones con evidencia.`,tipo:"exito"});}
            });
          });
        }
        selector.onchange=()=>ejecutarDialogo(d,async()=>leerHoja(true));
        entrada.oninput=()=>{planes=null;preview.innerHTML="";config.querySelector("[data-mapeo-excel]").innerHTML="";};
        config.querySelector("[data-leer-excel]").onclick=()=>ejecutarDialogo(d,async()=>leerHoja());
        leerHoja(true);
      });
    };
  }

  async function detalle(id) {
    const d=dialogo("Repuestos y movimientos",ordenes.find(o=>o.id===id)?.os,'<p role="status">Cargando detalle…</p>');
    try {
      const snap=await cache.leer(`${ambito}/os/${id}`,()=>getDoc(doc(db,coleccion,id)));
      if(!d.open)return;
      if(!snap.exists())throw Error("La OS ya no está disponible.");
      const o={id:snap.id,...snap.data()};
      if(o.empresaId!==contexto().empresaId || o.sucursalId!==contexto().sucursalId)throw Error("La OS no pertenece a la sucursal seleccionada.");
      d.classList.add("servicio-detalle");
      const body=d.querySelector(".servicio-dialog-body");
      body.innerHTML=`<section class="servicio-identidad" aria-label="Datos de la orden"><div class="servicio-identidad-titulo"><div><span class="servicio-etiqueta">Cliente</span><h4>${esc(o.cliente)}</h4></div><span class="servicio-badge ${claseEstado(estadoVisible(o))}">${esc(estadoVisible(o))}</span></div><dl><div><dt>Equipo</dt><dd>${esc(o.equipo)}</dd></div><div><dt>Serie</dt><dd>${esc(o.serie)}</dd></div><div><dt>Ubicación</dt><dd>${esc(o.ubicacion || "Sin registrar")}</dd></div><div><dt>Ingreso al inventario</dt><dd>${esc(fecha(o.fechaIngreso))}</dd></div></dl></section>
        <div class="servicio-indicadores" aria-label="Resumen de existencias"><div><span>Disponibles</span><strong>${o.disponible || 0}<small> unidades</small></strong></div><div><span>Recibidos / esperados</span><strong>${o.recibido || 0}<small> / ${o.esperado || 0}</small></strong></div><div><span>Retiros históricos</span><strong>${o.retirado || 0}<small> unidades</small></strong></div></div>
        ${o.referenciaExcel?`<details class="servicio-origen"><summary>Origen Excel: ${esc(o.referenciaExcel.archivo)}</summary><p>Hoja ${esc(o.referenciaExcel.hoja)} · Importado por ${esc(o.referenciaExcel.importadoPorNombre)} el ${esc(fecha(o.referenciaExcel.fechaImportacion))}</p><p>Datos históricos de referencia; no sustituyen la confirmación de recepción o retiro con evidencia.</p><div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>Fila</th><th>Recepción</th><th>Ingreso</th><th>Quién recibió</th><th>Retiro</th><th>Quién retiró</th></tr></thead><tbody>${o.referenciaExcel.filas.map(f=>`<tr><td>${f.numero}</td><td>${esc(f.fechaRecepcion || "—")}</td><td>${esc(f.fechaIngreso || "—")}</td><td>${esc(f.recibio || "—")}</td><td>${esc(f.fechaRetiro || "—")}</td><td>${esc(f.retira || "—")}</td></tr>`).join("")}</tbody></table></div></details>`:""}
        <div class="servicio-seccion-titulo"><h4>Detalle de repuestos</h4><span>${o.items.length} ${o.items.length===1?"línea de repuesto":"líneas de repuestos"}</span></div><div class="servicio-scroll servicio-existencias"><table class="servicio-tabla"><thead><tr><th>NP</th><th>Descripción</th><th>Esperados</th><th>Recibidos</th><th>Retirados</th><th>Devueltos utilizables</th><th>Devueltos dañados</th><th>Ubicación</th><th>Disponibles</th></tr></thead><tbody>${o.items.map(i=>`<tr><td>${esc(i.np)}</td><td>${esc(i.descripcion)}</td><td>${i.cantidad}</td><td>${i.recibido}</td><td>${i.retirado}</td><td>${i.devueltoUtilizable||0}</td><td>${i.devueltoDanado||0}</td><td>${esc(o.ubicacion || "Sin registrar")}</td><td><strong>${i.recibido-i.retirado+(i.devueltoUtilizable||0)}</strong></td></tr>`).join("")}</tbody></table></div>
        <div class="servicio-operaciones"><span class="servicio-etiqueta">Registrar movimiento</span><div class="servicio-acciones">${!o.cerrada&&puedeCrear()&&!o.recibido&&!o.tieneMovimientos?boton("Editar datos y repuestos","data-editar",true):""}${!o.cerrada&&puedeMover()?`${boton("Cambiar ubicación","data-ubicar",true)}${boton("Registrar recepción","data-recibir",true)}${boton("Registrar retiro","data-retirar")}${puedeSolicitarCierreServicio(o)?boton("Solicitar cierre","data-solicitar-cierre",true):""}`:""}</div></div>
        <div class="servicio-utilidades">${boton("Actualizar detalle","data-refrescar-detalle",true)}${boton("Exportar movimientos de esta OS","data-exportar-movimientos",true)}</div><p class="servicio-nota-actualizacion">Usa Actualizar detalle para consultar los últimos cambios.</p><div class="servicio-seccion-titulo servicio-historial-titulo"><div><h4>Historial de recepciones, retiros y devoluciones</h4><p>Responsables, cantidades y evidencias de cada movimiento.</p></div></div><div class="servicio-historial" data-historial></div><div class="servicio-acciones">${boton("Cargar movimientos anteriores","data-mas-historial",true)}</div><p class="servicio-error" role="alert" data-error></p>`;
      if(o.cierreEstado){
        const estado={pendiente:`Cierre pendiente de revisión del ${taller?"Jefe de Taller":"Planificador"}`,aprobado:`OS cerrada por el ${taller?"Jefe de Taller":"Planificador"}`,rechazado:'Solicitud rechazada',invalidada:o.cierreInvalidacion?.motivo==='Corrección de cantidades'?'Solicitud invalidada por una corrección':'Solicitud invalidada por una devolución'}[o.cierreEstado] || o.cierreEstado;
        const aviso=document.createElement('section');aviso.className='servicio-origen';aviso.innerHTML=`<strong>${esc(estado)}</strong><p>${esc(o.cierreResolucion?.observacion || o.cierreInvalidacion?.motivo || o.cierreSolicitud?.observacion || '')}</p>${o.cierreResolucion?`<p>${esc(o.cierreResolucion.porNombre)} · ${esc(fecha(o.cierreResolucion.fecha))}</p>`:''}`;body.querySelector('.servicio-identidad').after(aviso);
      }
      d.querySelector('[data-solicitar-cierre]')?.addEventListener('click',()=>{
        const solicitudId=uuid(),u=dialogo('Solicitar cierre de OS',o.os,`<p>El ${taller?"Jefe de Taller":"Planificador"} de tu sucursal revisará esta solicitud y verificará externamente la realización del trabajo.</p><form><label>Observación<textarea name="observacion" maxlength="500" required></textarea></label><label class="servicio-confirmacion"><input name="confirmacion" type="checkbox" required>Confirmo que todos los repuestos fueron retirados para ${taller?"el trabajo de Taller":"el servicio de terreno"} y no hubo devoluciones.</label><button type="submit" class="btn-primary-inventario">Enviar solicitud</button></form>`);
        u.querySelector('form').onsubmit=e=>{e.preventDefault();const form=e.target;ejecutarDialogo(u,async()=>{await guardar({accion:'solicitarCierre',ordenId:o.id,solicitudId,confirmacionRetiro:form.elements.confirmacion.checked,observacion:form.elements.observacion.value});u.close();d.close();await cargar({forzar:true});await detalle(o.id);});};
      });
      d.querySelector("[data-exportar-movimientos]").onclick=()=>exportarMovimientos(o);
      d.querySelector("[data-refrescar-detalle]").onclick=()=>{cache.limpiar();d.close();detalle(id);};
      d.querySelector("[data-editar]")?.addEventListener("click",()=>{d.close();abrirOrden(o);});
      for(const accion of ["recibir","retirar"])d.querySelector(`[data-${accion}]`)?.addEventListener("click",()=>{d.close();abrirMovimiento(o,accion);});
      d.querySelector("[data-ubicar]")?.addEventListener("click",()=>{
        const u=dialogo("Ubicación de repuestos",o.os,`<form><label>Ubicación<input name="ubicacion" maxlength="180" value="${esc(o.ubicacion || "")}" required></label><button type="submit" class="btn-primary-inventario">Guardar ubicación</button></form>`);
        u.querySelector("form").onsubmit=e=>{e.preventDefault();ejecutarDialogo(u,async()=>{await guardar({accion:"ubicar",ordenId:o.id,version:o.version,ubicacion:u.querySelector("input").value});u.close();d.close();await cargar({forzar:true});await detalle(o.id);});};
      });
      let cursorMov=null,cargando=false,evidencias=[],retiros=new Map(),movimientosHistorial=new Map();
      async function historia(){
        if(cargando || !d.open)return;cargando=true;
        const b=d.querySelector("[data-mas-historial]");b.disabled=true;
        try{
          const snap=await cache.leer(`${ambito}/mov/${o.id}/${o.version}/${cursorMov?.id || "inicio"}`,()=>getDocs(query(collection(db,movimientos),...filtros(),where("ordenId","==",o.id),orderBy("fechaRegistro","desc"),...(cursorMov?[startAfter(cursorMov)]:[]),limit(20))));
          if(!d.open)return;
          if(!cursorMov&&!snap.size)d.querySelector("[data-historial]").textContent="Aún no se han registrado movimientos.";
          d.querySelector("[data-historial]").insertAdjacentHTML("beforeend",snap.docs.map(doc=>{
            const m=doc.data(),recepcion=m.tipo==="recepcion",devolucion=m.tipo==="devolucion",cierre=m.tipo.startsWith("cierre_"),correccion=m.tipo==="correccion";evidencias.push(...m.evidencias);if(m.tipo==="retiro")retiros.set(m.movimientoId,m);if(["recepcion","retiro","devolucion"].includes(m.tipo))movimientosHistorial.set(m.movimientoId,m);
            return `<article class="servicio-movimiento servicio-movimiento-${recepcion?"recepcion":devolucion?"devolucion":"retiro"}"><h4>${correccion?"Corrección de cantidades":cierre?({cierre_solicitado:"Cierre solicitado",cierre_aprobado:"Cierre autorizado",cierre_rechazado:"Cierre rechazado"}[m.tipo]||"Cierre"):recepcion?"Recepción":devolucion?"Devolución":"Retiro"} · ${esc(fecha(cierre||correccion?m.fechaRegistro:recepcion?m.fechaRecepcion:devolucion?m.fechaDevolucion:m.fechaRetiro))}</h4><p>${correccion?`Motivo: ${esc(m.motivo)} · Movimiento: ${esc(m.movimientoOrigenId)}`:cierre?esc(m.observacion):recepcion?"Recibió: "+esc(m.recibidoPorNombre):devolucion?"Devuelve: "+esc(m.devuelveNombre):"Quién retira: "+esc(m.retiraNombre)}</p>${devolucion?`<p>OS: ${esc(o.os)} · Motivo: ${esc(m.motivo)} · Estado: ${m.estadoDevolucion==="utilizable"?"Utilizable":"Dañado"}<br>Recibió devolución: ${esc(m.recibidoPorNombre)}</p>`:""}<p>Registrado por ${esc(m.registradoPorNombre)} · ${esc(fecha(m.fechaRegistro))}</p><p>${(correccion?m.lineas:lineasVigentes(m)).map(i=>`${esc(i.np)} — ${esc(i.descripcion)}: <strong>${correccion?`${i.cantidadAnterior} → ${i.cantidadNueva}`:i.cantidad}</strong>`).join("<br>")}${m.ultimaCorreccion?`<br><small>Corregido por ${esc(m.ultimaCorreccion.porNombre)} · ${esc(fecha(m.ultimaCorreccion.fecha))}. Cantidades originales: ${m.lineas.map(i=>`${esc(i.np)}: ${i.cantidad}`).join("; ")}</small>`:""}</p><div class="servicio-evidencias" aria-label="${recepcion?"Evidencia de recepción":devolucion?"Evidencia de devolución":"Evidencia de quien retira"}">${m.evidencias.map(e=>`<a href="${esc(urlSegura(e.url))}" ${e.tipo.startsWith("image/")?'data-imagen-servicio':'target="_blank" rel="noopener noreferrer"'}>${esc(e.nombre || "Ver evidencia")}</a>`).join("")}</div>${m.tipo==="retiro"?boton("Comprobante PDF",`data-comprobante="${esc(m.movimientoId)}"`,true):""}${!o.cerrada&&m.tipo==="retiro"&&puedeMover()?boton("Registrar devolución",`data-devolver="${esc(m.movimientoId)}"`,true):""}${!o.cerrada&&puedeMover()&&["recepcion","retiro","devolucion"].includes(m.tipo)?boton("Corregir cantidades",`data-corregir="${esc(m.movimientoId)}"`,true):""}</article>`;
          }).join(""));
          d.querySelectorAll('[data-comprobante]').forEach(b=>b.onclick=()=>ejecutarDialogo(d,async()=>{
            const m=retiros.get(b.dataset.comprobante),jsPDF=await cargarPDFServicio();crearComprobanteServicio(jsPDF,o,m).save(`Vectaria_Entrega_${o.os.replace(/[^a-z0-9_-]/gi,'_')}_${m.movimientoId}.pdf`);
          }));
          d.querySelectorAll("[data-devolver]").forEach(b=>b.onclick=()=>{d.close();abrirDevolucion(o,retiros.get(b.dataset.devolver));});
          d.querySelectorAll("[data-corregir]").forEach(b=>b.onclick=()=>{d.close();abrirCorreccion(o,movimientosHistorial.get(b.dataset.corregir));});
          cursorMov=snap.docs.at(-1) || cursorMov;b.hidden=snap.size<20;
          d.querySelectorAll("[data-imagen-servicio]").forEach(a=>a.onclick=e=>{e.preventDefault();abrirVisorEvidencias(evidencias,a.href);});
        }catch(e){mostrarError(d.querySelector("[data-error]"),e);}finally{b.disabled=false;cargando=false;}
      }
      d.querySelector("[data-mas-historial]").onclick=historia;await historia();
    }catch(error){mostrarError(d.querySelector("[data-error]"),error);}
  }

  function abrirCorreccion(o,movimiento) {
    if(!puedeMover() || o.cerrada || !movimiento)return;
    if(pendiente(o.id)){window.OverTrackUI.mostrarMensaje({titulo:"Movimiento pendiente",mensaje:"Confirma primero el movimiento pendiente de esta OS antes de corregir cantidades.",tipo:"advertencia"});return;}
    const tipo={recepcion:"Recepción",retiro:"Retiro",devolucion:"Devolución"}[movimiento.tipo];
    const lineas=lineasVigentes(movimiento),correccionId=uuid();let payload=null;
    const d=dialogo("Corregir cantidades",o.os,`<p><strong>${tipo}</strong> · ${esc(fecha(movimiento.fechaRegistro))}</p><p class="servicio-ayuda">El cambio se aplica al guardar y conserva el historial original. Puedes usar 0 para anular una cantidad registrada por error.</p><form data-form-correccion><div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>NP</th><th>Descripción</th><th>Cantidad actual</th><th>Cantidad correcta</th><th>Disponible después</th></tr></thead><tbody>${lineas.map(l=>`<tr data-item="${esc(l.itemId)}"><td>${esc(l.np)}</td><td>${esc(l.descripcion)}</td><td>${l.cantidad}</td><td><input data-cantidad-correccion aria-label="Cantidad correcta ${esc(l.np)}" type="number" min="0" max="1000000" step="1" required value="${l.cantidad}"></td><td data-saldo-correccion></td></tr>`).join("")}</tbody></table></div><label>Motivo de la corrección<textarea name="motivo" maxlength="500" required placeholder="Ej.: se digitó una cantidad incorrecta"></textarea></label><p class="servicio-ayuda" data-preview-correccion role="status"></p><div class="servicio-acciones"><button type="submit" class="btn-primary-inventario">Guardar corrección</button></div></form>`);
    const filas=[...d.querySelectorAll('tr[data-item]')];
    const vistaPrevia=()=>{
      let invalido=false;
      for(const fila of filas){
        const l=lineas.find(i=>i.itemId===fila.dataset.item),i=o.items.find(i=>i.id===l.itemId),cantidad=Number(fila.querySelector('input').value);
        const signo=movimiento.tipo==='retiro'?-1:movimiento.tipo==='devolucion'&&movimiento.estadoDevolucion==='danado'?0:1;
        const saldo=i.recibido-i.retirado+(i.devueltoUtilizable||0)+(cantidad-l.cantidad)*signo;
        fila.querySelector('[data-saldo-correccion]').textContent=Number.isSafeInteger(cantidad)&&cantidad>=0?String(saldo):'—';
        invalido ||= !Number.isSafeInteger(cantidad)||cantidad<0||saldo<0;
      }
      d.querySelector('[data-preview-correccion]').textContent=invalido?'Revisa las cantidades: el saldo disponible no puede quedar negativo.':'Revisa las cantidades y el motivo antes de guardar.';
    };
    d.querySelectorAll('[data-cantidad-correccion]').forEach(n=>n.oninput=vistaPrevia);vistaPrevia();
    d.addEventListener('close',()=>cache.limpiar());
    d.querySelector('form').onsubmit=e=>{e.preventDefault();ejecutarDialogo(d,async()=>{
      if(!payload){
        const nuevas=filas.map(f=>({itemId:f.dataset.item,cantidad:Number(f.querySelector('input').value)})).filter(l=>l.cantidad!==lineas.find(i=>i.itemId===l.itemId).cantidad);
        if(!nuevas.length)throw Error('Modifica al menos una cantidad.');
        payload={accion:'corregir',ordenId:o.id,movimientoId:movimiento.movimientoId,correccionId,version:o.version,motivo:d.querySelector('[name=motivo]').value.trim(),lineas:nuevas};
      }
      d.dataset.pendiente='si';
      try{await guardar(payload);d.close();await cargar({forzar:true});await detalle(o.id);}
      catch(error){
        cache.limpiar();
        if(['functions/failed-precondition','functions/invalid-argument','functions/permission-denied','functions/not-found','functions/already-exists'].includes(error.code)){
          payload=null;delete d.dataset.pendiente;d.querySelector('[type=submit]').textContent='Guardar corrección';throw error;
        }
        d.querySelector('[type=submit]').textContent='Reintentar corrección';throw Error((error.message||'No se pudo confirmar la corrección')+'. Reintenta para comprobar el resultado sin duplicarlo.');
      }
    });};
  }

  function abrirDevolucion(o,retiro) {
    if(!puedeMover())return;
    const previo=pendiente(o.id);
    if(previo && previo.accion!=="devolver"){abrirMovimiento(o,previo.accion);return;}
    if(previo && previo.retiroId!==retiro.movimientoId){window.OverTrackUI.mostrarMensaje({titulo:"Devolución pendiente",mensaje:"Reabre el retiro original de la devolución pendiente para confirmar su resultado.",tipo:"advertencia"});return;}
    const disponibles=lineasVigentes(retiro).map(l=>({...l,max:l.cantidad-(retiro.cantidadesDevueltas?.[l.itemId]||0)}));
    const d=dialogo("Registrar devolución",o.os,`<p>Retiro de ${esc(retiro.retiraNombre)} · ${esc(fecha(retiro.fechaRetiro))}</p><form data-form-devolucion><div class="servicio-grid"><label>OS<input value="${esc(o.os)}" readonly></label><label>Quién devuelve<input name="devuelveNombre" maxlength="180" value="${esc(previo?.devuelveNombre || retiro.retiraNombre)}" required></label><label>Fecha de devolución<input name="fechaDevolucion" type="date" max="${hoy()}" value="${esc(previo?.fechaDevolucion || hoy())}" required></label><label>Estado del repuesto<select name="estadoDevolucion"><option value="utilizable">Utilizable: vuelve a disponibilidad</option><option value="danado"${previo?.estadoDevolucion==="danado"?" selected":""}>Dañado: queda separado</option></select></label><label>Motivo<textarea name="motivo" maxlength="500" required>${esc(previo?.motivo || "")}</textarea></label></div><p>Recibe: ${esc(contexto().usuario.nombreCompleto || contexto().usuario.nombre)}. Registra por separado los repuestos utilizables y dañados.</p><div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>NP</th><th>Descripción</th><th>Pendiente de devolver</th><th>Cantidad</th></tr></thead><tbody>${disponibles.map(l=>`<tr data-item="${esc(l.itemId)}"><td>${esc(l.np)}</td><td>${esc(l.descripcion)}</td><td>${l.max}</td><td><input data-cantidad-devolucion type="number" min="0" max="${l.max}" step="1" value="${previo?.lineas.find(i=>i.itemId===l.itemId)?.cantidad || 0}"${!l.max?" disabled":""}></td></tr>`).join("")}</tbody></table></div><label>Evidencia de devolución (PDF: máximo 3 MB)<input name="evidencias" type="file" multiple accept="image/*,application/pdf" ${previo?"":"required"}></label><button type="submit" class="btn-primary-inventario">${previo?"Reintentar devolución":"Guardar devolución"}</button></form>`);
    let payload=previo;
    if(previo)d.querySelectorAll("input,select,textarea").forEach(n=>n.disabled=true);
    d.querySelector("form").onsubmit=e=>{e.preventDefault();const f=e.target;ejecutarDialogo(d,async()=>{
      if(!payload){
        const lineas=[...f.querySelectorAll("[data-item]")].map(r=>({itemId:r.dataset.item,cantidad:Number(r.querySelector("input").value)})).filter(l=>l.cantidad>0);
        if(!lineas.length)throw Error("Indica cantidades para devolver.");
        const archivos=await prepararRespaldos([...f.elements.evidencias.files]),movimientoId=uuid();
        const rutas=await cargarRespaldos(archivos,o.id,movimientoId,{preparados:true});
        payload={accion:"devolver",ordenId:o.id,movimientoId,retiroId:retiro.movimientoId,lineas,rutas,devuelveNombre:f.elements.devuelveNombre.value.trim(),fechaDevolucion:f.elements.fechaDevolucion.value,estadoDevolucion:f.elements.estadoDevolucion.value,motivo:f.elements.motivo.value.trim()};
        try{sessionStorage.setItem(clavePendiente(o.id),JSON.stringify(payload));}catch{}
      }
      try{await guardar(payload);sessionStorage.removeItem(clavePendiente(o.id));d.close();await cargar({forzar:true});await detalle(o.id);}
      catch(error){
        if(["functions/failed-precondition","functions/invalid-argument","functions/permission-denied"].includes(error.code)){
          await Promise.allSettled(payload.rutas.map(r=>deleteObject(ref(storage,r))));sessionStorage.removeItem(clavePendiente(o.id));payload=null;d.close();await cargar({forzar:true});await detalle(o.id);
          await window.OverTrackUI.mostrarMensaje({titulo:"Devolución no registrada",mensaje:error.message || "Revisa los datos y las cantidades del retiro.",tipo:"advertencia"});return;
        }
        throw Error((error.message || "No se pudo confirmar")+". Reintenta con este formulario para no duplicar la devolución.");
      }
    });};
  }

  function abrirMovimiento(o,accion) {
    if(!puedeMover())return;
    const previo=pendiente(o.id);
    if(previo?.accion==="devolver"){window.OverTrackUI.mostrarMensaje({titulo:"Devolución pendiente",mensaje:"Abre Registrar devolución en el retiro original para confirmar el movimiento pendiente.",tipo:"advertencia"});return;}
    if(previo)accion=previo.accion;
    const recepcion=accion==="recibir",movimientoId=previo?.movimientoId || uuid();
    const d=dialogo(recepcion?"Registrar recepción":"Registrar retiro",o.os,`<p class="servicio-ayuda">${recepcion?"Indica la fecha real de llegada y las cantidades recibidas.":`Selecciona el trabajador y las cantidades que se entregarán para ${taller?"Taller":"terreno"}.`} Las evidencias y el usuario que registra quedarán en el historial.</p>
      ${previo?'<p class="servicio-ayuda">Hay un movimiento pendiente de confirmación. Reintenta para comprobar su resultado sin duplicar cantidades.</p>':""}
      <form data-form-movimiento><div class="servicio-grid">${recepcion?`<label>Fecha real de recepción<input type="date" name="fechaRecepcion" max="${hoy()}" value="${esc(previo?.fechaRecepcion || hoy())}" required></label>`:`<label>Quién retira<select name="retiraId" required><option value="">Seleccionar trabajador</option>${contexto().usuariosRetiro.map(u=>`<option value="${esc(u.id)}"${previo?.retiraId===u.id?" selected":""}>${esc(u.nombreCompleto || u.nombre || "Usuario")}</option>`).join("")}</select></label>`}<p class="servicio-ayuda">${recepcion?"Quién recibe: ":"Quién registra la entrega: "}${esc(contexto().usuario.nombreCompleto || contexto().usuario.nombre || "Usuario")}<br>La fecha de registro se guarda automáticamente.</p></div>
      <div class="servicio-scroll"><table class="servicio-tabla"><thead><tr><th>NP</th><th>Descripción</th><th>${recepcion?"Por recibir":"Disponibles"}</th><th>Cantidad de este movimiento</th></tr></thead><tbody>${o.items.map(i=>{
        const max=recepcion?i.cantidad-i.recibido:i.recibido-i.retirado+(i.devueltoUtilizable||0);
        return `<tr data-item="${esc(i.id)}"><td>${esc(i.np)}</td><td>${esc(i.descripcion)}</td><td>${max}</td><td><input data-cantidad-movimiento aria-label="Cantidad ${esc(i.np)}" type="number" min="0" max="${max}" step="1" value="${previo?.lineas.find(l=>l.itemId===i.id)?.cantidad || 0}"${!max?" disabled":""}></td></tr>`;
      }).join("")}</tbody></table></div><label class="servicio-campo-archivo">Evidencias de ${recepcion?"recepción":"retiro"}<input name="evidencias" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.pdf" ${previo?"":"required"}><small>Entre 1 y 10 archivos. PDF: máximo 3 MB. Fotografías: máximo 20 MB; se optimizan antes de cargar.</small></label>
      <div class="servicio-acciones"><button type="submit" class="btn-primary-inventario">${previo?"Reintentar confirmación":"Guardar movimiento"}</button></div></form>`);
    if(previo)d.querySelectorAll("input,select").forEach(n=>n.disabled=true);
    let payload=previo;
    d.querySelector("form").onsubmit=e=>{
      e.preventDefault();const f=e.target;
      ejecutarDialogo(d,async()=>{
        if(!payload){
          const lineas=[...f.querySelectorAll("tr[data-item]")].map(r=>({itemId:r.dataset.item,cantidad:Number(r.querySelector("input").value)})).filter(l=>l.cantidad>0);
          if(!lineas.length)throw Error("Indica al menos una cantidad mayor que cero.");
          const preparados=await prepararRespaldos([...f.elements.evidencias.files]);
          const rutas=await cargarRespaldos(preparados,o.id,movimientoId,{preparados:true});
          payload={accion,ordenId:o.id,movimientoId,lineas,rutas,...(recepcion?{fechaRecepcion:f.elements.fechaRecepcion.value}:{retiraId:f.elements.retiraId.value})};
          try{sessionStorage.setItem(clavePendiente(o.id),JSON.stringify(payload));}catch{/* La transacción también evita duplicados mientras el formulario permanece abierto. */}
        }
        try {
          await guardar(payload);sessionStorage.removeItem(clavePendiente(o.id));payload=null;d.close();await cargar({forzar:true});await detalle(o.id);
        } catch(error){
          // Conservar la misma solicitud ante respuestas perdidas; nunca borrar un respaldo ya confirmado.
          d.dataset.pendiente="si";
          if(error.code === "functions/failed-precondition" && /cantidad supera/i.test(error.message || "")) {
            const resultados=await Promise.allSettled(payload.rutas.map(r=>deleteObject(ref(storage,r))));
            sessionStorage.removeItem(clavePendiente(o.id));payload=null;delete d.dataset.pendiente;
            d.close();await cargar({forzar:true});await detalle(o.id);
            await window.OverTrackUI?.mostrarMensaje?.({titulo:"Cantidades actualizadas",mensaje:"Otro movimiento cambió las existencias. Abre nuevamente la recepción o el retiro y revisa las cantidades."+(resultados.some(r=>r.status==="rejected")?" No se pudieron retirar todos los archivos del intento; sus respaldos confirmados permanecen protegidos.":""),tipo:"advertencia"});return;
          }
          const aviso=new Error((error.message || "No se pudo confirmar")+". Pulsa Guardar movimiento para reintentar sin duplicarlo.");throw aviso;
        }
      });
    };
  }
  return {cargar,abrirDetalle:detalle};
}
