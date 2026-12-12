import test from 'node:test';
import assert from 'node:assert/strict';
import {agruparAlertasSheq} from '../js/sheq-resumen.js';
const d={id:'doc',documentoId:'doc',tipoEntidad:'persona',entidadId:'p',nombre:'Juan',requisito:'Licencia',estado:'vencido'};
test('no cuenta dos veces el mismo documento observado por distintas faenas',()=>{
 const grupos=agruparAlertasSheq({documentos:[d],evaluaciones:[{...d,contratoId:'a'},{...d,contratoId:'b'}]});
 assert.equal(grupos.length,1);assert.equal(grupos[0].alertas.length,1);
});
test('los faltantes de cada faena conservan su identidad y los vehículos se separan de personas',()=>{
 const faltante={...d,id:undefined,documentoId:undefined,estado:'faltante'};
 const grupos=agruparAlertasSheq({evaluaciones:[{...faltante,contratoId:'a'},{...faltante,contratoId:'b'},{...faltante,tipoEntidad:'vehiculo',contratoId:'a'}]});
 assert.equal(grupos.length,2);assert.deepEqual(grupos.map(g=>g.alertas.length).sort(),[1,2]);
});
test('ordena primero grupos y documentos críticos; vacío no inventa alertas',()=>{
 const grupos=agruparAlertasSheq({documentos:[{...d,id:'a',estado:'aviso'},{...d,id:'b',entidadId:'otro',estado:'vencido'}]});
 assert.equal(grupos[0].alertas[0].estado,'vencido');assert.deepEqual(agruparAlertasSheq({}),[]);
});
