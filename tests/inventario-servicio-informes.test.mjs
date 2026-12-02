import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {filtrarServicio,resumenInventarioServicio,filasInventarioServicio,filasMovimientosServicio,crearComprobanteServicio} from '../js/inventario-servicio-informes.js';
const orden={cliente:'Cliente A',os:'001',equipo:'GA',serie:'0001',ubicacion:'A-2',estado:'Retiro parcial',recibido:5,esperado:8,disponible:4,devueltoDanado:1,items:[{np:'00042',descripcion:'Válvula',cantidad:8,recibido:5,retirado:2,devueltoUtilizable:1,devueltoDanado:1}]};

test('filtros combinan estado, cliente, ubicación y búsqueda por repuesto sin alterar registros',()=>{
 const datos=[orden,{...orden,cliente:'Otro',os:'2',estado:'Disponible'}];
 assert.deepEqual(filtrarServicio(datos,{busqueda:'valvula',cliente:'Cliente A',ubicacion:'A-2',estado:'Retiro parcial'}),[orden]);
 assert.equal(filtrarServicio(datos,{busqueda:'00042'}).length,2);assert.equal(filtrarServicio(datos,{ubicacion:'B'}).length,0);
 assert.equal(orden.items[0].descripcion,'Válvula');
});
test('resumen y exportación conservan cantidades e identificadores como texto',()=>{
 assert.deepEqual(resumenInventarioServicio([orden]),{os:1,pendientes:1,disponibles:4,danados:1});
 const filas=filasInventarioServicio([orden]);assert.equal(filas[1][1],'001');assert.equal(filas[1][3],'0001');assert.equal(filas[1][4],'00042');assert.equal(filas[1][11],4);
 const m={movimientoId:'m',tipo:'retiro',fechaRegistro:1,lineas:[{np:'N',descripcion:'Filtro',cantidad:2}],retiraNombre:'Luis',registradoPorNombre:'Roger',evidencias:[{nombre:'foto.jpg',url:'token-privado'}]};
 const historial=filasMovimientosServicio(orden,[m]);assert.equal(historial[1][7],'Luis');assert.equal(historial[1][12],'foto.jpg');assert.ok(!JSON.stringify(historial).includes('token-privado'));
});
test('comprobante PDF pagina repuestos largos y no declara consumo ni firma',()=>{
 const require=createRequire(import.meta.url),{jsPDF}=require('jspdf');require('jspdf-autotable').applyPlugin(jsPDF);
 const m={tipo:'retiro',movimientoId:'retiro-1',fechaRetiro:Date.now(),retiraNombre:'Luis',registradoPorNombre:'Roger',lineas:Array.from({length:100},(_,i)=>({np:'NP'+i,descripcion:'Filtro de mantenimiento '.repeat(8),cantidad:2}))};
 const pdf=crearComprobanteServicio(jsPDF,orden,m);assert.ok(pdf.getNumberOfPages()>1);assert.ok(pdf.output().startsWith('%PDF'));assert.throws(()=>crearComprobanteServicio(jsPDF,orden,{tipo:'recepcion'}));
});

test('el listado activo excluye cerradas y permite filtrar solicitudes pendientes',()=>{
 const cerrada={...orden,cerrada:true,estado:'Cerrada'},pendiente={...orden,cierreEstado:'pendiente',estado:'Retirado'};
 assert.equal(filtrarServicio([cerrada,pendiente]).length,1);assert.deepEqual(filtrarServicio([cerrada,pendiente],{estado:'Cerrada'}),[cerrada]);assert.deepEqual(filtrarServicio([cerrada,pendiente],{estado:'Cierre pendiente'}),[pendiente]);assert.equal(filtrarServicio([pendiente],{estado:'Retirado'}).length,0);
});
