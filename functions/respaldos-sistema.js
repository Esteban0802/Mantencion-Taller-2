const crypto = require('node:crypto');
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const JOBS = 'recuperacionesSistema';
const CONTROL = 'controlRecuperacionesSistema';
const ACTIVES = new Set(['solicitada', 'restaurando', 'verificar', 'lista', 'eliminando', 'error_limpieza']);

function autorizar(usuario, request, reciente = false, ahora = Date.now()) {
  if (!request.auth?.uid) fail('unauthenticated', 'Debes iniciar sesión.');
  if (usuario?.activo !== true || usuario.rol !== 'super_admin') fail('permission-denied', 'Solo el Super Admin puede administrar la recuperación.');
  const authTime = Number(request.auth.token?.auth_time || 0);
  if (reciente && (!authTime || ahora / 1000 - authTime > 300 || authTime > ahora / 1000 + 60)) fail('unauthenticated', 'Confirma nuevamente tu identidad para continuar.');
}

function crearApi({ token, fetchImpl = fetch }) {
  return async (method, path, body) => {
    const credential = await token();
    let response;
    try {
      response = await fetchImpl('https://firestore.googleapis.com/v1/' + path, {
        method, headers: { Authorization: 'Bearer ' + credential.access_token, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25000)
      });
    } catch (_) { throw Object.assign(Error('No se pudo confirmar la respuesta de Google Cloud. Actualiza el estado antes de reintentar.'), { code: 'unavailable', uncertain: true }); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = response.status === 403 ? 'failed-precondition' : response.status === 404 ? 'not-found' : response.status === 409 ? 'already-exists' : 'unavailable';
      const message = response.status === 403 ? 'Faltan permisos de Google Cloud para esta función. Revisa la configuración de respaldos del servidor.' : response.status === 404 ? 'El recurso ya no está disponible.' : response.status === 409 ? 'La copia ya existe. Actualiza su estado.' : 'Google Cloud no pudo completar la solicitud. Actualiza su estado.';
      throw Object.assign(Error(message), { code, httpStatus: response.status, uncertain: response.status >= 500 || response.status === 409 });
    }
    return data;
  };
}

function crearGestor({ db, api, projectId, ahora = () => Date.now() }) {
  if (!/^[a-z][a-z0-9-]{4,62}$/.test(projectId || '')) throw Error('Proyecto del servidor no válido');
  const parent = 'projects/' + projectId;
  const original = parent + '/databases/(default)';
  const lock = db.collection(CONTROL).doc('copiaActiva');
  const ref = id => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '')) fail('invalid-argument', 'Identificador de recuperación no válido.');
    return db.collection(JOBS).doc(id);
  };
  const targetId = id => 'recuperacion-vectaria-' + crypto.createHash('sha256').update(id).digest('hex').slice(0, 28);
  function assertJob(job, id) {
    if (!job || job.id !== id || job.projectId !== projectId || job.databaseId !== targetId(id) || job.databaseId === '(default)') fail('failed-precondition', 'El destino no corresponde a una copia creada por este panel.');
  }
  async function update(id, data, release = false) {
    await db.runTransaction(async tx => {
      const control = await tx.get(lock);
      tx.update(ref(id), { ...data, actualizadoEn: ahora() });
      if (release && control.data()?.id === id) tx.set(lock, { id: null });
    });
  }
  async function backup(name) {
    const expression = new RegExp('^projects/' + projectId + '/locations/([a-z0-9-]+)/backups/[a-zA-Z0-9-]+$');
    if (!expression.test(name || '')) fail('invalid-argument', 'Selecciona un respaldo de este proyecto.');
    const b = await api('GET', name);
    if (b.database !== original || b.state !== 'READY' || Date.parse(b.expireTime) <= ahora() || !Number.isFinite(Date.parse(b.expireTime))) fail('failed-precondition', 'El respaldo no está listo, venció o no pertenece a la base operativa.');
    return b;
  }
  async function listar(path, property) {
    let pageToken; const items = [];
    do {
      const result = await api('GET', path + (pageToken ? '?pageToken=' + encodeURIComponent(pageToken) : ''));
      items.push(...result[property] || []); pageToken = result.nextPageToken;
      if (items.length > 1000) fail('resource-exhausted', 'La consulta supera el límite del panel.');
    } while (pageToken);
    return items;
  }
  async function consultar() {
    const database = await api('GET', original);
    const [backups, schedules, jobs, control] = await Promise.all([
      listar(parent + '/locations/' + database.locationId + '/backups', 'backups'),
      listar(original + '/backupSchedules', 'backupSchedules'),
      db.collection(JOBS).orderBy('creadoEn', 'desc').limit(20).get(), lock.get()
    ]);
    const history = jobs.docs.map(d => d.data());
    if (control.data()?.id && !history.some(j => j.id === control.data().id)) {
      const active = await ref(control.data().id).get();
      if (active.exists) history.unshift(active.data());
    }
    return {
      projectId, consultadoEn: ahora(), proteccion: database.deleteProtectionState === 'DELETE_PROTECTION_ENABLED',
      pitr: database.pointInTimeRecoveryEnablement === 'POINT_IN_TIME_RECOVERY_ENABLED', ventanaPitrSegundos: database.versionRetentionPeriod || '',
      respaldos: backups.filter(b => b.database === original).sort((a,b) => b.snapshotTime.localeCompare(a.snapshotTime)).map(b => ({ name:b.name, fecha:b.snapshotTime, vence:b.expireTime, estado:b.state, bytes:Number(b.stats?.sizeBytes || 0) })),
      programaciones: schedules.map(s => ({ diaria:!!s.dailyRecurrence, semanal:!!s.weeklyRecurrence, retencion:s.retention })),
      copiaActivaId: control.data()?.id || null, recuperaciones: history
    };
  }
  async function solicitar({ solicitudId, respaldo, motivo, confirmacion, aceptaCosto }, usuario) {
    const jobRef = ref(solicitudId);
    if (confirmacion !== 'RESTAURAR COPIA' || aceptaCosto !== true || typeof motivo !== 'string' || motivo.trim().length < 10 || motivo.trim().length > 600) fail('invalid-argument', 'Confirma el costo, escribe RESTAURAR COPIA y explica el motivo (10 a 600 caracteres).');
    const previous = await jobRef.get();
    if (previous.exists) { const j=previous.data(); assertJob(j,solicitudId); if(j.respaldo!==respaldo||j.solicitadoPor!==usuario.uid||j.motivo!==motivo.trim())fail('already-exists','Ese identificador corresponde a otra solicitud.'); return j; }
    const b = await backup(respaldo);
    const job = { id:solicitudId, projectId, databaseId:targetId(solicitudId), respaldo, fechaRespaldo:b.snapshotTime, motivo:motivo.trim(), costoAceptado:true, solicitadoPor:usuario.uid, solicitadoPorNombre:usuario.nombreCompleto || usuario.nombre || 'Super Admin', creadoEn:ahora(), actualizadoEn:ahora(), estado:'solicitada', operacion:null };
    const claimed = await db.runTransaction(async tx => {
      const [existing, control] = await Promise.all([tx.get(jobRef),tx.get(lock)]);
      if (existing.exists) return false;
      if (control.data()?.id) fail('failed-precondition', 'Ya hay una copia activa o pendiente. Revisa su estado y elimínala antes de crear otra.');
      tx.set(jobRef,job); tx.set(lock,{id:solicitudId}); return true;
    });
    if (!claimed) return solicitar({solicitudId,respaldo,motivo,confirmacion,aceptaCosto},usuario);
    let operation;
    try {
      operation=await api('POST',parent+'/databases:restore',{databaseId:job.databaseId,backup:respaldo});
      if (!operation.name?.startsWith(parent+'/databases/'+job.databaseId+'/operations/')) throw Object.assign(Error('La respuesta requiere verificación.'),{uncertain:true});
      await update(solicitudId,{operacion:operation.name,estado:'restaurando'});
    } catch(e) {
      const uncertain = Boolean(operation) || e.uncertain || !e.httpStatus;
      await update(solicitudId,{estado:uncertain?'verificar':'error',mensaje:e.message},!uncertain);
      if (!uncertain) throw e;
    }
    return (await jobRef.get()).data();
  }
  async function estado(id) {
    const snap=await ref(id).get(),job=snap.data(); assertJob(job,id);
    if(!ACTIVES.has(job.estado))return job;
    const path=parent+'/databases/'+job.databaseId;
    let database;
    try { database=await api('GET',path); }
    catch(e){
      if(e.code!=='not-found')throw e;
      if(job.estado==='eliminando'||job.estado==='error_limpieza'){await update(id,{estado:'eliminada',eliminadaEn:ahora(),mensaje:''},true);return(await ref(id).get()).data();}
      if(job.operacion){const op=await api('GET',job.operacion);if(op.done&&op.error)await update(id,{estado:'error',mensaje:'Google Cloud informó que la restauración falló.'},true);}
      return(await ref(id).get()).data();
    }
    if(database.sourceInfo?.backup?.backup!==job.respaldo)fail('failed-precondition','La base encontrada no coincide con esta recuperación. No se modificará.');
    if(job.estado==='eliminando'||job.estado==='error_limpieza')return job;
    const operationName=job.operacion||database.sourceInfo?.operation;
    const validOperation = operationName?.startsWith(path+'/operations/') || (database.uid && operationName?.startsWith(parent+'/databases/'+database.uid+'/operations/'));
    if(!validOperation)return job;
    const op=await api('GET',operationName);
    const progress=op.metadata?.progressPercentage;
    const data={operacion:operationName,estado:op.done?(op.error?'error':'lista'):'restaurando',progreso:Number(progress?.completedWork||0),mensaje:op.error?'Google Cloud informó que la restauración falló.':''};
    // Una restauración fallida puede dejar una base creada: conserva el bloqueo hasta limpiarla.
    await update(id,data);
    return(await ref(id).get()).data();
  }
  async function eliminar({ solicitudId, confirmacion, motivo },usuario) {
    if(confirmacion!=='ELIMINAR COPIA'||typeof motivo!=='string'||motivo.trim().length<10||motivo.trim().length>600)fail('invalid-argument','Escribe ELIMINAR COPIA y un motivo de 10 a 600 caracteres.');
    const job=await estado(solicitudId);assertJob(job,solicitudId);
    if(job.estado==='eliminada')return job;
    if(!['lista','error','error_limpieza','eliminando'].includes(job.estado))fail('failed-precondition','Espera a que termine la recuperación o verifica su estado.');
    const path=parent+'/databases/'+job.databaseId;
    await update(solicitudId,{estado:'eliminando',limpiezaPor:usuario.uid,motivoLimpieza:motivo.trim()});
    try{
      const database=await api('GET',path);
      if(database.sourceInfo?.backup?.backup!==job.respaldo)fail('failed-precondition','La copia no coincide con esta solicitud.');
      if(database.deleteProtectionState==='DELETE_PROTECTION_ENABLED')await api('PATCH',path+'?updateMask=deleteProtectionState',{deleteProtectionState:'DELETE_PROTECTION_DISABLED'});
      const operation=await api('DELETE',path);
      await update(solicitudId,{operacionLimpieza:operation.name||null});
    }catch(e){if(e.code==='not-found')await update(solicitudId,{estado:'eliminada',eliminadaEn:ahora()},true);else{await update(solicitudId,{estado:'error_limpieza',mensaje:e.message});throw e;}}
    return(await ref(solicitudId).get()).data();
  }
  return {consultar,solicitar,estado,eliminar};
}
module.exports={autorizar,crearApi,crearGestor};
