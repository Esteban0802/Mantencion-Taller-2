import { agruparAlertasSheq } from "./sheq-resumen.js?v=20261212-1";
import { revisionDocumentoSheq, vigenciaDocumentoSheq } from "./sheq-documentos-consulta.js?v=20261211-1";
import { validarDocumentoSheq } from "./sheq-documentos-validacion.js?v=20261211-1";
import { iniciarAvisosSheq } from "./sheq-avisos.js?v=20261212-2";
import { urlSegura } from "./html-seguro.js";
import { uploadBytes, deleteObject } from "./storage-seguro.js?v=20261202-2";
import { db, storage } from "./firebase-config.js";
import { protegerPagina, cerrarSesion, reautenticarAccionCritica, leerEmpresaInicial } from "./session.js?v=20261215-prueba1";
import { moduloActivo } from "./modulos.js?v=20261018-2";
import { evaluarCuotaStorage, mensajeCuotaStorage } from "./storage-quota.js";
import { optimizarFotoParaCarga } from "./modulos/core/imagenes.js";
import { validarFirmaArchivo } from "./file-validation.js?v=20261202-2";
import { estadoDocumentoAcreditacion, evaluarEntidadEnContrato, peorEvaluacion } from "./sheq-acreditacion.js?v=20261007-1";
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getDownloadURL, ref } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

const TIPOS_DOCUMENTO_SHEQ = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif",
  "application/pdf", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]);
function tipoDocumentoSheq(archivo) {
  const declarado = String(archivo?.type || "").toLowerCase();
  if (declarado === "image/jpg") return "image/jpeg";
  if (declarado) return declarado;
  const extension = String(archivo?.name || "").split(".").pop().toLowerCase();
  return { jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp", heic:"image/heic", heif:"image/heif", avif:"image/avif", pdf:"application/pdf", doc:"application/msword", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document" }[extension] || "";
}

const usuario = protegerPagina(["admin_empresa", "admin_sucursal", "jefe_taller", "planificador", "sheq"]);
if (!usuario) throw new Error("Acceso no autorizado");

const $ = id => document.getElementById(id);
const escapar = valor => String(valor ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const rolesEdicion = ["sheq"];
const puedeEditar = rolesEdicion.includes(usuario.rol);
let empresa = null, empresaId = "", sucursales = [], usuarios = [], contratos = [], vehiculos = [], documentos = [];

const catalogoDocumentosPersonal = {
  "Documentación base del trabajador": ["IRL Interna", "Contrato", "Anexo", "Altura Física", "Altura Geográfica", "Psicosensotécnico", "Alcohol y Drogas", "Licencia Municipal", "Cédula de Identidad", "Horas Extras", "Entrega EPP", "Curso Manejo a la Defensiva", "Examen Ruido", "Examen Sílice", "Evaluación Aversión al Riesgo"],
  "Identificación y relación laboral": ["Cédula de identidad", "Contrato de trabajo", "Anexo de contrato", "Descripción o perfil de cargo", "Certificado de afiliación AFP", "Certificado de afiliación Fonasa o Isapre", "Comprobante de cotizaciones previsionales"],
  "Seguridad y prevención de riesgos": ["Inducción general de seguridad", "Inducción específica de la empresa", "Inducción específica de la faena", "Registro de información de riesgos laborales", "Capacitación sobre riesgos del cargo", "Registro de entrega de elementos de protección personal", "Recepción del Reglamento Interno de Orden, Higiene y Seguridad", "Procedimiento de trabajo seguro", "Capacitación de emergencias", "Capacitación de uso de extintores", "Registro de difusión de protocolos de seguridad"],
  "Salud ocupacional": ["Examen preocupacional", "Examen ocupacional periódico", "Certificado de aptitud para el cargo", "Examen de altura física", "Examen de altura geográfica", "Examen psicosensotécnico", "Audiometría", "Espirometría", "Evaluación musculoesquelética", "Examen para exposición a sílice", "Examen para exposición a ruido", "Evaluación de vigilancia ocupacional", "Test de alcohol y drogas"],
  "Licencias y competencias": ["Licencia de conducir", "Hoja de vida del conductor", "Certificado de operador de maquinaria", "Licencia SEC", "Certificación de soldador", "Curso de trabajo en altura", "Curso de espacios confinados", "Curso de bloqueo y etiquetado", "Curso de izaje y rigger", "Certificación de operador de grúa", "Certificación de andamios", "Manejo de sustancias peligrosas", "Primeros auxilios", "Manejo defensivo", "Certificación técnica del fabricante"],
  "Faena o cliente": ["Credencial de acceso a faena", "Autorización de ingreso", "Curso interno del cliente", "Acreditación de competencias del cliente", "Recepción del reglamento del cliente", "Autorización para conducir dentro de faena", "Permiso para trabajos críticos", "Certificado de antecedentes", "Título profesional o técnico", "Certificado de experiencia"]
};

const catalogoDocumentosVehiculos = {
  "Documentación legal": ["Certificado de inscripción o padrón", "Revisión técnica", "Certificado de emisiones contaminantes", "Permiso de circulación", "SOAP", "Seguro adicional", "Certificado de homologación individual", "Autorización notarial del propietario"],
  "Identificación y características": ["Ficha técnica del vehículo", "Fotografías del vehículo", "Número de chasis y motor", "Certificado de antigüedad", "Registro de kilometraje"],
  "Seguridad y equipamiento": ["Checklist de ingreso a faena", "Inspección interna del vehículo", "Certificado o inspección de extintor", "Registro de botiquín", "Registro de kit de emergencia", "Certificado de cinturones de seguridad", "Certificado de jaula antivuelco", "Certificado de láminas de seguridad", "Certificado de baliza y pértiga", "Certificado de GPS", "Certificado de cuñas y conos", "Inspección de neumáticos"],
  "Mantención y condición técnica": ["Plan de mantenimiento preventivo", "Última mantención preventiva", "Registro de reparaciones", "Certificado de frenos", "Certificado de dirección", "Certificado de suspensión", "Certificado de sistema eléctrico", "Control de fugas y fluidos", "Certificado de calibración de equipos instalados"],
  "Faena o cliente": ["Acreditación vehicular del cliente", "Autorización de ingreso a faena", "Permiso de circulación interna", "Inspección del mandante", "Certificación para transporte de sustancias peligrosas", "Resolución sanitaria de transporte", "Certificado de desinfección", "Autorización para transporte de personal", "Certificado de operador asociado"]
};

function mensaje(titulo, texto, tipo = "info") { return window.OverTrackUI.mostrarMensaje({ titulo, mensaje: texto, tipo }); }
function fechaISO(valor) { if (!valor) return ""; if (typeof valor === "string") return valor.slice(0, 10); if (valor.toDate) return valor.toDate().toISOString().slice(0, 10); return ""; }
function fechaVisible(valor) { const iso = fechaISO(valor); return iso ? new Intl.DateTimeFormat("es-CL").format(new Date(`${iso}T12:00:00`)) : "Sin vencimiento"; }
function fechaHoraVisible(valor) { if (!valor) return "Sin fecha"; const fecha = typeof valor === "string" ? new Date(valor) : valor.toDate ? valor.toDate() : new Date(valor); return Number.isNaN(fecha.valueOf()) ? "Sin fecha" : new Intl.DateTimeFormat("es-CL", { dateStyle:"short", timeStyle:"short" }).format(fecha); }
function diasHasta(valor) { const iso = fechaISO(valor); if (!iso) return null; const hoy = new Date(); hoy.setHours(0,0,0,0); return Math.ceil((new Date(`${iso}T00:00:00`) - hoy) / 86400000); }
function listaLineas(valor) { return String(valor || "").split("\n").map(v => v.trim()).filter(Boolean); }
function nombreSucursal(id) { return sucursales.find(s => s.id === id)?.nombre || "Todas / Sin sucursal"; }
function ubicacionContrato(contrato) { return contrato?.ubicacion || contrato?.faena || contrato?.nombre || "Sin ubicación"; }
function nombreContrato(id) { const c = contratos.find(item => item.id === id); return c ? `${c.cliente} · ${ubicacionContrato(c)}` : "Aplicación general"; }
function nombreUsuario(item) { return item.nombre || item.displayName || item.email || item.id; }
function nombreEntidad(tipo, id) { return tipo === "vehiculo" ? (vehiculos.find(v => v.id === id)?.patente || "Vehículo") : nombreUsuario(usuarios.find(u => u.id === id) || { id }); }
function nombreResponsable(id) { if (!id) return "Sin identificar"; if (id === usuario.uid) return usuario.nombre || usuario.email || "Usuario actual"; return nombreUsuario(usuarios.find(u => u.id === id) || { id }); }

function versionDocumento(item, motivo) {
  return {
    tipoDocumento: item.tipoDocumento || "",
    entidadTipo: item.entidadTipo || "persona",
    entidadId: item.entidadId || "",
    contratoId: item.contratoId || "",
    fechaEmision: fechaISO(item.fechaEmision),
    fechaVencimiento: fechaISO(item.fechaVencimiento),
    estado: item.estado || "aprobado",
    validacionExplicita: item.validacionExplicita === true,
    sinVencimiento: item.sinVencimiento === true,
    vigenciaExplicita: item.vigenciaExplicita === true,
    observaciones: item.observaciones || "",
    archivoUrl: item.archivoUrl || "",
    archivoRuta: item.archivoRuta || "",
    modificadoPor: usuario.uid,
    fechaModificacion: new Date().toISOString(),
    motivo
  };
}

function estadoDocumento(item) {
  return estadoDocumentoAcreditacion(item);
}

function estadoDocumentalEntidad(tipo, id) {
  const docs = documentos.filter(d => d.entidadTipo === tipo && d.entidadId === id);
  if (!docs.length) return { key: "vencido", texto: "No acreditado" };
  const estados = docs.map(estadoDocumento);
  if (estados.some(e => e.key === "vencido")) return { key: "vencido", texto: "No habilitado" };
  if (estados.some(e => ["aviso", "critico", "proximo"].includes(e.key))) return { key: "proximo", texto: "Con observaciones" };
  return { key: "vigente", texto: "Habilitado" };
}

function contratoActivo(contrato) {
  return !contrato.fechaTermino || (diasHasta(contrato.fechaTermino) ?? 0) >= 0;
}

function alertaVencimientoContrato(contrato) {
  const dias = diasHasta(contrato.fechaTermino);
  if (dias === null || dias > 90) return null;
  if (dias < 0) return { key:"vencido", texto:`Vencido hace ${Math.abs(dias)} día(s)`, dias };
  if (dias <= 15) return { key:"critico", texto:`Vence en ${dias} día(s)`, dias };
  if (dias <= 30) return { key:"proximo", texto:`Vence en ${dias} día(s)`, dias };
  return { key:"aviso", texto:`Vence en ${dias} día(s)`, dias };
}

function entidadCorrespondeContrato(tipo, entidad, contrato) {
  const ids = tipo === "vehiculo" ? contrato.vehiculoIds : contrato.personalIds;
  return Array.isArray(ids) && ids.includes(entidad?.id);
}

function evaluacionesEntidad(tipo, id) {
  const entidad = tipo === "vehiculo" ? vehiculos.find(item => item.id === id) : usuarios.find(item => item.id === id);
  return contratos
    .filter(contrato => contratoActivo(contrato) && entidadCorrespondeContrato(tipo, entidad, contrato))
    .map(contrato => ({ contrato, ...evaluarEntidadEnContrato({ tipo, entidadId: id, contrato, documentos }) }));
}

function estadoEntidad(tipo, id) {
  const evaluaciones = evaluacionesEntidad(tipo, id).filter(item => item.key !== "sin-requisitos");
  return peorEvaluacion(evaluaciones) || { key: "pendiente", texto: "Sin asignación" };
}

function resumenFaenas(tipo, id) {
  const evaluaciones = evaluacionesEntidad(tipo, id).filter(item => item.key !== "sin-requisitos");
  return {
    total: evaluaciones.length,
    habilitadas: evaluaciones.filter(item => item.key === "vigente").length,
    observadas: evaluaciones.filter(item => item.key === "proximo").length,
    bloqueadas: evaluaciones.filter(item => item.key === "vencido").length
  };
}

function alertasMatriz() {
  const alertas = [];
  for (const contrato of contratos.filter(contratoActivo)) {
    for (const trabajador of usuarios.filter(item => entidadCorrespondeContrato("persona", item, contrato))) {
      const evaluacion = evaluarEntidadEnContrato({ tipo: "persona", entidadId: trabajador.id, contrato, documentos });
      for (const detalle of evaluacion.detalles.filter(item => item.key !== "vigente")) {
        alertas.push({ contrato, entidad: trabajador, detalle });
      }
    }
  }
  const prioridad = { faltante:7, vencido:7, critico:4, proximo:3, aviso:2 };
  return alertas.sort((a, b) => (prioridad[b.detalle.key] || 0) - (prioridad[a.detalle.key] || 0));
}

function filasMatrizCumplimiento() {
  const filas = [];
  for (const contrato of contratos) {
    for (const entidad of usuarios.filter(item => entidadCorrespondeContrato("persona", item, contrato))) {
      filas.push({ tipo:"persona", entidad, contrato, evaluacion:evaluarEntidadEnContrato({ tipo:"persona", entidadId:entidad.id, contrato, documentos }) });
    }
    for (const entidad of vehiculos.filter(item => entidadCorrespondeContrato("vehiculo", item, contrato))) {
      filas.push({ tipo:"vehiculo", entidad, contrato, evaluacion:evaluarEntidadEnContrato({ tipo:"vehiculo", entidadId:entidad.id, contrato, documentos }) });
    }
  }
  return filas;
}

function renderMatrizCumplimiento() {
  const todas = filasMatrizCumplimiento();
  const contratoId = $("filtroMatrizContrato").value;
  const tipo = $("filtroMatrizTipo").value;
  const estado = $("filtroMatrizEstado").value;
  const termino = $("buscarMatrizSheq").value.trim().toLowerCase();
  const filtradas = todas.filter(item => {
    const nombre = item.tipo === "vehiculo" ? `${item.entidad.patente || ""} ${item.entidad.marca || ""} ${item.entidad.modelo || ""}` : `${nombreUsuario(item.entidad)} ${item.entidad.rut || ""} ${item.entidad.rol || ""}`;
    const texto = `${nombre} ${item.contrato.cliente || ""} ${ubicacionContrato(item.contrato)}`.toLowerCase();
    return (!contratoId || item.contrato.id === contratoId) && (!tipo || item.tipo === tipo) && (!estado || item.evaluacion.key === estado) && (!termino || texto.includes(termino));
  });
  $("matrizKpiTotal").textContent = todas.length;
  $("matrizKpiConformes").textContent = todas.filter(item => item.evaluacion.key === "vigente").length;
  $("matrizKpiObservados").textContent = todas.filter(item => item.evaluacion.key === "proximo").length;
  $("matrizKpiCriticos").textContent = todas.filter(item => item.evaluacion.key === "vencido").length;
  $("tablaMatrizCumplimiento").innerHTML = filtradas.length ? filtradas.map(item => {
    const detalles = item.evaluacion.detalles || [];
    const faltantes = detalles.filter(detalle => detalle.key === "faltante").length;
    const vencidos = detalles.filter(detalle => detalle.key === "vencido").length;
    const porVencer = detalles.filter(detalle => ["aviso", "proximo", "critico"].includes(detalle.key)).length;
    const porcentaje = item.evaluacion.total ? Math.round((item.evaluacion.cumplidos / item.evaluacion.total) * 100) : 0;
    const titulo = item.tipo === "vehiculo" ? item.entidad.patente || "Vehículo" : nombreUsuario(item.entidad);
    const subtitulo = item.tipo === "vehiculo" ? `${item.entidad.marca || ""} ${item.entidad.modelo || ""}`.trim() : item.entidad.rol || "Sin cargo";
    const accion = item.tipo === "vehiculo" ? `data-matriz-contrato="${escapar(item.contrato.id)}"` : `data-matriz-persona="${escapar(item.entidad.id)}"`;
    return `<tr><td><strong>${escapar(titulo)}</strong><small>${escapar(subtitulo)}</small></td><td><span class="sheq-tipo-entidad ${item.tipo}">${item.tipo === "vehiculo" ? "Vehículo" : "Trabajador"}</span></td><td><strong>${escapar(item.contrato.cliente || "Sin cliente")}</strong><small>${escapar(ubicacionContrato(item.contrato))}</small></td><td><div class="sheq-cumplimiento-celda"><strong>${porcentaje}%</strong><span><i style="width:${porcentaje}%"></i></span><small>${item.evaluacion.cumplidos}/${item.evaluacion.total} requisitos</small></div></td><td>${faltantes}</td><td>${vencidos}</td><td>${porVencer}</td><td><span class="sheq-status ${item.evaluacion.key}">${escapar(item.evaluacion.texto)}</span></td><td><button class="sheq-action" ${accion}>Ver detalle</button></td></tr>`;
  }).join("") : '<tr><td colspan="9" class="sheq-empty">No hay asignaciones que coincidan con los filtros seleccionados.</td></tr>';
}

async function obtenerColeccion(nombre) {
  const filtros = [where("empresaId", "==", empresaId)];
  if (usuario.rol !== "admin_empresa") {
    if (!usuario.sucursalId) throw new Error("Tu usuario no tiene una sucursal asignada.");
    filtros.push(where("sucursalId", "==", usuario.sucursalId));
  }
  const snap = await getDocs(query(collection(db, nombre), ...filtros));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function cargarSucursales() {
  if (["super_admin", "admin_empresa"].includes(usuario.rol)) return obtenerColeccion("sucursales");
  if (!usuario.sucursalId) return [];
  const snap = await getDoc(doc(db, "sucursales", usuario.sucursalId));
  return snap.exists() ? [{ id: snap.id, ...snap.data() }] : [];
}

async function cargarUsuarios() {
  const filtros = [where("empresaId", "==", empresaId)];
  if (usuario.rol !== "admin_empresa") {
    if (!usuario.sucursalId) throw new Error("Tu usuario no tiene una sucursal asignada.");
    filtros.push(where("sucursalId", "==", usuario.sucursalId));
  }
  const snap = await getDocs(query(collection(db, "usuarios"), ...filtros));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function cargarBase() {
  empresaId = usuario.rol === "super_admin" ? sessionStorage.getItem("empresaIdOperacionAdmin") || "" : usuario.empresaId || "";
  if (!empresaId) throw new Error("No se encontró la empresa activa.");
  const empresaSnap = await leerEmpresaInicial(empresaId);
  if (!empresaSnap.exists()) throw new Error("La empresa no existe.");
  empresa = { id: empresaSnap.id, ...empresaSnap.data() };
  if (!moduloActivo(empresa, "sheq")) { await mensaje("Módulo no habilitado", "SHEQ no está habilitado para esta empresa.", "advertencia"); location.replace("dashboard.html"); return false; }
  [sucursales, usuarios, contratos, vehiculos, documentos] = await Promise.all([cargarSucursales(), cargarUsuarios(), obtenerColeccion("sheqContratos"), obtenerColeccion("sheqVehiculos"), obtenerColeccion("sheqDocumentos")]);
  sucursales = sucursales.filter(s => s.activa !== false);
  usuarios = usuarios.filter(u => u.activo !== false && u.rol !== "super_admin");
  contratos.sort((a,b) => String(a.cliente).localeCompare(String(b.cliente)));
  vehiculos.sort((a,b) => String(a.patente).localeCompare(String(b.patente)));
  documentos.sort((a,b) => fechaISO(a.fechaVencimiento).localeCompare(fechaISO(b.fechaVencimiento)));
  return true;
}

function opciones(select, items, etiqueta, incluirVacio = true) {
  select.innerHTML = (incluirVacio ? `<option value="">${escapar(etiqueta)}</option>` : "") + items.map(i => `<option value="${escapar(i.id)}">${escapar(i.texto)}</option>`).join("");
}

function prepararSelectores() {
  const opsSuc = sucursales.map(s => ({ id:s.id, texto:s.nombre || s.codigo || s.id }));
  opciones($("vehiculoSucursal"), opsSuc, "Sin sucursal");
  const filtroContrato = $("filtroMatrizContrato");
  const seleccionContrato = filtroContrato.value;
  opciones(filtroContrato, contratos.map(item => ({ id:item.id, texto:`${item.cliente} · ${ubicacionContrato(item)}` })), "Todos los contratos");
  filtroContrato.value = seleccionContrato;
  actualizarEntidadesDocumento();
}

function actualizarEntidadesDocumento() {
  const select = $("documentoEntidadId");
  const personas = usuarios.map(u => `<option value="${escapar(u.id)}" data-tipo="persona">${escapar(`${nombreUsuario(u)} · ${u.rol || "Sin cargo"}`)}</option>`).join("");
  const unidades = vehiculos.map(v => `<option value="${escapar(v.id)}" data-tipo="vehiculo">${escapar(`${v.patente} · ${v.marca || ""} ${v.modelo || ""}`.trim())}</option>`).join("");
  select.innerHTML = `<option value="">Seleccionar trabajador o vehículo</option><optgroup label="Trabajadores">${personas}</optgroup><optgroup label="Vehículos">${unidades}</optgroup>`;
}

let filtroAlertasResumen = "todos", mostrarTodasAlertas = false;
function renderPanel() {
  $("kpiPendientesRevision").textContent = documentos.filter(d => revisionDocumentoSheq(d).key === "pendiente").length;
  const personalEstados = usuarios.map(u => estadoEntidad("persona", u.id));
  const vehiculosEstados = vehiculos.map(v => estadoEntidad("vehiculo", v.id));
  const contratosActivos = contratos.filter(contratoActivo);
  const personalAsignado = usuarios.filter(persona => contratosActivos.some(contrato => entidadCorrespondeContrato("persona", persona, contrato)));
  const vehiculosAsignados = vehiculos.filter(vehiculo => contratosActivos.some(contrato => entidadCorrespondeContrato("vehiculo", vehiculo, contrato)));
  const personalEvaluadoEstados = personalAsignado.map(persona => estadoEntidad("persona", persona.id));
  const vehiculosEvaluadosEstados = vehiculosAsignados.map(vehiculo => estadoEntidad("vehiculo", vehiculo.id));
  const estadosDoc = documentos.map(d => ({ doc:d, estado:estadoDocumento(d) }));
  const vencidos = estadosDoc.filter(x => x.estado.key === "vencido");
  const proximos = estadosDoc.filter(x => ["aviso", "proximo", "critico"].includes(x.estado.key));
  const observaciones = estadosDoc.filter(x => ["aviso", "proximo", "critico", "vencido"].includes(x.estado.key));
  const alertasContratos = contratos.map(contrato => ({ tipo:"contrato", contrato, estado:alertaVencimientoContrato(contrato) })).filter(item => item.estado);
  $("kpiPersonalAcreditado").textContent = personalEstados.filter(e => e.key === "vigente").length;
  $("kpiPersonalPendiente").textContent = personalEstados.filter(e => e.key !== "vigente").length;
  $("kpiVencidos").textContent = vencidos.length; $("kpiPorVencer").textContent = proximos.length;
  $("kpiVehiculos").textContent = vehiculosEstados.filter(e => e.key === "vigente").length; $("kpiObservaciones").textContent = observaciones.length + alertasContratos.length;
  renderAlertasAgrupadas();
  const estadosEvaluados = [...personalEvaluadoEstados, ...vehiculosEvaluadosEstados];
  const evaluados = estadosEvaluados.length;
  const habilitados = estadosEvaluados.filter(e => e.key === "vigente").length;
  const porcentaje = evaluados ? Math.round(habilitados * 100 / evaluados) : 0;
  $("porcentajeCumplimiento").textContent = evaluados ? `${porcentaje}%` : "—";
  $("anilloCumplimiento").style.setProperty("--avance",`${porcentaje}%`);
  $("contextoCumplimiento").textContent = evaluados ? `${habilitados} de ${evaluados} personas y vehículos conformes` : "Sin personal ni vehículos evaluados";
  $("estadosCumplimiento").innerHTML = [["vigente","Conformes"],["proximo","Con observaciones"],["vencido","No acreditados"],["pendiente","Sin requisitos"]].map(([key,texto])=>`<div class="sheq-resumen-estado ${key}"><strong>${estadosEvaluados.filter(e=>e.key===key).length}</strong><span>${texto}</span></div>`).join("");
  $("resumenCumplimiento").innerHTML = `<div><span>Personal evaluado</span><strong>${personalAsignado.length}</strong></div><div><span>Personal sin asignación</span><strong>${usuarios.length - personalAsignado.length}</strong></div><div><span>Vehículos evaluados</span><strong>${vehiculosAsignados.length}</strong></div><div><span>Vehículos sin asignación</span><strong>${vehiculos.length - vehiculosAsignados.length}</strong></div><div><span>Contratos activos</span><strong>${contratosActivos.length}</strong></div><div><span>Documentos registrados</span><strong>${documentos.length}</strong></div>`;

}

function renderAlertasAgrupadas() {
  const documentales = documentos.map(d=>({id:d.id,tipoEntidad:d.entidadTipo,entidadId:d.entidadId,nombre:nombreEntidad(d.entidadTipo,d.entidadId),requisito:d.tipoDocumento,estado:estadoDocumento(d).key,texto:estadoDocumento(d).texto,documentoId:d.id})).filter(a=>a.estado!=="vigente");
  const contractuales = contratos.map(c=>({c,e:alertaVencimientoContrato(c)})).filter(a=>a.e).map(({c,e})=>({id:c.id,tipoEntidad:"contrato",entidadId:c.id,nombre:`${c.cliente} · ${ubicacionContrato(c)}`,requisito:"Vencimiento de contrato",estado:e.key,texto:e.texto,contratoId:c.id}));
  const matriz = filasMatrizCumplimiento().filter(f=>contratoActivo(f.contrato)).flatMap(f=>f.evaluacion.detalles.filter(d=>d.key!=="vigente").map(d=>({tipoEntidad:f.tipo,entidadId:f.entidad.id,nombre:nombreEntidad(f.tipo,f.entidad.id),requisito:d.requisito,estado:d.key,texto:d.texto,documentoId:d.documento?.id,contratoId:f.contrato.id,faena:ubicacionContrato(f.contrato)})));
  const grupos = agruparAlertasSheq({documentos:documentales,contratos:contractuales,evaluaciones:matriz});
  $("resumenAlertas").textContent = `${grupos.reduce((n,g)=>n+g.alertas.length,0)} pendientes`;
  const abiertos = new Set([...$("listaAlertas").querySelectorAll('details[open]')].map(n=>n.dataset.grupo));
  const filtrados = grupos.map(g=>({...g,alertas:g.alertas.filter(a=>filtroAlertasResumen==="todos"||(filtroAlertasResumen==="vencidos"?["faltante","vencido"].includes(a.estado):!["faltante","vencido"].includes(a.estado)))})).filter(g=>g.alertas.length);
  const visibles=mostrarTodasAlertas?filtrados:filtrados.slice(0,4);
  $("listaAlertas").innerHTML=visibles.length?visibles.map((g,index)=>{
    const criticos=g.alertas.filter(a=>["faltante","vencido"].includes(a.estado)).length;
    return `<details class="sheq-alerta-grupo" data-grupo="${escapar(g.clave)}" ${abiertos.has(g.clave)||(!abiertos.size&&index===0)?"open":""}><summary><span class="sheq-entidad-icono" aria-hidden="true">${g.tipo==="persona"?"P":g.tipo==="vehiculo"?"V":"C"}</span><span class="sheq-grupo-nombre"><strong>${escapar(g.nombre)}</strong><small>${g.tipo==="persona"?"Trabajador":g.tipo==="vehiculo"?"Vehículo":"Contrato"} · ${g.alertas.length} pendiente(s)</small></span><span class="sheq-grupo-cantidad ${criticos?"grave":"aviso"}">${criticos?`${criticos} crítico(s)`:`${g.alertas.length} por revisar`}</span><span class="sheq-grupo-flecha" aria-hidden="true">⌄</span></summary><div class="sheq-grupo-detalle">${g.alertas.map(a=>{
      const destino=a.documentoId?`data-alerta-documento="${escapar(a.documentoId)}"`:g.tipo==="contrato"?`data-alerta-contrato-editar="${escapar(a.contratoId)}"`:a.tipoEntidad==="persona"?`data-alerta-faltante="${escapar(a.entidadId)}" data-alerta-contrato="${escapar(a.contratoId)}" data-alerta-requisito="${escapar(a.requisito)}"`:`data-alerta-faltante-vehiculo="${escapar(a.entidadId)}" data-alerta-contrato="${escapar(a.contratoId)}" data-alerta-requisito="${escapar(a.requisito)}"`;
      return `<button type="button" class="sheq-alert-link sheq-alerta-detalle" ${destino}><span><strong>${escapar(a.requisito)}</strong>${a.faena?`<small>${escapar(a.faena)}</small>`:""}</span><span class="sheq-status ${a.estado}">${escapar(a.texto)}</span></button>`;
    }).join("")}</div></details>`;
  }).join(""):'<div class="sheq-empty">No hay pendientes en esta categoría.</div>';
  $("btnTodasAlertasSheq").hidden=filtrados.length<=4;
  $("btnTodasAlertasSheq").textContent=mostrarTodasAlertas?"Mostrar menos entidades":`Ver todas las entidades (${filtrados.length})`;
  document.querySelectorAll('[data-filtro-alertas]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filtroAlertas===filtroAlertasResumen)));
}

function renderPersonal() {
  const buscar = $("buscarPersonalSheq").value.trim().toLowerCase();
  const cargos={tecnico:"Técnico",supervisor:"Supervisor",sheq:"SHEQ",planificador:"Planificador",bodeguero:"Bodeguero",jefe_taller:"Jefe de Taller",admin_sucursal:"Administrador de sucursal",admin_empresa:"Administrador de empresa"};
  const lista = usuarios.filter(u => [nombreUsuario(u),u.rut,u.rol,cargos[u.rol]||"",nombreSucursal(u.sucursalId)].join(" ").toLowerCase().includes(buscar));
  const ids = new Set(usuarios.map(u=>u.id));
  const docsPersonal = documentos.filter(d=>d.entidadTipo==="persona"&&ids.has(d.entidadId));
  $("personalTotalSheq").textContent=usuarios.length;
  $("personalDocumentosSheq").textContent=docsPersonal.length;
  $("personalPendientesSheq").textContent=docsPersonal.filter(d=>revisionDocumentoSheq(d).key==="pendiente").length;
  $("personalResultadosSheq").textContent=`Mostrando ${lista.length} de ${usuarios.length} personas`;
  $("tablaPersonalSheq").innerHTML = lista.length ? lista.map(u => {
    const docs=documentos.filter(d=>d.entidadTipo==="persona"&&d.entidadId===u.id),e=estadoEntidad("persona",u.id),f=resumenFaenas("persona",u.id);
    const iniciales=nombreUsuario(u).trim().split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase();
    const pendientes=docs.filter(d=>revisionDocumentoSheq(d).key==="pendiente").length;
    return `<tr><td data-label="Trabajador"><div class="sheq-persona-identidad"><span class="sheq-persona-avatar" aria-hidden="true">${escapar(iniciales)}</span><div><strong>${escapar(nombreUsuario(u))}</strong>${u.email?`<small>${escapar(u.email)}</small>`:""}</div></div></td><td data-label="RUT"><span class="sheq-persona-rut ${u.rut?"":"sin-dato"}">${escapar(u.rut || "Sin RUT")}</span></td><td data-label="Cargo"><span class="sheq-persona-cargo">${escapar(cargos[u.rol]||u.rol||"Sin cargo")}</span></td><td data-label="Sucursal"><span class="sheq-persona-sucursal">${escapar(nombreSucursal(u.sucursalId))}</span></td><td data-label="Documentos"><div class="sheq-persona-documentos"><strong>${docs.length}</strong><small>${pendientes?`${pendientes} por revisar`:docs.length?"registrados":"Sin documentos"}</small></div></td><td data-label="Faenas">${f.total?`<div class="sheq-persona-faenas"><strong>${f.habilitadas} de ${f.total} conformes</strong><span class="sheq-persona-barra" aria-hidden="true"><i style="width:${Math.round(f.habilitadas*100/f.total)}%"></i></span><small>${f.bloqueadas} no acreditada(s)</small></div>`:'<span class="sheq-persona-sin-faena">Sin faenas asignadas</span>'}</td><td data-label="Estado"><span class="sheq-status ${e.key}">${escapar(e.texto)}</span></td><td data-label="Acciones"><div class="sheq-row-actions"><button type="button" class="sheq-action" data-matriz-persona="${escapar(u.id)}">Ver faenas</button>${puedeEditar?`<button type="button" class="sheq-action" data-documento-persona="${escapar(u.id)}">+ Documento</button>`:""}<button type="button" class="sheq-action sheq-persona-ver-documentos" data-ver-documentos-persona="${escapar(u.id)}">Ver documentos</button></div></td></tr>`;
  }).join("") : '<tr><td colspan="8" class="sheq-empty">No se encontraron personas que coincidan con la búsqueda.</td></tr>';
}

function renderVehiculos() {
  const normalizar = valor => String(valor || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const repetidas = new Map();
  vehiculos.forEach(v=>{const p=normalizar(v.patente);if(p)repetidas.set(p,(repetidas.get(p)||0)+1);});
  const buscar=$("buscarVehiculosSheq").value.trim().toLowerCase();
  const lista=vehiculos.filter(v=>!buscar||[v.patente,v.tipo,v.marca,v.modelo,v.propietario,nombreSucursal(v.sucursalId)].join(" ").toLowerCase().includes(buscar)||(normalizar(buscar)&&normalizar(v.patente).includes(normalizar(buscar))));
  const ids=new Set(vehiculos.map(v=>v.id)),docsVehiculos=documentos.filter(d=>d.entidadTipo==="vehiculo"&&ids.has(d.entidadId));
  $("vehiculosTotalSheq").textContent=vehiculos.length;
  $("vehiculosDocumentosSheq").textContent=docsVehiculos.length;
  $("vehiculosPendientesSheq").textContent=docsVehiculos.filter(d=>revisionDocumentoSheq(d).key==="pendiente").length;
  $("vehiculosResultadosSheq").textContent=`Mostrando ${lista.length} de ${vehiculos.length} vehículos`;
  $("avisoPatentesRepetidas").hidden=![...repetidas.values()].some(n=>n>1);
  $("tablaVehiculosSheq").innerHTML = lista.length ? lista.map(v => {
    const docs=documentos.filter(d=>d.entidadTipo==="vehiculo"&&d.entidadId===v.id),e=estadoEntidad("vehiculo",v.id),asignados=contratos.filter(c=>entidadCorrespondeContrato("vehiculo",v,c)).map(c=>nombreContrato(c.id));
    const pendientes=docs.filter(d=>revisionDocumentoSheq(d).key==="pendiente").length;
    return `<tr><td data-label="Patente"><div class="sheq-persona-identidad"><span class="sheq-persona-avatar sheq-vehiculo-icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m5 10 2-5h10l2 5M4 10h16v8H4zM7 18v3m10-3v3M4 14h4m8 0h4M3 10h18"/></svg></span><div><strong class="sheq-vehiculo-patente">${escapar(v.patente||"Sin patente")}</strong><small>${escapar(v.tipo||"Vehículo")}</small>${repetidas.get(normalizar(v.patente))>1?'<span class="sheq-vehiculo-duplicado">Patente repetida</span>':""}</div></div></td><td data-label="Vehículo"><div class="sheq-vehiculo-detalle"><strong>${escapar(`${v.marca||""} ${v.modelo||""}`.trim()||"Sin detalle")}</strong>${v.anio?`<small>Año ${escapar(v.anio)}</small>`:""}</div></td><td data-label="Sucursal"><span class="sheq-persona-sucursal">${escapar(nombreSucursal(v.sucursalId))}</span></td><td data-label="Contrato / faena"><div class="sheq-vehiculo-faenas">${asignados.length?asignados.map(n=>`<span>${escapar(n)}</span>`).join(""):'<small>Sin faenas asignadas</small>'}</div></td><td data-label="Documentos"><div class="sheq-persona-documentos"><strong>${docs.length}</strong><small>${pendientes?`${pendientes} por revisar`:docs.length?"registrados":"Sin documentos"}</small></div></td><td data-label="Estado"><span class="sheq-status ${e.key}">${escapar(e.texto)}</span></td><td data-label="Acciones"><div class="sheq-row-actions">${puedeEditar?`<button type="button" class="sheq-action" data-editar-vehiculo="${escapar(v.id)}">Editar</button><button type="button" class="sheq-action" data-documento-vehiculo="${escapar(v.id)}">+ Documento</button>`:""}<button type="button" class="sheq-action sheq-persona-ver-documentos" data-ver-documentos-vehiculo="${escapar(v.id)}">Ver documentos</button>${puedeEditar?`<button type="button" class="sheq-action danger" data-eliminar-vehiculo="${escapar(v.id)}">Eliminar</button>`:""}</div></td></tr>`;
  }).join("") : '<tr><td colspan="7" class="sheq-empty">No se encontraron vehículos que coincidan con la búsqueda.</td></tr>';
}

function renderContratos() {
  $("listaContratosSheq").innerHTML = contratos.length ? contratos.map(c => {
    const rp = c.requisitosPersonal || [], rv = c.requisitosVehiculos || [];
    const personas = usuarios.filter(u => entidadCorrespondeContrato("persona", u, c)).map(u => evaluarEntidadEnContrato({tipo:"persona", entidadId:u.id, contrato:c, documentos}));
    const unidades = vehiculos.filter(v => entidadCorrespondeContrato("vehiculo", v, c)).map(v => evaluarEntidadEnContrato({tipo:"vehiculo", entidadId:v.id, contrato:c, documentos}));
    const evaluaciones = [...personas, ...unidades].filter(e => e.key !== "sin-requisitos");
    const ok = evaluaciones.filter(e => e.key === "vigente").length;
    const obs = evaluaciones.filter(e => e.key === "proximo").length;
    const no = evaluaciones.filter(e => e.key === "vencido").length;
    const finalizado = (diasHasta(c.fechaTermino) ?? 1) < 0;
    const porcentaje = evaluaciones.length ? Math.round(ok * 100 / evaluaciones.length) : 0;
    const plazo = diasHasta(c.fechaTermino);
    const plazoTexto = plazo === null ? "Término no registrado" : finalizado ? `Finalizó hace ${Math.abs(plazo)} día(s)` : plazo === 0 ? "Finaliza hoy" : `Finaliza en ${plazo} día(s)`;
    return `<article class="sheq-contract sheq-contract-vectaria"><header><span class="sheq-contrato-icono" aria-hidden="true"><svg><use href="img/icons-overtrack.svg#building-cog"></use></svg></span><div class="sheq-contrato-identidad"><small>CONTRATO / FAENA</small><h4>${escapar(c.cliente || "Cliente sin nombre")}</h4><p>${escapar(ubicacionContrato(c))}</p></div><span class="sheq-status ${finalizado ? "vencido" : "vigente"}">${finalizado ? "Finalizado" : "Activo"}</span></header><div class="sheq-contrato-cuerpo"><div class="sheq-contrato-fechas"><div><span>Fecha de inicio</span><strong>${escapar(c.fechaInicio ? fechaVisible(c.fechaInicio) : "Sin fecha")}</strong></div><div><span>Fecha de término</span><strong>${escapar(c.fechaTermino ? fechaVisible(c.fechaTermino) : "Sin fecha")}</strong></div></div><p class="sheq-contrato-plazo ${finalizado ? "finalizado" : plazo !== null && plazo <= 30 ? "proximo" : ""}">${escapar(plazoTexto)}</p><div class="sheq-contrato-recursos"><div><span>Personal</span><strong>${(c.personalIds || []).length}<small> asignado(s)</small></strong><small>${rp.length} requisito(s) documentales</small></div><div><span>Vehículos</span><strong>${(c.vehiculoIds || []).length}<small> asignado(s)</small></strong><small>${rv.length} requisito(s) documentales</small></div></div><div class="sheq-contrato-cumplimiento"><div class="sheq-contrato-cumplimiento-titulo"><span>Cumplimiento documental</span><strong>${evaluaciones.length ? `${porcentaje}%` : "Sin evaluaciones"}</strong></div><div class="sheq-contrato-barra" role="img" aria-label="${evaluaciones.length ? `${ok} de ${evaluaciones.length} asignaciones conformes` : "Sin evaluaciones documentales"}"><span style="width:${porcentaje}%"></span></div><div class="sheq-contrato-estados"><div class="conforme"><strong>${ok}</strong><small>Acreditados</small></div><div class="observado"><strong>${obs}</strong><small>Con observaciones</small></div><div class="critico"><strong>${no}</strong><small>No acreditados</small></div></div></div><div class="sheq-contract-actions"><button type="button" class="sheq-action sheq-contrato-matriz" data-matriz-contrato="${escapar(c.id)}">Ver matriz →</button>${puedeEditar ? `<button type="button" class="sheq-action" data-asignar-contrato="${escapar(c.id)}">Asignar</button><button type="button" class="sheq-action" data-editar-contrato="${escapar(c.id)}">Editar</button><button type="button" class="sheq-action danger" data-eliminar-contrato="${escapar(c.id)}">Eliminar</button>` : ""}</div></div></article>`;

  }).join("") : '<div class="sheq-empty">Crea el primer contrato o faena para comenzar.</div>';
}

function abrirListaDocumentos(tipo, id) {
  const lista = documentos.filter(item => item.entidadTipo === tipo && item.entidadId === id);
  $("listaDocumentosTitulo").textContent = `Documentos de ${nombreEntidad(tipo, id)}`;
  $("listaDocumentosSubtitulo").textContent = `${lista.length} documento(s) registrado(s)`;
  $("listaDocumentosEntidad").innerHTML = lista.length ? lista.map(item => {
    const estado = vigenciaDocumentoSheq(item), revision = revisionDocumentoSheq(item);
    return `<article class="sheq-documento-entidad-item"><div class="sheq-documento-entidad-info"><strong>${escapar(item.tipoDocumento || "Documento sin nombre")}</strong><div class="sheq-documento-fechas"><span><small>Fecha de inicio</small><b>${escapar(item.fechaEmision ? fechaVisible(item.fechaEmision) : "Sin fecha registrada")}</b></span><span><small>Vencimiento</small><b>${escapar(item.fechaVencimiento ? fechaVisible(item.fechaVencimiento) : item.sinVencimiento ? "Sin vencimiento" : "Sin fecha registrada")}</b></span></div><div class="sheq-documento-estados"><span><small>Validación</small><span class="sheq-status ${revision.key}">${escapar(revision.texto)}</span></span><span><small>Vigencia</small><span class="sheq-status ${estado.key}">${escapar(estado.texto)}</span></span></div></div><div class="sheq-documento-entidad-acciones">${item.archivoUrl ? `<a class="sheq-action" href="${escapar(urlSegura(item.archivoUrl))}" target="_blank" rel="noopener">Ver archivo</a>` : '<span class="sheq-sin-archivo">Sin archivo</span>'}<button class="sheq-action" data-historial-documento="${escapar(item.id)}" data-desde-lista-documentos>Historial</button>${puedeEditar ? `<button class="sheq-action" data-editar-documento="${escapar(item.id)}" data-desde-lista-documentos>Modificar</button><button class="sheq-action" data-renovar-documento="${escapar(item.id)}" data-desde-lista-documentos>Renovar</button><button class="sheq-action danger" data-eliminar-documento="${escapar(item.id)}" data-desde-lista-documentos>Borrar</button>` : ""}</div></article>`;
  }).join("") : '<div class="sheq-empty">Todavía no se han agregado documentos.</div>';
  abrirModal("modalListaDocumentos");
}

document.addEventListener("click", evento => {
  const boton = evento.target.closest("button");
  if (!boton) return;
  if (boton.dataset.verDocumentosPersona) abrirListaDocumentos("persona", boton.dataset.verDocumentosPersona);
  if (boton.dataset.verDocumentosVehiculo) abrirListaDocumentos("vehiculo", boton.dataset.verDocumentosVehiculo);
  if (boton.hasAttribute("data-desde-lista-documentos")) cerrarModal("modalListaDocumentos");
});

document.addEventListener("click", evento => {
  const alerta = evento.target.closest(".sheq-alert-link");
  if (!alerta) return;
  if (!puedeEditar) { mensaje("Acceso de consulta", "Solo el encargado SHEQ puede modificar documentos o contratos.", "advertencia"); return; }
  if (alerta.dataset.alertaDocumento) {
    const item = documentos.find(documento => documento.id === alerta.dataset.alertaDocumento);
    if (item) abrirDocumento(item);
    return;
  }
  if (alerta.dataset.alertaFaltanteVehiculo) {
    abrirDocumento(null,{tipo:"vehiculo",id:alerta.dataset.alertaFaltanteVehiculo,contratoId:alerta.dataset.alertaContrato,requisitos:[alerta.dataset.alertaRequisito]});
    return;
  }
  if (alerta.dataset.alertaFaltante) {
    abrirDocumento(null, { tipo:"persona", id:alerta.dataset.alertaFaltante, contratoId:alerta.dataset.alertaContrato, requisitos:[alerta.dataset.alertaRequisito] });
    return;
  }
  if (alerta.dataset.alertaContratoEditar) abrirContrato(contratos.find(contrato => contrato.id === alerta.dataset.alertaContratoEditar));
});

function abrirMatrizGlobal() {
  renderMatrizCumplimiento();
  abrirModal("modalMatrizGlobal");
  $("modalMatrizGlobal").querySelector("[data-cerrar-modal]").focus();
}
document.addEventListener("keydown", evento => {
  if (evento.key !== "Escape" || $("modalMatrizGlobal").hidden || document.querySelector("dialog[open]")) return;
  const otra = [...document.querySelectorAll(".sheq-modal:not([hidden])")].some(n=>n.id!=="modalMatrizGlobal");
  if (!otra) { cerrarModal("modalMatrizGlobal"); $("btnMatrizResumen").focus(); }
});

function bloqueMatriz(titulo, subtitulo, evaluacion) {
  const filas = evaluacion.detalles.length ? evaluacion.detalles.map(detalle => `<div class="sheq-matriz-requisito"><strong>${escapar(detalle.requisito)}</strong><span class="sheq-status ${detalle.key}">${escapar(detalle.texto)}</span><small>${detalle.documento ? `${escapar(detalle.documento.tipoDocumento)} · ${escapar(fechaVisible(detalle.documento.fechaVencimiento))}` : "Debe cargarse y aprobarse"}</small></div>`).join("") : '<div class="sheq-matriz-vacio">Este contrato todavía no tiene requisitos definidos.</div>';
  return `<article class="sheq-matriz-bloque"><header><div><h3>${escapar(titulo)}</h3><p>${escapar(subtitulo)}</p></div><span class="sheq-status ${evaluacion.key}">${escapar(evaluacion.texto)}</span></header><div class="sheq-matriz-lista">${filas}</div></article>`;
}

function abrirMatrizContrato(id) {
  const contrato = contratos.find(item => item.id === id);
  if (!contrato) return;
  $("matrizTitulo").textContent = `${contrato.cliente} · ${ubicacionContrato(contrato)}`;
  $("matrizSubtitulo").textContent = "Cumplimiento de personal y vehículos";
  const bloquesPersonal = usuarios
    .filter(item => entidadCorrespondeContrato("persona", item, contrato))
    .map(item => bloqueMatriz(nombreUsuario(item), `${item.rol || "Sin cargo"} · ${nombreSucursal(item.sucursalId)}`, evaluarEntidadEnContrato({ tipo: "persona", entidadId: item.id, contrato, documentos })));
  const bloquesVehiculos = vehiculos
    .filter(item => entidadCorrespondeContrato("vehiculo", item, contrato))
    .map(item => bloqueMatriz(item.patente, `${item.marca || ""} ${item.modelo || ""}`.trim() || "Vehículo", evaluarEntidadEnContrato({ tipo: "vehiculo", entidadId: item.id, contrato, documentos })));
  $("matrizContenido").innerHTML = [...bloquesPersonal, ...bloquesVehiculos].join("") || '<div class="sheq-matriz-vacio">No hay personal ni vehículos aplicables a esta faena.</div>';
  abrirModal("modalMatriz");
}

function abrirMatrizPersona(id) {
  const persona = usuarios.find(item => item.id === id);
  if (!persona) return;
  $("matrizTitulo").textContent = nombreUsuario(persona);
  $("matrizSubtitulo").textContent = "Acreditación independiente para cada contrato o faena aplicable";
  const bloques = evaluacionesEntidad("persona", id).map(evaluacion => bloqueMatriz(`${evaluacion.contrato.cliente} · ${ubicacionContrato(evaluacion.contrato)}`, "Requisitos de la faena", evaluacion));
  $("matrizContenido").innerHTML = bloques.join("") || '<div class="sheq-matriz-vacio">No existen contratos activos aplicables a este trabajador.</div>';
  abrirModal("modalMatriz");
}

function abrirHistorialDocumento(id) {
  const item = documentos.find(documento => documento.id === id);
  if (!item) return;
  $("historialDocumentoTitulo").textContent = `${item.tipoDocumento} · ${nombreEntidad(item.entidadTipo, item.entidadId)}`;
  const actual = `<article class="sheq-historial-item"><div><strong>Versión actual</strong><small>${escapar(fechaHoraVisible(item.fechaActualizacion || item.fechaCreacion))} · ${escapar(nombreResponsable(item.actualizadoPor || item.creadoPor))}</small></div><p>${escapar(item.observaciones || "Sin observaciones")}</p><div class="sheq-historial-acciones">${item.archivoUrl ? `<a class="sheq-action" href="${escapar(urlSegura(item.archivoUrl))}" target="_blank" rel="noopener">Ver archivo</a>` : "Sin archivo"}</div></article>`;
  const historial = item.historial || [];
  const anteriores = historial.map((version, indice) => ({ version, indice })).reverse().map(({ version, indice }, posicion) => {
    const puedePurgar = puedeEditar && version.archivoRuta && version.archivoRuta !== item.archivoRuta && !version.archivoEliminado;
    return `<article class="sheq-historial-item"><div><strong>Versión anterior ${historial.length - posicion}</strong><small>${escapar(fechaHoraVisible(version.fechaModificacion))} · ${escapar(nombreResponsable(version.modificadoPor))}</small></div><p><strong>${escapar(version.motivo || "Modificación sin motivo registrado")}</strong><small>${escapar(version.tipoDocumento || "Documento")} · ${escapar(fechaVisible(version.fechaVencimiento))}</small></p><div class="sheq-historial-acciones">${version.archivoUrl && !version.archivoEliminado ? `<a class="sheq-action" href="${escapar(urlSegura(version.archivoUrl))}" target="_blank" rel="noopener">Ver archivo</a>` : "Archivo retirado"}${puedePurgar ? `<button class="sheq-action danger" data-purgar-version="${escapar(id)}" data-version-indice="${escapar(indice)}">Retirar archivo antiguo</button>` : ""}</div></article>`;
  }).join("");
  $("historialDocumentoContenido").innerHTML = '<p class="sheq-historial-nota">Las versiones anteriores conservan su trazabilidad. Puedes retirar un archivo histórico cuando tu empresa determine que ya no necesita conservarlo; el archivo actual no se elimina desde aquí.</p>' + actual + (anteriores || '<div class="sheq-matriz-vacio">Este documento todavía no tiene modificaciones.</div>');
  abrirModal("modalHistorialDocumento");
}

async function eliminarArchivoHistorico(id, indice) {
  const item = documentos.find(documento => documento.id === id);
  const historial = [...(item?.historial || [])];
  const version = historial[indice];
  if (!item || !version?.archivoRuta || version.archivoRuta === item.archivoRuta) return;
  const ok = await window.OverTrackUI.confirmarAccion({ titulo:"Eliminar archivo histórico", mensaje:"Se eliminará permanentemente este archivo anterior. Los datos de auditoría se conservarán.", tipo:"advertencia", textoConfirmar:"Eliminar archivo", textoCancelar:"Cancelar", peligrosa:true });
  if (!ok) return;
  const fechaEliminacion = new Date().toISOString();
  historial.forEach(registro => {
    if (registro.archivoRuta === version.archivoRuta) {
      registro.archivoUrl = "";
      registro.archivoRuta = "";
      registro.archivoEliminado = true;
      registro.archivoEliminadoPor = usuario.uid;
      registro.fechaEliminacionArchivo = fechaEliminacion;
    }
  });
  await updateDoc(doc(db, "sheqDocumentos", id), { historial, actualizadoPor:usuario.uid, fechaActualizacion:serverTimestamp() });
  await mensaje("Archivo retirado", "La eliminación del archivo histórico se procesará automáticamente en el servidor.", "info");
  documentos = await obtenerColeccion("sheqDocumentos");
  renderTodo();
  abrirHistorialDocumento(id);

}

function renderTodo(){prepararSelectores();renderPanel();renderMatrizCumplimiento();renderPersonal();renderVehiculos();renderContratos();}
function abrirModal(id){$(id).hidden=false;document.body.style.overflow="hidden";} function cerrarModal(id){$(id).hidden=true;document.body.style.overflow=document.querySelector(".sheq-modal:not([hidden])")?"hidden":"";}
function limpiarForm(id){$(id).reset();$(id).querySelectorAll('input[type="hidden"]').forEach(i=>i.value="");}

function renderCatalogoRequisitos(tipo, seleccionados = []) {
  const catalogo = tipo === "personal" ? catalogoDocumentosPersonal : catalogoDocumentosVehiculos;
  const contenedor = $(tipo === "personal" ? "listaRequisitosPersonal" : "listaRequisitosVehiculos");
  if (tipo === "personal" && !$("requisitoPersonalNuevo")) {
    const manual = document.createElement("div");
    manual.className = "sheq-requisito-manual";
    manual.innerHTML = '<input id="requisitoPersonalNuevo" maxlength="120" placeholder="Nombre del nuevo documento"><button type="button" data-agregar-requisito="personal">+ Agregar</button>';
    contenedor.before(manual);
  }
  if (!document.getElementById(`buscarRequisitos-${tipo}`)) {
    const filtros = document.createElement("div");
    filtros.className = "sheq-requisitos-filtros";
    filtros.innerHTML = `<label class="sheq-requisitos-busqueda">Buscar documento<input type="search" id="buscarRequisitos-${tipo}" data-buscar-requisitos="${tipo}" placeholder="Ej.: licencia, examen o permiso" autocomplete="off"></label><label class="sheq-requisitos-solo"><input type="checkbox" id="soloRequisitos-${tipo}" data-solo-requisitos="${tipo}"> Solo seleccionados</label><small id="resultadoRequisitos-${tipo}" aria-live="polite"></small>`;
    const manual = contenedor.parentElement.querySelector(".sheq-requisito-manual");
    if (manual) manual.before(filtros); else contenedor.before(filtros);
  }
  const seleccion = new Set(seleccionados);
  const catalogados = new Set(Object.values(catalogo).flat());
  const adicionales = seleccionados.filter(item => !catalogados.has(item));
  const grupos = adicionales.length ? [...Object.entries(catalogo), ["Documentos anteriores o personalizados", adicionales]] : Object.entries(catalogo);
  contenedor.innerHTML = grupos.map(([grupo, items]) => `<section class="sheq-requisitos-grupo"><h4>${escapar(grupo)}</h4>${items.map(item => `<label><input type="checkbox" value="${escapar(item)}" ${seleccion.has(item) ? "checked" : ""}><span>${escapar(item)}</span></label>`).join("")}</section>`).join("");
  actualizarResumenRequisitos(tipo);
}

function agregarRequisitoManual(tipo) {
  const input = $("requisitoPersonalNuevo");
  const nombre = input?.value.trim() || "";
  if (!nombre) { input?.focus(); return; }
  const catalogo = tipo === "personal" ? catalogoDocumentosPersonal : catalogoDocumentosVehiculos;
  const canonico = Object.values(catalogo).flat().find(item => claveDocumento(item) === claveDocumento(nombre)) || nombre;
  const seleccionados = requisitosSeleccionados(tipo);
  if (!seleccionados.some(item => claveDocumento(item) === claveDocumento(canonico))) seleccionados.push(canonico);
  renderCatalogoRequisitos(tipo, seleccionados);
  $("requisitoPersonalNuevo").value = "";
  $("requisitoPersonalNuevo").focus();
}

function requisitosSeleccionados(tipo) {
  const contenedor = $(tipo === "personal" ? "listaRequisitosPersonal" : "listaRequisitosVehiculos");
  return Array.from(contenedor.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value);
}

function actualizarResumenRequisitos(tipo) {
  const seleccionados = requisitosSeleccionados(tipo);
  const boton = $(tipo === "personal" ? "requisitosPersonalBoton" : "requisitosVehiculosBoton");
  boton.querySelector("span").textContent = seleccionados.length ? `${seleccionados.length} documento(s) seleccionado(s)` : "Seleccionar documentos";
  boton.classList.toggle("con-seleccion", seleccionados.length > 0);
  filtrarRequisitosContrato(tipo);
}

function filtrarRequisitosContrato(tipo) {
  const lista = $(tipo === "personal" ? "listaRequisitosPersonal" : "listaRequisitosVehiculos");
  const normalizar = valor => String(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const buscar = normalizar(document.getElementById(`buscarRequisitos-${tipo}`)?.value || "");
  const solo = document.getElementById(`soloRequisitos-${tipo}`)?.checked;
  let visibles = 0;
  lista.querySelectorAll(".sheq-requisitos-grupo").forEach(grupo => {
    let encontrados = 0;
    grupo.querySelectorAll("label").forEach(label => {
      const input = label.querySelector('input[type="checkbox"]');
      label.hidden = !normalizar(input.value).includes(buscar) || Boolean(solo && !input.checked);
      if (!label.hidden) encontrados++;
    });
    grupo.hidden = !encontrados;
    visibles += encontrados;
  });
  const resumen = document.getElementById(`resultadoRequisitos-${tipo}`);
  if (resumen) resumen.textContent = visibles ? `${visibles} documento(s) visible(s)` : "No hay documentos que coincidan con estos filtros.";
}
document.addEventListener("input", evento => {
  if (evento.target.dataset.buscarRequisitos) filtrarRequisitosContrato(evento.target.dataset.buscarRequisitos);
});
document.addEventListener("change", evento => {
  if (evento.target.dataset.soloRequisitos) filtrarRequisitosContrato(evento.target.dataset.soloRequisitos);
});

function cerrarSelectoresRequisitos(excepto = "") {
  ["personal", "vehiculos"].forEach(tipo => {
    if (tipo === excepto) return;
    const menu = $(tipo === "personal" ? "requisitosPersonalMenu" : "requisitosVehiculosMenu");
    const boton = $(tipo === "personal" ? "requisitosPersonalBoton" : "requisitosVehiculosBoton");
    menu.hidden = true;
    boton.setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("click", evento => {
  const trigger = evento.target.closest(".sheq-requisitos-trigger");
  if (trigger) {
    const tipo = trigger.id === "requisitosPersonalBoton" ? "personal" : "vehiculos";
    const menu = $(tipo === "personal" ? "requisitosPersonalMenu" : "requisitosVehiculosMenu");
    const abrir = menu.hidden;
    cerrarSelectoresRequisitos(tipo);
    menu.hidden = !abrir;
    trigger.setAttribute("aria-expanded", String(abrir));
    return;
  }
  const limpiar = evento.target.closest("[data-limpiar-requisitos]");
  if (limpiar) {
    const tipo = limpiar.dataset.limpiarRequisitos;
    const contenedor = $(tipo === "personal" ? "listaRequisitosPersonal" : "listaRequisitosVehiculos");
    contenedor.querySelectorAll('input[type="checkbox"]').forEach(input => { input.checked = false; });
    actualizarResumenRequisitos(tipo);
    return;
  }
  const agregar = evento.target.closest("[data-agregar-requisito]");
  if (agregar) { agregarRequisitoManual(agregar.dataset.agregarRequisito); return; }
  if (!evento.target.closest(".sheq-requisitos-selector")) cerrarSelectoresRequisitos();
});

document.addEventListener("keydown", evento => {
  if (evento.key === "Enter" && evento.target.id === "requisitoPersonalNuevo") { evento.preventDefault(); agregarRequisitoManual("personal"); }
});

document.addEventListener("change", evento => {
  const selector = evento.target.closest("[data-selector-requisitos]");
  if (selector && evento.target.matches('input[type="checkbox"]')) actualizarResumenRequisitos(selector.dataset.selectorRequisitos);
});

function abrirContrato(item=null){limpiarForm("formContrato");$("contratoId").value=item?.id||"";$("contratoCliente").value=item?.cliente||"";$("contratoUbicacion").value=item?.ubicacion||item?.faena||item?.nombre||"";$("contratoInicio").value=fechaISO(item?.fechaInicio);$("contratoTermino").value=fechaISO(item?.fechaTermino);renderCatalogoRequisitos("personal",item?.requisitosPersonal||[]);renderCatalogoRequisitos("vehiculos",item?.requisitosVehiculos||[]);["personal","vehiculos"].forEach(tipo=>{ document.getElementById(`buscarRequisitos-${tipo}`).value=""; document.getElementById(`soloRequisitos-${tipo}`).checked=false; filtrarRequisitosContrato(tipo); });cerrarSelectoresRequisitos();abrirModal("modalContrato");}
function abrirVehiculo(item=null){limpiarForm("formVehiculo");if(item){$("vehiculoId").value=item.id;$("vehiculoPatente").value=item.patente||"";$("vehiculoTipo").value=item.tipo||"Camioneta";$("vehiculoMarca").value=item.marca||"";$("vehiculoModelo").value=item.modelo||"";$("vehiculoAnio").value=item.anio||"";$("vehiculoPropietario").value=item.propietario||"";$("vehiculoSucursal").value=item.sucursalId||"";$("vehiculoEquipamiento").value=item.equipamiento||"";}abrirModal("modalVehiculo");}

function requisitosFaltantes(tipo, entidadId, contrato) {
  return evaluarEntidadEnContrato({ tipo, entidadId, contrato, documentos }).detalles.filter(item => ["faltante", "vencido"].includes(item.key)).map(item => item.requisito);
}

function itemAsignacion(tipo, entidad, contrato) {
  const faltantes = requisitosFaltantes(tipo, entidad.id, contrato);
  const asignados = tipo === "vehiculo" ? contrato.vehiculoIds || [] : contrato.personalIds || [];
  const titulo = tipo === "vehiculo" ? entidad.patente : nombreUsuario(entidad);
  const subtitulo = tipo === "vehiculo" ? `${entidad.marca || ""} ${entidad.modelo || ""}`.trim() || entidad.tipo || "Vehículo" : `${entidad.rol || "Sin cargo"} · ${entidad.rut || "Sin RUT"}`;
  const faltantesHtml = faltantes.length ? `<div class="sheq-asignacion-faltantes">${faltantes.slice(0, 4).map(item => `<span>${escapar(item)}</span>`).join("")}${faltantes.length > 4 ? `<span>+${faltantes.length - 4} más</span>` : ""}</div>` : '<small class="sheq-asignacion-ok">Documentación completa</small>';
  return `<article class="sheq-asignacion-item" data-busqueda="${escapar(`${titulo} ${subtitulo}`.toLowerCase())}"><input type="checkbox" data-asignacion-tipo="${escapar(tipo)}" value="${escapar(entidad.id)}" ${asignados.includes(entidad.id) ? "checked" : ""} aria-label="Asignar ${escapar(titulo)}"><div class="sheq-asignacion-info"><strong>${escapar(titulo)}</strong><small>${escapar(subtitulo)}</small>${faltantesHtml}</div>${faltantes.length ? `<button type="button" class="sheq-action" data-cargar-faltantes="${escapar(entidad.id)}" data-entidad-tipo="${escapar(tipo)}">Cargar faltantes</button>` : ""}</article>`;
}

function filtrarAsignacion(tipo) {
  const entrada = $(tipo === "persona" ? "buscarAsignacionPersonal" : "buscarAsignacionVehiculos").value.trim().toLowerCase();
  const lista = $(tipo === "persona" ? "listaAsignacionPersonal" : "listaAsignacionVehiculos");
  lista.querySelectorAll(".sheq-asignacion-item").forEach(item => { item.hidden = Boolean(entrada) && !item.dataset.busqueda.includes(entrada); });
}

function abrirAsignacion(id) {
  const contrato = contratos.find(item => item.id === id);
  if (!contrato) return;
  $("asignacionContratoId").value = id;
  $("asignacionTitulo").textContent = `Asignar · ${contrato.cliente} · ${ubicacionContrato(contrato)}`;
  $("asignacionResumen").textContent = `${(contrato.personalIds || []).length} trabajador(es) y ${(contrato.vehiculoIds || []).length} vehículo(s) asignados. Los documentos generales ya cargados también se consideran.`;
  $("buscarAsignacionPersonal").value = "";
  $("buscarAsignacionVehiculos").value = "";
  $("listaAsignacionPersonal").innerHTML = usuarios.length ? usuarios.map(item => itemAsignacion("persona", item, contrato)).join("") : '<div class="sheq-asignacion-vacio">No hay trabajadores disponibles.</div>';
  $("listaAsignacionVehiculos").innerHTML = vehiculos.length ? vehiculos.map(item => itemAsignacion("vehiculo", item, contrato)).join("") : '<div class="sheq-asignacion-vacio">No hay vehículos registrados.</div>';
  abrirModal("modalAsignacion");
}

async function guardarAsignacion(e) {
  e.preventDefault();
  const id = $("asignacionContratoId").value;
  const personalIds = Array.from(document.querySelectorAll('[data-asignacion-tipo="persona"]:checked')).map(item => item.value);
  const vehiculoIds = Array.from(document.querySelectorAll('[data-asignacion-tipo="vehiculo"]:checked')).map(item => item.value);
  await updateDoc(doc(db, "sheqContratos", id), { personalIds, vehiculoIds, actualizadoPor:usuario.uid, fechaActualizacion:serverTimestamp() });
  cerrarModal("modalAsignacion");
  await recargar("Asignación actualizada");
}

function claveDocumento(valor) {
  return String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function catalogoCargaActual() {
  if ($("documentoEntidadTipo").value === "vehiculo") return catalogoDocumentosVehiculos;
  return { "Documentación base del trabajador": catalogoDocumentosPersonal["Documentación base del trabajador"] };
}

function actualizarSeleccionCatalogoCarga() {
  const cargados = new Set(Array.from($("listaDocumentacion").querySelectorAll(".documento-nombre")).map(input => claveDocumento(input.value)));
  $("listaCatalogoCarga").querySelectorAll('input[type="checkbox"]').forEach(input => { input.checked = cargados.has(claveDocumento(input.value)); });
  filtrarCatalogoCarga();
}

function filtrarCatalogoCarga() {
  const buscar = claveDocumento($("buscarCatalogoCarga").value);
  const solo = $("soloCatalogoCarga").checked;
  let visibles = 0, seleccionados = 0;
  $("listaCatalogoCarga").querySelectorAll(".sheq-requisitos-grupo").forEach(grupo => {
    let encontrados = 0;
    grupo.querySelectorAll("label").forEach(label => {
      const input = label.querySelector('input[type="checkbox"]');
      if (input.checked) seleccionados++;
      label.hidden = !claveDocumento(input.value).includes(buscar) || Boolean(solo && !input.checked);
      if (!label.hidden) encontrados++;
    });
    grupo.hidden = !encontrados;
    visibles += encontrados;
  });
  $("resumenCatalogoCarga").textContent = `${seleccionados} seleccionado(s) · ${visibles ? `${visibles} documento(s) visible(s)` : "Sin coincidencias para estos filtros"}`;
}

function renderCatalogoCarga() {
  const esVehiculo = $("documentoEntidadTipo").value === "vehiculo";
  $("catalogoCargaTitulo").textContent = esVehiculo ? "Documentación de vehículos" : "Documentación base del trabajador";
  $("listaCatalogoCarga").innerHTML = Object.entries(catalogoCargaActual()).map(([grupo, opciones]) => `<section class="sheq-requisitos-grupo"><h4>${escapar(grupo)}</h4>${opciones.map(nombre => `<label><input type="checkbox" value="${escapar(nombre)}"><span>${escapar(nombre)}</span></label>`).join("")}</section>`).join("");
  actualizarSeleccionCatalogoCarga();
}

function alternarCatalogoCarga() {
  const panel = $("catalogoCargaDocumentos");
  const abrir = panel.hidden;
  if (abrir) renderCatalogoCarga();
  panel.hidden = !abrir;
  $("btnAgregarDocumentacion").setAttribute("aria-expanded", String(abrir));
}

function actualizarRutDocumento() {
  const select = $("documentoEntidadId");
  const opcion = select.options[select.selectedIndex];
  const tipo = opcion?.dataset.tipo || "persona";
  $("documentoEntidadTipo").value = tipo;
  const rut = $("documentoRut");
  if (tipo === "persona") {
    const persona = usuarios.find(item => item.id === select.value);
    rut.disabled = false;
    rut.placeholder = "Ej.: 12.345.678-9";
    rut.value = persona?.rut || "";
  } else {
    rut.value = "";
    rut.disabled = true;
    rut.placeholder = "No aplica a vehículos";
  }
  if (!$("catalogoCargaDocumentos").hidden) renderCatalogoCarga();
}

function crearFilaDocumento(item = null) {
  const estadoInicial = item?.estado || (item?.id ? "aprobado" : "pendiente");
  const vigenciaInicial = item?.sinVencimiento === true ? "sin-vencimiento" : fechaISO(item?.fechaVencimiento) ? "con-vencimiento" : "";
  const fila = document.createElement("article");
  fila.className = "sheq-documento-fila";
  fila.dataset.documentoId = item?.id || "";
  fila.innerHTML = `<div class="sheq-documento-fila-numero" aria-hidden="true"></div><label class="sheq-documento-nombre-campo">Documento<input class="documento-nombre" maxlength="120" placeholder="Nombre del documento" required ${item?.requisito || item?.catalogo ? "readonly" : ""} value="${escapar(item?.tipoDocumento || "")}"></label><label class="sheq-fecha-inicio-campo">Fecha de inicio<input class="documento-inicio" type="date" value="${escapar(fechaISO(item?.fechaEmision))}"></label><div class="sheq-fecha-final-campo"><label>Vigencia<select class="documento-vigencia" required><option value="">Seleccionar</option><option value="con-vencimiento" ${vigenciaInicial === "con-vencimiento" ? "selected" : ""}>Tiene vencimiento</option><option value="sin-vencimiento" ${vigenciaInicial === "sin-vencimiento" ? "selected" : ""}>Sin vencimiento</option></select></label><label class="sheq-vencimiento-fecha">Fecha de vencimiento<input class="documento-final" type="date" value="${escapar(fechaISO(item?.fechaVencimiento))}"></label></div><label class="sheq-validacion-campo">Validación<select class="documento-validacion"><option value="pendiente" ${estadoInicial === "pendiente" ? "selected" : ""}>Pendiente</option><option value="aprobado" ${estadoInicial === "aprobado" ? "selected" : ""}>Aprobado / Apto</option><option value="observado" ${item?.estado === "observado" ? "selected" : ""}>Observado / Apto con restricciones</option><option value="rechazado" ${item?.estado === "rechazado" ? "selected" : ""}>Rechazado / No acreditado</option></select></label><label class="sheq-archivo-campo">Adjuntar documento<span class="sheq-archivo-control"><input class="documento-archivo" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.doc,.docx,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" ${item?.archivoUrl || item?.archivoRuta ? "" : "required"}><span class="sheq-archivo-boton">Seleccionar archivo</span><span class="sheq-archivo-nombre">Ningún archivo seleccionado</span></span><small>${item?.archivoUrl ? "Se conservará el archivo actual si no adjuntas otro." : "PDF: máximo 3 MB. Foto móvil o Word: máximo 20 MB."}</small></label>${item?.id ? "" : '<button type="button" class="sheq-quitar-documento" aria-label="Quitar documento">Quitar</button>'}`;
  const vigencia = fila.querySelector(".documento-vigencia"), final = fila.querySelector(".documento-final"), inicio = fila.querySelector(".documento-inicio");
  const actualizarVigencia = () => {
    const tieneFecha = vigencia.value === "con-vencimiento";
    final.required = tieneFecha;
    final.disabled = !tieneFecha;
    final.closest("label").hidden = !tieneFecha;
    if (vigencia.value === "sin-vencimiento") final.value = "";
    final.min = inicio.value;
  };
  vigencia.addEventListener("change", actualizarVigencia);
  inicio.addEventListener("change", actualizarVigencia);
  actualizarVigencia();
  fila.querySelector(".documento-archivo").addEventListener("change", evento => {
    const nombre = evento.target.files[0]?.name || "Ningún archivo seleccionado";
    fila.querySelector(".sheq-archivo-nombre").textContent = nombre;
  });
  $("listaDocumentacion").appendChild(fila);
  actualizarNumeracionDocumentos();
  actualizarSeleccionCatalogoCarga();
  fila.querySelector(".documento-nombre").focus();
}

function actualizarNumeracionDocumentos() {
  $("listaDocumentacion").querySelectorAll(".sheq-documento-fila").forEach((fila, indice) => {
    fila.querySelector(".sheq-documento-fila-numero").textContent = String(indice + 1);
  });
}

function abrirDocumento(item=null,preset={}) {
  limpiarForm("formDocumento");
  $("formDocumento").dataset.contratoId = preset.contratoId || item?.contratoId || "";
  const renovando = Boolean(item && preset.renovar);
  $("formDocumento").dataset.renovacion = renovando ? "true" : "false";
  $("modalDocumento").querySelector("header h2").textContent = renovando ? "Renovar documento" : "Documentación SHEQ";
  $("modalDocumento").querySelector("header p").textContent = renovando ? "Carga el respaldo actualizado conservando la trazabilidad del documento." : "Actualiza el RUT y registra uno o varios antecedentes del trabajador.";
  $("modalDocumento").querySelector(".sheq-documentos-toolbar small").textContent = renovando ? "Renueva este documento; la versión anterior permanecerá en Historial." : "Agrega todos los documentos que necesites en una sola operación.";
  $("avisoRenovacionDocumento").hidden = !renovando;
  $("documentoEntidadId").disabled = renovando;
  $("btnAgregarDocumentacion").hidden = renovando;
  actualizarEntidadesDocumento();
  $("listaDocumentacion").innerHTML = "";
  $("catalogoCargaDocumentos").hidden = true;
  $("btnAgregarDocumentacion").setAttribute("aria-expanded", "false");
  $("documentoMotivoCampo").hidden = !item;
  $("documentoMotivo").required = Boolean(item);
  if (item) {
    $("documentoId").value = item.id;
    $("documentoEntidadId").value = item.entidadId || "";
    $("documentoObservaciones").value = item.observaciones || "";
    crearFilaDocumento(renovando ? {...item,estado:"pendiente",fechaEmision:"",fechaVencimiento:"",sinVencimiento:false,archivoUrl:"",archivoRuta:""} : item);
    if (renovando) {
      $("documentoMotivo").value = "Renovación documental";
      const fila = $("listaDocumentacion").lastElementChild;
      fila.querySelector(".documento-nombre").readOnly = true;
      fila.querySelector(".documento-validacion").disabled = true;
    }
  } else {
    if (preset.id) $("documentoEntidadId").value = preset.id;
    const requisitos = Array.isArray(preset.requisitos) ? preset.requisitos : [];
    if (requisitos.length) requisitos.forEach(tipoDocumento => crearFilaDocumento({ tipoDocumento, requisito:true }));
  }
  actualizarRutDocumento();
  abrirModal("modalDocumento");
}

async function guardarContrato(e){e.preventDefault();const id=$("contratoId").value,ubicacion=$("contratoUbicacion").value.trim(),fechaInicio=$("contratoInicio").value,fechaTermino=$("contratoTermino").value;if(fechaTermino<fechaInicio)throw new Error("La fecha de término no puede ser anterior a la fecha de inicio.");const datos={empresaId,sucursalId:usuario.sucursalId,cliente:$("contratoCliente").value.trim(),ubicacion,fechaInicio,fechaTermino,requisitosPersonal:requisitosSeleccionados("personal"),requisitosVehiculos:requisitosSeleccionados("vehiculos"),actualizadoPor:usuario.uid,fechaActualizacion:serverTimestamp()};if(id)await updateDoc(doc(db,"sheqContratos",id),{...datos,nombre:deleteField(),faena:deleteField()});else await addDoc(collection(db,"sheqContratos"),{...datos,personalIds:[],vehiculoIds:[],creadoPor:usuario.uid,fechaCreacion:serverTimestamp()});cerrarSelectoresRequisitos();cerrarModal("modalContrato");await recargar("Contrato guardado");}
async function guardarVehiculo(e){e.preventDefault();const id=$("vehiculoId").value,datos={empresaId,patente:$("vehiculoPatente").value.trim().toUpperCase(),tipo:$("vehiculoTipo").value,marca:$("vehiculoMarca").value.trim(),modelo:$("vehiculoModelo").value.trim(),anio:Number($("vehiculoAnio").value)||null,propietario:$("vehiculoPropietario").value.trim(),sucursalId:usuario.sucursalId,equipamiento:$("vehiculoEquipamiento").value.trim(),actualizadoPor:usuario.uid,fechaActualizacion:serverTimestamp()};if(id)await updateDoc(doc(db,"sheqVehiculos",id),{...datos,contratoId:deleteField()});else await addDoc(collection(db,"sheqVehiculos"),{...datos,creadoPor:usuario.uid,fechaCreacion:serverTimestamp()});cerrarModal("modalVehiculo");await recargar("Vehículo guardado");}
async function guardarDocumento(e){
  e.preventDefault();
  const entidadId=$("documentoEntidadId").value,entidadTipo=$("documentoEntidadTipo").value;
  if(!entidadId)throw new Error("Debes seleccionar el trabajador o vehículo asociado.");
  const filas=Array.from($("listaDocumentacion").querySelectorAll(".sheq-documento-fila"));
  if(!filas.length)throw new Error("Debes agregar al menos un documento.");
  const renovando = $("formDocumento").dataset.renovacion === "true";
  const motivo=$("documentoMotivo").value.trim();
  if($("documentoId").value&&!motivo)throw new Error("Debes indicar el motivo de la modificación.");
  // Validar todas las filas antes de subir el primer archivo.
  for (const fila of filas) {
    const anterior = documentos.find(d => d.id === fila.dataset.documentoId);
    validarDocumentoSheq({nombre:fila.querySelector(".documento-nombre").value, vigencia:fila.querySelector(".documento-vigencia").value, fechaInicio:fila.querySelector(".documento-inicio").value, fechaFinal:fila.querySelector(".documento-final").value, archivo:fila.querySelector(".documento-archivo").files[0], archivoExistente:!renovando && Boolean(anterior?.archivoUrl || anterior?.archivoRuta)});
  }
  const nuevosArchivos=[];
  const preparados=[];
  let rutNoActualizado=false;
  let bytesAcumulados=0;
  try{
    for(const [indice,fila] of filas.entries()){
      const id=fila.dataset.documentoId||"",anterior=id?documentos.find(d=>d.id===id):null;
      const tipoDocumento=fila.querySelector(".documento-nombre").value.trim();
      const estado=renovando ? "pendiente" : fila.querySelector(".documento-validacion").value;
      const archivo=fila.querySelector(".documento-archivo").files[0];
      const fechaInicio=fila.querySelector(".documento-inicio").value,fechaFinal=fila.querySelector(".documento-final").value;
      if(!tipoDocumento)throw new Error(`Debes escribir el nombre del documento ${indice+1}.`);
      if(fechaInicio&&fechaFinal&&fechaFinal<fechaInicio)throw new Error(`La fecha final de “${tipoDocumento}” no puede ser anterior a la fecha de inicio.`);
      let archivoUrl=anterior?.archivoUrl||"",archivoRuta=anterior?.archivoRuta||"";
      if(archivo){
        const tipoArchivo=tipoDocumentoSheq(archivo);
        if(!TIPOS_DOCUMENTO_SHEQ.has(tipoArchivo))throw new Error(`El formato de “${tipoDocumento}” no está permitido. Usa una foto JPG, PNG, WebP, HEIC, HEIF o AVIF, un PDF o un documento Word.`);
        await validarFirmaArchivo(archivo,tipoArchivo);
        if(archivo.size>20*1024*1024)throw new Error(`El archivo de “${tipoDocumento}” supera el máximo de 20 MB.`);
        const resultadoOptimizacion=await optimizarFotoParaCarga(archivo);
        const archivoCarga=resultadoOptimizacion.archivo;
        const tipoCarga=tipoDocumentoSheq(archivoCarga);
        bytesAcumulados+=archivoCarga.size;
        const cuota=evaluarCuotaStorage({usadoBytes:empresa.contratacionPorSucursal?0:empresa.storageUsadoBytes||0,maxStorageGB:empresa.contratacionPorSucursal?0:empresa.maxStorageGB,nuevoBytes:bytesAcumulados});
        const aviso=mensajeCuotaStorage(cuota);
        if(!cuota.permitido)throw new Error(aviso);
        if(aviso&&indice===filas.length-1)await mensaje("Uso de almacenamiento",aviso,"advertencia");
        const seguro=archivoCarga.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        archivoRuta=`empresas/${empresaId}/sheq/${entidadTipo}/${entidadId}/${Date.now()}_${crypto.randomUUID()}_${indice}_${seguro}`;
        nuevosArchivos.push(archivoRuta);
        const storageRef=ref(storage,archivoRuta);
        await uploadBytes(storageRef,archivoCarga,{contentType:tipoCarga});
        archivoUrl=await getDownloadURL(storageRef);
      }
      preparados.push({id,anterior,datos:{empresaId,sucursalId:usuario.sucursalId,entidadTipo,entidadId,tipoDocumento,contratoId:anterior?.contratoId||$("formDocumento").dataset.contratoId||"",fechaEmision:fechaInicio,...validarDocumentoSheq({nombre:tipoDocumento,vigencia:fila.querySelector(".documento-vigencia").value,fechaInicio,fechaFinal,archivo,archivoExistente:!renovando && Boolean(anterior?.archivoUrl||anterior?.archivoRuta)}),estado,validacionExplicita:true,observaciones:$("documentoObservaciones").value.trim(),archivoUrl,archivoRuta,historial:anterior?[...(anterior.historial||[]),versionDocumento(anterior,motivo)]:[],actualizadoPor:usuario.uid,fechaActualizacion:serverTimestamp()}});
    }
    const batch=writeBatch(db);
    for(const preparado of preparados){
      if(preparado.id)batch.update(doc(db,"sheqDocumentos",preparado.id),preparado.datos);
      else batch.set(doc(collection(db,"sheqDocumentos")),{...preparado.datos,creadoPor:usuario.uid,fechaCreacion:serverTimestamp()});
    }
    await batch.commit();
    if(entidadTipo==="persona"){
      const rut=$("documentoRut").value.trim();
      const persona=usuarios.find(item=>item.id===entidadId);
      if(rut!==(persona?.rut||"")){
        try{await updateDoc(doc(db,"usuarios",entidadId),{rut,fechaActualizacion:serverTimestamp()});}
        catch(errorRut){rutNoActualizado=true;console.warn("Los documentos se guardaron, pero el RUT no pudo actualizarse.",errorRut);}
      }
    }
  }catch(error){
    for(const ruta of nuevosArchivos){try{await deleteObject(ref(storage,ruta));}catch(limpiezaError){console.error("No se pudo limpiar la carga fallida",limpiezaError);}}
    throw error;
  }
  cerrarModal("modalDocumento");
  const resultado=filas.length>1?`${filas.length} documentos guardados`:$("documentoId").value?"Documento actualizado y versión anterior archivada":"Documento guardado";
  await recargar(rutNoActualizado?`${resultado}. El RUT quedará pendiente hasta publicar las reglas de Firestore.`:resultado);
}

async function recargar(texto){[usuarios,contratos,vehiculos,documentos]=await Promise.all([cargarUsuarios(),obtenerColeccion("sheqContratos"),obtenerColeccion("sheqVehiculos"),obtenerColeccion("sheqDocumentos")]);usuarios=usuarios.filter(u=>u.activo!==false&&u.rol!=="super_admin");renderTodo();await mensaje("Cambios guardados",texto,"exito");}
async function eliminar(nombre,id,texto){const ok=await window.OverTrackUI.confirmarAccion({titulo:"Confirmar eliminación",mensaje:texto,tipo:"advertencia",textoConfirmar:"Eliminar",textoCancelar:"Cancelar",peligrosa:true});if(!ok)return;await deleteDoc(doc(db,nombre,id));await recargar("El registro fue eliminado.");}

async function ejecutarOperacionesEnLotes(operaciones) {
  for (let inicio = 0; inicio < operaciones.length; inicio += 450) {
    const lote = writeBatch(db);
    operaciones.slice(inicio, inicio + 450).forEach(operacion => operacion(lote));
    await lote.commit();
  }
}

async function eliminarVehiculoCompleto(id) {
  const vehiculo = vehiculos.find(item => item.id === id);
  if (!vehiculo) return;
  const documentosVehiculo = documentos.filter(item => item.entidadTipo === "vehiculo" && item.entidadId === id);
  const contratosRelacionados = contratos.filter(item => Array.isArray(item.vehiculoIds) && item.vehiculoIds.includes(id));
  const programacionesSnap = await getDocs(query(collection(db, "programaciones"), where("empresaId", "==", empresaId), where("sucursalId", "==", usuario.sucursalId), where("vehiculoId", "==", id)));
  const programacionesRelacionadas = programacionesSnap.docs.filter(item => item.data().vehiculoId === id);
  const detalle = `${documentosVehiculo.length} documento(s), ${contratosRelacionados.length} contrato(s) y ${programacionesRelacionadas.length} actividad(es) relacionada(s)`;
  const ok = await window.OverTrackUI.confirmarAccion({
    titulo:"Eliminar vehículo definitivamente",
    mensaje:`Se eliminará ${vehiculo.patente || "este vehículo"} junto con ${detalle}. También se borrarán sus archivos actuales e históricos de Firebase Storage. Esta acción no se puede deshacer.`,
    tipo:"advertencia",
    textoConfirmar:"Eliminar todo",
    textoCancelar:"Cancelar",
    peligrosa:true
  });
  if (!ok) return;
  if (!(await reautenticarAccionCritica("eliminar definitivamente este vehículo y toda su información"))) return;

  const operaciones = [];
  documentosVehiculo.forEach(item => operaciones.push(lote => lote.delete(doc(db, "sheqDocumentos", item.id))));
  contratosRelacionados.forEach(item => operaciones.push(lote => lote.update(doc(db, "sheqContratos", item.id), {
    vehiculoIds:item.vehiculoIds.filter(vehiculoId => vehiculoId !== id),
    actualizadoPor:usuario.uid,
    fechaActualizacion:serverTimestamp()
  })));
  programacionesRelacionadas.forEach(item => operaciones.push(lote => lote.update(doc(db, "programaciones", item.id), {
    vehiculoId:deleteField(),
    vehiculoNombre:deleteField(),
    actualizadoPor:usuario.uid,
    fechaActualizacion:serverTimestamp()
  })));
  operaciones.push(lote => lote.delete(doc(db, "sheqVehiculos", id)));
  await ejecutarOperacionesEnLotes(operaciones);

  await recargar(`${vehiculo.patente || "El vehículo"} y sus registros relacionados fueron eliminados. La limpieza de sus archivos se realizará automáticamente en el servidor.`);
}

async function eliminarDocumentoCompleto(id){
  const item=documentos.find(documento=>documento.id===id);
  if(!item)return;
  const ok=await window.OverTrackUI.confirmarAccion({titulo:"Eliminar documento",mensaje:"Se eliminarán permanentemente el registro, el archivo actual y todos sus archivos históricos. Esta acción no se puede deshacer.",tipo:"advertencia",textoConfirmar:"Eliminar todo",textoCancelar:"Cancelar",peligrosa:true});
  if(!ok)return;
  if(!(await reautenticarAccionCritica("eliminar definitivamente este documento y su historial")))return;
  await deleteDoc(doc(db,"sheqDocumentos",id));
  await recargar("El registro del documento fue eliminado. Sus archivos actuales e históricos se eliminarán automáticamente en el servidor.");
}

function exportarCSV(){const filas=[["Entidad","Tipo entidad","Documento","Contrato/faena","Emisión","Vencimiento","Estado","Observaciones"],...documentos.map(d=>[nombreEntidad(d.entidadTipo,d.entidadId),d.entidadTipo,d.tipoDocumento,nombreContrato(d.contratoId),fechaISO(d.fechaEmision),fechaISO(d.fechaVencimiento),estadoDocumento(d).texto,d.observaciones||""])];const csv=filas.map(f=>f.map(v=>`"${String(v).replaceAll('"','""')}"`).join(";")).join("\r\n");const blob=new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`Acreditaciones_SHEQ_${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);}

function enlazarEventos(){ $("buscarCatalogoCarga").addEventListener("input",filtrarCatalogoCarga); $("soloCatalogoCarga").addEventListener("change",filtrarCatalogoCarga); document.querySelectorAll("[data-filtro-alertas]").forEach(b=>b.addEventListener("click",()=>{filtroAlertasResumen=b.dataset.filtroAlertas;mostrarTodasAlertas=false;renderAlertasAgrupadas();})); $("btnTodasAlertasSheq").addEventListener("click",()=>{mostrarTodasAlertas=!mostrarTodasAlertas;renderAlertasAgrupadas();}); $("btnMatrizResumen").addEventListener("click",abrirMatrizGlobal); document.querySelectorAll(".sheq-tabs button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".sheq-tabs button,.sheq-vista").forEach(x=>x.classList.remove("active"));b.classList.add("active");document.querySelector(`[data-panel="${escapar(b.dataset.vista)}"]`).classList.add("active");}));document.querySelectorAll("[data-cerrar-modal]").forEach(b=>b.addEventListener("click",()=>cerrarModal(b.dataset.cerrarModal)));$("documentoEntidadId").addEventListener("change",actualizarRutDocumento);$("btnAgregarDocumentacion").addEventListener("click",alternarCatalogoCarga);$("btnDocumentoPersonalizado").addEventListener("click",()=>crearFilaDocumento());$("listaCatalogoCarga").addEventListener("change",evento=>{const input=evento.target.closest('input[type="checkbox"]');if(!input)return;const clave=claveDocumento(input.value),filas=Array.from($("listaDocumentacion").querySelectorAll(".sheq-documento-fila"));const existente=filas.find(fila=>claveDocumento(fila.querySelector(".documento-nombre").value)===clave);if(input.checked&&!existente)crearFilaDocumento({tipoDocumento:input.value,catalogo:true});if(!input.checked&&existente&&!existente.dataset.documentoId)existente.remove();actualizarNumeracionDocumentos();actualizarSeleccionCatalogoCarga();});$("listaDocumentacion").addEventListener("click",evento=>{const boton=evento.target.closest(".sheq-quitar-documento");if(!boton)return;boton.closest(".sheq-documento-fila").remove();actualizarNumeracionDocumentos();actualizarSeleccionCatalogoCarga();});$("buscarPersonalSheq").addEventListener("input",renderPersonal);$("buscarVehiculosSheq").addEventListener("input",renderVehiculos);$("buscarAsignacionPersonal").addEventListener("input",()=>filtrarAsignacion("persona"));$("buscarAsignacionVehiculos").addEventListener("input",()=>filtrarAsignacion("vehiculo"));$("btnNuevoContrato").addEventListener("click",()=>abrirContrato());$("btnNuevoVehiculo").addEventListener("click",()=>abrirVehiculo());$("btnNuevoDocumento").addEventListener("click",()=>abrirDocumento());$("btnExportarSheq").addEventListener("click",exportarCSV);$("formContrato").addEventListener("submit",e=>guardarContrato(e).catch(error=>mensaje("No se pudo guardar",error.message,"error")));$("formAsignacion").addEventListener("submit",e=>guardarAsignacion(e).catch(error=>mensaje("No se pudo asignar",error.message,"error")));$("formVehiculo").addEventListener("submit",e=>guardarVehiculo(e).catch(error=>mensaje("No se pudo guardar",error.message,"error")));$("formDocumento").addEventListener("submit",e=>guardarDocumento(e).catch(error=>mensaje("No se pudo guardar",error.message,"error")));document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.editarContrato)abrirContrato(contratos.find(x=>x.id===b.dataset.editarContrato));if(b.dataset.asignarContrato)abrirAsignacion(b.dataset.asignarContrato);if(b.dataset.cargarFaltantes){const contrato=contratos.find(x=>x.id===$("asignacionContratoId").value);const tipo=b.dataset.entidadTipo,id=b.dataset.cargarFaltantes;const requisitos=requisitosFaltantes(tipo,id,contrato);abrirDocumento(null,{tipo,id,contratoId:contrato.id,requisitos});}if(b.dataset.eliminarContrato)eliminar("sheqContratos",b.dataset.eliminarContrato,"Se eliminará el contrato o faena. Los documentos conservarán su historial.");if(b.dataset.editarVehiculo)abrirVehiculo(vehiculos.find(x=>x.id===b.dataset.editarVehiculo));if(b.dataset.documentoPersona)abrirDocumento(null,{tipo:"persona",id:b.dataset.documentoPersona});if(b.dataset.documentoVehiculo)abrirDocumento(null,{tipo:"vehiculo",id:b.dataset.documentoVehiculo});if(b.dataset.matrizPersona)abrirMatrizPersona(b.dataset.matrizPersona);if(b.dataset.matrizContrato)abrirMatrizContrato(b.dataset.matrizContrato);if(b.dataset.historialDocumento)abrirHistorialDocumento(b.dataset.historialDocumento);if(b.dataset.purgarVersion)eliminarArchivoHistorico(b.dataset.purgarVersion,Number(b.dataset.versionIndice)).catch(error=>mensaje("No se pudo eliminar",error.message,"error"));if(b.dataset.renovarDocumento && puedeEditar)abrirDocumento(documentos.find(x=>x.id===b.dataset.renovarDocumento),{renovar:true});if(b.dataset.editarDocumento)abrirDocumento(documentos.find(x=>x.id===b.dataset.editarDocumento));if(b.dataset.eliminarDocumento)eliminarDocumentoCompleto(b.dataset.eliminarDocumento).catch(error=>mensaje("No se pudo eliminar",error.message,"error"));});[$("btnSalirSheq"),$("btnSalirSheqTop")].forEach(b=>b.addEventListener("click",cerrarSesion));const toggle=document.querySelector(".mobile-menu-toggle"),back=document.querySelector(".mobile-menu-backdrop"),side=$("sheqSidebar");const cerrar=()=>{side.classList.remove("open");back.classList.remove("active");toggle.setAttribute("aria-expanded","false")};toggle.addEventListener("click",()=>{side.classList.toggle("open");back.classList.toggle("active");toggle.setAttribute("aria-expanded",String(side.classList.contains("open")))});back.addEventListener("click",cerrar);}

function enlazarEventosMatriz() {
  ["filtroMatrizContrato", "filtroMatrizTipo", "filtroMatrizEstado"].forEach(id => $(id).addEventListener("change", renderMatrizCumplimiento));
  $("buscarMatrizSheq").addEventListener("input", renderMatrizCumplimiento);
  document.addEventListener("click", evento => {
    const boton = evento.target.closest("[data-eliminar-vehiculo]");
    if (boton) eliminarVehiculoCompleto(boton.dataset.eliminarVehiculo).catch(error => mensaje("No se pudo eliminar el vehículo", error.message || "Intenta nuevamente.", "error"));
  });
}

async function iniciar(){try{if(!await cargarBase())return;$("usuarioNombre").textContent=usuario.nombre||usuario.email||"Usuario";$("usuarioRol").textContent=usuario.rol;const soloSheq=usuario.rol==="sheq";$("menuDashboardSheq").style.display=soloSheq?"none":"";$("menuNuevaOTSheq").style.display=usuario.rol==="jefe_taller"?"":"none";$("menuOrdenesSheq").style.display=soloSheq?"none":"";$("menuInventarioSheq").style.display=!soloSheq&&moduloActivo(empresa,"inventario")&&["super_admin","admin_empresa","admin_sucursal","jefe_taller","planificador"].includes(usuario.rol)?"":"none";$("menuPanelEmpresaSheq").style.display=["super_admin","admin_empresa","admin_sucursal"].includes(usuario.rol)?"":"none";$("menuPanelEmpresaSheq").onclick=()=>location.href=`empresa-admin.html?id=${empresaId}`;$("menuProgramacionSheq").style.display=moduloActivo(empresa,"programacion")&&["super_admin","admin_empresa","admin_sucursal","jefe_taller","planificador","sheq"].includes(usuario.rol)?"":"none";if(!puedeEditar)[$("btnNuevoContrato"),$("btnNuevoVehiculo"),$("btnNuevoDocumento")].forEach(b=>b.hidden=true);enlazarEventos();enlazarEventosMatriz();renderTodo();return true;}catch(error){console.error(error);await mensaje("No se pudo abrir SHEQ",error.message||"Intenta nuevamente.","error");}finally{window.OverTrackUI?.finalizarCargaPagina?.();}}
iniciar().then(cargado => { if (!cargado || !empresa || !moduloActivo(empresa, "sheq")) return; iniciarAvisosSheq({ usuario, empresaId, datos: () => ({ documentos, contratos }), nombreEntidad, nombreContrato, puedeEditar, abrirDocumento: id => {const item=documentos.find(d=>d.id===id);if(item && puedeEditar) abrirDocumento(item);}, verDocumentos: abrirListaDocumentos, ambito: usuario.rol === "admin_empresa" ? `${empresa.nombre || "Empresa"} · Todas sus sucursales` : nombreSucursal(usuario.sucursalId) }); });
