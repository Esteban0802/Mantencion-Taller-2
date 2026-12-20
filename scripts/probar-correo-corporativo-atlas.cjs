// Dos mensajes de diagnóstico expresamente autorizados, sin modificar publicaciones.
const path=require('node:path'),fs=require('node:fs/promises'),{randomUUID}=require('node:crypto');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
const {enviarSMTP,REMITENTE,correo}=require('../functions/correos-programacion');
const registro=path.join(process.cwd(),'tmp/pruebas-correo-corporativo-atlas.json');
(async()=>{
 const options={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true};
 const a=cli('auth.js'),cuenta=a.getProjectDefaultAccount(process.cwd());if(cuenta)a.setActiveAccount(options,cuenta);
 await cli('requireAuth.js').requireAuth(options);
 const api=new(cli('apiv2.js').Client)({urlPrefix:'https://firestore.googleapis.com'});
 const base='/v1/projects/overtrack-42387/databases/(default)/documents';
 const original=(await api.get(base+'/mail/wuiRYjf3kjQOBGOSvye0')).body.fields;
 const empresaId=original.empresaId.stringValue;
 const empresa=(await api.get(base+'/empresas/'+empresaId)).body.fields;
 if(empresa.nombre.stringValue!=='Atlas Copco Chile SpA')throw Error('Empresa no coincide');
 const tecnico=(await api.get(base+'/usuarios/'+original.usuarioId.stringValue)).body.fields;
 const planificador=(await api.get(base+'/usuarios/'+original.creadoPor.stringValue)).body.fields;
 const destino=original.to.stringValue,respuesta=original.replyTo.mapValue.fields.address.stringValue;
 const email=f=>(f.email?.stringValue||f.correo?.stringValue||'').toLowerCase();
 if(!correo(destino)||!destino.toLowerCase().endsWith('@atlascopco.com')||email(tecnico)!==destino.toLowerCase()||tecnico.activo?.booleanValue!==true||tecnico.empresaId?.stringValue!==empresaId||planificador.empresaId?.stringValue!==empresaId||planificador.rol?.stringValue!=='planificador'||planificador.activo?.booleanValue!==true||email(planificador)!==respuesta.toLowerCase()||!correo(respuesta))throw Error('No se verifica el destinatario y Planificador actuales');
 const secreto=new(cli('apiv2.js').Client)({urlPrefix:'https://secretmanager.googleapis.com'});
 const r=await secreto.get('/v1/projects/overtrack-42387/secrets/VECTARIA_SMTP_PASSWORD/versions/latest:access');
 const password=Buffer.from(r.body.payload.data,'base64').toString('utf8');
 const marca={fecha:new Date().toISOString(),destinatario:destino,pruebas:[]};
 await fs.writeFile(registro,JSON.stringify(marca,null,2),{flag:'wx'});
 for(const numero of [1,2]){
  const mensaje={from:{name:'Vectaria · Notificaciones',address:REMITENTE},to:destino,
   subject:`Vectaria - Prueba ${numero} de 2 - correo corporativo`,
   text:'Este es un mensaje de diagnóstico autorizado de Vectaria. No contiene programación ni requiere realizar ninguna acción.',
   messageId:`<diagnostico-${randomUUID()}@vectaria.cl>`};
  if(numero===2)mensaje.replyTo={name:'Planificador de la prueba',address:respuesta};
  const intento={numero,asunto:mensaje.subject,messageId:mensaje.messageId,conRespuestaPlanificador:numero===2,fecha:new Date().toISOString(),estado:'iniciado'};
  marca.pruebas.push(intento);await fs.writeFile(registro,JSON.stringify(marca,null,2));
  try{
   const resultado=await enviarSMTP({cfg:{host:'smtp.titan.email',port:465,usuario:REMITENTE},password,mensaje});
   intento.estado=resultado.accepted?.some(v=>String(v).toLowerCase()===destino.toLowerCase())?'aceptado_proveedor':'no_aceptado';
   intento.respuestaSMTP=String(resultado.response||'').slice(0,500);
   console.log(`Prueba ${numero}/2: ${intento.estado}`);
  }catch(error){
   intento.estado='fallido_o_incierto';intento.codigo=/^[A-Z0-9_-]{1,40}$/.test(error.code||'')?error.code:'ERROR_SMTP';
   console.log(`Prueba ${numero}/2: sin confirmación; no se reintenta.`);
  }
  await fs.writeFile(registro,JSON.stringify(marca,null,2));
 }
 console.log('Pruebas completadas; registro local guardado. Sin cambios de programación ni reenvío del mensaje original.');
})().catch(e=>{console.error(e.code==='EEXIST'?'Estas pruebas ya tienen un intento registrado. No se vuelven a enviar.':'No se pudo preparar la prueba; no se muestran credenciales ni detalles privados.');process.exitCode=1});
