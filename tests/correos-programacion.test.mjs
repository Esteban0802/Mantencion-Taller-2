import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dbMemoria} from './helpers/db-memoria.mjs';
const servicio=createRequire(import.meta.url)('../functions/correos-programacion.js');
const ahora=Date.now();
test('el correo ordena lunes a domingo, incluyendo cambios y eliminaciones, sin alterar el original',()=>{
 const cambios=[{actual:{fecha:'2026-12-20'}},{actual:{fecha:'2026-12-16'}},{anterior:{fecha:'2026-12-14'}},{actual:{fecha:'2026-12-18'}},{actual:{fecha:'2026-12-15'}},{actual:{fecha:'2026-12-17'}},{actual:{fecha:'2026-12-19'}}];
 const original=JSON.stringify(cambios);
 assert.deepEqual(servicio.ordenarCambios(cambios).map(c=>(c.actual||c.anterior).fecha),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
 assert.equal(JSON.stringify(cambios),original);
});
const env={CORREOS_PROGRAMACION_ACTIVOS:'true',CORREOS_INICIO_EN:new Date(ahora-10000).toISOString(),SMTP_HOST:'smtp.titan.email',SMTP_USER:servicio.REMITENTE};
function escenario(cambios={}){
 const perfil={activo:true,empresaId:'e',sucursalId:'s'};
 const mensaje={...servicio.identidad({empresa:{nombre:'Empresa'},planificador:{...perfil,rol:'planificador',nombre:'Ana'},emailAutenticado:'ana@empresa.cl'}),to:'tecnico@empresa.cl',message:{subject:'Programación',html:'<p>Semana</p>',text:'Semana'},empresaId:'e',sucursalId:'s',usuarioId:'t',creadoPor:'p',tipo:'programacion_completa',estadoAplicacion:'pendiente_proveedor_correo',fechaCreacion:ahora,...cambios};
 const db=dbMemoria({'mail/m':mensaje,'empresas/e':{activa:true,envioCorreosProgramacion:true},'sucursales/s':{empresaId:'e',activa:true},'usuarios/p':{...perfil,rol:'planificador'},'usuarios/t':{...perfil,rol:'tecnico'}});
 const enviados=[];
 const opciones={db,env,ahora,id:'m',auth:{getUser:async id=>({email:id==='p'?'ana@empresa.cl':'tecnico@empresa.cl',disabled:false})},send:async m=>{enviados.push(m);return{accepted:[m.to]};}};
 return {db,enviados,opciones,mensaje};
}
test('remitente fijo y respuestas al correo autenticado del Planificador',async()=>{
 const e=escenario();await servicio.procesar(e.opciones);
 assert.equal(e.enviados[0].from.address,'notificaciones@vectaria.cl');
 assert.equal(e.enviados[0].replyTo.address,'ana@empresa.cl');
 assert.equal(e.db.documentos.get('mail/m').estadoAplicacion,'aceptado_proveedor');
 assert.match(e.enviados[0].html,/Tu respuesta llegará al Planificador/);
 assert.equal(e.enviados[0].attachments.length,1);
 assert.match(e.enviados[0].html,/src="cid:logo-vectaria-firma@vectaria.cl"/);
});

test('firma produce MIME con logo incorporado y mantiene Reply-To, destinatario y texto alternativo',async()=>{
 const require=createRequire(import.meta.url);
 const {firmarProgramacion,firmaCorreo}=require('../functions/firmas-correo');
 const nodemailer=require('../functions/node_modules/nodemailer');
 const mensaje=firmarProgramacion({from:'notificaciones@vectaria.cl',to:'tecnico@empresa.cl',replyTo:'planificador@empresa.cl',subject:'Prueba local',html:'<p>Asignación del lunes</p>',text:'Asignación del lunes'});
 const resultado=await nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail(mensaje);
 const mime=resultado.message.toString();
 assert.match(mime,/Reply-To: planificador@empresa.cl/);assert.match(mime,/Content-ID: <logo-vectaria-firma@vectaria.cl>/);assert.match(mime,/Content-Type: image\/png/);
 assert.match(mensaje.text,/Asignación del lunes/);assert.match(mensaje.text,/Tu respuesta llegará al Planificador/);
 assert.match(firmaCorreo('administracion'),/admin@vectaria.cl/);assert.doesNotMatch(firmaCorreo('administracion'),/Tu respuesta llegará al Planificador/);
 assert.throws(()=>firmaCorreo('inexistente'));
});
test('eventos concurrentes y repetidos solo llaman una vez al proveedor',async()=>{
 const e=escenario();await Promise.all([servicio.procesar(e.opciones),servicio.procesar(e.opciones)]);await servicio.procesar(e.opciones);assert.equal(e.enviados.length,1);
});
test('desactivado no lee ni envía',async()=>{
 const resultado=await servicio.procesar({env:{},db:null,send:()=>assert.fail('envío')});assert.equal(resultado.estado,'desactivado');
});
for(const [nombre,cambio] of Object.entries({historico:{modeloCorreo:'anterior'},vencido:{fechaCreacion:ahora-86400001},remitente:{from:{address:'otra@empresa.cl'}},cabecera:{message:{subject:'Hola\r\nBcc: otro@empresa.cl',html:'x',text:'x'}}})){
 test(`no envía registro ${nombre}`,async()=>{const e=escenario(cambio);await servicio.procesar(e.opciones);assert.equal(e.enviados.length,0);});
}
for(const [nombre,ruta,cambio] of [
 ['otra sucursal','usuarios/t',{sucursalId:'otra'}],['otra empresa','usuarios/p',{empresaId:'otra'}],['rol incorrecto','usuarios/p',{rol:'tecnico'}],['usuario inactivo','usuarios/t',{activo:false}],['empresa deshabilitada','empresas/e',{envioCorreosProgramacion:false}],['recuperación','recuperacionesEmpresas/e',{bloqueada:true}]
])test(`bloquea ${nombre}`,async()=>{const e=escenario();e.db.documentos.set(ruta,{...e.db.documentos.get(ruta),...cambio});await servicio.procesar(e.opciones);assert.equal(e.enviados.length,0);});
test('si cambió el correo de acceso no usa una dirección anterior',async()=>{
 const e=escenario();e.opciones.auth.getUser=async()=>({email:'nuevo@empresa.cl'});await servicio.procesar(e.opciones);assert.equal(e.enviados.length,0);assert.equal(e.mensaje.estadoAplicacion,'omitido');
});
test('timeout del proveedor queda incierto y no provoca reenvío',async()=>{
 const e=escenario();let intentos=0;e.opciones.send=async()=>{intentos++;throw Object.assign(Error('dato privado'),{code:'ETIMEDOUT'});};await servicio.procesar(e.opciones);await servicio.procesar(e.opciones);assert.equal(intentos,1);assert.equal(e.mensaje.estadoAplicacion,'resultado_incierto');assert.equal(e.mensaje.motivoEnvio,'ETIMEDOUT');
});
test('rechazo del destinatario no se presenta como entrega',async()=>{
 const e=escenario();e.opciones.send=async()=>({accepted:[]});await servicio.procesar(e.opciones);assert.equal(e.mensaje.estadoAplicacion,'fallido');
});
test('activación requiere buzón dedicado y fecha de corte',()=>{
 assert.throws(()=>servicio.configuracion({...env,SMTP_USER:'admin@vectaria.cl'}));assert.throws(()=>servicio.configuracion({...env,CORREOS_INICIO_EN:''}));
 assert.throws(()=>servicio.identidad({empresa:{},planificador:{rol:'tecnico',activo:true},emailAutenticado:'a@empresa.cl'}));
});
