const {createHash,randomUUID}=require('node:crypto');
const REMITENTE='notificaciones@vectaria.cl';
const MODELO='programacion-vectaria-v1';
const correo=v=>typeof v==='string'&&v.length<=254&&/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}$/.test(v);
const limpio=v=>String(v||'').replace(/[\r\n\u0000-\u001f]/g,' ').trim().slice(0,100);
const habilitado=env=>env.CORREOS_PROGRAMACION_ACTIVOS==='true';
// Las fechas de programación usan ISO (AAAA-MM-DD), ordenables sin zona horaria.
const ordenarCambios=cambios=>[...cambios].sort((a,b)=>String((a.actual||a.anterior)?.fecha||'').localeCompare(String((b.actual||b.anterior)?.fecha||'')));
function configuracion(env){
 if(!habilitado(env))return null;
 const port=Number(env.SMTP_PORT||465),inicio=Date.parse(env.CORREOS_INICIO_EN||'');
 if(env.SMTP_USER!==REMITENTE||!env.SMTP_HOST||!Number.isFinite(inicio)||![465,587].includes(port))throw Error('Configura el buzón notificaciones de Vectaria, SMTP y la fecha de inicio antes de activar correos.');
 return{host:env.SMTP_HOST,port,inicio,usuario:REMITENTE};
}
function identidad({empresa,planificador,emailAutenticado}){
 if(planificador.rol!=='planificador'||planificador.activo!==true||!correo(emailAutenticado))throw Object.assign(Error('El Planificador necesita un correo válido en su cuenta de acceso para recibir respuestas.'),{code:'failed-precondition'});
 return{modeloCorreo:MODELO,from:{name:limpio(empresa.nombre)+' · Vectaria',address:REMITENTE},replyTo:{name:limpio(planificador.nombreCompleto||planificador.nombre||'Planificación'),address:emailAutenticado.toLowerCase()}};
}
const millis=v=>typeof v?.toMillis==='function'?v.toMillis():typeof v==='number'?v:NaN;
function validarRegistro(m,cfg,ahora){
 if(m.modeloCorreo!==MODELO)return 'formato_anterior';
 if(m.estadoAplicacion!=='pendiente_proveedor_correo')return 'ya_procesado';
 const fecha=millis(m.fechaCreacion);
 if(!Number.isFinite(fecha)||fecha<cfg.inicio||fecha>ahora+60000||ahora-fecha>86400000)return 'fuera_de_vigencia';
 if(!['programacion_completa','cambio_programacion'].includes(m.tipo)||!correo(m.to)||!correo(m.replyTo?.address)||m.from?.address!==REMITENTE)return 'mensaje_invalido';
 if(!m.empresaId||!m.sucursalId||!m.usuarioId||!m.creadoPor)return 'ambito_invalido';
 if([m.empresaId,m.sucursalId,m.usuarioId,m.creadoPor].some(v=>typeof v!=='string'||v.includes('/')))return 'ambito_invalido';
 if(typeof m.message?.subject!=='string'||/[\r\n]/.test(m.message.subject)||m.message.subject.length>240||typeof m.message.html!=='string'||m.message.html.length>250000||typeof m.message.text!=='string'||m.message.text.length>20000)return 'contenido_invalido';
 return null;
}
async function procesar({db,auth,id,env,send,ahora=Date.now()}){
 const cfg=configuracion(env);if(!cfg)return{estado:'desactivado'};
 const ref=db.collection('mail').doc(id),intento=randomUUID();
 const reclamo=await db.runTransaction(async tx=>{
  const snap=await tx.get(ref);if(!snap.exists)return null;const m=snap.data();
  const motivo=validarRegistro(m,cfg,ahora);
  if(['formato_anterior','ya_procesado'].includes(motivo))return null;
  if(motivo){tx.update(ref,{estadoAplicacion:'omitido',motivoEnvio:motivo,actualizadoEn:ahora});return null;}
  const [empresa,sucursal,remitente,destinatario,control]=await Promise.all([
   tx.get(db.collection('empresas').doc(m.empresaId)),tx.get(db.collection('sucursales').doc(m.sucursalId)),tx.get(db.collection('usuarios').doc(m.creadoPor)),tx.get(db.collection('usuarios').doc(m.usuarioId)),tx.get(db.collection('recuperacionesEmpresas').doc(m.empresaId))
  ]);
  const e=empresa.data(),s=sucursal.data(),r=remitente.data(),d=destinatario.data(),c=control.data();
  if(c?.bloqueada||c?.tipoBloqueo==='eliminacion_total'){
   tx.update(ref,{estadoAplicacion:'omitido',motivoEnvio:'empresa_en_mantenimiento',actualizadoEn:ahora});return null;
  }
  const mismoAmbito=u=>u?.activo===true&&u.empresaId===m.empresaId&&u.sucursalId===m.sucursalId;
  if(!e||e.activa===false||e.envioCorreosProgramacion!==true||require('./prueba-gratuita').vencida(e,ahora)||['cancelacion_solicitada','periodo_exportacion','pendiente_eliminacion','cancelada','prueba_finalizada'].includes(e.suscripcion?.estado)||!s||s.activa===false||s.empresaId!==m.empresaId||!mismoAmbito(r)||r.rol!=='planificador'||!mismoAmbito(d)){
   tx.update(ref,{estadoAplicacion:'omitido',motivoEnvio:'ambito_o_cuenta_no_disponible',actualizadoEn:ahora});return null;
  }
  tx.update(ref,{estadoAplicacion:'procesando',intentoEnvio:intento,inicioEnvioEn:ahora});return m;
 });
 if(!reclamo)return{estado:'sin_envio'};
 // El reclamo es persistente: un evento duplicado no vuelve a llamar al proveedor.
 const finalizar=async(datos)=>db.runTransaction(async tx=>{const s=await tx.get(ref);if(s.exists&&s.data().intentoEnvio===intento)tx.update(ref,{...datos,actualizadoEn:Date.now()});});
 let enviando=false;
 try{
  const [r,d]=await Promise.all([auth.getUser(reclamo.creadoPor),auth.getUser(reclamo.usuarioId)]);
  if(r.disabled||d.disabled||r.email?.toLowerCase()!==reclamo.replyTo.address.toLowerCase()||d.email?.toLowerCase()!==reclamo.to.toLowerCase()){
   await finalizar({estadoAplicacion:'omitido',motivoEnvio:'correo_de_cuenta_cambio'});return{estado:'omitido'};
  }
  const messageId='<programacion-'+createHash('sha256').update(id).digest('hex')+'@vectaria.cl>';
  enviando=true;
  const mensaje=require('./firmas-correo').firmarProgramacion({from:{name:limpio(reclamo.from.name),address:REMITENTE},to:reclamo.to,replyTo:{name:limpio(reclamo.replyTo.name),address:reclamo.replyTo.address},subject:reclamo.message.subject,html:reclamo.message.html,text:reclamo.message.text,messageId});
  const result=await send(mensaje);
  if(!result.accepted?.some(v=>String(v).toLowerCase()===reclamo.to.toLowerCase())){
   await finalizar({estadoAplicacion:'fallido',motivoEnvio:'destinatario_no_aceptado'});return{estado:'fallido'};
  }
  await finalizar({estadoAplicacion:'aceptado_proveedor',messageId,aceptadoEn:Date.now()});return{estado:'aceptado_proveedor'};
 }catch(error){
  const codigo=/^[A-Z0-9_-]{1,40}$/.test(error.code||'')?error.code:'ERROR_PROVEEDOR';
  await finalizar({estadoAplicacion:enviando?'resultado_incierto':'fallido',motivoEnvio:codigo});
  // No hay reenvío automático: un timeout SMTP puede ocurrir después de aceptar el correo.
  return{estado:enviando?'resultado_incierto':'fallido'};
 }
}
function enviarSMTP({cfg,password,mensaje}){
 if(!password)throw Error('No existe credencial SMTP.');
 const transport=require('nodemailer').createTransport({host:cfg.host,port:cfg.port,secure:cfg.port===465,requireTLS:true,auth:{user:cfg.usuario,pass:password},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000,disableFileAccess:true,disableUrlAccess:true,tls:{minVersion:'TLSv1.2'}});
 return transport.sendMail(mensaje);
}
module.exports={REMITENTE,MODELO,correo,configuracion,habilitado,identidad,validarRegistro,procesar,enviarSMTP,ordenarCambios};
