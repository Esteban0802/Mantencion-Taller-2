import test from 'node:test';
import assert from 'node:assert/strict';
import {prepararAvisosSheq,prepararPendientesSheq,claveAvisosSheq} from '../js/sheq-avisos.js';
test('pendientes de revisión no dependen del vencimiento y excluyen registros antiguos',()=>{
 const base={documentos:[{id:'p',validacionExplicita:true,estado:'pendiente',fechaVencimiento:'2030-01-01'},{id:'a',validacionExplicita:true,estado:'aprobado',fechaVencimiento:'2020-01-01'},{id:'viejo',estado:'pendiente'}]};
 assert.deepEqual(prepararPendientesSheq(base).map(d=>d.id),['p']);
 assert.deepEqual(prepararAvisosSheq(base,new Date(2026,11,12)).map(a=>a.item.id),['a']);
});
test('ventana unificada conserva vacío y límites de 90 días',()=>{
 assert.deepEqual(prepararPendientesSheq({}),[]);assert.deepEqual(prepararAvisosSheq({}),[]);
 assert.deepEqual(prepararAvisosSheq({documentos:[{id:'hoy',fechaVencimiento:'2026-12-12'},{id:'90',fechaVencimiento:'2027-03-12'},{id:'91',fechaVencimiento:'2027-03-13'}]},new Date(2026,11,12)).map(a=>a.item.id),['hoy','90']);
});
test('preferencia diaria distingue cuenta y sucursal',()=>{
 assert.notEqual(claveAvisosSheq({uid:'a',sucursalId:'1'},'e'),claveAvisosSheq({uid:'b',sucursalId:'1'},'e'));
 assert.notEqual(claveAvisosSheq({uid:'a',sucursalId:'1'},'e'),claveAvisosSheq({uid:'a',sucursalId:'2'},'e'));
});
