import test from 'node:test';
import assert from 'node:assert/strict';
import {validarDocumentoSheq as validar} from '../js/sheq-documentos-validacion.js';
const base={nombre:'Examen',vigencia:'con-vencimiento',fechaInicio:'2026-12-01',fechaFinal:'2027-12-01',archivo:{name:'respaldo.pdf'}};
test('exige respaldo para documentos nuevos y antiguos sin archivo',()=>{
  assert.throws(()=>validar({...base,archivo:null}),/Adjunta/);
  assert.doesNotThrow(()=>validar({...base,archivo:null,archivoExistente:true}));
});
test('requiere decisión explícita y fecha real si hay vencimiento',()=>{
  assert.throws(()=>validar({...base,vigencia:''}),/tiene vencimiento/);
  for(const fechaFinal of ['', '2027-02-30','no-fecha'])assert.throws(()=>validar({...base,fechaFinal}),/válida/);
  assert.throws(()=>validar({...base,fechaFinal:'2026-11-30'}),/anterior/);
  assert.doesNotThrow(()=>validar({...base,fechaFinal:'2026-12-01'}));
});
test('sin vencimiento limpia fecha previa y conserva elección explícita',()=>{
  assert.deepEqual(validar({...base,vigencia:'sin-vencimiento'}),{sinVencimiento:true,vigenciaExplicita:true,fechaVencimiento:''});
});
test('fecha de emisión opcional pero válida cuando se proporciona',()=>{
  assert.doesNotThrow(()=>validar({...base,fechaInicio:''}));
  assert.throws(()=>validar({...base,fechaInicio:'2026-02-30'}),/inicio/);
});
