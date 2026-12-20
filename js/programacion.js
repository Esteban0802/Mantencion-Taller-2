import { avisosSheqAsignacion } from "./programacion-sheq.js?v=20261211-1";
import { app, auth, db } from "./firebase-config.js";
import { protegerPagina, cerrarSesion, leerEmpresaInicial } from "./session.js?v=20261215-prueba1";
import { moduloActivo } from "./modulos.js?v=20261018-2";
import {
  etiquetaRolProgramacion,
  grupoProgramacionUsuario,
  usuariosDisponiblesPorGrupo
} from "./programacion-roles.js";
import { estadoDocumentoAcreditacion } from "./sheq-acreditacion.js?v=20261004-2";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

function filtrosAmbitoProgramacion() {
  const filtros = [where("empresaId", "==", empresaId)];
  if (usuario.rol !== "admin_empresa") {
    if (!usuario.sucursalId) throw new Error("Tu usuario no tiene una sucursal asignada.");
    filtros.push(where("sucursalId", "==", usuario.sucursalId));
  }
  return filtros;
}

const functions = getFunctions(app, "us-central1");
const publicarProgramacionSegura = httpsCallable(functions, "publicarProgramacion");

const usuario = protegerPagina([
  "admin_empresa",
  "admin_sucursal",
  "jefe_taller",
  "planificador",
  "supervisor",
  "tecnico",
  "sheq",
  "bodeguero"
]);

if (!usuario) throw new Error("Acceso no autorizado");

const PUEDE_EDITAR = usuario.rol === "planificador";
const PUEDE_VER_PROGRAMACION_COMPLETA = ["admin_empresa", "admin_sucursal", "jefe_taller", "planificador", "bodeguero", "sheq"].includes(usuario.rol);
const ES_TRABAJADOR_CON_SEMANA_PERSONAL = ["tecnico", "supervisor"].includes(usuario.rol);
const PUEDE_VER_BORRADORES = PUEDE_EDITAR || usuario.rol === "bodeguero";
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

let empresa = null;
let empresaId = "";
let semanaInicio = obtenerLunes(new Date());
let grupoActivo = ES_TRABAJADOR_CON_SEMANA_PERSONAL ? "mi-semana" : "tecnico";
let usuariosEmpresa = [];
let sucursalesEmpresa = [];
let asignacionesEmpresa = [];
let asignacionesSemana = [];
let contratosSheq = [];
let sheqConsultaFallida = false;
let documentosSheq = [];
let vehiculosSheq = [];
let ausenciasEmpresa = [];
let inventarioProgramacion = [];
let historialProgramacion = [];
let confirmacionSemanaActual = null;
let confirmacionesSemana = [];
let estadoSemanaActual = "borrador";
let turnosEmergenciaSemana = new Set();

const $ = id => document.getElementById(id);

function escapar(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function obtenerLunes(fecha) {
  const resultado = new Date(fecha);
  resultado.setHours(0, 0, 0, 0);
  const dia = resultado.getDay();
  resultado.setDate(resultado.getDate() - (dia === 0 ? 6 : dia - 1));
  return resultado;
}

function sumarDias(fecha, cantidad) {
  const resultado = new Date(fecha);
  resultado.setDate(resultado.getDate() + cantidad);
  return resultado;
}

function fechaISO(fecha) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

function fechaCorta(fecha) {
  return `${fecha.getDate()} ${MESES[fecha.getMonth()]}`;
}

function usuarioAusenteEnFecha(usuarioId, fecha) {
  return ausenciasEmpresa.find(item =>
    item.usuarioId === usuarioId &&
    item.fechaInicio <= fecha &&
    item.fechaTermino >= fecha
  ) || null;
}

function idsAusentesEnFecha(fecha) {
  return new Set(ausenciasEmpresa
    .filter(item => item.fechaInicio <= fecha && item.fechaTermino >= fecha)
    .map(item => item.usuarioId));
}

function numeroSemana(fecha) {
  const objetivo = new Date(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()));
  const dia = objetivo.getUTCDay() || 7;
  objetivo.setUTCDate(objetivo.getUTCDate() + 4 - dia);
  const inicioAnio = new Date(Date.UTC(objetivo.getUTCFullYear(), 0, 1));
  return Math.ceil((((objetivo - inicioAnio) / 86400000) + 1) / 7);
}

function nombreUsuario(perfil) {
  return perfil.nombreCompleto || perfil.nombre || perfil.email || "Usuario";
}

function grupoUsuario(perfil) {
  return grupoProgramacionUsuario(perfil);
}

function etiquetaRol(perfil) {
  return etiquetaRolProgramacion(perfil);
}

function puedeVerAsignacion(asignacion) {
  if (grupoActivo === "mi-semana") return asignacion.usuarioIds?.includes(usuario.uid) || asignacion.supervisorIds?.includes(usuario.uid) || asignacion.sheqIds?.includes(usuario.uid);
  if (grupoActivo === "supervisor") return Boolean(asignacion.supervisorIds?.length || (asignacion.grupo === "supervisor" && asignacion.usuarioIds?.length));
  if (grupoActivo === "sheq") return asignacion.grupo === "sheq" || Boolean(asignacion.sheqIds?.length);
  return asignacion.grupo === grupoActivo;
}

function usuariosVisibles() {
  if (grupoActivo === "mi-semana") {
    return usuariosEmpresa.filter(item => item.id === usuario.uid);
  }

  const idsAsignados = new Set(
    asignacionesSemana
      .filter(puedeVerAsignacion)
      .flatMap(asignacion => {
        if (grupoActivo === "supervisor") return [...new Set([...(asignacion.supervisorIds || []), ...(asignacion.grupo === "supervisor" ? asignacion.usuarioIds || [] : [])])];
        if (grupoActivo === "sheq") return [
          ...(asignacion.grupo === "sheq" ? (asignacion.usuarioIds || []) : []),
          ...(asignacion.sheqIds || [])
        ];
        return asignacion.usuarioIds || [];
      })
  );

  return usuariosEmpresa.filter(item =>
    (item.activo !== false && grupoUsuario(item) === grupoActivo) || idsAsignados.has(item.id)
  );
}

async function cargarEmpresa() {
  empresaId = usuario.rol === "super_admin"
    ? sessionStorage.getItem("empresaIdOperacionAdmin") || ""
    : usuario.empresaId || "";

  if (!empresaId) throw new Error("No se encontró la empresa asociada.");

  const snap = await leerEmpresaInicial(empresaId);
  if (!snap.exists()) throw new Error("La empresa no existe.");

  empresa = { id: snap.id, ...snap.data() };

  if (!moduloActivo(empresa, "programacion")) {
    alert("El módulo de Programación semanal no está habilitado para esta empresa.");
    window.location.replace(usuario.rol === "super_admin" ? "super-admin.html" : usuario.rol === "bodeguero" ? "inventario.html" : "dashboard.html");
    return false;
  }

  $("nombreEmpresaProgramacion").textContent = empresa.nombre || "Empresa";
  return true;
}

async function cargarUsuariosYSucursales() {
  if (!PUEDE_VER_PROGRAMACION_COMPLETA) {
    const perfilSnap = await getDoc(doc(db, "usuarios", usuario.uid));
    usuariosEmpresa = perfilSnap.exists()
      ? [{ id: perfilSnap.id, ...perfilSnap.data() }]
      : [{ id: usuario.uid, ...usuario }];
  } else {
    const restriccionesUsuarios = [...filtrosAmbitoProgramacion()];
    const usuariosSnap = await getDocs(
      query(collection(db, "usuarios"), ...restriccionesUsuarios)
    );
    usuariosEmpresa = usuariosSnap.docs
      .map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => nombreUsuario(a).localeCompare(nombreUsuario(b), "es"));
  }

}

function opcionUsuario(item, seleccionado = false, noDisponible = false, deshabilitado = false) {
  const estado = noDisponible ? " · no disponible en esta fecha" : "";
  return `<option value="${escapar(item.id)}"${seleccionado ? " selected" : ""}${deshabilitado ? " disabled" : ""}>${escapar(nombreUsuario(item))} · ${escapar(etiquetaRol(item))}${estado}</option>`;
}

function idsOcupadosEnFecha(fecha, asignacionExcluida = "") {
  const ocupados = new Set();
  if (!fecha) return ocupados;
  asignacionesEmpresa.forEach(item => {
    if (item.id === asignacionExcluida || item.fecha !== fecha) return;
    [
      ...(item.usuarioIds || []),
      ...(item.supervisorIds || []),
      ...(item.sheqIds || [])
    ].forEach(id => ocupados.add(id));
  });
  return ocupados;
}

function idsUsuariosSeleccionados() {
  return [...new Set(Array.from(document.querySelectorAll(".asignacion-usuario-select"))
    .map(selector => selector.value)
    .filter(Boolean))];
}

function opcionesTrabajador(trabajadores, seleccionado = "", trabajadoresGuardados = [], idsOcupados = new Set()) {
  const disponibles = [...trabajadores];
  trabajadoresGuardados.forEach(item => {
    if (!disponibles.some(disponible => disponible.id === item.id)) disponibles.push(item);
  });
  const etiquetaInicial = disponibles.length ? "Selecciona un trabajador" : "No hay trabajadores disponibles";
  return `<option value="">${etiquetaInicial}</option>${disponibles
    .map(item => {
      const fueraDelGrupo = !trabajadores.some(disponible => disponible.id === item.id);
      const ocupado = idsOcupados.has(item.id);
      return opcionUsuario(item, item.id === seleccionado, fueraDelGrupo || ocupado, ocupado);
    })
    .join("")}`;
}

function crearFilaTrabajador(trabajadores, seleccionado = "", trabajadoresGuardados = [], removible = true, idsOcupados = new Set()) {
  const fila = document.createElement("div");
  fila.className = "fila-asignacion-usuario";
  fila.innerHTML = `<select class="asignacion-usuario-select">${opcionesTrabajador(trabajadores, seleccionado, trabajadoresGuardados, idsOcupados)}</select>${removible ? '<button type="button" class="btn-quitar-trabajador" aria-label="Quitar trabajador">Quitar</button>' : ""}`;
  return fila;
}

function renderSelectoresTrabajadores(trabajadores, idsSeleccionados = [], trabajadoresGuardados = [], idsOcupados = new Set()) {
  const lista = $("listaAsignacionUsuarios");
  const ids = idsSeleccionados.length ? idsSeleccionados : [""];
  lista.innerHTML = "";
  ids.forEach((id, indice) => {
    const fila = crearFilaTrabajador(trabajadores, id, trabajadoresGuardados, indice > 0, idsOcupados);
    const selector = fila.querySelector("select");
    if (indice === 0) selector.id = "asignacionUsuarios";
    lista.appendChild(fila);
  });
}

function ordenesServicioAsignacion(asignacion = {}) {
  if (Array.isArray(asignacion.ordenesServicio) && asignacion.ordenesServicio.length) {
    return asignacion.ordenesServicio.map((item, indice) => ({
      numero: String(item.numero || "").trim(),
      equipo: String(item.equipo || "").trim(),
      actividad: String(item.actividad || (indice === 0 ? asignacion.actividad || "" : "")).trim(),
      observacion: String(item.observacion || "").trim(),
      cerrada: item.cerrada === true
    }));
  }
  if (asignacion.ot || asignacion.equipo || asignacion.actividad) {
    return [{ numero: asignacion.ot || "", equipo: asignacion.equipo || "", actividad: asignacion.actividad || "", observacion: "", cerrada: false }];
  }
  return [];
}

function crearFilaOs(item = {}, removible = true) {
  const fila = document.createElement("div");
  fila.className = `fila-asignacion-os${item.cerrada ? " os-cerrada" : ""}`;
  fila.innerHTML = `<input type="text" class="asignacion-os-numero" placeholder="Número de OS" value="${escapar(item.numero || "")}" required><input type="text" class="asignacion-os-equipo" placeholder="Equipo, modelo o serie" value="${escapar(item.equipo || "")}"><input type="text" class="asignacion-os-actividad" placeholder="Actividad" value="${escapar(item.actividad || "")}" required><input type="text" class="asignacion-os-observacion" placeholder="Observación" value="${escapar(item.observacion || "")}"><label class="control-cerrar-os"><input type="checkbox" class="asignacion-os-cerrada"${item.cerrada ? " checked" : ""}><span>Cerrar OS</span></label>${removible ? '<button type="button" class="btn-quitar-os" aria-label="Quitar OS">Quitar</button>' : ""}`;
  return fila;
}

function renderOrdenesServicio(items = []) {
  const lista = $("listaAsignacionOs");
  lista.innerHTML = "";
  items.forEach((item, indice) => {
    const fila = crearFilaOs(item, true);
    if (indice === 0) {
      fila.querySelector(".asignacion-os-numero").id = "asignacionOt";
      fila.querySelector(".asignacion-os-equipo").id = "asignacionEquipo";
      fila.querySelector(".asignacion-os-actividad").id = "asignacionActividad";
    }
    lista.appendChild(fila);
  });
  actualizarAlertaInventarioFormulario();
}

function ordenesServicioFormulario() {
  return Array.from(document.querySelectorAll(".fila-asignacion-os"))
    .map(fila => ({
      numero: fila.querySelector(".asignacion-os-numero")?.value.trim() || "",
      equipo: fila.querySelector(".asignacion-os-equipo")?.value.trim() || "",
      actividad: fila.querySelector(".asignacion-os-actividad")?.value.trim() || "",
      observacion: fila.querySelector(".asignacion-os-observacion")?.value.trim() || "",
      cerrada: fila.querySelector(".asignacion-os-cerrada")?.checked === true
    }))
    .filter(item => item.numero || item.equipo || item.actividad || item.observacion);
}

function repuestoInventarioRecibido(item) {
  return item.recibido === true || (item.recibido == null && ["Completa", "Despachada", "Recepción Cliente"].includes(item.estado));
}

function actualizarAlertaInventarioFormulario() {
  const contenedor = $("alertaInventarioProgramacion");
  if (!contenedor || !PUEDE_EDITAR) return;
  const ordenes = ordenesServicioFormulario().map(item => String(item.numero || "").trim()).filter(Boolean);
  const resultados = ordenes.map(numero => {
    const repuestos = inventarioProgramacion.filter(item => String(item.datos?.OS || "").trim() === numero);
    const pendientes = repuestos.filter(item => !repuestoInventarioRecibido(item));
    return { numero, total: repuestos.length, pendientes: pendientes.length };
  }).filter(item => item.total > 0);
  if (!resultados.length) {
    contenedor.hidden = true;
    contenedor.innerHTML = "";
    return;
  }
  const incompletas = resultados.filter(item => item.pendientes > 0);
  contenedor.className = `alerta-inventario-programacion campo-ancho ${incompletas.length ? "pendiente" : "completo"}`;
  contenedor.innerHTML = `<strong>${incompletas.length ? "Alerta de Inventario" : "Inventario disponible"}</strong><span>${resultados.map(item => `OS ${escapar(item.numero)}: ${item.total - item.pendientes} de ${item.total} repuesto(s) recibido(s)`).join(" · ")}</span>`;
  contenedor.hidden = false;
}

function nombreVehiculo(item) {
  return [item.patente, item.marca, item.modelo].filter(Boolean).join(" · ") || "Vehículo";
}

function prepararSelectorVehiculos(seleccionado = "") {
  const select = $("asignacionVehiculo");
  if (!select) return;
  select.innerHTML = `<option value="">Sin vehículo asignado</option>${vehiculosSheq
    .map(item => `<option value="${escapar(item.id)}"${item.id === seleccionado ? " selected" : ""}>${escapar(nombreVehiculo(item))}</option>`)
    .join("")}`;
}

function actualizarResumenTrabajadores() {
  const contenedor = $("resumenAsignacionUsuarios");
  if (!contenedor) return;
  const seleccionados = idsUsuariosSeleccionados();
  if (!seleccionados.length) {
    contenedor.textContent = "Ningún trabajador seleccionado.";
    return;
  }
  const nombres = seleccionados
    .map(id => usuariosEmpresa.find(item => item.id === id))
    .filter(Boolean)
    .map(nombreUsuario);
  contenedor.textContent = `${seleccionados.length} trabajador(es) seleccionado(s): ${nombres.join(", ")}.`;
}

function actualizarSelectoresAsignacion({ usuariosSeleccionados = [], usuarioSeleccionado = "", supervisorSeleccionado = "", sheqSeleccionado = "" } = {}) {
  const grupo = $("asignacionGrupo").value || "tecnico";
  const fecha = $("asignacionFecha").value;
  const permiteRepetidos = $("asignacionTipo").value === "capacitacion";
  const idsOcupados = permiteRepetidos ? new Set() : idsOcupadosEnFecha(fecha, $("asignacionId").value);
  const idsAusentes = idsAusentesEnFecha(fecha);
  const idsBloqueados = new Set([...idsOcupados, ...idsAusentes]);
  const idsSeleccionados = new Set([
    ...usuariosSeleccionados,
    ...(usuarioSeleccionado ? [usuarioSeleccionado] : [])
  ].filter(Boolean));
  const trabajadores = usuariosDisponiblesPorGrupo(usuariosEmpresa, grupo);
  const supervisores = usuariosDisponiblesPorGrupo(usuariosEmpresa, "supervisor");
  const asesoresSheq = usuariosDisponiblesPorGrupo(usuariosEmpresa, "sheq");
  const trabajadoresGuardados = usuariosEmpresa.filter(item => idsSeleccionados.has(item.id));
  const supervisorGuardado = usuariosEmpresa.find(item => item.id === supervisorSeleccionado);
  const sheqGuardado = usuariosEmpresa.find(item => item.id === sheqSeleccionado);

  renderSelectoresTrabajadores(trabajadores, [...idsSeleccionados], trabajadoresGuardados, idsBloqueados);
  const cantidadOcupados = trabajadores.filter(item => idsBloqueados.has(item.id)).length;
  const ayuda = $("ayudaAsignacionUsuarios");
  if (ayuda) {
    ayuda.textContent = cantidadOcupados
      ? `${cantidadOcupados} trabajador(es) ya tiene(n) una asignación o ausencia en esta fecha y aparece(n) deshabilitado(s).`
      : permiteRepetidos ? "En capacitaciones puedes seleccionar trabajadores aunque tengan otra actividad el mismo día." : "Todos los trabajadores mostrados están disponibles en esta fecha.";
  }

  $("asignacionSupervisor").innerHTML = `<option value="">Sin supervisor asignado</option>${supervisores
    .map(item => opcionUsuario(item, item.id === supervisorSeleccionado, idsAusentes.has(item.id), idsAusentes.has(item.id) && item.id !== supervisorSeleccionado))
    .join("")}${supervisorGuardado && !supervisores.some(item => item.id === supervisorGuardado.id)
      ? opcionUsuario(supervisorGuardado, true, true)
      : ""}`;

  $("asignacionSheq").innerHTML = `<option value="">Sin asesor SHEQ asignado</option>${asesoresSheq
    .map(item => opcionUsuario(item, item.id === sheqSeleccionado))
    .join("")}${sheqGuardado && !asesoresSheq.some(item => item.id === sheqGuardado.id)
      ? opcionUsuario(sheqGuardado, true, true)
      : ""}`;
  actualizarResumenTrabajadores();
  actualizarAlertaSheqTrabajador();
}

async function cargarDocumentosSheq() {
  documentosSheq = [];
  vehiculosSheq = [];
  contratosSheq = [];
  sheqConsultaFallida = false;
  $("campoContratoSheq").hidden = !moduloActivo(empresa, "sheq");
  if (!PUEDE_EDITAR || !moduloActivo(empresa, "sheq")) return;
  try {
    const [documentosSnap, vehiculosSnap, contratosSnap] = await Promise.all([
      getDocs(query(collection(db, "sheqDocumentos"), ...filtrosAmbitoProgramacion())),
      getDocs(query(collection(db, "sheqVehiculos"), ...filtrosAmbitoProgramacion())),
      getDocs(query(collection(db, "sheqContratos"), ...filtrosAmbitoProgramacion()))
    ]);
    documentosSheq = documentosSnap.docs.map(item => ({ id: item.id, ...item.data() }));
    vehiculosSheq = vehiculosSnap.docs
      .map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => nombreVehiculo(a).localeCompare(nombreVehiculo(b), "es"));
    contratosSheq = contratosSnap.docs.map(item => ({ id: item.id, ...item.data() }));
    prepararContratoSheq();
    prepararSelectorVehiculos();
  } catch (error) {
    sheqConsultaFallida = true;
    console.warn("No se pudieron consultar los datos SHEQ para Programación:", error);
  }
}

async function cargarDatosOperativosProgramacion() {
  ausenciasEmpresa = [];
  inventarioProgramacion = [];
  historialProgramacion = [];
  const consultas = [];
  if (PUEDE_EDITAR) {
    consultas.push(
      getDocs(query(collection(db, "programacionAusencias"), ...filtrosAmbitoProgramacion()))
        .then(snap => { ausenciasEmpresa = snap.docs.map(item => ({ id: item.id, ...item.data() })); })
    );
    const filtrosInventario = [...filtrosAmbitoProgramacion()];
    consultas.push(
      getDocs(query(collection(db, "programacionHistorial"), ...filtrosAmbitoProgramacion()))
        .then(snap => { historialProgramacion = snap.docs.map(item => ({ id: item.id, ...item.data() })); }),
      getDocs(query(collection(db, "inventarioItems"), ...filtrosInventario))
        .then(snap => { inventarioProgramacion = snap.docs.map(item => ({ id: item.id, ...item.data() })); })
    );
  }
  await Promise.all(consultas.map(consulta => consulta.catch(error => {
    console.warn("No se pudo cargar un dato complementario de Programación:", error);
  })));
}

function prepararContratoSheq(id = "") {
  const select = $("asignacionContratoSheq");
  select.innerHTML = '<option value="">Sin faena seleccionada · revisión general</option>' + contratosSheq.map(c => `<option value="${escapar(c.id)}">${escapar(`${c.cliente || "Cliente"} · ${c.ubicacion || c.faena || c.nombre || "Contrato"}`)}</option>`).join("");
  if (id && !contratosSheq.some(c => c.id === id)) {
    const opcion = document.createElement("option"); opcion.value = id; opcion.textContent = "Faena anterior no disponible · no evaluable"; select.append(opcion);
  }
  select.value = id;
}

function actualizarAlertaSheqTrabajador() {
  const contenedor = $("alertaSheqProgramacion");
  if (!contenedor) return;
  contenedor.replaceChildren(); contenedor.hidden = true;
  if (!moduloActivo(empresa, "sheq")) return;
  const ids = [...new Set([...idsUsuariosSeleccionados(), $("asignacionSupervisor")?.value, $("asignacionSheq")?.value].filter(Boolean))];
  const vehiculo = vehiculosSheq.find(v => v.id === $("asignacionVehiculo")?.value);
  const contratoId = $("asignacionContratoSheq")?.value || "";
  const contrato = contratosSheq.find(c => c.id === contratoId);
  const fecha = $("asignacionFecha")?.value;
  const hoy = fecha ? new Date(`${fecha}T12:00:00`) : new Date();
  if (!ids.length && !vehiculo) return;
  const alertas = avisosSheqAsignacion({personas:ids.map(id => ({id,nombre:nombreUsuario(usuariosEmpresa.find(u => u.id === id) || {})})), vehiculo:vehiculo ? {id:vehiculo.id,nombre:nombreVehiculo(vehiculo)} : null, documentos:documentosSheq,contrato,hoy});
  const sinEvaluar = sheqConsultaFallida || (contratoId && !contrato);
  const faltanRequisitos = contrato && ((ids.length && !contrato.requisitosPersonal?.length) || (vehiculo && !contrato.requisitosVehiculos?.length));
  if (!sinEvaluar && !alertas.length && !faltanRequisitos) return;
  const critico = alertas.some(a => ["faltante","vencido"].includes(a.key));
  contenedor.className = `alerta-sheq-programacion ${critico ? "vencido" : "proximo"}`;
  const titulo = document.createElement("strong"); titulo.textContent = critico ? "Alerta SHEQ" : "Aviso SHEQ";
  const texto = document.createElement("span");
  const detalle = alertas.slice(0,6).map(a => `${a.nombre}: ${a.requisito} — ${a.texto}`).join("; ");
  texto.textContent = `${sinEvaluar ? "No se pudo comprobar la documentación de la faena. " : ""}${contrato ? "Requisitos de la faena seleccionada, evaluados para la fecha de asignación. " : "Revisión general de documentos registrados. "}${detalle}${alertas.length>6 ? ` y ${alertas.length-6} aviso(s) más` : ""}${faltanRequisitos ? " No hay requisitos definidos para algunas entidades seleccionadas." : ""} La asignación y la publicación pueden continuar.`;
  contenedor.append(titulo,texto); contenedor.hidden = false;
}

async function cargarSemana({ datosPrevios = null } = {}) {
  mostrarMensaje("Cargando programación...");
  const inicio = fechaISO(semanaInicio);
  const fin = fechaISO(sumarDias(semanaInicio, 6));

  let semanaGuardada = null;
  let asignacionesConsultadas = null;
  if (ES_TRABAJADOR_CON_SEMANA_PERSONAL) {
    // Una consulta autorizada puede estar vacía para un usuario nuevo.
    // No consultar borradores como alternativa a un rechazo de permisos.
    const publicaciones = await getDocs(query(
      collection(db, "programacionPublicadaUsuarios"),
      ...filtrosAmbitoProgramacion(),
      where("usuarioId", "==", usuario.uid),
      where("estado", "==", "publicada"),
      where("semanaInicio", "==", inicio),
      limit(1)
    ));
    semanaGuardada = publicaciones.docs[0]?.data() || null;
  } else if (PUEDE_VER_BORRADORES) {
    const [semanaSnap, asignacionesSnap] = await Promise.all([
      getDocs(query(collection(db, "programacionSemanas"),
        ...filtrosAmbitoProgramacion(), where("semanaInicio", "==", inicio), limit(1))),
      getDocs(query(collection(db, "programaciones"), ...filtrosAmbitoProgramacion())),
      cargarConfirmacionesSemana(inicio)
    ]);
    semanaGuardada = semanaSnap.docs[0]?.data() || null;
    asignacionesConsultadas = asignacionesSnap.docs.map(item => ({ id: item.id, ...item.data() }));
  } else {
    const semanaSnap = await getDocs(query(collection(db, "programacionSemanas"),
      ...filtrosAmbitoProgramacion(), where("semanaInicio", "==", inicio),
      where("estado", "==", "publicada")));
    semanaGuardada = semanaSnap.docs.length ? {
      estado: "publicada",
      snapshotPublicado: semanaSnap.docs.flatMap(item => item.data().snapshotPublicado || item.data().asignaciones || []),
      turnosEmergenciaIds: semanaSnap.docs.flatMap(item => item.data().turnosEmergenciaIds || [])
    } : null;
  }
  if (datosPrevios) {
    const cargas = await datosPrevios;
    const fallida = cargas.find(carga => carga.status === "rejected");
    if (fallida) throw fallida.reason;
    actualizarSelectoresAsignacion();
  }
  estadoSemanaActual = semanaGuardada?.estado || "borrador";
  turnosEmergenciaSemana = new Set(
    Array.isArray(semanaGuardada?.turnosEmergenciaIds)
      ? semanaGuardada.turnosEmergenciaIds
      : []
  );
  actualizarEncabezadoSemana();

  if (!PUEDE_VER_BORRADORES && estadoSemanaActual !== "publicada") {
    asignacionesSemana = [];
    mostrarMensaje(ES_TRABAJADOR_CON_SEMANA_PERSONAL
      ? "Todavía no tienes una programación publicada para esta semana. Si acabas de incorporarte, consulta al planificador."
      : "La programación de esta semana todavía no ha sido publicada.");
    $("resumenProgramacion").textContent = "Programación pendiente de publicación";
    const confirmacion = $("confirmacionProgramacion");
    if (confirmacion) {
      confirmacion.hidden = true;
      confirmacion.innerHTML = "";
    }
    const cobertura = $("resumenCoberturaProgramacion");
    if (cobertura) {
      cobertura.hidden = true;
      cobertura.innerHTML = "";
    }
    return;
  }

  if (PUEDE_VER_BORRADORES) {
    asignacionesEmpresa = asignacionesConsultadas;
  } else {
    asignacionesEmpresa = Array.isArray(semanaGuardada?.asignaciones)
      ? semanaGuardada.asignaciones
      : Array.isArray(semanaGuardada?.snapshotPublicado) ? semanaGuardada.snapshotPublicado : [];
  }
  asignacionesEmpresa.sort((a, b) => `${a.fecha}_${a.cliente || ""}`.localeCompare(`${b.fecha}_${b.cliente || ""}`));
  asignacionesSemana = asignacionesEmpresa.filter(item => item.fecha >= inicio && item.fecha <= fin);
  if (!PUEDE_VER_BORRADORES) await cargarConfirmacionesSemana(inicio);
  renderCuadro();
}

async function cargarConfirmacionesSemana(inicio) {
  confirmacionSemanaActual = null;
  confirmacionesSemana = [];
  try {
    if (ES_TRABAJADOR_CON_SEMANA_PERSONAL) {
      const snap = await getDocs(query(
        collection(db, "programacionConfirmaciones"),
        ...filtrosAmbitoProgramacion(),
        where("usuarioId", "==", usuario.uid),
        where("semanaInicio", "==", inicio)
      ));
      const registro = snap.docs[0];
      if (registro) {
        confirmacionSemanaActual = { id: registro.id, ...registro.data() };
        confirmacionesSemana = [confirmacionSemanaActual];
      }
    } else if (PUEDE_EDITAR) {
      const snap = await getDocs(query(collection(db, "programacionConfirmaciones"), ...filtrosAmbitoProgramacion()));
      confirmacionesSemana = snap.docs.map(item => ({ id: item.id, ...item.data() })).filter(item => item.semanaInicio === inicio);
    }
  } catch (error) {
    console.warn("No fue posible cargar las confirmaciones de Programación:", error);
  }
}

function marcarSemanaBorrador(batch, inicio) {
  batch.set(doc(db, "programacionSemanas", `${empresaId}_${usuario.sucursalId}_${inicio}`), {
    empresaId,
    sucursalId: usuario.sucursalId,
    semanaInicio: inicio,
    estado: "borrador",
    actualizadoPor: usuario.uid,
    fechaActualizacion: serverTimestamp()
  }, { merge: true });
}

function registrarHistorialAsignacion(batch, accion, asignacionId, datos = {}) {
  const referencia = doc(collection(db, "programacionHistorial"));
  const participantes = [...new Set([...(datos.usuarioIds || []), ...(datos.supervisorIds || []), ...(datos.sheqIds || [])])]
    .map(id => usuariosEmpresa.find(item => item.id === id))
    .filter(Boolean)
    .map(nombreUsuario);
  batch.set(referencia, {
    empresaId,
    sucursalId: usuario.sucursalId || "",
    semanaInicio: datos.semanaInicio || fechaISO(semanaInicio),
    asignacionId,
    accion,
    fechaActividad: datos.fecha || "",
    cliente: datos.cliente || "",
    participantes,
    ordenesServicio: (datos.ordenesServicio || []).map(item => item.numero).filter(Boolean),
    realizadoPor: usuario.uid,
    realizadoPorNombre: usuario.nombreCompleto || usuario.nombre || usuario.email || "Usuario",
    fechaCreacion: serverTimestamp()
  });
}

function actualizarEncabezadoSemana() {
  const termino = sumarDias(semanaInicio, 6);
  $("tituloSemana").textContent = `Semana ${numeroSemana(semanaInicio)}`;
  $("rangoSemana").textContent = `${fechaCorta(semanaInicio)} – ${fechaCorta(termino)} ${termino.getFullYear()}`;
  $("estadoSemana").textContent = estadoSemanaActual === "publicada" ? "Publicada" : PUEDE_VER_BORRADORES ? "Borrador" : "Sin publicar";
  $("estadoSemana").className = `estado-semana ${estadoSemanaActual}`;
  $("btnPublicarSemana").textContent = estadoSemanaActual === "publicada" ? "Actualizar publicación" : "Publicar semana";
}

function mostrarMensaje(texto) {
  $("mensajeProgramacion").textContent = texto;
  $("mensajeProgramacion").style.display = "block";
  $("programacionCuadro").innerHTML = "";
}

function asignacionesCelda(fecha, usuarioId) {
  return asignacionesSemana.filter(item =>
    item.fecha === fecha &&
    (grupoActivo === "mi-semana"
      ? item.usuarioIds?.includes(usuarioId) || item.supervisorIds?.includes(usuarioId) || item.sheqIds?.includes(usuarioId)
      : grupoActivo === "supervisor"
      ? item.supervisorIds?.includes(usuarioId) || (item.grupo === "supervisor" && item.usuarioIds?.includes(usuarioId))
      : grupoActivo === "sheq"
        ? item.sheqIds?.includes(usuarioId) || (item.grupo === "sheq" && item.usuarioIds?.includes(usuarioId))
        : item.usuarioIds?.includes(usuarioId)) &&
    puedeVerAsignacion(item)
  );
}

function nombresCompanerosAsignacion(asignacion, personaId) {
  const participantes = [
    ...(asignacion.usuarioIds || []).map(id => ({ id, rol: "Técnico" })),
    ...(asignacion.supervisorIds || []).map(id => ({ id, rol: "Supervisor" })),
    ...(asignacion.sheqIds || []).map(id => ({ id, rol: "SHEQ" }))
  ];
  const vistos = new Set();
  return participantes
    .filter(item => item.id && item.id !== personaId && !vistos.has(item.id) && vistos.add(item.id))
    .map(item => {
      const perfil = usuariosEmpresa.find(usuarioEmpresa => usuarioEmpresa.id === item.id);
      return perfil ? `${nombreUsuario(perfil)} (${item.rol})` : "";
    })
    .filter(Boolean);
}

function renderBloque(asignacion, personaId = "") {
  const ordenes = ordenesServicioAsignacion(asignacion).filter(item => item.numero || item.equipo || item.actividad || item.observacion);
  const vehiculo = vehiculosSheq.find(item => item.id === asignacion.vehiculoId);
  const companeros = nombresCompanerosAsignacion(asignacion, personaId);
  const filas = [
    ["Cliente", asignacion.cliente],
    ["Modalidad", [asignacion.contrato ? "Contrato" : "", asignacion.fixPrice ? "Fix Price" : ""].filter(Boolean).join(" · ")],
    ["Vehículo", asignacion.vehiculoNombre || (vehiculo ? nombreVehiculo(vehiculo) : "")],
    ["Trabaja con", companeros.join(" · ")],
    ["Indicación", asignacion.observaciones]
  ].filter(([, valor]) => valor);
  return `
    <article class="bloque-asignacion ${escapar(asignacion.tipo || "terreno")}" data-asignacion-id="${escapar(asignacion.id)}"${PUEDE_EDITAR ? ' tabindex="0"' : ""}>
      ${filas.map(([etiqueta, valor]) => `<div class="asignacion-dato${etiqueta === "Trabaja con" ? " asignacion-equipo" : ""}"><strong>${etiqueta}</strong><span>${escapar(valor)}</span></div>`).join("")}
      ${ordenes.length ? `<div class="asignacion-os-lista">${ordenes.map(item => `<div class="asignacion-os-item${item.cerrada ? " os-cerrada" : ""}"><strong>OS</strong><span>${escapar([item.numero, item.equipo, item.actividad, item.observacion ? `Obs: ${item.observacion}` : ""].filter(Boolean).join(" · "))}${item.cerrada ? ' · <b class="indicacion-cerrar-os">Cerrar OS</b>' : ""}</span></div>`).join("")}</div>` : ""}
    </article>
  `;
}

function renderCuadro() {
  const personas = usuariosVisibles();
  const cuadro = $("programacionCuadro");
  $("mensajeProgramacion").style.display = "none";

  if (!personas.length) {
    mostrarMensaje(grupoActivo === "mi-semana" ? "Tu usuario no está disponible en esta empresa." : "No hay trabajadores en este grupo. Puedes asignarlos desde Nueva asignación.");
    $("resumenProgramacion").textContent = "0 personas · 0 asignaciones";
    return;
  }

  const esVistaPersonal = grupoActivo === "mi-semana" && personas.length === 1;
  cuadro.classList.toggle("vista-personal", esVistaPersonal);
  cuadro.closest(".programacion-tabla-wrap")?.classList.toggle("vista-personal", esVistaPersonal);
  cuadro.style.gridTemplateColumns = esVistaPersonal
    ? "96px minmax(0, 1fr)"
    : `118px repeat(${personas.length}, minmax(185px, 1fr))`;
  let html = `<div class="programacion-celda encabezado"><strong>Equipo</strong><small>Semana ${numeroSemana(semanaInicio)}</small></div>`;

  personas.forEach(persona => {
    const permiteTurnoEmergencia = ["tecnico", "supervisor"].includes(grupoUsuario(persona));
    const estaDeEmergencia = permiteTurnoEmergencia && turnosEmergenciaSemana.has(persona.id);
    const claseEmergencia = estaDeEmergencia ? " turno-emergencia-activo" : "";
    html += `<div class="programacion-celda encabezado encabezado-persona${claseEmergencia}"><div class="encabezado-persona-nombre"><strong>${escapar(nombreUsuario(persona))}</strong>${permiteTurnoEmergencia && PUEDE_EDITAR ? `<button type="button" class="turno-emergencia-switch${estaDeEmergencia ? " activo" : ""}" data-turno-emergencia-id="${escapar(persona.id)}" role="switch" aria-checked="${estaDeEmergencia}" aria-label="${estaDeEmergencia ? "Desactivar" : "Activar"} turno de emergencia de ${escapar(nombreUsuario(persona))}" title="Cambiar turno de emergencia"><span aria-hidden="true"></span><b>${estaDeEmergencia ? "ON" : "OFF"}</b></button>` : ""}</div><small>${escapar(etiquetaRol(persona))}${estaDeEmergencia ? " · Turno de emergencia" : ""}</small></div>`;
  });

  DIAS.forEach((nombreDia, indice) => {
    const fecha = sumarDias(semanaInicio, indice);
    const iso = fechaISO(fecha);
    html += `<div class="programacion-celda programacion-dia"><strong>${nombreDia}</strong><span>${fechaCorta(fecha)}</span></div>`;

    personas.forEach(persona => {
      const bloques = asignacionesCelda(iso, persona.id);
      const ausencia = usuarioAusenteEnFecha(persona.id, iso);
      const claseEmergencia = turnosEmergenciaSemana.has(persona.id) && ["tecnico", "supervisor"].includes(grupoUsuario(persona))
        ? " turno-emergencia-activo"
        : "";
      const resumenAusencia = ausencia
        ? `${PUEDE_EDITAR ? `<button type="button" class="ausencia-programacion-badge" data-ausencia-id="${escapar(ausencia.id)}" aria-label="Editar ${escapar(ausencia.tipo || "ausencia")} de ${escapar(nombreUsuario(persona))}">` : '<div class="ausencia-programacion-badge">'}<strong>${escapar(ausencia.tipo || "Ausencia")}</strong>${ausencia.observacion ? `<span>${escapar(ausencia.observacion)}</span>` : ""}${PUEDE_EDITAR ? "</button>" : "</div>"}`
        : "";
      html += `<div class="programacion-celda${claseEmergencia}${ausencia ? " persona-ausente" : ""}">${resumenAusencia}${bloques.length ? bloques.map(asignacion => renderBloque(asignacion, persona.id)).join("") : ausencia ? "" : '<div class="celda-vacia">Sin asignación</div>'}</div>`;
    });
  });

  cuadro.innerHTML = html;
  if (PUEDE_EDITAR) cuadro.querySelectorAll("[data-asignacion-id]").forEach(elemento => {
    const abrir = () => abrirAsignacion(elemento.dataset.asignacionId);
    elemento.addEventListener("click", abrir);
    elemento.addEventListener("keydown", evento => {
      if (evento.key === "Enter" || evento.key === " ") abrir();
    });
  });
  if (PUEDE_EDITAR) cuadro.querySelectorAll("[data-turno-emergencia-id]").forEach(boton => {
    boton.addEventListener("click", () => cambiarTurnoEmergencia(boton.dataset.turnoEmergenciaId));
  });
  if (PUEDE_EDITAR) cuadro.querySelectorAll("[data-ausencia-id]").forEach(boton => {
    boton.addEventListener("click", () => abrirEdicionAusenciaProgramacion(boton.dataset.ausenciaId));
  });

  const asignacionesVisibles = asignacionesSemana.filter(puedeVerAsignacion);
  $("resumenProgramacion").textContent = `${personas.length} persona(s) · ${asignacionesVisibles.length} asignación(es)`;
  renderResumenCobertura();
  renderConfirmacionProgramacion();
}

function renderResumenCobertura() {
  const contenedor = $("resumenCoberturaProgramacion");
  if (!contenedor) return;
  if (!PUEDE_VER_PROGRAMACION_COMPLETA) {
    contenedor.innerHTML = "";
    contenedor.hidden = true;
    return;
  }
  const personas = usuariosEmpresa.filter(item => item.activo !== false && ["tecnico", "supervisor"].includes(grupoUsuario(item)));
  const idsPorAsignacion = item => new Set([...(item.usuarioIds || []), ...(item.supervisorIds || [])]);
  const sinProgramacion = personas.filter(persona => !asignacionesSemana.some(item => idsPorAsignacion(item).has(persona.id))).length;
  const ausentes = personas.filter(persona => ausenciasEmpresa.some(item => item.usuarioId === persona.id && item.fechaInicio <= fechaISO(sumarDias(semanaInicio, 6)) && item.fechaTermino >= fechaISO(semanaInicio))).length;
  const participantes = new Set(asignacionesSemana.flatMap(item => [...(item.usuarioIds || []), ...(item.supervisorIds || [])]));
  const confirmados = new Set(confirmacionesSemana.map(item => item.usuarioId)).size;
  contenedor.hidden = false;
  contenedor.innerHTML = `
    <article><span>Sin programación</span><strong>${sinProgramacion}</strong></article>
    <article><span>Ausentes esta semana</span><strong>${ausentes}</strong></article>
    <article><span>Lecturas confirmadas</span><strong>${confirmados}/${participantes.size}</strong></article>`;
}

function renderConfirmacionProgramacion() {
  const contenedor = $("confirmacionProgramacion");
  if (!contenedor) return;
  if (!ES_TRABAJADOR_CON_SEMANA_PERSONAL) {
    contenedor.hidden = true;
    return;
  }
  const publicada = estadoSemanaActual === "publicada";
  contenedor.hidden = false;
  contenedor.className = `confirmacion-programacion${confirmacionSemanaActual ? " confirmada" : ""}`;
  contenedor.innerHTML = confirmacionSemanaActual
    ? `<div><strong>Programación revisada</strong><span>Confirmaste que revisaste esta semana.</span></div><span class="confirmacion-ok">✓ Confirmada</span>`
    : `<div><strong>${publicada ? "Confirma tu programación" : "Programación en borrador"}</strong><span>${publicada ? "Indica que revisaste las actividades publicadas para esta semana." : "Podrás confirmar la revisión cuando la semana sea publicada."}</span></div><button type="button" id="btnConfirmarProgramacion" class="btn-primary">Confirmar revisión</button>`;
  $("btnConfirmarProgramacion")?.addEventListener("click", confirmarRevisionProgramacion);
}

async function confirmarRevisionProgramacion() {
  if (!ES_TRABAJADOR_CON_SEMANA_PERSONAL) return;
  if (estadoSemanaActual !== "publicada") {
    if (window.OverTrackUI?.mostrarMensaje) {
      await window.OverTrackUI.mostrarMensaje({
        titulo: "Programación en borrador",
        mensaje: "Todavía no puedes confirmar la revisión. Espera a que el Planificador publique esta semana.",
        tipo: "advertencia"
      });
    } else {
      alert("Todavía no puedes confirmar la revisión. Espera a que el Planificador publique esta semana.");
    }
    return;
  }
  const inicio = fechaISO(semanaInicio);
  const referencia = doc(db, "programacionConfirmaciones", confirmacionSemanaActual?.id || `${empresaId}_${usuario.sucursalId}_${inicio}_${usuario.uid}`);
  const boton = $("btnConfirmarProgramacion");
  if (boton) {
    boton.disabled = true;
    boton.textContent = "Confirmando...";
  }
  try {
    await setDoc(referencia, {
      empresaId,
      sucursalId: usuario.sucursalId || "",
      semanaInicio: inicio,
      usuarioId: usuario.uid,
      usuarioNombre: usuario.nombreCompleto || usuario.nombre || usuario.email || "Usuario",
      fechaConfirmacion: serverTimestamp()
    });
    confirmacionSemanaActual = { usuarioId: usuario.uid, semanaInicio: inicio };
    confirmacionesSemana = [confirmacionSemanaActual];
    renderConfirmacionProgramacion();
    if (window.OverTrackUI?.mostrarMensaje) {
      await window.OverTrackUI.mostrarMensaje({
        titulo: "Revisión confirmada",
        mensaje: `Confirmaste correctamente la programación de la semana ${numeroSemana(semanaInicio)}.`,
        tipo: "exito"
      });
    } else {
      alert("La revisión de tu programación fue confirmada correctamente.");
    }
  } catch (error) {
    console.error("No fue posible confirmar la programación:", error);
    alert("No fue posible confirmar la revisión. Intenta nuevamente.");
    if (boton?.isConnected) {
      boton.disabled = false;
      boton.textContent = "Confirmar revisión";
    }
  }
}

async function cambiarTurnoEmergencia(usuarioId) {
  if (!PUEDE_EDITAR || !usuarioId) return;
  const perfil = usuariosEmpresa.find(item => item.id === usuarioId);
  if (!perfil || !["tecnico", "supervisor"].includes(grupoUsuario(perfil))) return;

  const nuevosTurnos = new Set(turnosEmergenciaSemana);
  if (nuevosTurnos.has(usuarioId)) nuevosTurnos.delete(usuarioId);
  else nuevosTurnos.add(usuarioId);

  const inicio = fechaISO(semanaInicio);
  try {
    await setDoc(doc(db, "programacionSemanas", `${empresaId}_${usuario.sucursalId}_${inicio}`), {
      empresaId,
      sucursalId: usuario.sucursalId,
      semanaInicio: inicio,
      estado: estadoSemanaActual,
      turnosEmergenciaIds: [...nuevosTurnos],
      actualizadoPor: usuario.uid,
      fechaActualizacion: serverTimestamp()
    }, { merge: true });
    turnosEmergenciaSemana = nuevosTurnos;
    renderCuadro();
  } catch (error) {
    console.error("No fue posible actualizar el turno de emergencia:", error);
    alert(error?.message || "No fue posible actualizar el turno de emergencia.");
  }
}

function abrirModal(id) {
  const modal = $(id);
  modal.classList.add("abierto");
  modal.setAttribute("aria-hidden", "false");
}

function cerrarModal(id) {
  const modal = $(id);
  modal.classList.remove("abierto");
  modal.setAttribute("aria-hidden", "true");
}

function limpiarFormulario() {
  $("formAsignacion").reset();
  prepararContratoSheq();
  $("asignacionId").value = "";
  $("asignacionFecha").value = fechaISO(semanaInicio);
  $("asignacionGrupo").value = grupoActivo === "mi-semana" ? "tecnico" : grupoActivo;
  actualizarSelectoresAsignacion();
  renderOrdenesServicio();
  prepararSelectorVehiculos();
  $("tituloModalAsignacion").textContent = "Nueva asignación";
  $("btnEliminarAsignacion").style.display = "none";
  actualizarAlertaSheqTrabajador();
}

function abrirNuevaAsignacion() {
  limpiarFormulario();
  if (grupoActivo === "mi-semana") {
    $("asignacionUsuarios").value = usuario.uid;
    actualizarResumenTrabajadores();
    actualizarAlertaSheqTrabajador();
  }
  abrirModal("modalAsignacion");
}

function abrirAsignacion(id) {
  const asignacion = asignacionesSemana.find(item => item.id === id);
  if (!asignacion) return;

  if (!PUEDE_EDITAR) {
    alert(`${asignacion.cliente || "Asignación"}\n${asignacion.actividad || ""}`);
    return;
  }

  $("asignacionId").value = asignacion.id;
  $("asignacionFecha").value = asignacion.fecha || "";
  $("asignacionGrupo").value = asignacion.grupo || "tecnico";
  $("asignacionTipo").value = asignacion.tipo || "terreno";
  actualizarSelectoresAsignacion({
    usuariosSeleccionados: asignacion.usuarioIds || [],
    supervisorSeleccionado: asignacion.supervisorIds?.[0] || "",
    sheqSeleccionado: asignacion.sheqIds?.[0] || ""
  });
  prepararContratoSheq(asignacion.sheqContratoId || "");
  $("asignacionCliente").value = asignacion.cliente || "";
  $("asignacionContrato").checked = asignacion.contrato === true;
  $("asignacionFixPrice").checked = asignacion.fixPrice === true;
  renderOrdenesServicio(ordenesServicioAsignacion(asignacion));
  prepararSelectorVehiculos(asignacion.vehiculoId || "");
  $("asignacionObservaciones").value = asignacion.observaciones || "";
  actualizarAlertaSheqTrabajador();
  $("tituloModalAsignacion").textContent = "Editar asignación";
  $("btnEliminarAsignacion").style.display = "";
  abrirModal("modalAsignacion");
}

async function guardarAsignacion(evento) {
  evento.preventDefault();
  if (!PUEDE_EDITAR) return;
  if (!usuario.sucursalId) {
    alert("Tu cuenta necesita una sucursal asignada para guardar la programación.");
    return;
  }

  const usuarioIds = idsUsuariosSeleccionados();
  const supervisorId = $("asignacionSupervisor").value;
  const sheqId = $("asignacionSheq").value;
  if (!usuarioIds.length && !supervisorId && !sheqId) {
    alert("Selecciona al menos un trabajador, supervisor o asesor SHEQ.");
    return;
  }

  const fecha = $("asignacionFecha").value;
  const participantesSeleccionados = [
    ...usuarioIds.map(id => ({ id, rol: "Técnico" })),
    ...(supervisorId ? [{ id: supervisorId, rol: "Supervisor" }] : []),
    ...(sheqId ? [{ id: sheqId, rol: "SHEQ" }] : [])
  ];
  const idsParticipantesSeleccionados = new Set(participantesSeleccionados.map(item => item.id));
  const participantesAusentes = participantesSeleccionados.filter(item => usuarioAusenteEnFecha(item.id, fecha));
  if (participantesAusentes.length) {
    const nombres = participantesAusentes.map(item => {
      const perfil = usuariosEmpresa.find(usuarioEmpresa => usuarioEmpresa.id === item.id);
      const ausencia = usuarioAusenteEnFecha(item.id, fecha);
      return `${nombreUsuario(perfil || {})} (${ausencia?.tipo || "Ausencia"})`;
    }).join(", ");
    alert(`No se puede guardar la asignación porque hay personal no disponible: ${nombres}.`);
    return;
  }
  const idsConConflicto = new Set();
  asignacionesEmpresa.forEach(item => {
    if (item.id === $("asignacionId").value || item.fecha !== fecha) return;
    const idsAsignados = [
      ...(item.usuarioIds || []),
      ...(item.supervisorIds || []),
      ...(item.sheqIds || [])
    ];
    idsAsignados.forEach(id => {
      if (idsParticipantesSeleccionados.has(id)) idsConConflicto.add(id);
    });
  });

  if (idsConConflicto.size && $("asignacionTipo").value !== "capacitacion") {
    const personasConConflicto = participantesSeleccionados
      .filter((item, indice, lista) => idsConConflicto.has(item.id) && lista.findIndex(otro => otro.id === item.id) === indice)
      .map(item => {
        const perfil = usuariosEmpresa.find(usuarioEmpresa => usuarioEmpresa.id === item.id);
        return `${nombreUsuario(perfil || {})} (${item.rol})`;
      });
    const nombresConConflicto = personasConConflicto
      .join(", ");
    const mensajeConflicto = idsConConflicto.size === 1
      ? `${nombresConConflicto || "La persona seleccionada"} ya tiene otra asignación durante este día. Puedes volver al formulario o guardar ambas actividades.`
      : `${nombresConConflicto || "Algunas personas seleccionadas"} ya tienen otra asignación durante este día. Puedes volver al formulario o guardar ambas actividades.`;
    const continuar = window.OverTrackUI?.confirmarAccion
      ? await window.OverTrackUI.confirmarAccion({
          titulo: "Asignación existente",
          mensaje: mensajeConflicto,
          tipo: "advertencia",
          textoConfirmar: "Guardar de todas formas",
          textoCancelar: "Volver al formulario"
        })
      : confirm(`${mensajeConflicto} ¿Deseas guardar de todas formas?`);
    if (!continuar) return;
  }

  const ordenesServicio = ordenesServicioFormulario();
  const vehiculoId = $("asignacionVehiculo").value;
  const vehiculo = vehiculosSheq.find(item => item.id === vehiculoId);
  const datos = {
    empresaId,
    sucursalId: usuario.sucursalId,
    semanaInicio: fechaISO(obtenerLunes(new Date(`${fecha}T12:00:00`))),
    fecha,
    grupo: $("asignacionGrupo").value,
    usuarioIds,
    supervisorIds: supervisorId ? [supervisorId] : [],
    sheqIds: sheqId ? [sheqId] : [],
    tipo: $("asignacionTipo").value,
    cliente: $("asignacionCliente").value.trim(),
    sheqContratoId: $("asignacionContratoSheq").value,
    contrato: $("asignacionContrato").checked,
    fixPrice: $("asignacionFixPrice").checked,
    actividad: ordenesServicio[0]?.actividad || "",
    ordenesServicio,
    ot: ordenesServicio[0]?.numero || "",
    equipo: ordenesServicio[0]?.equipo || "",
    vehiculoId,
    vehiculoNombre: vehiculo ? nombreVehiculo(vehiculo) : "",
    observaciones: $("asignacionObservaciones").value.trim(),
    actualizadoPor: usuario.uid,
    fechaActualizacion: serverTimestamp()
  };

  const boton = $("btnGuardarAsignacion");
  boton.disabled = true;
  boton.textContent = "Guardando...";

  try {
    const id = $("asignacionId").value;
    const batch = writeBatch(db);
    const asignacionAnterior = id ? asignacionesSemana.find(item => item.id === id) : null;
    const referenciaAsignacion = id ? doc(db, "programaciones", id) : doc(collection(db, "programaciones"));
    if (id) {
      batch.update(referenciaAsignacion, datos);
    } else {
      batch.set(referenciaAsignacion, {
        ...datos,
        creadoPor: usuario.uid,
        fechaCreacion: serverTimestamp()
      });
    }
    registrarHistorialAsignacion(batch, id ? "Asignación modificada" : "Asignación creada", referenciaAsignacion.id, datos);
    marcarSemanaBorrador(batch, datos.semanaInicio);
    if (asignacionAnterior?.semanaInicio && asignacionAnterior.semanaInicio !== datos.semanaInicio) {
      marcarSemanaBorrador(batch, asignacionAnterior.semanaInicio);
    }
    await batch.commit();
    await cargarDatosOperativosProgramacion();
    cerrarModal("modalAsignacion");
    await cargarSemana();
  } catch (error) {
    console.error("No fue posible guardar la asignación:", error);
    alert(error?.code === "permission-denied"
      ? "No fue posible guardar. Comprueba que tu cuenta y los participantes pertenezcan a la sucursal de esta programación."
      : "No fue posible guardar la asignación. Intenta nuevamente; si continúa, revisa el detalle en la consola.");
  } finally {
    boton.disabled = false;
    boton.textContent = "Guardar asignación";
  }
}

async function eliminarAsignacion() {
  const id = $("asignacionId").value;
  if (!id || !PUEDE_EDITAR || !confirm("¿Eliminar esta asignación?")) return;

  try {
    const asignacion = asignacionesSemana.find(item => item.id === id);
    const batch = writeBatch(db);
    batch.delete(doc(db, "programaciones", id));
    registrarHistorialAsignacion(batch, "Asignación eliminada", id, asignacion || {});
    marcarSemanaBorrador(batch, asignacion?.semanaInicio || fechaISO(semanaInicio));
    await batch.commit();
    await cargarDatosOperativosProgramacion();
    cerrarModal("modalAsignacion");
    await cargarSemana();
  } catch (error) {
    console.error("No fue posible eliminar la asignación:", error);
    alert("No fue posible eliminar la asignación.");
  }
}

async function publicarSemana() {
  if (!PUEDE_EDITAR) return;
  if (!asignacionesSemana.length) {
    alert("Agrega al menos una asignación antes de publicar.");
    return;
  }

  const mensajePublicacion = empresa?.envioCorreosProgramacion === true
    ? "¿Publicar esta semana? La primera publicación enviará la programación completa; las siguientes notificarán solo los cambios a las personas afectadas."
    : "¿Publicar esta semana en modo de prueba? La programación quedará visible, pero no se enviarán correos.";
  if (!confirm(mensajePublicacion)) return;

  const inicio = fechaISO(semanaInicio);
  const boton = $("btnPublicarSemana");
  boton.disabled = true;
  boton.textContent = "Publicando...";
  try {
    const respuesta = await publicarProgramacionSegura({ empresaId, semanaInicio: inicio });
    const resultado = respuesta.data || {};
    estadoSemanaActual = "publicada";
    actualizarEncabezadoSemana();
    const resumen = resultado.modoPrueba
      ? `Semana publicada en modo de prueba. Se detectaron ${resultado.cambios || 0} cambio(s) para ${resultado.destinatariosPotenciales || 0} usuario(s), pero no se enviaron correos.`
      : resultado.primeraPublicacion
        ? `Programación completa preparada para ${resultado.destinatarios || 0} destinatario(s).`
        : resultado.cambios
          ? `${resultado.cambios} cambio(s) preparado(s) para ${resultado.destinatarios || 0} destinatario(s).`
          : "Semana publicada sin cambios que notificar.";
    alert(`${resumen}${resultado.sinCorreo ? ` ${resultado.sinCorreo} usuario(s) no tiene(n) un correo válido.` : ""}`);
  } catch (error) {
    console.error("No fue posible publicar la semana:", error);
    alert(error?.message || "No fue posible publicar la semana.");
  } finally {
    boton.disabled = false;
    actualizarEncabezadoSemana();
  }
}

function idsPersonaPorGrupo(asignacion, grupo) {
  if (grupo === "supervisor") return [...new Set([...(asignacion.supervisorIds || []), ...(asignacion.grupo === "supervisor" ? asignacion.usuarioIds || [] : [])])];
  if (grupo === "sheq") return [
    ...(asignacion.grupo === "sheq" ? (asignacion.usuarioIds || []) : []),
    ...(asignacion.sheqIds || [])
  ];
  return asignacion.grupo === "tecnico" ? (asignacion.usuarioIds || []) : [];
}

function personasVistaCorreo(grupo) {
  const idsConAsignacion = new Set(asignacionesSemana.flatMap(item => idsPersonaPorGrupo(item, grupo)));
  return usuariosEmpresa.filter(item =>
    (item.activo !== false && grupoUsuario(item) === grupo) || idsConAsignacion.has(item.id)
  );
}

function detalleOperacionalCorreo(asignacion) {
  const detalles = ordenesServicioAsignacion(asignacion)
    .filter(item => item.numero || item.equipo || item.actividad || item.observacion)
    .map(item => `OS ${[item.numero, item.equipo, item.actividad, item.observacion ? `Obs: ${item.observacion}` : ""].filter(Boolean).join(" · ")}${item.cerrada ? " · Cerrar OS" : ""}`);
  const modalidad = [asignacion.contrato ? "Contrato" : "", asignacion.fixPrice ? "Fix Price" : ""].filter(Boolean).join(" · ");
  if (modalidad) detalles.unshift(`Modalidad ${modalidad}`);
  if (asignacion.vehiculoNombre) detalles.push(`Vehículo ${asignacion.vehiculoNombre}`);
  return detalles.map(item => `<br>${escapar(item)}`).join("");
}

function companerosAsignacionCorreo(asignacion, destinatarioId) {
  const participantes = [
    ...(asignacion.usuarioIds || []).map(id => ({ id, rol: "Técnico" })),
    ...(asignacion.supervisorIds || []).map(id => ({ id, rol: "Supervisor" })),
    ...(asignacion.sheqIds || []).map(id => ({ id, rol: "SHEQ" }))
  ];
  const vistos = new Set();
  const companeros = participantes
    .filter(item => item.id !== destinatarioId && !vistos.has(item.id) && vistos.add(item.id))
    .map(item => {
      const perfil = usuariosEmpresa.find(usuarioEmpresa => usuarioEmpresa.id === item.id);
      return `${nombreUsuario(perfil || {})} (${item.rol})`;
    });
  return companeros.length
    ? `<br><strong>Trabajará con:</strong> ${escapar(companeros.join(", "))}`
    : "";
}

function renderVistaCorreo(grupo = "tecnico", personaId = "") {
  const grupos = [
    ["tecnico", "Técnicos"],
    ["supervisor", "Supervisores"],
    ["sheq", "SHEQ"]
  ];
  const personas = personasVistaCorreo(grupo);
  const persona = personas.find(item => item.id === personaId) || personas[0] || null;
  const personaDeEmergencia = Boolean(
    persona &&
    ["tecnico", "supervisor"].includes(grupoUsuario(persona)) &&
    turnosEmergenciaSemana.has(persona.id)
  );
  const agendaSemanal = persona ? DIAS.map((nombreDia, indice) => {
    const fecha = sumarDias(semanaInicio, indice);
    const iso = fechaISO(fecha);
    return {
      nombreDia,
      fecha,
      ausencia: usuarioAusenteEnFecha(persona.id, iso),
      asignaciones: asignacionesSemana.filter(item => item.fecha === iso && idsPersonaPorGrupo(item, grupo).includes(persona.id))
    };
  }) : [];

  $("vistaCorreoContenido").innerHTML = `
    <div class="correo-navegacion" role="tablist" aria-label="Grupos de programación">
      ${grupos.map(([valor, etiqueta]) => `<button type="button" class="${valor === grupo ? "active" : ""}" data-correo-grupo="${valor}">${etiqueta}</button>`).join("")}
    </div>
    ${personas.length ? `
      <div class="correo-personas" role="tablist" aria-label="Personas del grupo">
        ${personas.map(item => `<button type="button" class="${item.id === persona?.id ? "active" : ""}${turnosEmergenciaSemana.has(item.id) && ["tecnico", "supervisor"].includes(grupoUsuario(item)) ? " en-emergencia" : ""}" data-correo-persona="${escapar(item.id)}">${escapar(nombreUsuario(item))}${turnosEmergenciaSemana.has(item.id) && ["tecnico", "supervisor"].includes(grupoUsuario(item)) ? " · Emergencia" : ""}</button>`).join("")}
      </div>
      <div class="correo-programacion-individual${personaDeEmergencia ? " correo-turno-emergencia" : ""}">
        <div class="correo-encabezado${personaDeEmergencia ? " emergencia" : ""}"><div class="correo-titulo-linea"><h3>Programación individual · Semana ${numeroSemana(semanaInicio)}</h3>${personaDeEmergencia ? '<span class="correo-emergencia-badge">Turno de emergencia</span>' : ""}</div><p>${escapar(nombreUsuario(persona))} · ${escapar(etiquetaRol(persona))} · ${escapar(empresa?.nombre || "Empresa")}</p>${personaDeEmergencia ? '<div class="correo-emergencia-aviso">Esta persona se encuentra asignada al turno de emergencia durante toda la semana.</div>' : ""}</div>
        <div class="correo-cuerpo">
          ${agendaSemanal.map(dia => `
            <div class="correo-dia${dia.ausencia ? " correo-ausencia" : dia.asignaciones.length ? "" : " correo-dia-libre"}">
              <strong>${escapar(dia.nombreDia)} ${escapar(fechaCorta(dia.fecha))}</strong>
              ${dia.ausencia
                ? `<p><b>${escapar(dia.ausencia.tipo || "Ausencia")}</b>${dia.ausencia.observacion ? `<br>${escapar(dia.ausencia.observacion)}` : ""}</p>`
                : dia.asignaciones.length
                  ? dia.asignaciones.map(item => `<p>${escapar(item.cliente || "Sin cliente")}${detalleOperacionalCorreo(item)}${companerosAsignacionCorreo(item, persona.id)}${item.observaciones ? `<br>${escapar(item.observaciones)}` : ""}</p>`).join("")
                  : '<p><b>Día libre</b><br>Sin asignaciones programadas.</p>'}
            </div>
          `).join("")}
        </div>
      </div>
    ` : '<div class="correo-vacio">No hay personas disponibles en este grupo.</div>'}
  `;

  $("vistaCorreoContenido").querySelectorAll("[data-correo-grupo]").forEach(boton => {
    boton.addEventListener("click", () => renderVistaCorreo(boton.dataset.correoGrupo));
  });
  $("vistaCorreoContenido").querySelectorAll("[data-correo-persona]").forEach(boton => {
    boton.addEventListener("click", () => renderVistaCorreo(grupo, boton.dataset.correoPersona));
  });
}

function abrirVistaCorreo() {
  renderVistaCorreo("tecnico");
  abrirModal("modalCorreoProgramacion");
}

function fechaHoraHistorial(valor) {
  const fecha = valor?.toDate ? valor.toDate() : valor instanceof Date ? valor : null;
  return fecha ? fecha.toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" }) : "Recién registrado";
}

function abrirHistorialProgramacion() {
  const inicio = fechaISO(semanaInicio);
  const registros = historialProgramacion
    .filter(item => item.semanaInicio === inicio)
    .sort((a, b) => (b.fechaCreacion?.seconds || 0) - (a.fechaCreacion?.seconds || 0));
  $("listaHistorialProgramacion").innerHTML = registros.length
    ? registros.map(item => `<article><div><strong>${escapar(item.accion || "Modificación")}</strong><span>${escapar(item.cliente || "Sin cliente")}${item.fechaActividad ? ` · ${escapar(item.fechaActividad)}` : ""}</span>${item.participantes?.length ? `<small>${escapar(item.participantes.join(", "))}</small>` : ""}</div><div><strong>${escapar(item.realizadoPorNombre || "Usuario")}</strong><time>${escapar(fechaHoraHistorial(item.fechaCreacion))}</time></div></article>`).join("")
    : '<div class="correo-vacio">Esta semana todavía no tiene modificaciones registradas.</div>';
  abrirModal("modalHistorialProgramacion");
}

function renderAusenciasProgramacion() {
  const inicio = fechaISO(semanaInicio);
  const termino = fechaISO(sumarDias(semanaInicio, 6));
  const registros = ausenciasEmpresa
    .filter(item => item.fechaInicio <= termino && item.fechaTermino >= inicio)
    .sort((a, b) => `${a.fechaInicio}_${a.usuarioNombre || ""}`.localeCompare(`${b.fechaInicio}_${b.usuarioNombre || ""}`, "es"));
  $("listaAusenciasProgramacion").innerHTML = registros.length
    ? registros.map(item => `<article data-ausencia-id="${escapar(item.id)}"><div><strong>${escapar(item.usuarioNombre || "Trabajador")}</strong><span>${escapar(item.tipo || "Ausencia")} · ${escapar(item.fechaInicio)} al ${escapar(item.fechaTermino)}</span>${item.observacion ? `<small>${escapar(item.observacion)}</small>` : ""}</div><div class="acciones-ausencia-programacion"><button type="button" class="btn-editar-ausencia">Editar</button><button type="button" class="btn-eliminar-ausencia">Eliminar</button></div></article>`).join("")
    : '<div class="correo-vacio">No hay ausencias registradas durante esta semana.</div>';
}

function abrirAusenciasProgramacion() {
  const trabajadores = usuariosEmpresa.filter(item => item.activo !== false && ["tecnico", "supervisor"].includes(grupoUsuario(item)));
  $("ausenciaUsuarioProgramacion").innerHTML = '<option value="">Selecciona un trabajador</option>' + trabajadores
    .map(item => `<option value="${escapar(item.id)}">${escapar(nombreUsuario(item))} · ${escapar(etiquetaRol(item))}</option>`).join("");
  $("formAusenciaProgramacion").reset();
  $("ausenciaIdProgramacion").value = "";
  $("ausenciaInicioProgramacion").value = fechaISO(semanaInicio);
  $("ausenciaTerminoProgramacion").value = fechaISO(semanaInicio);
  $("tituloAusenciasProgramacion").textContent = "Ausencias y disponibilidad";
  renderAusenciasProgramacion();
  abrirModal("modalAusenciasProgramacion");
}

function abrirEdicionAusenciaProgramacion(id) {
  if (!PUEDE_EDITAR) return;
  const ausencia = ausenciasEmpresa.find(item => item.id === id);
  if (!ausencia) return;
  abrirAusenciasProgramacion();
  $("ausenciaIdProgramacion").value = ausencia.id;
  $("ausenciaUsuarioProgramacion").value = ausencia.usuarioId || "";
  $("ausenciaTipoProgramacion").value = ausencia.tipo || "Otro";
  $("ausenciaObservacionProgramacion").value = ausencia.observacion || "";
  $("ausenciaInicioProgramacion").value = ausencia.fechaInicio || "";
  $("ausenciaTerminoProgramacion").value = ausencia.fechaTermino || "";
  $("tituloAusenciasProgramacion").textContent = "Editar ausencia o disponibilidad";
}

async function guardarAusenciaProgramacion(evento) {
  evento.preventDefault();
  if (!PUEDE_EDITAR) return;
  const usuarioId = $("ausenciaUsuarioProgramacion").value;
  const perfil = usuariosEmpresa.find(item => item.id === usuarioId);
  const fechaInicio = $("ausenciaInicioProgramacion").value;
  const fechaTermino = $("ausenciaTerminoProgramacion").value;
  if (!perfil || !fechaInicio || !fechaTermino || fechaTermino < fechaInicio) {
    alert("Selecciona un trabajador y un rango de fechas válido.");
    return;
  }
  try {
    const ausenciaId = $("ausenciaIdProgramacion").value;
    const datosAusencia = {
      empresaId,
      sucursalId: perfil.sucursalId || usuario.sucursalId || "",
      usuarioId,
      usuarioNombre: nombreUsuario(perfil),
      tipo: $("ausenciaTipoProgramacion").value,
      observacion: $("ausenciaObservacionProgramacion").value.trim(),
      fechaInicio,
      fechaTermino
    };
    if (ausenciaId) {
      await updateDoc(doc(db, "programacionAusencias", ausenciaId), {
        ...datosAusencia,
        actualizadoPor: usuario.uid,
        fechaActualizacion: serverTimestamp()
      });
    } else {
      await addDoc(collection(db, "programacionAusencias"), {
        ...datosAusencia,
        creadoPor: usuario.uid,
        fechaCreacion: serverTimestamp()
      });
    }
    await cargarDatosOperativosProgramacion();
    renderAusenciasProgramacion();
    renderCuadro();
    $("formAusenciaProgramacion").reset();
    $("ausenciaInicioProgramacion").value = fechaISO(semanaInicio);
    $("ausenciaTerminoProgramacion").value = fechaISO(semanaInicio);
  } catch (error) {
    console.error("No fue posible guardar la ausencia:", error);
    alert("No fue posible guardar la ausencia.");
  }
}

async function eliminarAusenciaProgramacion(id) {
  if (!PUEDE_EDITAR || !id || !confirm("¿Eliminar esta ausencia?")) return;
  try {
    await deleteDoc(doc(db, "programacionAusencias", id));
    await cargarDatosOperativosProgramacion();
    renderAusenciasProgramacion();
    renderCuadro();
  } catch (error) {
    console.error("No fue posible eliminar la ausencia:", error);
    alert("No fue posible eliminar la ausencia.");
  }
}

function actualizarNavegacionProgramacion() {
  $("usuarioNombreProgramacion").textContent = usuario.nombre || usuario.email || "Usuario";
  $("usuarioRolProgramacion").textContent = usuario.rol || "Rol";
  $("menuPanelEmpresaProgramacion").style.display = ["super_admin", "admin_empresa", "admin_sucursal"].includes(usuario.rol) ? "" : "none";
  const esUsuarioSheq = usuario.rol === "sheq";
  const esBodeguero = usuario.rol === "bodeguero";
  $("menuDashboardProgramacion").style.display = esUsuarioSheq || esBodeguero ? "none" : "";
  $("menuOrdenesProgramacion").style.display = esUsuarioSheq || esBodeguero ? "none" : "";
  $("menuNuevaOTProgramacion").style.display = usuario.rol === "jefe_taller" ? "" : "none";
  $("menuSheqProgramacion").style.display = moduloActivo(empresa, "sheq") && ["sheq", "planificador", "admin_empresa", "admin_sucursal", "jefe_taller"].includes(usuario.rol) ? "" : "none";
  $("menuInventarioProgramacion").style.display = moduloActivo(empresa, "inventario") && ["planificador", "admin_empresa", "admin_sucursal", "jefe_taller", "bodeguero"].includes(usuario.rol) ? "" : "none";
}

function configurarInterfaz() {
  actualizarNavegacionProgramacion();
  $("accionesEdicionProgramacion").style.display = PUEDE_EDITAR ? "flex" : "none";
  if (ES_TRABAJADOR_CON_SEMANA_PERSONAL) {
    grupoActivo = "mi-semana";
    document.querySelectorAll("[data-grupo]").forEach(boton => {
      const esMiSemana = boton.dataset.grupo === "mi-semana";
      boton.hidden = !esMiSemana;
      boton.classList.toggle("active", esMiSemana);
    });
  }

  $("btnSemanaAnterior").addEventListener("click", async () => {
    semanaInicio = sumarDias(semanaInicio, -7);
    await cargarSemana();
  });
  $("btnSemanaSiguiente").addEventListener("click", async () => {
    semanaInicio = sumarDias(semanaInicio, 7);
    await cargarSemana();
  });
  $("btnNuevaAsignacion").addEventListener("click", abrirNuevaAsignacion);
  $("btnHistorialProgramacion").addEventListener("click", abrirHistorialProgramacion);
  $("btnAusenciasProgramacion").addEventListener("click", abrirAusenciasProgramacion);
  $("btnVistaCorreo").addEventListener("click", abrirVistaCorreo);
  $("btnPublicarSemana").addEventListener("click", publicarSemana);
  $("formAsignacion").addEventListener("submit", guardarAsignacion);
  $("asignacionFecha").addEventListener("change", () => {
    const ocupados = $("asignacionTipo").value === "capacitacion" ? new Set() : idsOcupadosEnFecha($("asignacionFecha").value, $("asignacionId").value);
    const seleccionadosDisponibles = idsUsuariosSeleccionados().filter(id => !ocupados.has(id));
    actualizarSelectoresAsignacion({
      usuariosSeleccionados: seleccionadosDisponibles,
      supervisorSeleccionado: $("asignacionSupervisor").value,
      sheqSeleccionado: $("asignacionSheq").value
    });
  });
  $("asignacionGrupo").addEventListener("change", () => actualizarSelectoresAsignacion({
    supervisorSeleccionado: $("asignacionSupervisor").value,
    sheqSeleccionado: $("asignacionSheq").value
  }));
  $("asignacionTipo").addEventListener("change", () => actualizarSelectoresAsignacion({
    usuariosSeleccionados: idsUsuariosSeleccionados(),
    supervisorSeleccionado: $("asignacionSupervisor").value,
    sheqSeleccionado: $("asignacionSheq").value
  }));
  $("listaAsignacionUsuarios").addEventListener("change", evento => {
    if (!evento.target.matches(".asignacion-usuario-select")) return;
    const repetido = evento.target.value && Array.from(document.querySelectorAll(".asignacion-usuario-select"))
      .some(selector => selector !== evento.target && selector.value === evento.target.value);
    if (repetido) {
      evento.target.value = "";
      alert("Este trabajador ya fue agregado a la asignación.");
    }
    actualizarResumenTrabajadores();
    actualizarAlertaSheqTrabajador();
  });
  $("listaAsignacionUsuarios").addEventListener("click", evento => {
    const boton = evento.target.closest(".btn-quitar-trabajador");
    if (!boton) return;
    boton.closest(".fila-asignacion-usuario")?.remove();
    actualizarResumenTrabajadores();
    actualizarAlertaSheqTrabajador();
  });
  $("btnAgregarTrabajador").addEventListener("click", () => {
    const grupo = $("asignacionGrupo").value || "tecnico";
    const trabajadores = usuariosDisponiblesPorGrupo(usuariosEmpresa, grupo);
    const ocupadosAsignacion = $("asignacionTipo").value === "capacitacion" ? new Set() : idsOcupadosEnFecha($("asignacionFecha").value, $("asignacionId").value);
    const ocupados = new Set([...ocupadosAsignacion, ...idsAusentesEnFecha($("asignacionFecha").value)]);
    $("listaAsignacionUsuarios").appendChild(crearFilaTrabajador(trabajadores, "", [], true, ocupados));
    $("listaAsignacionUsuarios").lastElementChild?.querySelector("select")?.focus();
  });
  $("btnAgregarOs").addEventListener("click", () => {
    $("listaAsignacionOs").appendChild(crearFilaOs());
    $("listaAsignacionOs").lastElementChild?.querySelector(".asignacion-os-numero")?.focus();
  });
  $("listaAsignacionOs").addEventListener("change", evento => {
    if (!evento.target.matches(".asignacion-os-cerrada")) return;
    evento.target.closest(".fila-asignacion-os")?.classList.toggle("os-cerrada", evento.target.checked);
  });
  $("listaAsignacionOs").addEventListener("input", evento => {
    if (evento.target.matches(".asignacion-os-numero")) actualizarAlertaInventarioFormulario();
  });
  $("listaAsignacionOs").addEventListener("click", evento => {
    const boton = evento.target.closest(".btn-quitar-os");
    if (boton) boton.closest(".fila-asignacion-os")?.remove();
  });
  $("asignacionContratoSheq").addEventListener("change", actualizarAlertaSheqTrabajador);
  $("asignacionFecha").addEventListener("change", actualizarAlertaSheqTrabajador);
  $("asignacionVehiculo").addEventListener("change", actualizarAlertaSheqTrabajador);
  $("asignacionSupervisor").addEventListener("change", actualizarAlertaSheqTrabajador);
  $("asignacionSheq").addEventListener("change", actualizarAlertaSheqTrabajador);
  $("btnEliminarAsignacion").addEventListener("click", eliminarAsignacion);
  $("formAusenciaProgramacion").addEventListener("submit", guardarAusenciaProgramacion);
  $("listaAusenciasProgramacion").addEventListener("click", evento => {
    const editar = evento.target.closest(".btn-editar-ausencia");
    const eliminar = evento.target.closest(".btn-eliminar-ausencia");
    const id = (editar || eliminar)?.closest("[data-ausencia-id]")?.dataset.ausenciaId;
    if (editar) abrirEdicionAusenciaProgramacion(id);
    if (eliminar) eliminarAusenciaProgramacion(id);
  });

  document.querySelectorAll("[data-cerrar-modal]").forEach(boton => {
    boton.addEventListener("click", () => cerrarModal(boton.dataset.cerrarModal));
  });
  document.querySelectorAll(".modal-programacion").forEach(modal => {
    modal.addEventListener("click", evento => {
      if (evento.target === modal) cerrarModal(modal.id);
    });
  });
  document.querySelectorAll("[data-grupo]").forEach(boton => {
    boton.addEventListener("click", () => {
      document.querySelectorAll("[data-grupo]").forEach(item => item.classList.remove("active"));
      boton.classList.add("active");
      grupoActivo = boton.dataset.grupo;
      renderCuadro();
    });
  });

  const toggle = document.querySelector(".mobile-menu-toggle");
  const backdrop = document.querySelector(".mobile-menu-backdrop");
  const cerrarMenu = () => document.body.classList.remove("menu-mobile-open");
  toggle?.addEventListener("click", () => document.body.classList.toggle("menu-mobile-open"));
  backdrop?.addEventListener("click", cerrarMenu);
}

window.volverDashboard = () => { window.location.href = "dashboard.html"; };
window.volverOrdenes = () => { window.location.href = "ordenes.html"; };
window.volverSheq = () => { window.location.href = "sheq.html"; };
window.volverInventario = () => { window.location.href = "inventario.html"; };
window.volverPanelEmpresa = () => { window.location.href = `empresa-admin.html?id=${empresaId}`; };
window.cerrarSesionProgramacion = cerrarSesion;

function iniciarAvisosCierreProgramacion(){
    if(usuario.rol==='planificador' && moduloActivo(empresa,'inventario')){
      const root=document.createElement('div');root.className='servicio-inventario';document.querySelector('.programacion-header').after(root);
      import('./inventario-servicio-cierres.js?v=20261202-4').then(m=>m.iniciarBandejaCierres({usuario,empresaId,sucursalId:usuario.sucursalId}).montar(root)).catch(()=>{root.textContent='No se pudieron cargar las solicitudes de cierre. Recarga para reintentar.';});
    }
}

async function iniciar() {
  configurarInterfaz();
  try {
    await auth.authStateReady();
    if (!auth.currentUser) throw new Error("Firebase todavía no reconoce la sesión. Vuelve a iniciar sesión.");
    if (!await cargarEmpresa()) return;
    actualizarNavegacionProgramacion();
    iniciarAvisosCierreProgramacion();
    const cargas = Promise.allSettled([
      cargarUsuariosYSucursales(),
      cargarDocumentosSheq(),
      cargarDatosOperativosProgramacion()
    ]);
    const [semana] = await Promise.allSettled([cargarSemana({ datosPrevios: cargas }), cargas]);
    if (semana.status === "rejected") throw semana.reason;
  } catch (error) {
    console.error("Error iniciando Programación semanal:", error);
    const detalle = error?.code === "permission-denied"
      ? "Sin permiso para consultar usuarios"
      : (error.message || "No se pudieron cargar los usuarios");
    if ($("asignacionUsuarios")) $("asignacionUsuarios").innerHTML = `<option value="">${escapar(detalle)}</option>`;
    if ($("asignacionSupervisor")) $("asignacionSupervisor").innerHTML = `<option value="">${escapar(detalle)}</option>`;
    if ($("asignacionSheq")) $("asignacionSheq").innerHTML = `<option value="">${escapar(detalle)}</option>`;
    mostrarMensaje(error.message || "No fue posible cargar el módulo.");
  } finally {
    window.OverTrackUI?.finalizarCargaPagina?.();
  }
}

iniciar();
