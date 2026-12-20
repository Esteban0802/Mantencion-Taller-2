const crypto = require("node:crypto");
const VERSION = 1;
function error(code, mensaje) { throw Object.assign(new Error(mensaje), { code }); }
function referencias(db, empresaId, id) {
  const empresa = db.collection("empresas").doc(empresaId);
  return { empresa, reserva: empresa.collection("reservasAlmacenamiento").doc(id) };
}
async function reservarCuota({ db, empresaId, sucursalId='', ruta, bytes, uid, hash }) {
  const id = crypto.createHash("sha256").update(ruta).digest("hex");
  const refs = referencias(db, empresaId, id);
  await db.runTransaction(async tx => {
    const branchRef=sucursalId?db.collection('sucursales').doc(sucursalId):null;
    const [empresa, reserva, branch] = await Promise.all([tx.get(refs.empresa), tx.get(refs.reserva),branchRef?tx.get(branchRef):null]);
    const datos = empresa.data();
    if (!empresa.exists || datos.storageCuotaVersion !== VERSION || datos.storageRecalculando) {
      error("failed-precondition", "El administrador debe medir el uso de almacenamiento desde Configuración antes de nuevas cargas.");
    }
    if (require("./prueba-gratuita").vencida(datos) || datos.activa === false || ["cancelacion_solicitada", "periodo_exportacion", "pendiente_eliminacion", "cancelada"].includes(datos.suscripcion?.estado)) {
      error("failed-precondition", "La empresa no permite nuevas cargas.");
    }
    if (reserva.exists) {
      const actual = reserva.data();
      if (actual.uid !== uid || actual.hash !== hash || actual.bytes !== bytes || (actual.sucursalId&&actual.sucursalId!==sucursalId) || actual.estado === "eliminada") {
        error("failed-precondition", "Esta carga ya finalizó o no coincide. Selecciona nuevamente el archivo.");
      }
      return;
    }
    if(branch?.exists&&branch.data().empresaId!==empresaId)error('permission-denied','Almacenamiento de otra sucursal.');
    const scoped=!!branch?.data()?.contrato;
    if(datos.contratacionPorSucursal&&!scoped)error('failed-precondition','La carga requiere una sucursal con contrato.');
    const cuenta=scoped?branch.data():datos;
    if(scoped&&(cuenta.activa===false||cuenta.storageCuotaVersion!==VERSION||cuenta.storageRecalculando))error('failed-precondition','La sucursal debe estar activa y su almacenamiento medido.');
    const usado = Math.max(0, Number(cuenta.storageUsadoBytes || 0));
    const reservado = Math.max(0, Number(cuenta.storageReservadoBytes || 0));
    const limite = Math.max(0, Number(scoped?cuenta.contrato.maxStorageGB:datos.maxStorageGB || 0)) * 1024 ** 3;
    if (![usado, reservado, limite].every(Number.isFinite)) error("failed-precondition", "La configuración de almacenamiento no es válida.");
    if (scoped?usado+reservado+bytes>limite:(limite&&usado+reservado+bytes>=limite)) {
      error("resource-exhausted", "La carga supera el almacenamiento disponible. Libera espacio o solicita ampliar el plan de la sucursal.");
    }
    tx.update(refs.empresa, { storageReservadoBytes: Number(datos.storageReservadoBytes||0) + bytes });
    if(scoped)tx.update(branchRef,{storageReservadoBytes:reservado+bytes});
    tx.set(refs.reserva, { empresaId, sucursalId:scoped?sucursalId:'', ruta, bytes, uid, hash, estado: "reservada", creadaEn: Date.now() });
  });
  return id;
}
async function actualizarReserva({ db, empresaId, id, eliminar = false, soloPendiente = false }) {
  const refs = referencias(db, empresaId, id);
  await db.runTransaction(async tx => {
    const [empresa, reserva] = await Promise.all([tx.get(refs.empresa), tx.get(refs.reserva)]);
    if (!empresa.exists || !reserva.exists) return;
    const datos = empresa.data(), carga = reserva.data();
    const br=carga.sucursalId?db.collection('sucursales').doc(carga.sucursalId):null,bs=br?await tx.get(br):null;
    if (soloPendiente && carga.estado !== "reservada") return;
    if (carga.estado === "eliminada" || (!eliminar && carga.estado === "confirmada")) return;
    const bytes = Number(carga.bytes || 0);
    const pendiente = carga.estado === "reservada";
    tx.update(refs.empresa, {
      storageReservadoBytes: Math.max(0, Number(datos.storageReservadoBytes || 0) - (pendiente ? bytes : 0)),
      storageUsadoBytes: Math.max(0, Number(datos.storageUsadoBytes || 0) + (eliminar ? (pendiente ? 0 : -bytes) : bytes)),
      storageArchivos: Math.max(0, Number(datos.storageArchivos || 0) + (eliminar ? (pendiente ? 0 : -1) : 1)),
      storageActualizadoEnMs: Date.now()
    });
    tx.update(refs.reserva, { estado: eliminar ? "eliminada" : "confirmada", actualizadaEn: Date.now() });
    if(bs?.exists&&bs.data().empresaId===empresaId){const b=bs.data();tx.update(br,{
      storageReservadoBytes:Math.max(0,Number(b.storageReservadoBytes||0)-(pendiente?bytes:0)),
      storageUsadoBytes:Math.max(0,Number(b.storageUsadoBytes||0)+(eliminar?(pendiente?0:-bytes):bytes)),
      storageArchivos:Math.max(0,Number(b.storageArchivos||0)+(eliminar?(pendiente?0:-1):1)),storageActualizadoEnMs:Date.now()
    });}
  });
}
async function subirConCuota({ db, bucket, empresaId, sucursalId='', ruta, bytes, uid, hash, contentType, verificar, cacheControl }) {
  const archivo = bucket.file(ruta);
  const id = await reservarCuota({ db, empresaId, sucursalId,ruta, bytes: bytes.length, uid, hash });
  const metadata = { creadoPorUid: uid, sha256: hash, cuotaEmpresaId: empresaId, cuotaReservaId: id, ...(sucursalId?{cuotaSucursalId:sucursalId}:{}),firebaseStorageDownloadTokens: crypto.randomUUID() };
  let creado = false;
  try {
    await verificar();
    try {
      await archivo.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType, ...(cacheControl ? { cacheControl } : {}), metadata } });
      creado = true;
    } catch (e) { if (Number(e.code) !== 412) throw e; }
    const [actual] = await archivo.getMetadata();
    if (actual.metadata?.creadoPorUid !== uid || actual.metadata?.sha256 !== hash || actual.metadata?.cuotaReservaId !== id || actual.contentType !== contentType) {
      error("permission-denied", "No puedes reemplazar un archivo existente.");
    }
    try { await verificar(); }
    catch (e) {
      if (creado) await bucket.file(ruta, { generation: actual.generation }).delete({ ignoreNotFound: true });
      throw e;
    }
    await actualizarReserva({ db, empresaId, id });
    return actual;
  } catch (e) {
    // Nunca liberar espacio si el resultado de Storage es desconocido.
    try { await archivo.getMetadata(); }
    catch (consulta) {
      if (Number(consulta.code) === 404) await actualizarReserva({ db, empresaId, id, eliminar: true });
    }
    throw e;
  }
}
module.exports = { reservarCuota, actualizarReserva, subirConCuota };
