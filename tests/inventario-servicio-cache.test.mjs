import test from 'node:test';
import assert from 'node:assert/strict';
import {crearCacheServicio,archivosUnicosServicio} from '../js/inventario-servicio-cache.js';

test('Servicio reutiliza consultas, vence, separa ámbitos y permite invalidar tras movimientos',async()=>{
 let ahora=0,lecturas=0;const cache=crearCacheServicio({ttl:15,reloj:()=>ahora});
 const leer=()=>++lecturas;
 assert.deepEqual(await Promise.all([cache.leer('e/s/os1',leer),cache.leer('e/s/os1',leer)]),[1,1]);
 assert.equal(await cache.leer('e/s2/os1',leer),2);
 ahora=16;assert.equal(await cache.leer('e/s/os1',leer),3);
 cache.limpiar();assert.equal(await cache.leer('e/s/os1',leer),4);
 await assert.rejects(cache.leer('error',()=>Promise.reject(Error('red'))));
 assert.equal(await cache.leer('error',leer),5);
});

test('Servicio limita memoria y no recupera entradas invalidadas mientras había solicitudes en curso',async()=>{
 const cache=crearCacheServicio({max:2});let resolver,lecturas=0;
 const p=cache.leer('a',()=>new Promise(r=>resolver=r));await Promise.resolve();
 cache.limpiar();resolver('antiguo');await p;
 assert.equal(await cache.leer('a',()=>++lecturas),1);
 await cache.leer('b',()=>0);await cache.leer('c',()=>0);
 assert.equal(await cache.leer('a',()=>++lecturas),2);
});

test('Servicio elimina duplicados por contenido y conserva evidencias diferentes aunque tengan el mismo nombre',async()=>{
 const a=new File(['foto1'],'evidencia.jpg'),copia=new File(['foto1'],'copia.jpg'),b=new File(['foto2'],'evidencia.jpg');
 const unicos=await archivosUnicosServicio([a,copia,b]);assert.deepEqual(unicos,[a,b]);
});
