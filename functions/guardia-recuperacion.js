// Bloqueo persistente: nunca vence por timeout de una función.
async function bloqueada(db, empresaId) {
  if (!empresaId || typeof empresaId !== 'string' || empresaId.includes('/')) return false;
  const c=(await db.collection('recuperacionesEmpresas').doc(empresaId).get()).data();
  return c?.bloqueada===true||c?.tipoBloqueo==='eliminacion_total';
}
async function exigirDisponible(db, empresaId) {
  if (await bloqueada(db, empresaId)) throw new (require('firebase-functions/v2/https').HttpsError)('failed-precondition','La empresa está en recuperación. Espera a que el Super Admin finalice el proceso.');
}
async function omitirEvento(db, empresaId, fecha) {
  if (!empresaId) return false;
  const control=(await db.collection('recuperacionesEmpresas').doc(empresaId).get()).data();
  if (control?.bloqueada||control?.tipoBloqueo==='eliminacion_total') return true;
  const tiempo = Date.parse(fecha);
  if (!Number.isFinite(tiempo)) return false;
  if (control?.restauradaHasta >= tiempo) return true;
  // Se conservan los intervalos para que los eventos retrasados no limpien archivos restaurados.
  const intervalos = await db.collection('recuperacionesEmpresas').doc(empresaId).collection('solicitudes').where('inicioEn','<=',tiempo).get();
  return intervalos.docs.some(d => {const j=d.data(); return j.inicioEn <= tiempo && (j.finEn || Infinity) >= tiempo;});
}
module.exports={bloqueada,exigirDisponible,omitirEvento};
