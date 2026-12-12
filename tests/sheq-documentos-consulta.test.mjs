import test from 'node:test';
import assert from 'node:assert/strict';
import {revisionDocumentoSheq as revision,vigenciaDocumentoSheq as vigencia} from '../js/sheq-documentos-consulta.js';
test('validación pendiente y vigencia son independientes',()=>{
 const d={validacionExplicita:true,estado:'pendiente',fechaVencimiento:'2027-12-01'};
 assert.equal(revision(d).key,'pendiente');assert.equal(vigencia(d,new Date(2026,11,11)).key,'vigente');
 assert.equal(revision({...d,estado:'aprobado',fechaVencimiento:'2020-01-01'}).key,'aprobado');assert.equal(vigencia({...d,fechaVencimiento:'2020-01-01'}).key,'vencido');
});
test('registros antiguos no se convierten en pendientes ni aprobados explícitos',()=>{
 for(const estado of ['pendiente','aprobado',undefined])assert.equal(revision({estado}).key,'anterior');
 assert.equal(revision({validacionExplicita:true,estado:'observado'}).key,'observado');
});
test('ausencia de fecha no se presenta como sin vencimiento sin elección explícita',()=>{
 assert.equal(vigencia({}).key,'sin-fecha');assert.equal(vigencia({sinVencimiento:true}).texto,'Sin vencimiento');
});
