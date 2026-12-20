const {validarCorreccion,corregirMovimiento,lineasVigentes}=require("./inventario-correcciones");
const {ACCIONES:ACCIONES_CIERRE,gestionarCierre}=require("./inventario-servicio-cierre");
const crypto = require("node:crypto");
const fallo = (code, message) => { throw Object.assign(new Error(message), { code }); };
const idValido = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(v);
const texto = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const nombre = u => u.nombreCompleto || u.nombre || "Usuario";
const ESTADOS_BLOQUEADOS = ["cancelacion_solicitada", "periodo_exportacion", "pendiente_eliminacion", "cancelada"];

function resumenServicio(items) {
  const esperado = items.reduce((n, i) => n + i.cantidad, 0);
  const recibido = items.reduce((n, i) => n + i.recibido, 0);
  const retirado = items.reduce((n, i) => n + i.retirado, 0);
  const devueltoUtilizable=items.reduce((n,i)=>n+(i.devueltoUtilizable||0),0), devueltoDanado=items.reduce((n,i)=>n+(i.devueltoDanado||0),0);
  return { esperado, recibido, retirado, devueltoUtilizable, devueltoDanado, disponible: recibido - retirado + devueltoUtilizable,
    estado: !recibido ? "Pendiente de recepción" : retirado-devueltoUtilizable === recibido && recibido === esperado ? "Retirado" :
      retirado > 0 ? "Retiro parcial" : "Disponible" };
}

function normalizarItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 100) fallo("invalid-argument", "Agrega entre 1 y 100 repuestos.");
  const ids = new Set();
  return items.map(i => {
    if (!idValido(i.id) || ids.has(i.id) || !texto(i.np,100) || !texto(i.descripcion,300) ||
      !Number.isSafeInteger(i.cantidad) || i.cantidad < 1 || i.cantidad > 1000000) {
      fallo("invalid-argument", "Revisa NP, descripción y cantidades enteras de los repuestos.");
    }
    ids.add(i.id);
    return { id:i.id, np:texto(i.np,100), descripcion:texto(i.descripcion,300), cantidad:i.cantidad };
  });
}

async function gestionarServicio({ db, bucket, usuario, datos, ahora = Date.now(), configuracion = {} }) {
  const taller=configuracion.area==='taller';
  const coleccion=taller?'inventarioTaller':'inventarioServicio',movimientos=taller?'inventarioTallerMovimientos':'inventarioServicioMovimientos';
  const rolesCrear=taller?['jefe_taller','planificador']:['jefe_taller','planificador','bodeguero'];
  if(taller&&['crear','editar'].includes(datos.accion)&&!rolesCrear.includes(usuario?.rol))fallo('permission-denied','Solo Jefe de Taller y Planificador pueden preparar repuestos de Taller.');
  if (!usuario?.activo || !usuario.empresaId || !usuario.sucursalId ||
    !["jefe_taller","planificador","bodeguero"].includes(usuario.rol)) fallo("permission-denied", "No puedes modificar este inventario.");
  if (!idValido(datos.ordenId)) fallo("invalid-argument", "La orden no es válida.");
  const ordenRef = db.collection(coleccion).doc(datos.ordenId);
  const accion = datos.accion;
  const movimiento = ["recibir","retirar","devolver"].includes(accion);
  if (!movimiento && !["crear","editar","ubicar","corregir",...ACCIONES_CIERRE].includes(accion)) fallo("invalid-argument", "La operación no es válida.");
  if ((movimiento || accion === "ubicar" || accion === "corregir") && usuario.rol !== "bodeguero") {
    fallo("permission-denied", "Tu perfil no puede realizar esta operación.");
  }
  if (movimiento && !idValido(datos.movimientoId)) fallo("invalid-argument", "El movimiento no es válido.");
  if(accion === "corregir")validarCorreccion(datos);
  let evidencias = [];
  let huella;
  if (movimiento) {
    if (!Array.isArray(datos.lineas) || !datos.lineas.length || datos.lineas.length > 100 ||
      new Set(datos.lineas.map(i=>i.itemId)).size !== datos.lineas.length ||
      datos.lineas.some(i=>!idValido(i.itemId) || !Number.isSafeInteger(i.cantidad) || i.cantidad <= 0)) {
      fallo("invalid-argument", "Selecciona repuestos y cantidades enteras mayores que cero.");
    }
    if (!Array.isArray(datos.rutas) || !datos.rutas.length || datos.rutas.length > 10 || new Set(datos.rutas).size !== datos.rutas.length) {
      fallo("invalid-argument", "Adjunta entre 1 y 10 evidencias del movimiento.");
    }
    if (accion === "devolver" && (!idValido(datos.retiroId) || !texto(datos.devuelveNombre,180) || !texto(datos.motivo,500) || !["utilizable","danado"].includes(datos.estadoDevolucion))) fallo("invalid-argument", "Completa retiro de origen, quién devuelve, motivo y estado del repuesto.");
    if (["recibir","devolver"].includes(accion)) {
      const fecha = accion === "recibir" ? datos.fechaRecepcion : datos.fechaDevolucion;
      const valida = typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
        Number.isFinite(Date.parse(fecha)) && new Date(fecha).toISOString().slice(0,10) === fecha;
      const hoyChile = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(ahora);
      if (!valida || fecha > hoyChile || fecha < "2000-01-01") fallo("invalid-argument", "La fecha del movimiento debe ser válida y no puede estar en el futuro.");
    }
    huella = crypto.createHash("sha256").update(JSON.stringify({accion,lineas:datos.lineas,rutas:datos.rutas,fechaRecepcion:datos.fechaRecepcion || "",retiraId:datos.retiraId || "",...(accion === "devolver" ? {retiroId:datos.retiroId,devuelveNombre:texto(datos.devuelveNombre,180),motivo:texto(datos.motivo,500),estadoDevolucion:datos.estadoDevolucion,fechaDevolucion:datos.fechaDevolucion} : {})})).digest("hex");
    const prefijo = `empresas/${usuario.empresaId}/${coleccion}/${usuario.sucursalId}/${datos.ordenId}/${datos.movimientoId}/`;
    for (const ruta of datos.rutas) {
      if (typeof ruta !== "string" || !ruta.startsWith(prefijo) || !ruta.slice(prefijo.length) || ruta.slice(prefijo.length).includes("/") || ruta.split("/").some(p=>[".",".."].includes(p))) {
        fallo("permission-denied", "La evidencia no corresponde a este movimiento.");
      }
      const [meta] = await bucket.file(ruta).getMetadata();
      if (meta.metadata?.creadoPorUid !== usuario.uid || meta.metadata?.cuotaEmpresaId !== usuario.empresaId) fallo("permission-denied", "La evidencia no pertenece al usuario.");
      const token = String(meta.metadata?.firebaseStorageDownloadTokens || "").split(",")[0];
      if (!token) fallo("failed-precondition", "No se pudo verificar la evidencia.");
      evidencias.push({ruta,nombre:ruta.slice(prefijo.length).replace(/^[^_]+_/,""),tipo:meta.contentType || "application/octet-stream",
        url:`https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(ruta)}?alt=media&token=${encodeURIComponent(token)}`});
    }
  }
  return db.runTransaction(async tx => {
    const [perfilSnap, empresaSnap, sucursalSnap, ordenSnap] = await Promise.all([
      tx.get(db.collection("usuarios").doc(usuario.uid)),tx.get(db.collection("empresas").doc(usuario.empresaId)),
      tx.get(db.collection("sucursales").doc(usuario.sucursalId)),tx.get(ordenRef)
    ]);
    const perfil=perfilSnap.data(), empresa=empresaSnap.data(), sucursal=sucursalSnap.data();
    if (!perfilSnap.exists || perfil.activo !== true || perfil.rol !== usuario.rol || perfil.empresaId !== usuario.empresaId || perfil.sucursalId !== usuario.sucursalId ||
      !sucursalSnap.exists || sucursal.empresaId !== usuario.empresaId || sucursal.activa === false) fallo("permission-denied", "La asignación del usuario o sucursal cambió.");
    if (!empresaSnap.exists || require("./prueba-gratuita").vencida(empresa) || empresa.activa === false || ESTADOS_BLOQUEADOS.includes(empresa.suscripcion?.estado) || empresa.modulos?.inventario === false) {
      fallo("failed-precondition", "La empresa no permite operar en Inventario.");
    }
    const orden=ordenSnap.data();
    if (ordenSnap.exists && (orden.empresaId !== usuario.empresaId || orden.sucursalId !== usuario.sucursalId)) fallo("permission-denied", "La OS pertenece a otra empresa o sucursal.");
    const espejo=configuracion.adaptador?await configuracion.adaptador.leer(tx,orden,datos):null;
    const sincronizar=actual=>configuracion.adaptador?.escribir(tx,espejo,actual);
    if(ACCIONES_CIERRE.includes(accion))return gestionarCierre({tx,db,ordenRef,orden,datos,usuario:{...perfil,uid:usuario.uid},ahora,coleccionMovimientos:movimientos,rolAprobador:taller?'jefe_taller':'planificador'});
    if(accion === "corregir")return corregirMovimiento({tx,db,ordenRef,orden,datos,usuario:{...perfil,uid:usuario.uid},ahora,movimientos,resumir:resumenServicio,sincronizar});
    if(orden?.cerrada && !movimiento && accion!=="crear")fallo("failed-precondition","La OS está cerrada y no admite modificaciones.");
    if (accion === "ubicar") {
      if (!ordenSnap.exists) fallo("not-found","La OS no existe.");
      if (datos.version !== orden.version) fallo("failed-precondition","La OS cambió. Recarga sus datos.");
      if (!texto(datos.ubicacion,180)) fallo("invalid-argument","Indica una ubicación.");
      sincronizar({...orden,ubicacion:texto(datos.ubicacion,180)});
      tx.update(ordenRef,{ubicacion:texto(datos.ubicacion,180),ubicacionAnterior:orden.ubicacion || "",ubicacionActualizadaPor:usuario.uid,fechaUbicacion:ahora,version:orden.version+1,fechaActualizacion:ahora});
      return {ok:true,ordenId:datos.ordenId};
    }
    if (accion === "crear" || accion === "editar") {
      const identificacion = Object.fromEntries(["cliente","os","equipo","serie"].map(k=>[k,texto(datos[k],180)]));
      if (Object.values(identificacion).some(v=>!v)) fallo("invalid-argument", "Completa cliente, OS, equipo y serie.");
      const nuevos=normalizarItems(datos.items);
      let referenciaExcel = null;
      if (datos.referenciaExcel != null) {
        if (accion !== "crear" || !(taller?rolesCrear:["bodeguero"]).includes(usuario.rol)) fallo("permission-denied", "Solo Bodega puede importar el inventario de Servicio.");
        const origen=datos.referenciaExcel;
        if (!origen || typeof origen !== "object" || !texto(origen.archivo,180) || !texto(origen.hoja,100) ||
          !Array.isArray(origen.filas) || !origen.filas.length || origen.filas.length>100) fallo("invalid-argument", "Revisa el origen de la importación.");
        referenciaExcel={archivo:texto(origen.archivo,180),hoja:texto(origen.hoja,100),
          filas:origen.filas.map(f=>{
            if (!Number.isSafeInteger(f.numero) || f.numero<1 || f.numero>1000000) fallo("invalid-argument", "La fila de origen no es válida.");
            return {numero:f.numero,...Object.fromEntries(["fechaRecepcion","fechaIngreso","recibio","fechaRetiro","retira"].map(k=>[k,texto(String(f[k] ?? ""),180)]))};
          }),importadoPor:usuario.uid,importadoPorNombre:nombre(perfil),fechaImportacion:ahora};
      }
      if (accion === "crear" && ordenSnap.exists) {
        if (orden.creadoPor === usuario.uid && Object.keys(identificacion).every(k=>orden[k]===identificacion[k]) &&
          JSON.stringify(orden.items.map(({id,np,descripcion,cantidad})=>({id,np,descripcion,cantidad})))===JSON.stringify(nuevos)) return {ok:true,ordenId:datos.ordenId,repetido:true};
        fallo("already-exists", "Esta orden ya existe. Actualiza el listado.");
      }
      if (accion === "editar" && (!ordenSnap.exists || datos.version !== orden.version)) fallo("failed-precondition", "La OS cambió. Recarga sus datos antes de editar.");
      if (accion === "editar" && (orden.tieneMovimientos || orden.items.some(i=>i.recibido>0 || i.retirado>0))) fallo("failed-precondition", "La OS ya tiene movimientos. Sus datos se conservan para mantener la trazabilidad.");
      const items=nuevos.map(i=>({...i,recibido:0,retirado:0}));
      const consumir=accion==='crear'&&!taller?await require('./contratos-sucursal').consumirOrden({tx,db,sucursalId:usuario.sucursalId,empresaId:usuario.empresaId,tipo:'os',ahora}):()=>{};
      consumir();
      sincronizar({...identificacion,items,ubicacion:texto(datos.ubicacion,180)});
      tx.set(ordenRef,{...identificacion,ubicacion:texto(datos.ubicacion,180),empresaId:usuario.empresaId,sucursalId:usuario.sucursalId,items,...resumenServicio(items),
        version:(orden?.version || 0)+1,creadoPor:orden?.creadoPor || usuario.uid,fechaIngreso:orden?.fechaIngreso ?? ahora,
        ...(referenciaExcel ? {referenciaExcel} : orden?.referenciaExcel ? {referenciaExcel:orden.referenciaExcel} : {}),
        actualizadoPor:usuario.uid,fechaActualizacion:ahora});
      return {ok:true,ordenId:datos.ordenId};
    }
    if (!ordenSnap.exists) fallo("not-found", "La OS no existe.");
    const movRef=db.collection(movimientos).doc(`${datos.ordenId}_${datos.movimientoId}`);
    const previo=await tx.get(movRef);
    if (previo.exists) {
      if (previo.data().huella !== huella || previo.data().registradoPor !== usuario.uid) fallo("already-exists", "El identificador corresponde a otro movimiento.");
      return {ok:true,ordenId:datos.ordenId,movimientoId:datos.movimientoId,repetido:true};
    }
    if(orden.cerrada)fallo("failed-precondition","La OS está cerrada y no admite movimientos.");
    let retira=null;
    if (accion === "retirar") {
      if (!idValido(datos.retiraId)) fallo("invalid-argument", "Selecciona quién retira.");
      const snap=await tx.get(db.collection("usuarios").doc(datos.retiraId));retira=snap.data();
      if (!snap.exists || retira.activo !== true || retira.empresaId !== usuario.empresaId || retira.sucursalId !== usuario.sucursalId ||
        !["tecnico","supervisor","jefe_taller"].includes(retira.rol)) fallo("permission-denied", "El trabajador debe estar activo y pertenecer a esta sucursal.");
    }
    let retiroRef, retiroOrigen;
    if (accion === "devolver") {
      retiroRef=db.collection(movimientos).doc(`${datos.ordenId}_${datos.retiroId}`);
      const snap=await tx.get(retiroRef);retiroOrigen=snap.data();
      if (!snap.exists || retiroOrigen.tipo!=="retiro" || retiroOrigen.ordenId!==datos.ordenId || retiroOrigen.empresaId!==usuario.empresaId || retiroOrigen.sucursalId!==usuario.sucursalId) fallo("permission-denied","El retiro no corresponde a esta OS y sucursal.");
      const fechaRetiroChile=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(retiroOrigen.fechaRetiro);
      if (datos.fechaDevolucion < fechaRetiroChile) fallo("invalid-argument","La devolución no puede ser anterior al retiro.");
    }
    const devueltas={...(retiroOrigen?.cantidadesDevueltas || {})};
    const items=orden.items.map(i=>({...i}));
    const lineas=datos.lineas.map(l=>{
      const i=items.find(i=>i.id===l.itemId);
      if (accion === "devolver") {
        const original=lineasVigentes(retiroOrigen).find(x=>x.itemId===l.itemId);
        if (!i || !original || l.cantidad > original.cantidad-(devueltas[l.itemId]||0)) fallo("failed-precondition","La cantidad supera lo pendiente de devolución de este retiro.");
        devueltas[l.itemId]=(devueltas[l.itemId]||0)+l.cantidad;
        const campo=datos.estadoDevolucion==="utilizable"?"devueltoUtilizable":"devueltoDanado";
        i[campo]=(i[campo]||0)+l.cantidad;
        return {itemId:i.id,np:i.np,descripcion:i.descripcion,cantidad:l.cantidad};
      }
      if (!i || l.cantidad > (accion === "recibir" ? i.cantidad-i.recibido : i.recibido-i.retirado+(i.devueltoUtilizable||0))) fallo("failed-precondition", "La cantidad supera lo pendiente de recepción o lo disponible para retiro. Actualiza la OS.");
      i[accion === "recibir" ? "recibido" : "retirado"]+=l.cantidad;
      return {itemId:i.id,np:i.np,descripcion:i.descripcion,cantidad:l.cantidad};
    });
    sincronizar({...orden,items});
    if (retiroRef) tx.update(retiroRef,{cantidadesDevueltas:devueltas});
    tx.update(ordenRef,{items,...resumenServicio(items),tieneMovimientos:true,version:orden.version+1,fechaActualizacion:ahora,actualizadoPor:usuario.uid,
      ...(accion === "devolver" ? {devolucionesAnuladas:false} : {}),
      ...(accion === "devolver" && orden.cierreEstado==="pendiente" ? {cierreEstado:"invalidada",cierreInvalidacion:{solicitudId:orden.cierreSolicitud.id,fecha:ahora,motivo:"Devolución registrada después de solicitar cierre",por:usuario.uid}} : {}),
      ...(accion === "recibir" ? {ultimaRecepcion:datos.fechaRecepcion} : accion === "retirar" ? {ultimoRetiro:ahora,ultimoRetiraNombre:nombre(retira)} : {ultimaDevolucion:ahora})});
    tx.set(movRef,{ordenId:datos.ordenId,movimientoId:datos.movimientoId,empresaId:usuario.empresaId,sucursalId:usuario.sucursalId,
      tipo:accion === "recibir" ? "recepcion" : accion === "retirar" ? "retiro" : "devolucion",lineas,evidencias,fechaRegistro:ahora,
      ...(accion === "recibir" ? {fechaRecepcion:datos.fechaRecepcion,recibidoPor:usuario.uid,recibidoPorNombre:nombre(perfil)} :
        accion === "retirar" ? {fechaRetiro:ahora,retiraId:datos.retiraId,retiraNombre:nombre(retira)} : {retiroId:datos.retiroId,devuelveNombre:texto(datos.devuelveNombre,180),motivo:texto(datos.motivo,500),estadoDevolucion:datos.estadoDevolucion,fechaDevolucion:datos.fechaDevolucion,os:orden.os,recibidoPor:usuario.uid,recibidoPorNombre:nombre(perfil)}),
      registradoPor:usuario.uid,registradoPorNombre:nombre(perfil),huella});
    return {ok:true,ordenId:datos.ordenId,movimientoId:datos.movimientoId};
  });
}
module.exports={gestionarServicio,resumenServicio};
