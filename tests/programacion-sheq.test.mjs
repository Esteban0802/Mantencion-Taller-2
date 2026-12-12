import test from 'node:test';
import assert from 'node:assert/strict';
import {avisosSheqAsignacion} from '../js/programacion-sheq.js';
const contrato={id:'faena',requisitosPersonal:['Licencia','Altura'],requisitosVehiculos:['SOAP']};
const persona={id:'p',nombre:'Juan'},vehiculo={id:'v',nombre:'ABCD12'},hoy=new Date(2026,11,11);
const documento=(tipoDocumento,otros={})=>({entidadTipo:'persona',entidadId:'p',tipoDocumento,fechaVencimiento:'2027-12-01',...otros});
test('detecta requisitos faltantes de personas y vehículos, aunque nunca se hayan cargado',()=>{
 const avisos=avisosSheqAsignacion({personas:[persona],vehiculo,contrato,documentos:[documento('Licencia')],hoy});
 assert.deepEqual(avisos.map(a=>[a.requisito,a.key]),[['Altura','faltante'],['SOAP','faltante']]);
});
test('documentos de otra faena o persona no satisfacen el requisito; los generales sí',()=>{
 const documentos=[documento('Licencia'),documento('Altura',{contratoId:'otra'}),documento('Altura',{entidadId:'otro'})];
 assert.equal(avisosSheqAsignacion({personas:[persona],contrato,documentos,hoy})[0].key,'faltante');
 documentos.push(documento('Altura'));assert.deepEqual(avisosSheqAsignacion({personas:[persona],contrato,documentos,hoy}),[]);
});
test('evalúa vencimientos para la fecha elegida de asignación',()=>{
 const documentos=[documento('Licencia',{fechaVencimiento:'2026-12-20'})];
 const entrada={personas:[persona],contrato:{...contrato,requisitosPersonal:['Licencia']},documentos};
 assert.equal(avisosSheqAsignacion({...entrada,hoy})[0].key,'critico');
 assert.equal(avisosSheqAsignacion({...entrada,hoy:new Date(2026,11,21)})[0].key,'vencido');
});
test('sin faena mantiene revisión general y no inventa requisitos; conserva validación pendiente',()=>{
 assert.deepEqual(avisosSheqAsignacion({personas:[persona],documentos:[],hoy}),[]);
 const avisos=avisosSheqAsignacion({personas:[persona],documentos:[documento('Licencia',{validacionExplicita:true,estado:'pendiente'})],hoy});
 assert.equal(avisos[0].texto,'Pendiente de validación');
});
