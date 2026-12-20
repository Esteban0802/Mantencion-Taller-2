// Prueba puntual autorizada: destinatario fijo, sin cambiar banderas empresariales.
const path=require('node:path'),fs=require('node:fs/promises');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
const {enviarSMTP,REMITENTE}=require('../functions/correos-programacion');
const registro=path.join(process.cwd(),'tmp/prueba-correo-admin-vectaria.json');
(async()=>{
 const options={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true};
 const auth=cli('auth.js'),account=auth.getProjectDefaultAccount(process.cwd());
 if(account)auth.setActiveAccount(options,account);
 await cli('requireAuth.js').requireAuth(options);
 // La respuesta con la credencial se utiliza solo en memoria, nunca se imprime ni guarda.
 const client=new(cli('apiv2.js').Client)({urlPrefix:'https://secretmanager.googleapis.com'});
 const secreto=await client.get('/v1/projects/overtrack-42387/secrets/VECTARIA_SMTP_PASSWORD/versions/latest:access');
 const password=Buffer.from(secreto.body.payload.data,'base64').toString('utf8');
 const marca={destinatario:'admin@vectaria.cl',fecha:new Date().toISOString(),estado:'iniciado'};
 await fs.writeFile(registro,JSON.stringify(marca,null,2),{flag:'wx'});
 try{
  const resultado=await enviarSMTP({cfg:{host:'smtp.titan.email',port:465,usuario:REMITENTE},password,
   mensaje:{from:{name:'Vectaria · Notificaciones',address:REMITENTE},to:marca.destinatario,
    replyTo:{name:'Administración Vectaria',address:'admin@vectaria.cl'},
    subject:'Vectaria · Prueba de conexión de correo',
    text:'Esta es una prueba autorizada del servicio de correo de Vectaria. El envío utiliza notificaciones@vectaria.cl. En las publicaciones de programación, las respuestas se dirigirán al correo del Planificador que publique. Los envíos automáticos de la empresa todavía no están activados.',
    html:'<div style="font-family:Arial,sans-serif;color:#17324a"><h2>Vectaria · Prueba de correo</h2><p>Esta es una prueba autorizada de la conexión de correo.</p><p>Remitente: <strong>notificaciones@vectaria.cl</strong>.</p><p>En las publicaciones de programación, las respuestas se dirigirán al correo del Planificador que publique.</p><p>Los envíos automáticos de la empresa todavía no están activados.</p></div>'}});
  marca.estado=resultado.accepted?.includes(marca.destinatario)?'aceptado_proveedor':'no_aceptado';
  marca.messageId=resultado.messageId;
  await fs.writeFile(registro,JSON.stringify(marca,null,2));
  console.log('Prueba a admin@vectaria.cl: '+marca.estado);
 }catch(e){
  marca.estado='fallido_o_incierto';marca.codigo=/^[A-Z0-9_-]{1,40}$/.test(e.code||'')?e.code:'ERROR_SMTP';
  await fs.writeFile(registro,JSON.stringify(marca,null,2));
  console.error('Prueba sin confirmación de aceptación. Código: '+marca.codigo+'. No se reintentará automáticamente.');process.exitCode=1;
 }
})().catch(e=>{console.error(e.code==='EEXIST'?'La prueba ya tiene un intento registrado; no se vuelve a enviar.':'No se pudo preparar la prueba; no se muestran credenciales ni detalles privados.');process.exitCode=1});
