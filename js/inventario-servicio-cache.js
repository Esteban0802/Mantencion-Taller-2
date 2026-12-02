// Solo memoria de esta página: no persiste información al cerrar sesión.
export function crearCacheServicio({ttl=15000,max=40,reloj=Date.now}={}) {
  const entradas=new Map();
  let generacion=0;
  return {
    limpiar(){generacion++;entradas.clear();},
    async leer(clave,cargar){
      const anterior=entradas.get(clave);
      if(anterior && anterior.hasta>reloj())return anterior.valor;
      const turno=generacion;
      const entrada={hasta:reloj()+ttl,valor:Promise.resolve().then(cargar)};
      entradas.delete(clave);entradas.set(clave,entrada);
      while(entradas.size>max)entradas.delete(entradas.keys().next().value);
      try{return await entrada.valor;}catch(error){if(turno===generacion && entradas.get(clave)===entrada)entradas.delete(clave);throw error;}
    }
  };
}

export async function huellaArchivoServicio(archivo){
  const hash=await crypto.subtle.digest('SHA-256',await archivo.arrayBuffer());
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
}

export async function archivosUnicosServicio(archivos){
  const vistos=new Set(),unicos=[];
  for(const archivo of archivos){const hash=await huellaArchivoServicio(archivo);if(!vistos.has(hash)){vistos.add(hash);unicos.push(archivo);}}
  return unicos;
}
