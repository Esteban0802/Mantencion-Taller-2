export const MODULOS_COMERCIALES = Object.freeze([
  { key: "inventario_repuestos", nombre: "Inventario y repuestos", flags: ["inventario", "repuestos"] },
  { key: "programacion", nombre: "Programación del personal", flags: ["programacion"] },
  { key: "gantt", nombre: "Carta Gantt y exportaciones", flags: ["gantt", "reportesPDF"] },
  { key: "sheq", nombre: "SHEQ y acreditaciones", flags: ["sheq"] },
  { key: "analitica", nombre: "Analítica y alertas", flags: ["analitica", "alertas"] },
  { key: "aprobaciones", nombre: "Aprobaciones avanzadas", flags: ["aprobaciones"] }
]);

export const MODULOS_NUCLEO = Object.freeze([
  "dashboard", "usuarios", "sucursales", "ordenesServicio", "checklists",
  "ingreso", "evaluacion", "mantencion", "pruebas", "despacho",
  "evidencias", "comentarios", "clientes", "equipos"
]);

export const AMPLIACIONES_SUCURSAL = Object.freeze({usuarios:{cantidad:5,precio:40000},ot:{cantidad:25,precio:35000},os:{cantidad:50,precio:25000},storage:{cantidad:25,precio:40000}});
export const PLANES_FLEXIBLES_BASE = Object.freeze([
 {id:'esencial',nombre:'Esencial',maxUsuarios:10,maxOTMensuales:75,maxOSServicioMensuales:100,maxStorageGB:25,precioMensualNeto:390000,horasAcompanamiento:2},
 {id:'profesional',nombre:'Profesional',maxUsuarios:30,maxOTMensuales:180,maxOSServicioMensuales:200,maxStorageGB:75,precioMensualNeto:790000,horasAcompanamiento:4},
 {id:'operacion',nombre:'Operación',maxUsuarios:60,maxOTMensuales:300,maxOSServicioMensuales:400,maxStorageGB:150,precioMensualNeto:1200000,horasAcompanamiento:6}
].map(p=>({...p,modeloContratacion:'sucursal_v1',descripcion:'Todos los módulos incluidos. Contrato y capacidades independientes por sucursal.',maxSucursales:1,maxModulosElegibles:MODULOS_COMERCIALES.length,modulosIncluidos:MODULOS_COMERCIALES.map(m=>m.key),precioAnualNeto:p.precioMensualNeto*12,diasPrueba:0,activo:true,destacado:p.id==='profesional'})));

export function normalizarModulosContratados(valor = []) {
  const permitidos = new Set(MODULOS_COMERCIALES.map(item => item.key));
  return [...new Set(Array.isArray(valor) ? valor : [])].filter(key => permitidos.has(key));
}

export function inferirModulosContratados(modulos = {}) {
  return MODULOS_COMERCIALES
    .filter(modulo => modulo.flags.some(flag => modulos?.[flag] === true))
    .map(modulo => modulo.key);
}

export function expandirModulosContratados(seleccion = []) {
  const contratados = normalizarModulosContratados(seleccion);
  const modulos = {};
  MODULOS_NUCLEO.forEach(key => { modulos[key] = true; });
  MODULOS_COMERCIALES.forEach(modulo => {
    const activo = contratados.includes(modulo.key);
    modulo.flags.forEach(flag => { modulos[flag] = activo; });
  });
  modulos.ia = false;
  return modulos;
}

export function validarSeleccionModulos(seleccion, maximo) {
  const normalizados = normalizarModulosContratados(seleccion);
  const limite = Math.max(0, Number(maximo || 0));
  return {
    valida: true,
    excedeReferencia: limite > 0 && normalizados.length > limite,
    seleccion: normalizados,
    maximo: limite
  };
}
