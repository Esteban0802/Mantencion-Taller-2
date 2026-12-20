const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2/options");
const { onObjectFinalized, onObjectDeleted } = require("firebase-functions/storage");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten, onDocumentDeleted } = require("firebase-functions/v2/firestore");
const { initializeApp, getApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { autorizarEtapasOT } = require("./comentarios-ot");
const archivosOT = require("./archivos-ot");
const archivosEmpresa = require("./archivos-empresa");
const { actualizarReserva } = require("./cuota-storage");
const { getStorage } = require("firebase-admin/storage");
const crypto = require("node:crypto");
const { moverOT, eliminarDefinitivamenteOT, procesarPapelera } = require("./papelera-ot");

initializeApp();

const db = getFirestore();
const auth = getAuth();
const bucket = getStorage().bucket();
const REGION = "us-central1";
// Respaldo para toda función actual o futura; las opciones específicas prevalecen.
setGlobalOptions({ region: REGION, minInstances: 0, maxInstances: 5, memory: "256MiB" });
const CALLABLE_OPTIONS = {
  region: REGION,
  maxInstances: 10,
  timeoutSeconds: 60
};
const ROLES_EMPRESA = [
  "admin_empresa",
  "admin_sucursal",
  "jefe_taller",
  "supervisor",
  "tecnico",
  "planificador",
  "bodeguero",
  "sheq"
];
const ESTADOS_EMPRESA_SOLO_LECTURA = new Set([
  "cancelacion_solicitada",
  "periodo_exportacion",
  "pendiente_eliminacion",
  "cancelada"
]);
const MODULOS_COMERCIALES = {
  inventario_repuestos: ["inventario", "repuestos"],
  programacion: ["programacion"],
  gantt: ["gantt", "reportesPDF"],
  sheq: ["sheq"],
  analitica: ["analitica", "alertas"],
  aprobaciones: ["aprobaciones"]
};
const MODULOS_NUCLEO = [
  "dashboard", "usuarios", "sucursales", "ordenesServicio", "checklists",
  "ingreso", "evaluacion", "mantencion", "pruebas", "despacho",
  "evidencias", "comentarios", "clientes", "equipos"
];
const PLANES_FLEXIBLES_BASE = Object.fromEntries(Object.entries(require('./contratos-sucursal').PLANES).map(([id,p])=>[id,{...p,modeloContratacion:'sucursal_v1',maxSucursales:1,maxModulosElegibles:Object.keys(MODULOS_COMERCIALES).length,diasPrueba:0,activo:true,modulosIncluidos:Object.keys(MODULOS_COMERCIALES)}]));

function normalizarModulosContratados(valor) {
  const permitidos = new Set(Object.keys(MODULOS_COMERCIALES));
  return [...new Set(Array.isArray(valor) ? valor : [])].filter(key => permitidos.has(key));
}

function expandirModulosContratados(seleccion) {
  const contratados = normalizarModulosContratados(seleccion);
  const modulos = {};
  MODULOS_NUCLEO.forEach(key => { modulos[key] = true; });
  Object.entries(MODULOS_COMERCIALES).forEach(([key, flags]) => {
    flags.forEach(flag => { modulos[flag] = contratados.includes(key); });
  });
  modulos.ia = false;
  return modulos;
}

function texto(valor, maximo = 180) {
  return String(valor || "").trim().slice(0, maximo);
}

function correoValido(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
}

function escaparHtml(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function programacionPublicable(documento) {
  const datos = documento.data ? documento.data() : documento;
  return {
    id: documento.id || datos.id || "",
    fecha: texto(datos.fecha, 10),
    grupo: texto(datos.grupo, 30),
    usuarioIds: Array.isArray(datos.usuarioIds) ? datos.usuarioIds : [],
    supervisorIds: Array.isArray(datos.supervisorIds) ? datos.supervisorIds : [],
    sheqIds: Array.isArray(datos.sheqIds) ? datos.sheqIds : [],
    tipo: texto(datos.tipo, 40),
    cliente: texto(datos.cliente, 180),
    contrato: datos.contrato === true,
    fixPrice: datos.fixPrice === true,
    ordenesServicio: Array.isArray(datos.ordenesServicio) ? datos.ordenesServicio.map(item => ({
      numero: texto(item.numero, 100), equipo: texto(item.equipo, 180),
      actividad: texto(item.actividad, 300), observacion: texto(item.observacion, 500), cerrada: item.cerrada === true
    })) : [{ numero: texto(datos.ot, 100), equipo: texto(datos.equipo, 180), actividad: texto(datos.actividad, 300), observacion: "", cerrada: false }],
    vehiculoNombre: texto(datos.vehiculoNombre, 240),
    observaciones: texto(datos.observaciones, 1000)
  };
}

function idsProgramacion(item) {
  return [...new Set([...(item.usuarioIds || []), ...(item.supervisorIds || []), ...(item.sheqIds || [])])];
}

function detalleProgramacionHtml(item, accion = "", companeros = []) {
  const ordenes = (item.ordenesServicio || []).filter(os => os.numero || os.equipo || os.actividad || os.observacion)
    .map(os => `<li><strong>OS:</strong> ${escaparHtml([os.numero, os.equipo, os.actividad, os.observacion ? `Obs: ${os.observacion}` : ""].filter(Boolean).join(" · "))}${os.cerrada ? " · <strong>Cerrar OS</strong>" : ""}</li>`).join("");
  const modalidad = [item.contrato ? "Contrato" : "", item.fixPrice ? "Fix Price" : ""].filter(Boolean).join(" · ");
  return `<section style="margin:14px 0;padding:14px;border:1px solid #dbe6f0;border-radius:10px">
    ${accion ? `<p style="margin:0 0 8px"><strong>${escaparHtml(accion)}</strong></p>` : ""}
    <p style="margin:0 0 6px"><strong>${escaparHtml(item.fecha)}</strong> · ${escaparHtml(item.cliente || "Sin cliente")}</p>
    ${modalidad ? `<p style="margin:6px 0"><strong>Modalidad:</strong> ${escaparHtml(modalidad)}</p>` : ""}
    ${ordenes ? `<ul style="margin:6px 0;padding-left:20px">${ordenes}</ul>` : ""}
    ${item.vehiculoNombre ? `<p style="margin:6px 0"><strong>Vehículo:</strong> ${escaparHtml(item.vehiculoNombre)}</p>` : ""}
    ${companeros.length ? `<p style="margin:6px 0"><strong>Trabajará con:</strong> ${escaparHtml(companeros.join(", "))}</p>` : ""}
    ${item.observaciones ? `<p style="margin:6px 0"><strong>Indicaciones:</strong> ${escaparHtml(item.observaciones)}</p>` : ""}
  </section>`;
}

function companerosProgramacion(item, destinatarioId, usuarios) {
  const participantes = [
    ...(item.usuarioIds || []).map(id => ({ id, rol: "Técnico" })),
    ...(item.supervisorIds || []).map(id => ({ id, rol: "Supervisor" })),
    ...(item.sheqIds || []).map(id => ({ id, rol: "SHEQ" }))
  ];
  const vistos = new Set();
  return participantes
    .filter(participante => participante.id !== destinatarioId && !vistos.has(participante.id) && vistos.add(participante.id))
    .map(participante => {
      const perfil = usuarios.get(participante.id);
      return `${perfil?.nombreCompleto || perfil?.nombre || perfil?.email || "Usuario"} (${participante.rol})`;
    });
}

function passwordTemporal() {
  const mayusculas = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const minusculas = "abcdefghijkmnopqrstuvwxyz";
  const numeros = "23456789";
  const especiales = "!@#$%";
  const todos = mayusculas + minusculas + numeros + especiales;
  const tomar = grupo => grupo[crypto.randomInt(0, grupo.length)];
  const caracteres = [
    tomar(mayusculas),
    tomar(minusculas),
    tomar(numeros),
    tomar(especiales)
  ];
  while (caracteres.length < 14) caracteres.push(tomar(todos));
  for (let i = caracteres.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join("");
}

function permisosPorRol(rol) {
  if (rol === "admin_empresa") {
    return {
      crearOS: false, cargarChecklist: false, aprobarIngreso: false,
      aprobarEvaluacion: false, aprobarMantencion: false,
      aprobarPruebas: false, cerrarOS: false,
      administrarUsuarios: true, administrarEmpresa: true
    };
  }
  if (rol === "admin_sucursal") {
    return {
      crearOS: false, cargarChecklist: false, aprobarIngreso: false,
      aprobarEvaluacion: false, aprobarMantencion: false,
      aprobarPruebas: false, cerrarOS: false,
      administrarUsuarios: true, administrarSucursal: true
    };
  }
  if (rol === "jefe_taller") {
    return {
      crearOS: true, cargarChecklist: true, aprobarIngreso: true,
      aprobarEvaluacion: true, aprobarMantencion: true,
      aprobarPruebas: true, cerrarOS: true, administrarUsuarios: false
    };
  }
  if (rol === "planificador") {
    return { crearOS: false, cargarChecklist: false, aprobarIngreso: false,
      aprobarEvaluacion: false, aprobarMantencion: false, aprobarPruebas: false,
      cerrarOS: false, administrarUsuarios: false, administrarProgramacion: true,
      administrarInventario: true };
  }
  if (rol === "bodeguero") {
    return { crearOS: false, cargarChecklist: false, aprobarIngreso: false,
      aprobarEvaluacion: false, aprobarMantencion: false, aprobarPruebas: false,
      cerrarOS: false, administrarUsuarios: false, administrarInventario: true };
  }
  return {
    crearOS: false, cargarChecklist: ["tecnico", "supervisor"].includes(rol), aprobarIngreso: false,
    aprobarEvaluacion: false, aprobarMantencion: false,
    aprobarPruebas: false, cerrarOS: false, administrarUsuarios: false
  };
}

async function obtenerSolicitante(request, permitirRecuperacion = false) {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }
  const snap = await db.collection("usuarios").doc(request.auth.uid).get();
  if (!snap.exists || snap.data().activo !== true) {
    throw new HttpsError("permission-denied", "La cuenta no está activa.");
  }
  if (!permitirRecuperacion) {
    const empresas = new Set([snap.data().empresaId, request.data?.empresaId]);
    const ruta = request.data?.ruta;
    if (typeof ruta === 'string' && ruta.startsWith('empresas/')) empresas.add(ruta.split('/')[1]);
    for (const empresaId of empresas) await require('./guardia-recuperacion').exigirDisponible(db, empresaId);
  }
  return { uid: request.auth.uid, ...snap.data() };
}

function exigirAutenticacionReciente(request, minutos = 15) {
  const authTime = Number(request.auth?.token?.auth_time || 0);
  if (!authTime || Date.now() / 1000 - authTime > minutos * 60) {
    throw new HttpsError("unauthenticated", "Debes confirmar nuevamente tu identidad para realizar esta operación.");
  }
}

function puedeAdministrarEmpresa(solicitante, empresaId) {
  return solicitante.rol === "super_admin" ||
    (solicitante.rol === "admin_empresa" && solicitante.empresaId === empresaId) ||
    (solicitante.rol === "admin_sucursal" && solicitante.empresaId === empresaId);
}

function empresaPermiteOperacion(empresa) {
  const p=empresa?.pruebaGratuita;
  if(p&&(['vencida','finalizada'].includes(p.estado)||(p.estado==='activa'&&(!Number.isFinite(p.finEn)||Date.now()>=p.finEn))))return false;
  const estado = texto(empresa?.suscripcion?.estado, 60);
  return !ESTADOS_EMPRESA_SOLO_LECTURA.has(estado);
}

async function exigirEmpresaOperativa(empresaId, solicitante) {
  await require('./guardia-recuperacion').exigirDisponible(db, empresaId);
  const empresaSnap = await db.collection("empresas").doc(empresaId).get();
  if (!empresaSnap.exists) {
    throw new HttpsError("not-found", "La empresa no existe.");
  }
  if (solicitante?.rol !== "super_admin" &&
      (!empresaPermiteOperacion(empresaSnap.data()) || empresaSnap.data().activa === false)) {
    throw new HttpsError(
      "failed-precondition",
      "La empresa se encuentra en periodo de cancelación y solo permite consultar o exportar información."
    );
  }
  return empresaSnap;
}

function validarRolCreable(solicitante, rol) {
  if (!ROLES_EMPRESA.includes(rol)) {
    throw new HttpsError("invalid-argument", "El rol solicitado no es válido.");
  }
  if (solicitante.rol === "admin_sucursal" &&
      ["admin_empresa", "admin_sucursal"].includes(rol)) {
    throw new HttpsError("permission-denied", "No puedes asignar ese rol.");
  }
}

async function registrarAuditoria({ solicitante, empresaId, accion, objetivoId, detalle }) {
  await db.collection("logsSistema").add({
    version: 1,
    origen: "cloud_function",
    empresaId: empresaId || "",
    usuarioId: solicitante.uid,
    usuarioNombre: solicitante.nombreCompleto || solicitante.nombre || solicitante.correo || "Usuario",
    rol: solicitante.rol,
    accion,
    objetivoId: objetivoId || "",
    detalle: detalle || "",
    fecha: FieldValue.serverTimestamp()
  });
}

exports.registrarCierreSesion = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const motivosPermitidos = new Set(["manual", "inactividad", "cierre_desde_aviso_inactividad"]);
  const motivo = texto(request.data?.motivo, 60);
  if (!motivosPermitidos.has(motivo)) {
    throw new HttpsError("invalid-argument", "El motivo de cierre no es válido.");
  }
  await registrarAuditoria({
    solicitante,
    empresaId: solicitante.empresaId || "",
    accion: "cierre_sesion",
    objetivoId: solicitante.uid,
    detalle: `Motivo: ${motivo}`
  });
  return { ok: true };
});

async function validarCupoUsuariosEmpresa(empresaId, solicitante) {
  const [empresaSnap, usuariosSnap] = await Promise.all([
    db.collection("empresas").doc(empresaId).get(),
    db.collection("usuarios").where("empresaId", "==", empresaId).get()
  ]);

  if (!empresaSnap.exists || empresaSnap.data().activa === false) {
    throw new HttpsError("failed-precondition", "La empresa no está disponible.");
  }
  if (solicitante?.rol !== "super_admin" && !empresaPermiteOperacion(empresaSnap.data())) {
    throw new HttpsError(
      "failed-precondition",
      "La empresa se encuentra en periodo de cancelación y no permite crear o activar usuarios."
    );
  }

  const maxUsuarios = Number(empresaSnap.data().maxUsuarios || 0);
  const usuariosActivos = usuariosSnap.docs.filter(documento => {
    const usuario = documento.data();
    return usuario.activo !== false || usuario.suspendidoPorSucursal === true;
  }).length;

  if (maxUsuarios > 0 && usuariosActivos >= maxUsuarios) {
    throw new HttpsError(
      "resource-exhausted",
      `El plan permite un máximo de ${maxUsuarios} usuarios activos. Desactiva una cuenta o amplía el plan para continuar.`
    );
  }

  return { empresaSnap, usuariosActivos, maxUsuarios };
}

async function documentosDeEmpresa(coleccion, empresaId) {
  if (coleccion === "plantillasSucursal") {
    const sucursales = await documentosDeEmpresa("sucursales", empresaId);
    const resultados = await Promise.all(sucursales.map(s => s.ref.collection("plantillasSucursal").get()));
    return resultados.flatMap(s => s.docs);
  }
  const snap = await db.collection(coleccion)
    .where("empresaId", "==", empresaId)
    .get();
  return snap.docs;
}

function valorExportable(valor) {
  if (valor === null || valor === undefined) return valor ?? null;
  if (typeof valor?.toDate === "function") return valor.toDate().toISOString();
  if (Array.isArray(valor)) return valor.map(valorExportable);
  if (typeof valor === "object") {
    return Object.fromEntries(Object.entries(valor).map(([clave, item]) => [clave, valorExportable(item)]));
  }
  return valor;
}

function nombreSeguro(valor, respaldo = "registro") {
  const limpio = String(valor || respaldo).normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .replace(/\s+/g, " ").trim().slice(0, 120);
  return limpio || respaldo;
}

function celdaCsv(valor) {
  let salida = valor === null || valor === undefined ? "" :
    typeof valor === "object" ? JSON.stringify(valorExportable(valor)) : String(valor);
  if (/^[=+\-@]/.test(salida)) salida = `'${salida}`;
  return `"${salida.replace(/"/g, '""')}"`;
}

function documentosACsv(documentos) {
  if (!documentos.length) return "id\r\n";
  const filas = documentos.map(item => ({ id: item.id, ...valorExportable(item.data()) }));
  const columnas = [...new Set(filas.flatMap(item => Object.keys(item)))];
  return `\uFEFF${columnas.map(celdaCsv).join(",")}\r\n${filas
    .map(fila => columnas.map(columna => celdaCsv(fila[columna])).join(",")).join("\r\n")}\r\n`;
}

function jsonDocumentos(documentos) {
  return JSON.stringify(documentos.map(item => ({ id: item.id, ...valorExportable(item.data()) })), null, 2);
}

function valorPrimero(objeto, claves) {
  for (const clave of claves) {
    const valor = objeto?.[clave];
    if (valor === undefined || valor === null || valor === "") continue;
    if (typeof valor === "object" && Number.isFinite(Number(valor.seconds))) {
      return new Date((Number(valor.seconds) * 1000) + Math.floor(Number(valor.nanoseconds || 0) / 1000000))
        .toLocaleString("es-CL", { timeZone: "America/Santiago" });
    }
    if (typeof valor === "object") continue;
    if (String(valor).trim()) return String(valor);
  }
  return "-";
}

function etiquetaObservacion(ruta) {
  if (/^bitacora\[/i.test(ruta)) return "Registro de actividad";
  if (/^repuestos\.items\[.*\]\.descripcion$/i.test(ruta)) return "Repuesto registrado";
  if (/^decisionEvaluacion\.resultado$/i.test(ruta)) return "Resultado de evaluación";
  if (/^decisionEvaluacion\.comentario$/i.test(ruta)) return "Comentario de evaluación";
  const etapa = ruta.match(/^(ingreso|evaluacion|overhaul|pruebas|despacho)/i)?.[1];
  if (etapa) {
    const nombres = { ingreso: "Ingreso", evaluacion: "Evaluación", overhaul: "Mantención", pruebas: "Pruebas", despacho: "Despacho" };
    return `Comentario de ${nombres[etapa.toLowerCase()] || etapa}`;
  }
  return "Observación";
}

function recolectarObservaciones(objeto, ruta = "", salida = [], profundidad = 0) {
  if (!objeto || profundidad > 5 || salida.length >= 80) return salida;
  if (Array.isArray(objeto)) {
    objeto.forEach((item, indice) => recolectarObservaciones(item, `${ruta}[${indice + 1}]`, salida, profundidad + 1));
    return salida;
  }
  if (typeof objeto !== "object") return salida;
  Object.entries(objeto).forEach(([clave, valor]) => {
    if (salida.length >= 80) return;
    const nuevaRuta = ruta ? `${ruta}.${clave}` : clave;
    if (typeof valor === "string" && valor.trim() &&
        /(coment|observ|detalle|descripcion|resultado|respuesta|motivo)/i.test(clave) &&
        !/^https?:\/\//i.test(valor)) {
      salida.push({ etiqueta: nuevaRuta, valor: valor.trim().slice(0, 900) });
    } else if (valor && typeof valor === "object") {
      recolectarObservaciones(valor, nuevaRuta, salida, profundidad + 1);
    }
  });
  return salida;
}

function crearResumenPdfOt(ot, empresa, sucursalNombre = "-") {
  return new Promise((resolve, reject) => {
    const PDFDocument = require("pdfkit");
    const docPdf = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, info: { Title: `Resumen OT ${ot.id}` } });
    const partes = [];
    docPdf.on("data", parte => partes.push(parte));
    docPdf.on("end", () => resolve(Buffer.concat(partes)));
    docPdf.on("error", reject);

    const azul = "#1565c0";
    docPdf.fillColor(azul).fontSize(20).text("Vectaria", { continued: false });
    docPdf.fillColor("#102033").fontSize(16).text("Resumen de Orden de Trabajo", { align: "right" });
    docPdf.moveDown(1).strokeColor("#cbd8e3").moveTo(48, docPdf.y).lineTo(547, docPdf.y).stroke().moveDown();
    const campos = [
      ["Empresa", empresa.nombre || "-"],
      ["Número de OT", valorPrimero(ot, ["os", "numeroOT", "numeroOt", "codigo", "folio"])],
      ["Identificador", ot.id],
      ["Equipo", valorPrimero(ot, ["equipo", "nombreEquipo", "maquina"])],
      ["Serie", valorPrimero(ot, ["serie", "numeroSerie"])],
      ["Gama", valorPrimero(ot, ["gamaEquipo", "gama", "gamaNombre"])],
      ["Cliente", valorPrimero(ot, ["cliente", "clienteNombre"])],
      ["Sucursal", valorPrimero(ot, ["sucursalNombre", "sucursal"]) === "-" ? sucursalNombre : valorPrimero(ot, ["sucursalNombre", "sucursal"])],
      ["Estado", valorPrimero(ot, ["estado"])],
      ["Creación", valorPrimero(valorExportable(ot), ["fechaCreacion", "creadaEn"])],
      ["Cierre", valorPrimero(valorExportable(ot), ["fechaCierre", "cerradaEn"])]
    ];
    campos.forEach(([etiqueta, valor]) => {
      docPdf.font("Helvetica-Bold").fontSize(9).fillColor("#4a6478").text(`${etiqueta}:`, { continued: true });
      docPdf.font("Helvetica").fillColor("#102033").text(` ${valor}`);
    });
    const observaciones = recolectarObservaciones(ot);
    if (observaciones.length) {
      docPdf.moveDown().font("Helvetica-Bold").fontSize(13).fillColor(azul).text("Comentarios y observaciones");
      observaciones.forEach(item => {
        if (docPdf.y > 730) docPdf.addPage();
        docPdf.moveDown(.35).font("Helvetica-Bold").fontSize(8).fillColor("#4a6478").text(etiquetaObservacion(item.etiqueta));
        docPdf.font("Helvetica").fontSize(9).fillColor("#102033").text(item.valor);
      });
    }
    docPdf.moveDown().fontSize(8).fillColor("#6b7f90")
      .text("Este documento es un resumen de exportación. El respaldo íntegro en JSON y los archivos originales se incluyen en la misma carpeta de la OT.");
    const paginas = docPdf.bufferedPageRange();
    for (let indice = paginas.start; indice < paginas.start + paginas.count; indice += 1) {
      docPdf.switchToPage(indice);
      const margenInferiorOriginal = docPdf.page.margins.bottom;
      docPdf.page.margins.bottom = 0;
      docPdf.font("Helvetica").fontSize(8).fillColor("#8295a5")
        .text(`Vectaria · Página ${indice + 1} de ${paginas.count}`, 48, docPdf.page.height - 28, {
          width: docPdf.page.width - 96,
          align: "center",
          lineBreak: false
        });
      docPdf.page.margins.bottom = margenInferiorOriginal;
    }
    docPdf.end();
  });
}

async function anexarArchivosStorage(zip, prefijo, carpetaDestino) {
  const [archivos] = await bucket.getFiles({ prefix: prefijo });
  let cantidad = 0;
  for (const archivo of archivos) {
    if (!archivo.name || archivo.name.endsWith("/")) continue;
    const relativa = archivo.name.slice(prefijo.length).split("/")
      .filter(Boolean).map(segmento => nombreSeguro(segmento, "archivo")).join("/");
    if (!relativa) continue;
    zip.append(archivo.createReadStream(), { name: `${carpetaDestino}/${relativa}` });
    cantidad += 1;
  }
  return cantidad;
}

async function eliminarDocumentosRecursivamente(documentos) {
  for (const documento of documentos) {
    await db.recursiveDelete(documento.ref);
  }
}

async function eliminarCuentasUsuarios(documentosUsuarios) {
  const uids = documentosUsuarios.map(documento => documento.id);
  for (let inicio = 0; inicio < uids.length; inicio += 1000) {
    const lote = uids.slice(inicio, inicio + 1000);
    if (!lote.length) continue;
    const resultado = await auth.deleteUsers(lote);
    const erroresReales = resultado.errors.filter(item =>
      item.error?.code !== "auth/user-not-found"
    );
    if (erroresReales.length) {
      console.error("eliminarCuentasUsuarios", erroresReales);
      throw new HttpsError("internal", "No fue posible eliminar todas las cuentas de acceso.");
    }
  }
}

async function empresaIdDesdeRutaStorage(ruta) {
  const partes = String(ruta || "").split("/").filter(Boolean);
  if (partes[0] === "empresas" && partes[1]) return partes[1];
  if (partes[0] === "ots" && partes[1]) {
    const otSnap = await db.collection("ots").doc(partes[1]).get();
    if (otSnap.exists) return texto(otSnap.data().empresaId, 128);
    const copia = await db.collection("otsPapelera").doc(partes[1]).get();
    if (copia.exists) return texto(copia.data().empresaId, 128);
    const eliminada = await db.collection("otsEliminadas").doc(partes[1]).get();
    return eliminada.exists ? texto(eliminada.data().empresaId, 128) : "";
  }
  return "";
}

async function registrarCambioStorage(evento, signo) {
  const archivo = evento.data;
  const empresaEvento = archivo.metadata?.cuotaEmpresaId || await empresaIdDesdeRutaStorage(archivo.name);
  if (await require('./guardia-recuperacion').omitirEvento(db, empresaEvento, evento.time)) return;
  if (archivo.metadata?.cuotaReservaId && archivo.metadata?.cuotaEmpresaId) {
    await actualizarReserva({ db, empresaId: archivo.metadata.cuotaEmpresaId,
      id: archivo.metadata.cuotaReservaId, eliminar: signo < 0 });
    return;
  }
  const empresaId = await empresaIdDesdeRutaStorage(archivo.name);
  const bytes = Math.max(0, Number(archivo.size || 0));
  if (!empresaId || !bytes || !evento.id) return;

  const empresaRef = db.collection("empresas").doc(empresaId);
  const eventoId = crypto.createHash("sha256").update(evento.id).digest("hex");
  const eventoRef = db.collection("eventosStorage").doc(eventoId);

  await db.runTransaction(async transaction => {
    const [empresaSnap, eventoSnap] = await Promise.all([
      transaction.get(empresaRef),
      transaction.get(eventoRef)
    ]);
    if (!empresaSnap.exists || eventoSnap.exists) return;

    const corte = Number(empresaSnap.data().storageMedicionInicialEn || 0);
    const fecha = Date.parse(signo > 0 ? archivo.timeCreated : evento.time);
    if (corte && Number.isFinite(fecha) && fecha <= corte) {
      transaction.set(eventoRef, { empresaId, tipo: "incluido_en_medicion_inicial", fecha: FieldValue.serverTimestamp() });
      return;
    }

    const usadoActual = Math.max(0, Number(empresaSnap.data().storageUsadoBytes || 0));
    const archivosActuales = Math.max(0, Number(empresaSnap.data().storageArchivos || 0));
    const nuevoUso = Math.max(0, usadoActual + (signo * bytes));
    transaction.update(empresaRef, {
      storageUsadoBytes: nuevoUso,
      storageArchivos: Math.max(0, archivosActuales + signo),
      storageActualizadoEn: FieldValue.serverTimestamp()
    });
    transaction.set(eventoRef, {
      empresaId,
      ruta: texto(archivo.name, 500),
      bytes,
      tipo: signo > 0 ? "archivo_creado" : "archivo_eliminado",
      fecha: FieldValue.serverTimestamp()
    });
  });
}

exports.contabilizarArchivoCreado = onObjectFinalized(
  { region: REGION, maxInstances: 5 },
  evento => registrarCambioStorage(evento, 1)
);

exports.contabilizarArchivoEliminado = onObjectDeleted(
  { region: REGION, maxInstances: 5 },
  evento => registrarCambioStorage(evento, -1)
);

function operacionArchivoOT(operacion) {
  return onCall({ ...CALLABLE_OPTIONS, timeoutSeconds: 120, memory: "512MiB", concurrency: 1 }, async request => {
    const usuario = await obtenerSolicitante(request);
    try {
      return await operacion({ db, bucket, usuario, datos: request.data || {} });
    } catch (error) {
      const codigos = ["permission-denied", "failed-precondition", "invalid-argument", "not-found", "internal", "resource-exhausted"];
      if (codigos.includes(error.code)) throw new HttpsError(error.code, error.message);
      console.error("operacionArchivoOT", error.code || error.name);
      throw new HttpsError("internal", "No fue posible completar la operación del archivo.");
    }
  });
}

exports.subirArchivoOT = operacionArchivoOT(archivosOT.subirArchivoOT);
exports.eliminarArchivoOT = operacionArchivoOT(archivosOT.eliminarArchivoOT);
exports.subirArchivoEmpresa = operacionArchivoOT(archivosEmpresa.subirArchivoEmpresa);
exports.eliminarArchivoEmpresa = operacionArchivoOT(archivosEmpresa.eliminarArchivoEmpresa);

exports.gestionarInventarioServicio = onCall(CALLABLE_OPTIONS, async request => {
  const usuario = await obtenerSolicitante(request);
  try {
    return await require("./inventario-servicio").gestionarServicio({ db, bucket, usuario, datos: request.data || {} });
  } catch (error) {
    if (["permission-denied","failed-precondition","invalid-argument","not-found","already-exists","resource-exhausted"].includes(error.code)) {
      throw new HttpsError(error.code, error.message);
    }
    console.error("gestionarInventarioServicio", error.code || error.name);
    throw new HttpsError("internal", "No fue posible guardar el movimiento. Reintenta sin cambiar sus datos.");
  }
});

exports.gestionarInventarioTaller = onCall(CALLABLE_OPTIONS, async request => {
  const usuario = await obtenerSolicitante(request);
  try {
    return await require("./inventario-taller").gestionarTaller({ db, bucket, usuario, datos: request.data || {} });
  } catch (error) {
    if (["permission-denied","failed-precondition","invalid-argument","not-found","already-exists","resource-exhausted"].includes(error.code)) {
      throw new HttpsError(error.code, error.message);
    }
    console.error("gestionarInventarioTaller", error.code || error.name);
    throw new HttpsError("internal", "No fue posible guardar el movimiento. Reintenta sin cambiar sus datos.");
  }
});

exports.limpiarIdentidadEmpresa = onDocumentUpdated({
  document: "empresas/{empresaId}", region: REGION, retry: true, maxInstances: 1, timeoutSeconds: 120
}, async evento => {
  if (await require('./guardia-recuperacion').omitirEvento(db, evento.params.empresaId, evento.time)) return;
  await require("./limpieza-identidad").limpiarIdentidadAnterior({ db, bucket, empresaId: evento.params.empresaId,
    anterior: evento.data.before.data().brandingInforme, actual: evento.data.after.data().brandingInforme });
});

exports.limpiarEvidenciasOT = onDocumentUpdated({
  document: "ots/{otId}", region: REGION, retry: true, maxInstances: 1, timeoutSeconds: 540
}, async evento => {
  if (await require('./guardia-recuperacion').omitirEvento(db, evento.data.after.data()?.empresaId || evento.data.before.data()?.empresaId, evento.time)) return;
  await require("./limpieza-evidencias").limpiarEvidenciasRetiradas({ db, bucket, otId: evento.params.otId,
    anterior: evento.data.before.data(), actual: evento.data.after.data() });
});

exports.limpiarArchivosDocumentoSheq = onDocumentWritten({
  document: "sheqDocumentos/{documentoId}", region: REGION, retry: true, maxInstances: 1, timeoutSeconds: 540
}, async evento => {
  if (await require('./guardia-recuperacion').omitirEvento(db, evento.data.after.data()?.empresaId || evento.data.before.data()?.empresaId, evento.time)) return;
  await require("./limpieza-sheq").limpiarDocumentoSheq({ db, bucket,
    anterior: evento.data.before.data(), actual: evento.data.after.data() });
});

exports.limpiarArchivosVehiculoSheq = onDocumentDeleted({
  document: "sheqVehiculos/{vehiculoId}", region: REGION, retry: true, maxInstances: 1, timeoutSeconds: 540
}, async evento => {
  if (await require('./guardia-recuperacion').omitirEvento(db, evento.data.data()?.empresaId, evento.time)) return;
  await require("./limpieza-sheq").limpiarVehiculoSheq({ db, bucket,
    vehiculoId: evento.params.vehiculoId, anterior: evento.data.data() });
});

exports.limpiarIdentidadSucursal = onDocumentUpdated({
  document: "sucursales/{sucursalId}", region: REGION, retry: true, maxInstances: 1, timeoutSeconds: 120
}, async evento => {
  const anterior = evento.data.before.data(), actual = evento.data.after.data();
  if (await require('./guardia-recuperacion').omitirEvento(db, actual.empresaId || anterior.empresaId, evento.time)) return;
  if (!actual.empresaId || anterior.empresaId !== actual.empresaId) return;
  await require("./limpieza-identidad").limpiarIdentidadAnterior({ db, bucket, empresaId: actual.empresaId, sucursalId: evento.params.sucursalId,
    anterior: anterior.identidadVisual?.brandingInforme, actual: actual.identidadVisual?.brandingInforme });
});

exports.conciliarReservasAlmacenamiento = onSchedule({
  schedule: "every 60 minutes", region: REGION, timeoutSeconds: 300, maxInstances: 1, concurrency: 1
}, async () => {
  const resultado = await require("./conciliacion-reservas").conciliarReservas({ db, bucket });
  console.info("conciliarReservasAlmacenamiento", resultado);
});

exports.validarComentariosOT = onCall(CALLABLE_OPTIONS, async request => {
  const usuario = await obtenerSolicitante(request);
  const otId = texto(request.data?.otId, 128);
  if(request.data?.accion==='responder') {
    if(!otId || otId.includes('/'))throw new HttpsError('invalid-argument','OT no válida.');
    await exigirEmpresaOperativa(usuario.empresaId,usuario);
    try {return await require('./respuesta-observacion').responderObservacion({db,usuario,datos:{...request.data,otId}});}
    catch(error){throw new HttpsError(error.code || 'internal',error.message);}
  }
  if (!otId || otId.includes("/") || !request.data?.etapas || typeof request.data.etapas !== "object") {
    throw new HttpsError("invalid-argument", "La OT y sus etapas son obligatorias.");
  }
  await exigirEmpresaOperativa(usuario.empresaId, usuario);
  try {
    await autorizarEtapasOT({
      db, usuario, otId, etapas: request.data.etapas,
      empresaId: request.data.empresaId, sucursalId: request.data.sucursalId,
      venceEn: Timestamp.fromMillis(Date.now() + 5 * 60 * 1000),
      evidencias: {
        bucketName: bucket.name,
        obtenerAutorArchivo: async ruta => {
          const [metadata] = await bucket.file(ruta).getMetadata();
          return metadata.metadata?.creadoPorUid || "";
        }
      }
    });
  } catch (error) {
    throw new HttpsError("permission-denied", error.message);
  }
  return { ok: true };
});

exports.crearUsuarioEmpresa = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const empresaId = texto(request.data?.empresaId, 80);
  const rol = texto(request.data?.rol, 40);
  const nombre = texto(request.data?.nombre, 80);
  const apellido = texto(request.data?.apellido, 80);
  const correo = texto(request.data?.correo, 160).toLowerCase();
  const sucursalId = texto(request.data?.sucursalId, 100);

  if (!empresaId || !nombre || !correoValido(correo)) {
    throw new HttpsError("invalid-argument", "Nombre, correo y empresa son obligatorios.");
  }
  if (!puedeAdministrarEmpresa(solicitante, empresaId)) {
    throw new HttpsError("permission-denied", "No puedes administrar esta empresa.");
  }
  validarRolCreable(solicitante, rol);

  const empresaParaUsuario=await exigirEmpresaOperativa(empresaId,solicitante);
  if(!empresaParaUsuario.data()?.contratacionPorSucursal)await validarCupoUsuariosEmpresa(empresaId, solicitante);

  if (solicitante.rol === "admin_sucursal" &&
      (!sucursalId || solicitante.sucursalId !== sucursalId)) {
    throw new HttpsError("permission-denied", "Solo puedes crear usuarios en tu sucursal.");
  }

  if (sucursalId) {
    const sucursalSnap = await db.collection("sucursales").doc(sucursalId).get();
    if (!sucursalSnap.exists || sucursalSnap.data().empresaId !== empresaId) {
      throw new HttpsError("invalid-argument", "La sucursal no pertenece a la empresa.");
    }
  }

  const temporal = passwordTemporal();
  let cuenta;
  try {
    cuenta = await auth.createUser({
      email: correo,
      password: temporal,
      displayName: `${nombre} ${apellido}`.trim(),
      disabled: false
    });
    await require('./contratos-sucursal').guardarUsuario({db,empresaId,usuarioId:cuenta.uid,crear:true,cambios:{
      uid: cuenta.uid,
      empresaId,
      sucursalId:rol==='admin_empresa'?'':sucursalId,
      ...(rol==='admin_empresa'?{sucursalFacturacionId:sucursalId}:{}),
      nombre,
      apellido,
      nombreCompleto: `${nombre} ${apellido}`.trim(),
      correo,
      telefono: "",
      cargo: "",
      rol,
      foto: "",
      activo: true,
      debeCambiarPassword: true,
      primerIngreso: true,
      creadoPor: solicitante.uid,
      creadoPorNombre: solicitante.nombreCompleto || solicitante.nombre || "Administrador",
      fechaCreacion: FieldValue.serverTimestamp(),
      fechaActualizacion: FieldValue.serverTimestamp(),
      ultimoAcceso: null,
      permisos: permisosPorRol(rol)
    }});
  } catch (error) {
    if (cuenta?.uid) await auth.deleteUser(cuenta.uid).catch(() => {});
    if (error?.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "El correo ya está registrado.");
    }
    if(['resource-exhausted','failed-precondition','permission-denied'].includes(error.code))throw new HttpsError(error.code,error.message);
    console.error("crearUsuarioEmpresa", error);
    throw new HttpsError("internal", "No fue posible crear el usuario.");
  }

  await registrarAuditoria({
    solicitante, empresaId, accion: "usuario_creado",
    objetivoId: cuenta.uid, detalle: `${correo} (${rol})`
  });
  return { uid: cuenta.uid, correo, passwordTemporal: temporal };
});

exports.crearSucursalEmpresa = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  if (solicitante.rol === "admin_sucursal") {
    throw new HttpsError(
      "permission-denied",
      "Solo el administrador de empresa puede crear sucursales."
    );
  }
  const empresaId = texto(request.data?.empresaId, 80);
  const nombre = texto(request.data?.nombre, 120);
  const codigo = texto(request.data?.codigo, 40).toUpperCase();
  const ciudad = texto(request.data?.ciudad, 100);
  const direccion = texto(request.data?.direccion, 180);
  const telefono = texto(request.data?.telefono, 40);

  if (!empresaId || !nombre || !codigo || !ciudad) {
    throw new HttpsError(
      "invalid-argument",
      "Empresa, nombre, código y ciudad son obligatorios."
    );
  }
  if (!puedeAdministrarEmpresa(solicitante, empresaId)) {
    throw new HttpsError("permission-denied", "No puedes administrar esta empresa.");
  }

  const empresaSnap = await exigirEmpresaOperativa(empresaId, solicitante);

  if(empresaSnap.data().contratacionPorSucursal){
    if(empresaSnap.data().pruebaGratuita?.estado==='activa')throw new HttpsError('failed-precondition','Durante la prueba solo se permite una sucursal. Contrata primero un plan.');
    if(solicitante.rol!=='super_admin')throw new HttpsError('permission-denied','Solicita a Super Admin la contratación de otra sucursal.');
    const pid=request.data?.planId||empresaSnap.data().plan,plantilla=(await db.collection('planes').doc(pid).get()).data()||{};
    let contrato;try{contrato=require('./contratos-sucursal').desdePlan(pid,plantilla,request.data?.extras||{});}catch(e){throw new HttpsError(e.code||'invalid-argument',e.message);}
    const ref=db.collection('sucursales').doc();
    await db.runTransaction(async tx=>{
      const er=db.collection('empresas').doc(empresaId),e=await tx.get(er),same=await tx.get(db.collection('sucursales').where('empresaId','==',empresaId).where('codigo','==',codigo));
      if(!e.exists||!empresaPermiteOperacion(e.data()))throw new HttpsError('failed-precondition','La empresa no permite contratar sucursales.');
      if(same.docs.length)throw new HttpsError('already-exists','Ya existe una sucursal con ese código.');
      tx.update(er,{versionSucursales:Number(e.data().versionSucursales||0)+1});
      tx.set(ref,{empresaId,nombre,codigo,ciudad,direccion,telefono,activa:true,contrato,storageCuotaVersion:1,storageUsadoBytes:0,storageReservadoBytes:0,storageArchivos:0,fechaCreacion:FieldValue.serverTimestamp()});
    });
    await registrarAuditoria({solicitante,empresaId,accion:'sucursal_contratada',objetivoId:ref.id,detalle:contrato.planId});return{id:ref.id};
  }

  const sucursalesRef = db.collection("sucursales");
  const [sucursalesSnap, codigoSnap] = await Promise.all([
    sucursalesRef.where("empresaId", "==", empresaId).get(),
    sucursalesRef
      .where("empresaId", "==", empresaId)
      .where("codigo", "==", codigo)
      .limit(1)
      .get()
  ]);
  const maxSucursales = Number(empresaSnap.data().maxSucursales || 0);
  if (maxSucursales > 0 && sucursalesSnap.size >= maxSucursales) {
    throw new HttpsError(
      "resource-exhausted",
      `La empresa alcanzó el máximo de ${maxSucursales} sucursales de su plan.`
    );
  }
  if (!codigoSnap.empty) {
    throw new HttpsError("already-exists", "Ya existe una sucursal con ese código.");
  }

  const sucursalRef = sucursalesRef.doc();
  await sucursalRef.set({
    empresaId,
    nombre,
    codigo,
    ciudad,
    direccion,
    telefono,
    activa: true,
    creadoPor: solicitante.uid,
    fechaCreacion: FieldValue.serverTimestamp(),
    fechaActualizacion: FieldValue.serverTimestamp()
  });
  await registrarAuditoria({
    solicitante,
    empresaId,
    accion: "sucursal_creada",
    objetivoId: sucursalRef.id,
    detalle: `${nombre} (${codigo})`
  });

  return { id: sucursalRef.id };
});

exports.cambiarEstadoSucursal = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const sucursalId = texto(request.data?.sucursalId, 100);
  const activa = request.data?.activa === true;

  if (!sucursalId) {
    throw new HttpsError("invalid-argument", "Falta la sucursal.");
  }
  if (!["super_admin", "admin_empresa"].includes(solicitante.rol)) {
    throw new HttpsError(
      "permission-denied",
      "Solo el administrador de empresa puede cambiar el estado de una sucursal."
    );
  }

  const sucursalRef = db.collection("sucursales").doc(sucursalId);
  const sucursalSnap = await sucursalRef.get();
  if (!sucursalSnap.exists) {
    throw new HttpsError("not-found", "La sucursal no existe.");
  }

  const sucursal = sucursalSnap.data();
  if (solicitante.rol === "admin_empresa" &&
      solicitante.empresaId !== sucursal.empresaId) {
    throw new HttpsError(
      "permission-denied",
      "No puedes administrar sucursales de otra empresa."
    );
  }
  await exigirEmpresaOperativa(sucursal.empresaId, solicitante);
  if (sucursal.activa === activa) {
    return { ok: true, activa, sinCambios: true };
  }

  if (!activa) {
    const otsSnap = await db.collection("ots")
      .where("sucursalId", "==", sucursalId)
      .get();
    const otsAbiertas = otsSnap.docs.filter(documento => {
      const ot = documento.data();
      return ot.empresaId === sucursal.empresaId &&
        ot.cerrada !== true &&
        ot.estado !== "CERRADA";
    });

    if (otsAbiertas.length) {
      throw new HttpsError(
        "failed-precondition",
        `No puedes desactivar esta sucursal porque tiene ${otsAbiertas.length} OT abierta(s).`
      );
    }
  }

  const usuariosSnap = await db.collection("usuarios")
    .where("sucursalId", "==", sucursalId)
    .get();
  const usuariosSucursal = usuariosSnap.docs.filter(
    documento => documento.data().empresaId === sucursal.empresaId
  );

  const usuariosACambiar = usuariosSucursal.filter(documento => {
    const usuario = documento.data();
    return activa
      ? usuario.suspendidoPorSucursal === true
      : usuario.activo === true;
  });

  if (activa) {
    await sucursalRef.update({
      activa: true,
      fechaActualizacion: FieldValue.serverTimestamp(),
      actualizadoPor: solicitante.uid
    });
  }

  for (let inicio = 0; inicio < usuariosACambiar.length; inicio += 400) {
    const batch = db.batch();
    usuariosACambiar.slice(inicio, inicio + 400).forEach(documento => {
      batch.update(documento.ref, {
        activo: activa,
        suspendidoPorSucursal: !activa,
        fechaActualizacion: FieldValue.serverTimestamp(),
        actualizadoPor: solicitante.uid
      });
    });
    await batch.commit();
  }

  for (let inicio = 0; inicio < usuariosACambiar.length; inicio += 20) {
    await Promise.all(usuariosACambiar.slice(inicio, inicio + 20).map(async documento => {
      await auth.updateUser(documento.id, { disabled: !activa });
      if (!activa) await auth.revokeRefreshTokens(documento.id);
    }));
  }

  if (!activa) {
    await sucursalRef.update({
      activa: false,
      fechaActualizacion: FieldValue.serverTimestamp(),
      actualizadoPor: solicitante.uid
    });
  }

  await registrarAuditoria({
    solicitante,
    empresaId: sucursal.empresaId,
    accion: activa ? "sucursal_activada" : "sucursal_desactivada",
    objetivoId: sucursalId,
    detalle: sucursal.nombre || sucursal.codigo || sucursalId
  });

  return { ok: true, activa };
});

exports.obtenerDesgloseAlmacenamiento = onCall(
  { ...CALLABLE_OPTIONS, timeoutSeconds: 300, memory: "512MiB", maxInstances: 1 },
  async request => {
    const usuario = await obtenerSolicitante(request);
    try {
      return await require("./desglose-storage").obtenerDesglose({ db, bucket, usuario, empresaId: texto(request.data?.empresaId, 128) });
    } catch (error) {
      if (error.code === "permission-denied") throw new HttpsError(error.code, error.message);
      throw error;
    }
  }
);

for (const [nombre, metodo] of [["crearOTFlujoLibre", "crearOT"], ["actualizarOTFlujoLibre", "actualizarOT"], ["obtenerPlantillaFlujoLibre", "obtenerPlantilla"]]) {
  exports[nombre] = onCall({ ...CALLABLE_OPTIONS, maxInstances:2, concurrency:4, memory:"512MiB", timeoutSeconds:120 }, async request => {
    const usuario = await obtenerSolicitante(request);
    try {
      return await require("./flujo-libre")[metodo]({ db, bucket, usuario, datos: request.data || {} });
    } catch (error) {
      if (["permission-denied", "failed-precondition", "invalid-argument", "not-found", "resource-exhausted"].includes(error.code)) throw new HttpsError(error.code, error.message);
      throw error;
    }
  });
}

exports.recalcularAlmacenamientoEmpresa = onCall(
  { ...CALLABLE_OPTIONS, timeoutSeconds: 300, memory: "512MiB", maxInstances: 2 },
  async request => {
    const solicitante = await obtenerSolicitante(request);
    const empresaId = texto(request.data?.empresaId, 128);
    if (!empresaId || !puedeAdministrarEmpresa(solicitante, empresaId)) {
      throw new HttpsError("permission-denied", "No puedes consultar esta empresa.");
    }

    const empresaRef = db.collection("empresas").doc(empresaId);
    const empresaSnap = await empresaRef.get();
    if (!empresaSnap.exists) {
      throw new HttpsError("not-found", "La empresa no existe.");
    }

    if (empresaSnap.data().storageCuotaVersion === 1) {
      return { totalBytes: Number(empresaSnap.data().storageUsadoBytes || 0), totalArchivos: Number(empresaSnap.data().storageArchivos || 0) };
    }
    const inicioMedicion = Date.now();
    await db.runTransaction(async tx => {
      const actual = await tx.get(empresaRef);
      if (actual.data().storageCuotaVersion === 1 || Number(actual.data().storageRecalculando || 0) > Date.now() - 10 * 60 * 1000) {
        throw new HttpsError("failed-precondition", "La medición ya está en curso. Espera un momento y actualiza el panel.");
      }
      tx.update(empresaRef, { storageRecalculando: inicioMedicion });
    });
    const otsSnap = await db.collection("ots")
      .where("empresaId", "==", empresaId)
      .get();
    const papeleraSnap = await db.collection("otsPapelera")
      .where("empresaId", "==", empresaId)
      .get();
    const prefijos = [
      `empresas/${empresaId}/`,
      ...[...otsSnap.docs, ...papeleraSnap.docs].map(documento => `ots/${documento.id}/`)
    ];
    let totalBytes = 0;
    let totalArchivos = 0;
    const rutasContadas = new Set();

    for (const prefix of prefijos) {
      const [archivos] = await bucket.getFiles({ prefix });
      for (const archivo of archivos) {
        if (rutasContadas.has(archivo.name)) continue;
        rutasContadas.add(archivo.name);
        totalBytes += Math.max(0, Number(archivo.metadata?.size || 0));
        totalArchivos += 1;
      }
    }

    await empresaRef.update({
      storageUsadoBytes: totalBytes,
      storageArchivos: totalArchivos,
      storageCuotaVersion: 1, storageReservadoBytes: 0, storageRecalculando: 0,
      storageMedicionInicialEn: inicioMedicion, storageActualizadoEnMs: Date.now(),
      storageActualizadoEn: FieldValue.serverTimestamp(),
      storageRecalculadoPor: solicitante.uid
    });
    await registrarAuditoria({
      solicitante,
      empresaId,
      accion: "storage_recalculado",
      objetivoId: empresaId,
      detalle: `${totalArchivos} archivo(s), ${totalBytes} byte(s)`
    });

    return { totalBytes, totalArchivos };
  }
);

for (const [nombre, restaurar] of [["enviarOTPapelera", false], ["restaurarOTPapelera", true]]) {
  exports[nombre] = onCall(CALLABLE_OPTIONS, async request => {
    const usuario = await obtenerSolicitante(request);
    exigirAutenticacionReciente(request);
    return moverOT({ db, usuario, otId: request.data?.otId, restaurar });
  });
}

exports.eliminarOTPapelera = onCall({ ...CALLABLE_OPTIONS, timeoutSeconds: 540, concurrency: 1 }, async request => {
  const usuario = await obtenerSolicitante(request);
  exigirAutenticacionReciente(request);
  return eliminarDefinitivamenteOT({ db, bucket, usuario, otId: request.data?.otId });
});

exports.limpiarPapeleraOT = onSchedule({
  schedule: "every 120 hours", timeZone: "UTC", region: REGION, timeoutSeconds: 540, maxInstances: 1, concurrency: 1
}, async () => {
  const resultado = await procesarPapelera({ db, bucket });
  console.info("limpiarPapeleraOT", resultado);
  if (resultado.errores) throw new Error("Quedaron OT pendientes; se reintentarán en la próxima ejecución.");
});

exports.cambiarEstadoUsuario = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const usuarioId = texto(request.data?.usuarioId, 128);
  const activo = request.data?.activo === true;
  if (!usuarioId) throw new HttpsError("invalid-argument", "Falta el usuario.");
  if (usuarioId === solicitante.uid && !activo) {
    throw new HttpsError("failed-precondition", "No puedes desactivar tu propia cuenta.");
  }

  const objetivoRef = db.collection("usuarios").doc(usuarioId);
  const objetivoSnap = await objetivoRef.get();
  if (!objetivoSnap.exists) throw new HttpsError("not-found", "El usuario no existe.");
  const objetivo = objetivoSnap.data();
  if (objetivo.rol === "super_admin") {
    throw new HttpsError("permission-denied", "Esta operación no administra superadministradores.");
  }
  if (!activo && ["admin_empresa", "admin_sucursal", "jefe_taller"].includes(objetivo.rol)) {
    exigirAutenticacionReciente(request);
  }
  if (!puedeAdministrarEmpresa(solicitante, objetivo.empresaId)) {
    throw new HttpsError("permission-denied", "No puedes administrar este usuario.");
  }
  await exigirEmpresaOperativa(objetivo.empresaId, solicitante);

  if (solicitante.rol === "admin_sucursal" &&
      (!solicitante.sucursalId || objetivo.sucursalId !== solicitante.sucursalId ||
       ["admin_empresa", "admin_sucursal"].includes(objetivo.rol))) {
    throw new HttpsError("permission-denied", "No puedes administrar este usuario.");
  }

  if (activo && objetivo.suspendidoPorSucursal === true) {
    throw new HttpsError(
      "failed-precondition",
      "Activa la sucursal para recuperar el acceso de este usuario."
    );
  }

  const cuentaAnterior = await auth.getUser(usuarioId);
  try {
    await auth.updateUser(usuarioId, { disabled: !activo });
    await require('./contratos-sucursal').guardarUsuario({db,empresaId:objetivo.empresaId,usuarioId,cambios:{
      activo,
      fechaActualizacion: FieldValue.serverTimestamp(),
      actualizadoPor: solicitante.uid
    }});
  } catch (error) {
    await auth.updateUser(usuarioId, { disabled: cuentaAnterior.disabled }).catch(() => {});
    if(['resource-exhausted','failed-precondition','permission-denied'].includes(error.code))throw new HttpsError(error.code,error.message);
    console.error("cambiarEstadoUsuario", error);
    throw new HttpsError("internal", "No fue posible cambiar el estado del usuario.");
  }

  if (!activo) await auth.revokeRefreshTokens(usuarioId);
  await registrarAuditoria({
    solicitante, empresaId: objetivo.empresaId,
    accion: activo ? "usuario_activado" : "usuario_desactivado",
    objetivoId: usuarioId, detalle: objetivo.correo || ""
  });
  return { ok: true, activo };
});

exports.actualizarSucursalUsuario = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const usuarioId = texto(request.data?.usuarioId, 128);
  const sucursalId = texto(request.data?.sucursalId, 100);

  if (!usuarioId) {
    throw new HttpsError("invalid-argument", "Falta el usuario.");
  }
  if (!["super_admin", "admin_empresa"].includes(solicitante.rol)) {
    throw new HttpsError(
      "permission-denied",
      "Solo el administrador de empresa puede cambiar la sucursal."
    );
  }

  const usuarioRef = db.collection("usuarios").doc(usuarioId);
  const usuarioSnap = await usuarioRef.get();
  if (!usuarioSnap.exists) {
    throw new HttpsError("not-found", "El usuario no existe.");
  }

  const objetivo = usuarioSnap.data();
  if (objetivo.rol === "super_admin") {
    throw new HttpsError(
      "failed-precondition",
      "Este perfil administra toda la empresa y no requiere sucursal."
    );
  }
  exigirAutenticacionReciente(request);
  if (solicitante.rol === "admin_empresa" &&
      solicitante.empresaId !== objetivo.empresaId) {
    throw new HttpsError(
      "permission-denied",
      "No puedes administrar usuarios de otra empresa."
    );
  }
  await exigirEmpresaOperativa(objetivo.empresaId, solicitante);

  let sucursalNombre = "Sin sucursal asignada";
  if (sucursalId) {
    const sucursalSnap = await db.collection("sucursales").doc(sucursalId).get();
    if (!sucursalSnap.exists ||
        sucursalSnap.data().empresaId !== objetivo.empresaId ||
        sucursalSnap.data().activa !== true) {
      throw new HttpsError(
        "invalid-argument",
        "La sucursal seleccionada no está disponible para esta empresa."
      );
    }
    sucursalNombre = sucursalSnap.data().nombre || sucursalId;
  }

  const sucursalAnteriorId = texto(objetivo.sucursalId||objetivo.sucursalFacturacionId, 100);
  if (sucursalAnteriorId === sucursalId) {
    return { ok: true, sucursalId, sinCambios: true };
  }

  let sucursalAnteriorNombre = "Sin sucursal asignada";
  if (sucursalAnteriorId) {
    const anteriorSnap = await db.collection("sucursales").doc(sucursalAnteriorId).get();
    if (anteriorSnap.exists) {
      sucursalAnteriorNombre = anteriorSnap.data().nombre || sucursalAnteriorId;
    }
  }

  const reactivarPorTraslado = objetivo.suspendidoPorSucursal === true;
  const cuentaPrevia=reactivarPorTraslado?await auth.getUser(usuarioId):null;
  try{
  if(reactivarPorTraslado)await auth.updateUser(usuarioId,{disabled:false});
  await require('./contratos-sucursal').guardarUsuario({db,empresaId:objetivo.empresaId,usuarioId,cambios:{
    ...(objetivo.rol==='admin_empresa'?{sucursalFacturacionId:sucursalId}:{sucursalId}),
    ...(reactivarPorTraslado ? { activo: true, suspendidoPorSucursal: false } : {}),
    fechaActualizacion: FieldValue.serverTimestamp(),
    actualizadoPor: solicitante.uid
  }});
  }catch(e){if(cuentaPrevia)await auth.updateUser(usuarioId,{disabled:cuentaPrevia.disabled}).catch(()=>{});throw new HttpsError(e.code||'internal',e.message);}

  await registrarAuditoria({
    solicitante,
    empresaId: objetivo.empresaId,
    accion: sucursalId ? "usuario_sucursal_actualizada" : "usuario_sucursal_removida",
    objetivoId: usuarioId,
    detalle: `${objetivo.correo || usuarioId}: ${sucursalAnteriorNombre} → ${sucursalNombre}`
  });

  return { ok: true, sucursalId };
});

exports.eliminarUsuarioEmpresa = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  exigirAutenticacionReciente(request);
  const usuarioId = texto(request.data?.usuarioId, 128);
  if (!usuarioId || usuarioId === solicitante.uid) {
    throw new HttpsError("failed-precondition", "No puedes eliminar tu propia cuenta.");
  }
  const ref = db.collection("usuarios").doc(usuarioId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "El usuario no existe.");
  const objetivo = snap.data();
  if (objetivo.rol === "super_admin" ||
      !puedeAdministrarEmpresa(solicitante, objetivo.empresaId)) {
    throw new HttpsError("permission-denied", "No puedes eliminar este usuario.");
  }
  if (solicitante.rol === "admin_sucursal" &&
      (!solicitante.sucursalId || objetivo.sucursalId !== solicitante.sucursalId ||
       ["admin_empresa", "admin_sucursal"].includes(objetivo.rol))) {
    throw new HttpsError(
      "permission-denied",
      "Solo puedes eliminar usuarios no administrativos de tu sucursal."
    );
  }
  await exigirEmpresaOperativa(objetivo.empresaId, solicitante);

  await auth.deleteUser(usuarioId);
  await ref.delete();
  await registrarAuditoria({
    solicitante, empresaId: objetivo.empresaId, accion: "usuario_eliminado",
    objetivoId: usuarioId, detalle: objetivo.correo || ""
  });
  return { ok: true };
});

exports.crearEmpresaConAdministrador = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  if (solicitante.rol !== "super_admin") {
    throw new HttpsError("permission-denied", "Solo el superadministrador puede crear empresas.");
  }
  const datos = request.data || {};
  const nombre = texto(datos.nombre, 120);
  const rut = texto(datos.rut, 30);
  const correo = texto(datos.correo, 160).toLowerCase();
  const adminCorreo = texto(datos.adminCorreo, 160).toLowerCase();
  const adminNombre = texto(datos.adminNombre, 80);
  const adminApellido = texto(datos.adminApellido, 80);
  const planId = texto(datos.plan, 60);
  if (!nombre || !rut || !correoValido(correo) ||
      !adminNombre || !correoValido(adminCorreo) || !planId) {
    throw new HttpsError("invalid-argument", "Los datos obligatorios de la empresa no están completos.");
  }

  const [planSnap, configSnap] = await Promise.all([
    db.collection("planes").doc(planId).get(),
    db.collection("configuracionGlobal").doc("sistema").get()
  ]);
  const baseSucursal=PLANES_FLEXIBLES_BASE[planId];
  if(!baseSucursal)throw new HttpsError('invalid-argument','Selecciona uno de los tres planes por sucursal.');
  const rawPlan=planSnap.data()||{};
  const plan = baseSucursal?(rawPlan.modeloContratacion==='sucursal_v1'?{...baseSucursal,...rawPlan,modeloContratacion:'sucursal_v1',maxSucursales:1}:{...rawPlan,...baseSucursal,activo:rawPlan.activo!==false}):(planSnap.exists?rawPlan:null);
  if (!plan || plan.activo === false) {
    throw new HttpsError("failed-precondition", "El plan seleccionado no está disponible.");
  }
  const modulosContratados = normalizarModulosContratados(
    plan.modeloContratacion==='sucursal_v1'?Object.keys(MODULOS_COMERCIALES):(datos.modulosContratados || plan.modulosIncluidos || [])
  );
  const maxModulosElegibles = plan.modeloContratacion==='sucursal_v1'?Object.keys(MODULOS_COMERCIALES).length:Math.max(1, Number(plan.maxModulosElegibles || 1));
  const modulos = expandirModulosContratados(modulosContratados);
  const config = configSnap.exists ? configSnap.data() : {};
  const esPrueba=datos.pruebaGratis===true;
  if(esPrueba&&config.pruebaGratisHabilitada!==true)throw new HttpsError('failed-precondition','La oferta de pruebas gratuitas está deshabilitada.');
  if(esPrueba&&planId!=='esencial')throw new HttpsError('invalid-argument','La prueba utiliza las capacidades de Esencial.');
  const inicioPrueba=Date.now(),prueba=esPrueba?require('./prueba-gratuita').inicial(inicioPrueba,solicitante.uid):null;
  const empresaRef = db.collection("empresas").doc();
  const inicial=plan.modeloContratacion==='sucursal_v1'?db.collection('sucursales').doc():null;
  const temporal = passwordTemporal();
  const fechaInicioSuscripcion = new Date();
  const fechaFinPrueba = new Date(fechaInicioSuscripcion);
  fechaFinPrueba.setUTCDate(fechaFinPrueba.getUTCDate() + (Number(plan.diasPrueba)>0?Number(plan.diasPrueba):30));
  if(prueba)fechaFinPrueba.setTime(prueba.finEn);
  const fechaISO = fecha => fecha.toISOString().slice(0, 10);
  let cuenta;

  try {
    cuenta = await auth.createUser({
      email: adminCorreo,
      password: temporal,
      displayName: `${adminNombre} ${adminApellido}`.trim()
    });
    const batch = db.batch();
    batch.set(empresaRef, {
      nombre, rut, giro: texto(datos.giro, 180), correo,
      telefono: texto(datos.telefono, 40), ciudad: texto(datos.ciudad, 100),
      direccion: "", pais: texto(config.paisPredeterminado || "Chile", 80),
      sitioWeb: "", logo: "",
      colorPrimario: config.colorPrimarioPredeterminado || "#2563eb",
      colorSecundario: config.colorSecundarioPredeterminado || "#8bc34a",
      plan: planId, activa: true, estado: "activa",
      envioCorreosProgramacion: true,
      pruebaElegible:!esPrueba,pruebaElegibleHasta:inicioPrueba+86400000,...(prueba?{pruebaGratuita:prueba}:{}),
      ...(inicial?{contratacionPorSucursal:true,sucursalFacturacionId:inicial.id,maxOSServicioMensuales:plan.maxOSServicioMensuales}:{}),
      suscripcion: {
        estado: esPrueba?'prueba':Number(plan.diasPrueba || 0) > 0 ? "prueba" : "activa",
        modalidad: "mensual",
        medioPago: "transferencia",
        fechaInicio: fechaISO(fechaInicioSuscripcion),
        fechaVencimiento: fechaISO(fechaFinPrueba),
        diasGracia: esPrueba?0:5,
        numeroOrdenCompra: "",
        observaciones: "",
        fechaActualizacion: fechaInicioSuscripcion.toISOString(),
        actualizadoPor: solicitante.uid
      },
      maxUsuarios: Number(plan.maxUsuarios || 0),
      maxOTMensuales: Number(plan.maxOTMensuales || 0),
      maxSucursales: Number(plan.maxSucursales || 0),
      storageCuotaVersion: 1, storageUsadoBytes: 0, storageReservadoBytes: 0, storageArchivos: 0,
      maxStorageGB: Number(plan.maxStorageGB || 0),
      maxModulosElegibles,
      modulosContratados,
      modulos,
      creadoPor: solicitante.uid,
      creadoPorNombre: solicitante.nombreCompleto || solicitante.nombre || "Super Administrador",
      fechaCreacion: FieldValue.serverTimestamp(),
      fechaActualizacion: FieldValue.serverTimestamp()
    });
    batch.set(db.collection("usuarios").doc(cuenta.uid), {
      uid: cuenta.uid, empresaId: empresaRef.id, sucursalId: "",...(inicial?{sucursalFacturacionId:inicial.id}:{}),
      nombre: adminNombre, apellido: adminApellido,
      nombreCompleto: `${adminNombre} ${adminApellido}`.trim(),
      correo: adminCorreo, telefono: "", cargo: "Administrador de Empresa",
      rol: "admin_empresa", activo: true, debeCambiarPassword: true,
      primerIngreso: true, foto: "", creadoPor: solicitante.uid,
      creadoPorNombre: solicitante.nombreCompleto || solicitante.nombre || "Super Administrador",
      fechaCreacion: FieldValue.serverTimestamp(),
      fechaActualizacion: FieldValue.serverTimestamp(), ultimoAcceso: null,
      permisos: permisosPorRol("admin_empresa")
    });
    if(inicial)batch.set(inicial,{empresaId:empresaRef.id,nombre:'Sucursal principal',codigo:'PRINCIPAL',ciudad:texto(datos.ciudad,100),activa:true,contrato:esPrueba?require('./prueba-gratuita').contratoPrueba():require('./contratos-sucursal').desdePlan(planId,plan),storageCuotaVersion:1,storageUsadoBytes:0,storageReservadoBytes:0,storageArchivos:0,fechaCreacion:FieldValue.serverTimestamp(),creadoPor:solicitante.uid});
    await batch.commit();
  } catch (error) {
    if (cuenta?.uid) await auth.deleteUser(cuenta.uid).catch(() => {});
    if (error?.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "El correo del administrador ya está registrado.");
    }
    console.error("crearEmpresaConAdministrador", error);
    throw new HttpsError("internal", "No fue posible crear la empresa.");
  }

  await registrarAuditoria({
    solicitante, empresaId: empresaRef.id, accion: "empresa_creada",
    objetivoId: empresaRef.id, detalle: nombre
  });
  return {
    empresaId: empresaRef.id,
    uidAdmin: cuenta.uid,
    passwordTemporal: temporal
  };
});

exports.solicitarCancelacionEmpresa = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  exigirAutenticacionReciente(request);
  const empresaId = texto(request.data?.empresaId, 128);
  if (!empresaId) {
    throw new HttpsError("invalid-argument", "Falta la empresa que deseas cancelar.");
  }
  if (solicitante.rol !== "super_admin" &&
      !(solicitante.rol === "admin_empresa" && solicitante.empresaId === empresaId)) {
    throw new HttpsError("permission-denied", "Solo el administrador de empresa puede solicitar la cancelación.");
  }

  const empresaRef = db.collection("empresas").doc(empresaId);
  const empresaSnap = await empresaRef.get();
  if (!empresaSnap.exists) throw new HttpsError("not-found", "La empresa no existe.");
  const empresa = empresaSnap.data();
  const estadoActual = texto(empresa.suscripcion?.estado, 60);
  if (["cancelacion_solicitada", "periodo_exportacion", "pendiente_eliminacion", "cancelada"].includes(estadoActual)) {
    throw new HttpsError("already-exists", "La cancelación de esta empresa ya fue solicitada.");
  }

  const ahora = new Date();
  const fechaLimite = new Date(ahora);
  fechaLimite.setUTCDate(fechaLimite.getUTCDate() + 30);
  const cancelacion = {
    estado: "periodo_exportacion",
    fechaSolicitud: ahora.toISOString(),
    fechaLimiteExportacion: fechaLimite.toISOString(),
    eliminacionManual: true,
    solicitadaPor: solicitante.uid,
    solicitadaPorNombre: solicitante.nombreCompleto || solicitante.nombre || solicitante.correo || "Administrador",
    fechaEliminacion: null,
    eliminadoPor: null
  };

  await empresaRef.set({
    activa: false,
    estado: "cancelacion_solicitada",
    cancelacion,
    suscripcion: {
      ...(empresa.suscripcion || {}),
      estado: "periodo_exportacion",
      fechaActualizacion: ahora.toISOString(),
      actualizadoPor: solicitante.uid
    },
    fechaActualizacion: FieldValue.serverTimestamp(),
    actualizadoPor: solicitante.uid
  }, { merge: true });

  await registrarAuditoria({
    solicitante,
    empresaId,
    accion: "cancelacion_empresa_solicitada",
    objetivoId: empresaId,
    detalle: `Respaldo disponible hasta ${fechaLimite.toISOString()}; eliminación exclusivamente manual`
  });

  return { ok: true, fechaSolicitud: ahora.toISOString(), fechaLimiteExportacion: fechaLimite.toISOString() };
});

exports.eliminarEmpresaCompleta = onCall({region:REGION,timeoutSeconds:540,memory:'512MiB',maxInstances:1},async request=>{
 const solicitante=await obtenerSolicitante(request,true);exigirAutenticacionReciente(request);
 if(solicitante.rol!=='super_admin')throw new HttpsError('permission-denied','Solo Super Admin elimina empresas y respaldos.');
 const nombre=process.env.RESPALDOS_EMPRESA_BUCKET;
 if(!nombre)throw new HttpsError('failed-precondition','Falta configurar el destino privado de respaldos. No se eliminó información.');
 try{
  const resultado=await require('./eliminacion-empresa-total').eliminar({db,origen:bucket,respaldos:getStorage().bucket(nombre),empresaId:texto(request.data?.empresaId,128),confirmacion:texto(request.data?.confirmacion,160),aceptaRespaldos:request.data?.aceptaRespaldos,aceptaBorradoReversible:request.data?.aceptaBorradoReversible===true,inmediata:request.data?.inmediata===true,confirmacionInmediata:texto(request.data?.confirmacionInmediata,240),uid:solicitante.uid,documentosDeEmpresa,eliminarCuentas:eliminarCuentasUsuarios});
  if(resultado.ok&&!resultado.repetido)await registrarAuditoria({solicitante,empresaId:resultado.empresaId,accion:'empresa_y_respaldos_eliminados',objetivoId:resultado.empresaId,detalle:'Retirada de datos operativos y copias por empresa verificada.'});
  return resultado;
 }catch(e){if(['invalid-argument','not-found','failed-precondition','aborted'].includes(e.code))throw new HttpsError(e.code,e.message);console.error('eliminarEmpresaCompleta',e.code||e.name);throw new HttpsError('internal','La eliminación no terminó. Se conserva el bloqueo y puede reintentarse; no se ha marcado como completa.');}
});

exports.generarExportacionEmpresa = onCall({
  region: REGION,
  timeoutSeconds: 540,
  memory: "1GiB",
  maxInstances: 2
}, async request => {
  const solicitante = await obtenerSolicitante(request);
  const empresaId = texto(request.data?.empresaId, 128);
  if (!empresaId) throw new HttpsError("invalid-argument", "Falta la empresa que deseas exportar.");
  if (!(solicitante.rol === "admin_empresa" && solicitante.empresaId === empresaId)) {
    throw new HttpsError("permission-denied", "Solo el administrador de empresa puede generar este respaldo.");
  }

  const empresaRef = db.collection("empresas").doc(empresaId);
  const empresaSnap = await empresaRef.get();
  if (!empresaSnap.exists) throw new HttpsError("not-found", "La empresa no existe.");
  const empresa = { id: empresaSnap.id, ...valorExportable(empresaSnap.data()) };
  const colecciones = [
    "usuarios", "sucursales", "clientes", "equipos", "ots", "otsResumen", "otsPapelera",
    "plantillasMantenimiento", "plantillasSucursal", "inventarioItems", "inventarioConfiguraciones", "inventarioServicio", "inventarioServicioMovimientos", "inventarioTaller", "inventarioTallerMovimientos",
    "programaciones", "programacionSemanas", "programacionPublicadaUsuarios",
    "programacionHistorial", "programacionAusencias", "programacionConfirmaciones",
    "sheqContratos", "sheqVehiculos",
    "sheqDocumentos", "logsSistema"
  ];

  try {
    const { ZipArchive } = require("archiver");
    const resultados = await Promise.all(colecciones.map(nombre => documentosDeEmpresa(nombre, empresaId)));
    const asociados = Object.fromEntries(colecciones.map((nombre, indice) => [nombre, resultados[indice]]));
    const pagosSnap = await empresaRef.collection("pagos").get();
    const sucursalesPorId = new Map(asociados.sucursales.map(item => [item.id, item.data().nombre || item.id]));
    const ahora = new Date();
    const vence = new Date(ahora.getTime() + (72 * 60 * 60 * 1000));
    const sello = ahora.toISOString().replace(/[:.]/g, "-");
    const nombreZip = `Respaldo_${nombreSeguro(empresa.nombre, "Empresa").replace(/\s+/g, "_")}_${sello}.zip`;
    const rutaStorage = `exportaciones/${empresaId}/${crypto.randomUUID()}-${nombreZip}`;
    const tokenDescarga = crypto.randomUUID();
    const archivoDestino = bucket.file(rutaStorage);
    const salida = archivoDestino.createWriteStream({
      resumable: false,
      contentType: "application/zip",
      metadata: {
        contentDisposition: `attachment; filename="${nombreZip.replace(/"/g, "")}"`,
        metadata: {
          temporalExport: "true",
          empresaId,
          solicitadoPor: solicitante.uid,
          expiresAt: vence.toISOString(),
          firebaseStorageDownloadTokens: tokenDescarga
        }
      }
    });
    const zip = new ZipArchive({ zlib: { level: 7 } });
    const terminado = new Promise((resolve, reject) => {
      salida.on("finish", resolve);
      salida.on("error", reject);
      zip.on("error", reject);
    });
    zip.pipe(salida);

    const manifiesto = [
      "RESPALDO COMPLETO DE EMPRESA - VECTARIA",
      "",
      `Empresa: ${empresa.nombre || empresaId}`,
      `RUT: ${empresa.rut || "-"}`,
      `Generado: ${ahora.toISOString()}`,
      `Solicitado por: ${solicitante.nombreCompleto || solicitante.correo || solicitante.uid}`,
      "",
      "CONTENIDO",
      "- indices/: registros en CSV para abrir en Excel y respaldo íntegro en JSON.",
      "- ordenes_de_trabajo/: carpeta por OT con resumen PDF, datos JSON y archivos originales.",
      "- configuracion/archivos/: logo, portada y plantillas originales almacenadas por la empresa.",
      "",
      "Las órdenes cerradas no fueron reabiertas ni modificadas para generar este respaldo.",
      "El archivo datos.json es la copia íntegra para una eventual migración o auditoría."
    ].join("\r\n");
    zip.append(manifiesto, { name: "LEEME.txt" });
    zip.append(JSON.stringify(empresa, null, 2), { name: "indices/empresa.json" });

    for (const nombre of colecciones) {
      zip.append(documentosACsv(asociados[nombre]), { name: `indices/${nombre}.csv` });
      zip.append(jsonDocumentos(asociados[nombre]), { name: `indices/${nombre}.json` });
    }
    zip.append(documentosACsv(pagosSnap.docs), { name: "indices/pagos.csv" });
    zip.append(jsonDocumentos(pagosSnap.docs), { name: "indices/pagos.json" });

    let archivosIncluidos = 0;
    for (const documentoOt of asociados.ots) {
      const datosOt = { id: documentoOt.id, ...valorExportable(documentoOt.data()) };
      const numero = valorPrimero(datosOt, ["os", "numeroOT", "numeroOt", "codigo", "folio"]);
      const carpeta = `ordenes_de_trabajo/${nombreSeguro(numero === "-" ? documentoOt.id : `${numero}_${documentoOt.id}`, documentoOt.id)}`;
      zip.append(JSON.stringify(datosOt, null, 2), { name: `${carpeta}/datos_OT.json` });
      zip.append(await crearResumenPdfOt(datosOt, empresa, sucursalesPorId.get(datosOt.sucursalId) || "-"), { name: `${carpeta}/resumen_exportacion_OT.pdf` });
      archivosIncluidos += await anexarArchivosStorage(zip, `ots/${documentoOt.id}/`, `${carpeta}/archivos`);
    }
    for (const documento of asociados.otsPapelera) {
      archivosIncluidos += await anexarArchivosStorage(zip, `ots/${documento.id}/`, `papelera_OT/${nombreSeguro(documento.id, "ot")}/archivos`);
    }
    archivosIncluidos += await anexarArchivosStorage(zip, `empresas/${empresaId}/`, "configuracion/archivos");
    await zip.finalize();
    await terminado;

    const [metadata] = await archivoDestino.getMetadata();
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(rutaStorage)}?alt=media&token=${tokenDescarga}`;
    await registrarAuditoria({
      solicitante,
      empresaId,
      accion: "exportacion_empresa_generada",
      objetivoId: empresaId,
      detalle: `${asociados.ots.length} OT y ${archivosIncluidos} archivos; disponible hasta ${vence.toISOString()}`
    });
    return {
      ok: true,
      nombreArchivo: nombreZip,
      url,
      venceEn: vence.toISOString(),
      bytes: Number(metadata.size || 0),
      resumen: {
        ots: asociados.ots.length,
        usuarios: asociados.usuarios.length,
        sucursales: asociados.sucursales.length,
        clientes: asociados.clientes.length,
        equipos: asociados.equipos.length,
        archivos: archivosIncluidos
      }
    };
  } catch (error) {
    console.error("generarExportacionEmpresa", { empresaId, uid: solicitante.uid, error });
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "No fue posible preparar el respaldo completo. Intenta nuevamente.");
  }
});

exports.publicarProgramacion = onCall(CALLABLE_OPTIONS, async request => {
  const solicitante = await obtenerSolicitante(request);
  const empresaId = texto(request.data?.empresaId, 120);
  const semanaInicio = texto(request.data?.semanaInicio, 10);
  if (!empresaId || !/^\d{4}-\d{2}-\d{2}$/.test(semanaInicio)) {
    throw new HttpsError("invalid-argument", "Empresa y semana son obligatorias.");
  }
  if (!(solicitante.empresaId === empresaId && solicitante.rol === "planificador")) {
    throw new HttpsError("permission-denied", "No puedes publicar esta programación.");
  }
  const sucursalId = solicitante.sucursalId;
  if (!sucursalId) throw new HttpsError("permission-denied", "Debes tener una sucursal asignada.");
  const sucursalSnap = await db.collection("sucursales").doc(sucursalId).get();
  if (!sucursalSnap.exists || sucursalSnap.data().empresaId !== empresaId || sucursalSnap.data().activa === false) {
    throw new HttpsError("permission-denied", "La sucursal no está disponible.");
  }
  const empresaSnap = await exigirEmpresaOperativa(empresaId, solicitante);
  const inicio = new Date(`${semanaInicio}T12:00:00Z`);
  const termino = new Date(inicio);
  termino.setUTCDate(termino.getUTCDate() + 6);
  const semanaTermino = termino.toISOString().slice(0, 10);
  const [asignacionesSnap, semanaSnap, usuariosSnap, confirmacionesSnap] = await Promise.all([
    db.collection("programaciones").where("empresaId", "==", empresaId).where("sucursalId", "==", sucursalId).get(),
    db.collection("programacionSemanas").doc(`${empresaId}_${sucursalId}_${semanaInicio}`).get(),
    db.collection("usuarios").where("empresaId", "==", empresaId).where("sucursalId", "==", sucursalId).get(),
    db.collection("programacionConfirmaciones").where("empresaId", "==", empresaId).where("sucursalId", "==", sucursalId).get()
  ]);
  const actuales = asignacionesSnap.docs
    .map(programacionPublicable)
    .filter(item => item.fecha >= semanaInicio && item.fecha <= semanaTermino);
  if (!actuales.length) throw new HttpsError("failed-precondition", "La semana no tiene asignaciones.");
  const anteriores = Array.isArray(semanaSnap.data()?.snapshotPublicado) ? semanaSnap.data().snapshotPublicado : [];
  const turnosEmergenciaActuales = new Set(
    Array.isArray(semanaSnap.data()?.turnosEmergenciaIds)
      ? semanaSnap.data().turnosEmergenciaIds
      : []
  );
  const turnosEmergenciaAnteriores = new Set(
    Array.isArray(semanaSnap.data()?.snapshotTurnosEmergenciaIds)
      ? semanaSnap.data().snapshotTurnosEmergenciaIds
      : []
  );
  const primeraPublicacion = !anteriores.length;
  const anteriorPorId = new Map(anteriores.map(item => [item.id, item]));
  const actualPorId = new Map(actuales.map(item => [item.id, item]));
  const cambios = [];
  if (primeraPublicacion) {
    actuales.forEach(item => cambios.push({ accion: "Programación semanal", anterior: null, actual: item }));
  } else {
    actuales.forEach(item => {
      const anterior = anteriorPorId.get(item.id);
      if (!anterior) cambios.push({ accion: "Nueva asignación", anterior: null, actual: item });
      else if (JSON.stringify(anterior) !== JSON.stringify(item)) cambios.push({ accion: "Asignación modificada", anterior, actual: item });
    });
    anteriores.forEach(item => {
      if (!actualPorId.has(item.id)) cambios.push({ accion: "Asignación eliminada", anterior: item, actual: null });
    });
  }
  const usuarios = new Map(usuariosSnap.docs.map(item => [item.id, { id: item.id, ...item.data() }]));
  for (const asignacion of actuales) {
    if (idsProgramacion(asignacion).some(id => !usuarios.has(id))) {
      throw new HttpsError("failed-precondition", "Hay participantes que no pertenecen a esta sucursal.");
    }
  }
  for (const id of turnosEmergenciaActuales) {
    if (!usuarios.has(id)) throw new HttpsError("failed-precondition", "El turno contiene usuarios de otra sucursal.");
  }
  const cambiosPorUsuario = new Map();
  cambios.forEach(cambio => {
    const idsAntes = new Set(cambio.anterior ? idsProgramacion(cambio.anterior) : []);
    const idsAhora = new Set(cambio.actual ? idsProgramacion(cambio.actual) : []);
    const ids = new Set([...idsAntes, ...idsAhora]);
    ids.forEach(id => {
      if (!cambiosPorUsuario.has(id)) cambiosPorUsuario.set(id, []);
      let accionUsuario = cambio.accion;
      if (idsAntes.has(id) && !idsAhora.has(id)) accionUsuario = "Retirado de la asignación";
      else if (!idsAntes.has(id) && idsAhora.has(id) && !primeraPublicacion) accionUsuario = "Nueva asignación";
      cambiosPorUsuario.get(id).push({ ...cambio, accion: accionUsuario });
    });
  });
  const usuariosConCambioTurno = new Set([
    ...turnosEmergenciaActuales,
    ...turnosEmergenciaAnteriores
  ].filter(id => turnosEmergenciaActuales.has(id) !== turnosEmergenciaAnteriores.has(id)));
  usuariosConCambioTurno.forEach(id => {
    if (!cambiosPorUsuario.has(id)) cambiosPorUsuario.set(id, []);
  });
  const cantidadCambios = cambios.length + usuariosConCambioTurno.size;
  const lote = db.batch();
  if (cantidadCambios > 0) {
    confirmacionesSnap.docs
      .filter(item => item.data().semanaInicio === semanaInicio)
      .forEach(item => lote.delete(item.ref));
  }
  const correosActivos = empresaSnap.data().envioCorreosProgramacion === true && require("./correos-programacion").habilitado(process.env);
  let identidadCorreo = null;
  if (correosActivos) {
    const servicioCorreo = require("./correos-programacion");
    servicioCorreo.configuracion(process.env);
    const cuenta = await auth.getUser(solicitante.uid);
    if (cuenta.disabled) throw new HttpsError("failed-precondition", "La cuenta del Planificador no está disponible.");
    try {
      identidadCorreo = servicioCorreo.identidad({ empresa: empresaSnap.data(), planificador: solicitante, emailAutenticado: cuenta.email });
    } catch (error) {
      throw new HttpsError("failed-precondition", error.message);
    }
  }
  let enCola = 0;
  let destinatariosPotenciales = 0;
  let sinCorreo = 0;
  for (const [usuarioId, cambiosUsuario] of cambiosPorUsuario) {
    const perfil = usuarios.get(usuarioId);
    const estaDeEmergencia = turnosEmergenciaActuales.has(usuarioId);
    const cambioTurnoEmergencia = usuariosConCambioTurno.has(usuarioId);
    const correo = texto(perfil?.email || perfil?.correo, 160).toLowerCase();
    if (!correoValido(correo)) { sinCorreo += 1; continue; }
    destinatariosPotenciales += 1;
    if (!correosActivos) continue;
    const asuntoBase = primeraPublicacion
      ? `Programación semanal · ${semanaInicio}`
      : `Cambio en tu programación · ${semanaInicio}`;
    const asunto = estaDeEmergencia ? `Turno de emergencia · ${asuntoBase}` : asuntoBase;
    const contenido = require("./correos-programacion").ordenarCambios(cambiosUsuario).map(cambio => {
      const asignacion = cambio.actual || cambio.anterior;
      return detalleProgramacionHtml(asignacion, cambio.accion, companerosProgramacion(asignacion, usuarioId, usuarios));
    }).join("");
    const avisoEmergencia = estaDeEmergencia
      ? `<div style="margin:14px 0;padding:12px 14px;border:1px solid #e6a22b;border-radius:10px;background:#fff4d6;color:#6f4500"><strong>Turno de emergencia</strong><br>Te encuentras asignado al turno de emergencia durante toda esta semana.</div>`
      : cambioTurnoEmergencia
        ? `<div style="margin:14px 0;padding:12px 14px;border:1px solid #cad6e0;border-radius:10px;background:#f5f8fb;color:#42566a"><strong>Turno de emergencia actualizado</strong><br>Ya no figuras asignado al turno de emergencia de esta semana.</div>`
        : "";
    const referencia = db.collection("mail").doc();
    lote.set(referencia, {
      ...identidadCorreo,
      to: correo,
      message: {
        subject: asunto,
        html: `<div style="font-family:Arial,sans-serif;color:#17324a"><div style="padding:18px 20px;border-radius:12px 12px 0 0;background:${estaDeEmergencia ? "#51380d" : "#0b1d33"};color:#fff"><h2 style="margin:0">${escaparHtml(empresaSnap.data().nombre || "Vectaria")}</h2>${estaDeEmergencia ? '<p style="margin:8px 0 0;color:#ffd987;font-weight:bold">TURNO DE EMERGENCIA</p>' : ""}</div><p>Hola ${escaparHtml(perfil?.nombreCompleto || perfil?.nombre || "")},</p><p>${primeraPublicacion ? "Esta es tu programación completa para la semana." : "Se realizaron cambios que afectan tu programación."}</p>${avisoEmergencia}${contenido}<p>Revisa el sistema para consultar la programación vigente.</p></div>`,
        text: `${estaDeEmergencia ? "TURNO DE EMERGENCIA. " : cambioTurnoEmergencia ? "Tu turno de emergencia fue actualizado. " : ""}${primeraPublicacion ? "Programación semanal" : "Cambios de programación"} desde ${semanaInicio}. Ingresa a https://app.vectaria.cl para ver el detalle. Las respuestas a este correo llegarán al Planificador.`
      },
      empresaId, sucursalId, semanaInicio, usuarioId,
      tipo: primeraPublicacion ? "programacion_completa" : "cambio_programacion",
      estadoAplicacion: "pendiente_proveedor_correo",
      creadoPor: solicitante.uid,
      fechaCreacion: FieldValue.serverTimestamp()
    });
    enCola += 1;
  }
  for (const [usuarioId, perfil] of usuarios) {
    if (!['tecnico', 'supervisor'].includes(perfil?.rol) || perfil?.activo === false) continue;
    lote.set(db.collection("programacionPublicadaUsuarios").doc(`${empresaId}_${sucursalId}_${semanaInicio}_${usuarioId}`), {
      empresaId, sucursalId,
      semanaInicio,
      estado: "publicada",
      usuarioId,
      asignaciones: actuales.filter(item => idsProgramacion(item).includes(usuarioId)),
      turnoEmergencia: turnosEmergenciaActuales.has(usuarioId),
      turnosEmergenciaIds: turnosEmergenciaActuales.has(usuarioId) ? [usuarioId] : [],
      fechaPublicacion: FieldValue.serverTimestamp()
    }, { merge: false });
  }
  lote.set(db.collection("programacionSemanas").doc(`${empresaId}_${sucursalId}_${semanaInicio}`), {
    empresaId, sucursalId, semanaInicio, estado: "publicada",
    publicadoPor: solicitante.uid,
    fechaPublicacion: FieldValue.serverTimestamp(),
    cantidadAsignaciones: actuales.length,
    snapshotPublicado: actuales,
    snapshotTurnosEmergenciaIds: [...turnosEmergenciaActuales],
    ultimoEnvio: {
      tipo: primeraPublicacion ? "completo" : "cambios",
      modoPrueba: !correosActivos,
      destinatarios: enCola,
      destinatariosPotenciales,
      cambios: cantidadCambios,
      sinCorreo
    }
  }, { merge: true });
  await lote.commit();
  await registrarAuditoria({ solicitante, empresaId, accion: "programacion_publicada", objetivoId: semanaInicio, detalle: `${primeraPublicacion ? "Completa" : "Cambios"}: ${cantidadCambios}; modo prueba: ${!correosActivos}; correos en cola: ${enCola}` });
  return { ok: true, primeraPublicacion, cambios: cantidadCambios, modoPrueba: !correosActivos, destinatarios: enCola, destinatariosPotenciales, sinCorreo };
});

// Solo se publica el consumidor cuando existe una configuración explícita del servidor.
// Los correos históricos no se recorren ni se reenvían al activarlo.
if (require("./correos-programacion").habilitado(process.env)) {
  const smtpPassword = require("firebase-functions/params").defineSecret("VECTARIA_SMTP_PASSWORD");
  exports.enviarCorreoProgramacion = onDocumentCreated({
    document: "mail/{correoId}", region: REGION, maxInstances: 1, concurrency: 1,
    memory: "256MiB", timeoutSeconds: 120, retry: false, secrets: [smtpPassword]
  }, async event => {
    const servicio = require("./correos-programacion");
    await servicio.procesar({ db, auth, id: event.params.correoId, env: process.env,
      send: mensaje => servicio.enviarSMTP({ cfg: servicio.configuracion(process.env), password: smtpPassword.value(), mensaje }) });
  });
}

exports.limpiarExportacionesExpiradas = onSchedule({
  region: REGION,
  schedule: "every day 03:15",
  timeZone: "America/Santiago",
  timeoutSeconds: 540,
  memory: "256MiB",
  maxInstances: 1,
  concurrency: 1
}, async () => {
  const resultado = await require("./limpieza-exportaciones").limpiarExportaciones({ bucket });
  console.info("limpiarExportacionesExpiradas", resultado);
});

// Administración de respaldos: solo copias separadas; nunca cambia el destino operativo.
exports.gestionarRespaldosSistema = onCall({
  region: REGION, maxInstances: 1, concurrency: 4, timeoutSeconds: 120, memory: "256MiB"
}, async request => {
  const modulo = require("./respaldos-sistema");
  const usuario = await obtenerSolicitante(request);
  const datos = request.data || {};
  const escritura = ["restaurar", "eliminar"].includes(datos.accion);
  try {
    modulo.autorizar(usuario, request, escritura);
    const configuracion = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
    const projectId = getApp().options.projectId || process.env.GCLOUD_PROJECT || configuracion.projectId;
    const api = modulo.crearApi({ token: () => getApp().options.credential.getAccessToken() });
    const gestor = modulo.crearGestor({ db, api, projectId });
    if (datos.accion === "consultar") return await gestor.consultar();
    if (datos.accion === "estado") return await gestor.estado(datos.solicitudId);
    if (datos.accion === "restaurar") return await gestor.solicitar(datos, { ...usuario, uid: request.auth.uid });
    if (datos.accion === "eliminar") return await gestor.eliminar(datos, { ...usuario, uid: request.auth.uid });
    throw new HttpsError("invalid-argument", "Acción de recuperación no válida.");
  } catch (error) {
    if (["unauthenticated", "permission-denied", "invalid-argument", "failed-precondition", "resource-exhausted", "already-exists", "not-found", "unavailable"].includes(error.code)) {
      throw new HttpsError(error.code, error.message);
    }
    console.error("gestionarRespaldosSistema", error.code || error.name);
    throw new HttpsError("internal", "No fue posible completar la consulta de respaldos. Actualiza el estado antes de volver a solicitar una recuperación.");
  }
});

exports.gestionarPruebaGratuita = onCall({...CALLABLE_OPTIONS,maxInstances:2},async request=>{
 const usuario=await obtenerSolicitante(request);
 if(usuario.rol!=='super_admin')throw new HttpsError('permission-denied','Solo Super Admin administra las pruebas.');
 if(request.data?.accion!=='consultar')exigirAutenticacionReciente(request);
 if(request.data?.empresaId)await require('./guardia-recuperacion').exigirDisponible(db,request.data.empresaId);
 try{return await require('./prueba-gratuita').gestionar({db,uid:usuario.uid,datos:request.data||{}});}catch(e){throw new HttpsError(['invalid-argument','not-found','failed-precondition'].includes(e.code)?e.code:'internal',e.message);}
});
exports.vencerPruebasGratuitas = onSchedule({region:REGION,schedule:'every 60 minutes',timeZone:'America/Santiago',maxInstances:1,timeoutSeconds:120},async()=>{
 const ahora=Date.now(),pagina=await db.collection('empresas').where('pruebaGratuita.estado','==','activa').where('pruebaGratuita.finEn','<=',ahora).limit(100).get();
 for(const doc of pagina.docs){if(await require('./guardia-recuperacion').bloqueada(db,doc.id))continue;await db.runTransaction(async tx=>{const s=await tx.get(doc.ref),c=require('./prueba-gratuita').vencimientoAutomatico(s.data(),ahora);if(c)tx.update(doc.ref,c);});}
});

exports.gestionarContratoSucursal = onCall({...CALLABLE_OPTIONS,maxInstances:2},async request=>{
 const solicitante=await obtenerSolicitante(request),d=request.data||{},sid=texto(d.sucursalId,100);
 if(!sid)throw new HttpsError('invalid-argument','Selecciona una sucursal.');
 const ref=db.collection('sucursales').doc(sid),s=await ref.get();if(!s.exists)throw new HttpsError('not-found','Sucursal no encontrada.');
 const b=s.data(),empresaId=b.empresaId;
 if(solicitante.rol!=='super_admin'&&!(solicitante.empresaId===empresaId&&(solicitante.rol==='admin_empresa'||solicitante.sucursalId===sid)))throw new HttpsError('permission-denied','No puedes consultar esta sucursal.');
 await require('./guardia-recuperacion').exigirDisponible(db,empresaId);
 const modulo=require('./contratos-sucursal');
 if(d.accion==='guardar'){
  if(b.contrato?.ajustes?.precioMensualNeto===0){const empresaPrueba=await db.collection('empresas').doc(empresaId).get();if(empresaPrueba.data()?.pruebaGratuita&&empresaPrueba.data().pruebaGratuita.estado!=='convertida')throw new HttpsError('failed-precondition','Usa el panel de prueba gratuita para contratar el plan y finalizar la prueba.');}
  if(solicitante.rol!=='super_admin')throw new HttpsError('permission-denied','Solo Super Admin modifica contratos y cupos.');
  exigirAutenticacionReciente(request);
  if(!texto(d.motivo,500)||texto(d.motivo,500).length<10)throw new HttpsError('invalid-argument','Indica el motivo del ajuste (al menos 10 caracteres).');
  const plantilla=await db.collection('planes').doc(texto(d.planId,60)||'_invalido').get();
  const baseContrato=b.contrato?.planId===d.planId&&b.contrato?.base?b.contrato.base:plantilla.data()||{};
  let c;try{c=modulo.desdePlan(d.planId,baseContrato,d.extras||{},d.ajustes||{});}catch(e){throw new HttpsError(e.code||'invalid-argument',e.message);}
  await db.runTransaction(async tx=>{const actual=await tx.get(ref),e=await tx.get(db.collection('empresas').doc(empresaId));
   if(!actual.exists||actual.data().empresaId!==empresaId||!actual.data().contrato||actual.data().storageCuotaVersion!==1)throw new HttpsError('failed-precondition','Esta sucursal conserva un contrato anterior; requiere migración explícita antes de cambiar su modelo.');
   if((actual.data().versionContrato??null)!==d.versionContrato)throw new HttpsError('failed-precondition','El contrato cambió. Abre nuevamente la ventana.');
   if(e.data()?.activa===false||!empresaPermiteOperacion(e.data()))throw new HttpsError('failed-precondition','La empresa no permite cambios.');
   tx.update(ref,{contrato:c,versionContrato:Number(actual.data().versionContrato||0)+1,contratoActualizadoPor:solicitante.uid,contratoActualizadoEn:Date.now()});
   tx.set(ref.collection('historialContrato').doc(),{empresaId,sucursalId:sid,anterior:actual.data().contrato,actual:c,motivo:texto(d.motivo,500),usuarioId:solicitante.uid,fecha:Date.now()});
  });
 }
 if(!['consultar','guardar'].includes(d.accion))throw new HttpsError('invalid-argument','Acción no válida.');
 const actual=(await ref.get()).data(),periodo=modulo.mesChile(Date.now()),[consumo,users]=await Promise.all([ref.collection('consumosMensuales').doc(periodo).get(),db.collection('usuarios').where('empresaId','==',empresaId).get()]);
 return{sucursalId:sid,empresaId,contrato:actual.contrato||null,versionContrato:actual.versionContrato??null,periodo,consumos:consumo.data()||{},usuariosActivos:users.docs.filter(u=>u.data().rol!=='super_admin'&&(u.data().activo!==false||u.data().suspendidoPorSucursal===true)&&(u.data().sucursalId||u.data().sucursalFacturacionId)===sid).length,storageUsadoBytes:Number(actual.storageUsadoBytes||0),storageReservadoBytes:Number(actual.storageReservadoBytes||0)};
});

exports.gestionarRespaldoEmpresa = onCall({region:REGION,maxInstances:1,concurrency:2,timeoutSeconds:120,memory:'1GiB'},async request=>{
  const usuario=await obtenerSolicitante(request,true),datos=request.data||{};
  try{
    require('./respaldos-sistema').autorizar(usuario,request,['generar','limpiar','recuperar','continuarRecuperacion','cancelarRecuperacion','revertirRecuperacion'].includes(datos.accion));
    const servicio=require('./respaldos-empresa-runtime').servicioRuntime();
    if(datos.accion==='consultar')return {...await servicio.consultar(datos.empresaId),recuperacion:await require('./respaldos-empresa-runtime').recuperacionRuntime().estado(datos.empresaId)};
    if(['recuperar','continuarRecuperacion','cancelarRecuperacion','revertirRecuperacion'].includes(datos.accion)){
      const gestor=require('./respaldos-empresa-runtime').recuperacionRuntime();
      if(datos.accion==='recuperar')return await gestor.solicitar(datos.empresaId,datos.solicitudId,datos,{uid:request.auth.uid});
      if(datos.accion==='continuarRecuperacion')return await gestor.continuar(datos.empresaId,datos.solicitudId);
      if(datos.accion==='cancelarRecuperacion')return await gestor.cancelar(datos.empresaId,datos.solicitudId);
      if(datos.confirmacion!=='REVERTIR '+datos.empresaId)throw new HttpsError('invalid-argument','Confirma la reversión.');
      return await gestor.revertir(datos.empresaId,datos.solicitudId);
    }
    if(datos.accion==='generar'){
      if(datos.confirmacion!=='GENERAR RESPALDO'||datos.aceptaCosto!==true)throw new HttpsError('invalid-argument','Confirma la generación y su costo.');
      return await servicio.solicitar(datos.empresaId,datos.copiaId,{...usuario,uid:request.auth.uid});
    }
    if(datos.accion==='continuar')return await servicio.continuar(datos.empresaId,datos.copiaId);
    if(datos.accion==='preparar')return await servicio.preparar(datos.empresaId,datos.copiaId);
    if(datos.accion==='limpiar')return await servicio.limpiar(datos.empresaId);
    throw new HttpsError('invalid-argument','Acción no válida.');
  }catch(e){
    if(['unauthenticated','permission-denied','failed-precondition','invalid-argument','not-found','resource-exhausted','already-exists'].includes(e.code))throw new HttpsError(e.code,e.message);
    console.error('gestionarRespaldoEmpresa',e.code||e.name);throw new HttpsError('internal','No fue posible completar la operación de respaldo.');
  }
});

// Procesamiento por lotes; cada avance confirmado emite el siguiente paso.
exports.procesarRespaldoEmpresa = onDocumentWritten({document:'respaldosEmpresas/{empresaId}/copias/{copiaId}',region:REGION,maxInstances:1,concurrency:1,memory:'2GiB',timeoutSeconds:540,retry:false},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(after&&before?.revision!==after.revision&&['verificado','incompleto','error'].includes(after.estado)){
    const lock=await db.collection('recuperacionesEmpresas').doc(event.params.empresaId).get();
    if(lock.data()?.bloqueada)await require('./respaldos-empresa-runtime').recuperacionRuntime().procesar(event.params.empresaId,lock.data().solicitudId);
  }
  if(!after||before?.revision===after.revision||['verificado','incompleto','error','vencido'].includes(after.estado))return;
  await require('./respaldos-empresa-runtime').servicioRuntime().procesar(event.params.empresaId,event.params.copiaId);
});

exports.procesarRecuperacionEmpresa = onDocumentWritten({document:'recuperacionesEmpresas/{empresaId}/solicitudes/{solicitudId}',region:REGION,maxInstances:1,concurrency:1,memory:'2GiB',timeoutSeconds:540,retry:false},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(!after||before?.revision===after.revision||['error','completada','cancelada','revertida'].includes(after.estado)||(after.estado==='protegiendo'&&after.esperandoCopia))return;
  await require('./respaldos-empresa-runtime').recuperacionRuntime().procesar(event.params.empresaId,event.params.solicitudId);
});

exports.continuarRecuperacionesEmpresas = onSchedule({region:REGION,schedule:'every 5 minutes',timeZone:'America/Santiago',maxInstances:1,memory:'512MiB',timeoutSeconds:540},async()=>{
  if(process.env.RECUPERACION_EMPRESA_ACTIVA!=='true')return;
  let cursor;
  do {
  let consulta=db.collection('recuperacionesEmpresas').where('bloqueada','==',true).orderBy('__name__').limit(100);
  if(cursor)consulta=consulta.startAfter(cursor);
  const pendientes=await consulta.get();
  for(const d of pendientes.docs){
    if(d.data().tipoBloqueo==='eliminacion_total')continue;
    try{
      const s=d.data().solicitudId,j=(await d.ref.collection('solicitudes').doc(s).get()).data();
      if(!j||j.estado==='error'||j.leaseHasta>Date.now())continue;
      if(j.estado==='protegiendo'){
        const c=await db.collection('respaldosEmpresas').doc(d.id).get();
        if(c.data()?.activa)await require('./respaldos-empresa-runtime').servicioRuntime().continuar(d.id,c.data().activa);
      }
      await require('./respaldos-empresa-runtime').recuperacionRuntime().continuar(d.id,s);
    }catch(e){console.warn('continuar_recuperacion_empresa',{empresaId:d.id,code:e.code||e.name});}
  }
  cursor=pendientes.docs.length===100?pendientes.docs.at(-1):null;
  }while(cursor);
});

exports.programarRespaldosEmpresas = onSchedule({region:REGION,schedule:'every 30 minutes',timeZone:'America/Santiago',maxInstances:1,memory:'512MiB',timeoutSeconds:540},async()=>{
  // Opt-in explícito: un despliegue general no activa copias facturables por sorpresa.
  if(process.env.RESPALDOS_EMPRESA_DIARIO!=='true')return;
  const servicio=require('./respaldos-empresa-runtime').servicioRuntime();
  const chile=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const part=tipo=>chile.find(p=>p.type===tipo)?.value;
  const fecha=part('year')+'-'+part('month')+'-'+part('day'),copyId='diario-'+fecha;
  let cursor;
  do{
    let query=db.collection('empresas').orderBy('__name__').limit(100);if(cursor)query=query.startAfter(cursor);
    const companies=await query.get();
    for(const company of companies.docs){
      if(company.data().activa===false)continue;
      try{
        if(await require('./guardia-recuperacion').bloqueada(db,company.id))continue;
        const control=await db.collection('respaldosEmpresas').doc(company.id).get();
        if(control.data()?.activa){await servicio.continuar(company.id,control.data().activa);continue;}
        if(Number(part('hour'))<3)continue;
        const exists=await db.collection('respaldosEmpresas').doc(company.id).collection('copias').doc(copyId).get();
        if(exists.exists){if(control.data()?.limpiezaPendiente)await servicio.limpiar(company.id);continue;}
        await servicio.limpiar(company.id);
        await servicio.solicitar(company.id,copyId,{uid:'sistema'},'diario');
      }catch(e){console.warn('respaldo_empresa_programado',{empresaId:company.id,code:e.code||e.name});}
    }
    cursor=companies.docs.length===100?companies.docs.at(-1):null;
  }while(cursor);
});
