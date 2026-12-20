// Cambio administrativo puntual: mantiene UID, contraseña, permisos y datos de empresas.
// Sin --aplicar solo comprueba y deja una copia mínima del estado anterior.
const fs=require('node:fs/promises'),path=require('node:path'),{createRequire}=require('node:module');
const {isDeepStrictEqual}=require('node:util');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
const adminRequire=createRequire(path.join(process.cwd(),'functions/package.json'));
const proyecto='overtrack-42387',anterior='superadmin@overtrack.cl',nuevo='admin@vectaria.cl';
(async()=>{
 const options={project:proyecto,projectRoot:process.cwd(),nonInteractive:true},login=cli('auth.js');
 const account=login.getProjectDefaultAccount(process.cwd());if(!account)throw Error('No existe sesión administrativa de Firebase.');
 login.setActiveAccount(options,account);await cli('requireAuth.js').requireAuth(options);
 const {initializeApp}=adminRequire('firebase-admin/app'),{getAuth}=adminRequire('firebase-admin/auth');
 const app=initializeApp({projectId:proyecto,credential:{getAccessToken:async()=>{const t=await login.getAccessToken(options.tokens.refresh_token,options.authScopes);return{access_token:t.access_token,expires_in:3600};}}},'cambio-correo-super-admin');
 const auth=getAuth(app),cliente=new (cli('apiv2.js').Client)({urlPrefix:'https://firestore.googleapis.com',apiVersion:'v1'});
 if(process.argv.includes('--verificar')){
  const b=JSON.parse(await fs.readFile('tmp/cambio-correo-super-admin/estado-anterior.json','utf8'));
  if(b.proyecto!==proyecto||b.emailNuevo!==nuevo)throw Error('La operación guardada no coincide.');
  const user=await auth.getUser(b.uid);
  const doc=(await cliente.get('/projects/'+proyecto+'/databases/(default)/documents/usuarios/'+b.uid)).body;
  const result={proyecto,uid:b.uid,email:user.email,correoPerfil:doc.fields.correo?.stringValue,emailPerfil:doc.fields.email?.stringValue,rol:doc.fields.rol?.stringValue,activo:doc.fields.activo?.booleanValue,uidConservado:user.uid===b.uid,cuentaHabilitada:!user.disabled,accesoPorPassword:user.providerData.some(p=>p.providerId==='password'),fecha:new Date().toISOString()};
  if(result.email!==nuevo||result.correoPerfil!==nuevo||result.emailPerfil!==nuevo||result.rol!=='super_admin'||result.activo!==true||!result.uidConservado||!result.cuentaHabilitada||!result.accesoPorPassword)throw Error('La cuenta o perfil no coincide con el resultado esperado.');
  await fs.writeFile('tmp/cambio-correo-super-admin/resultado.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify({...result,uid:undefined}));return;
 }
 const old=await auth.getUserByEmail(anterior);
 if(old.disabled)throw Error('La cuenta actual está inhabilitada; no se modifica.');
 const target=await auth.getUserByEmail(nuevo).catch(e=>{if(e.code==='auth/user-not-found')return null;throw e;});
 if(target)throw Error('El correo nuevo ya pertenece a una cuenta. No se hará ninguna fusión.');
 const ruta='/projects/'+proyecto+'/databases/(default)/documents/usuarios/'+old.uid;
 const profile=(await cliente.get(ruta)).body;
 if(profile.fields?.rol?.stringValue!=='super_admin'||profile.fields?.activo?.booleanValue!==true)throw Error('El perfil no es un Super Admin activo.');
 const fields=profile.fields;
 if(!process.argv.includes('--aplicar'))console.log(JSON.stringify({emailAuthentication:old.email,emailPerfil:fields.email?.stringValue||null,correoPerfil:fields.correo?.stringValue||null,rol:fields.rol.stringValue,cuentaNuevaDisponible:!target}));
 if(fields.email&&typeof fields.email.stringValue!=='string')throw Error('El formato del correo del perfil no es válido.');
 if(fields.correo&&typeof fields.correo.stringValue!=='string')throw Error('El formato del campo correo no es válido.');
 const copia={proyecto,uid:old.uid,emailAnterior:old.email,emailNuevo:nuevo,emailVerifiedAnterior:old.emailVerified,perfilEmail:fields.email,perfilCorreo:fields.correo||null,perfilUpdateTime:profile.updateTime,rol:fields.rol,activo:fields.activo,fecha:new Date().toISOString()};
 await fs.mkdir('tmp/cambio-correo-super-admin',{recursive:true});
 const backup='tmp/cambio-correo-super-admin/estado-anterior.json';
 try{await fs.writeFile(backup,JSON.stringify(copia,null,2),{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const b=JSON.parse(await fs.readFile(backup,'utf8'));if(b.uid!==old.uid||b.emailAnterior!==anterior)throw Error('La copia local pertenece a otra operación.');}
 console.log(JSON.stringify({cuentaActual:old.email,correoNuevo:nuevo,rol:fields.rol.stringValue,activo:true,correoNuevoDisponible:true,mismoUID:true}));
 if(!process.argv.includes('--aplicar'))return;
 const changed=await auth.updateUser(old.uid,{email:nuevo,emailVerified:false});
 try{
  const updated={email:{stringValue:nuevo}},mask=['email'];
  if(fields.correo){updated.correo={stringValue:nuevo};mask.push('correo');}
  const queryParams=new URLSearchParams();
  for(const field of mask)queryParams.append('updateMask.fieldPaths',field);
  queryParams.set('currentDocument.updateTime',profile.updateTime);
  await cliente.patch(ruta,{fields:updated},{queryParams});
 }catch(error){
  try{await auth.updateUser(old.uid,{email:anterior,emailVerified:old.emailVerified});}catch(rollback){await fs.writeFile('tmp/cambio-correo-super-admin/requiere-revision.json',JSON.stringify({uid:old.uid,emailAuth:nuevo,error:'No se pudo revertir Authentication tras fallo del perfil.'}));throw Error('La sincronización y reversión requieren revisión administrativa. No se eliminó la cuenta.');}
  throw Error('No se completó el perfil; Authentication fue revertido al correo anterior. '+error.message);
 }
 const [actual,doc]=await Promise.all([auth.getUser(old.uid),cliente.get(ruta)]);
 if(actual.uid!==old.uid||actual.email!==nuevo||doc.body.fields.email?.stringValue!==nuevo||JSON.stringify(doc.body.fields.rol)!==JSON.stringify(fields.rol)||JSON.stringify(doc.body.fields.activo)!==JSON.stringify(fields.activo))throw Error('Verificación final no coincide; requiere revisión.');
 for(const name of new Set([...Object.keys(fields),...Object.keys(doc.body.fields)]))if(!['email','correo'].includes(name)&&!isDeepStrictEqual(fields[name],doc.body.fields[name]))throw Error('Se detectó otro cambio concurrente en el perfil: '+name);
 await fs.writeFile('tmp/cambio-correo-super-admin/resultado.json',JSON.stringify({proyecto,uid:old.uid,email:nuevo,rol:doc.body.fields.rol.stringValue,fecha:new Date().toISOString(),uidConservado:true,perfilSincronizado:true,camposRestantesConservados:true},null,2));
 console.log('Cambio verificado: mismo UID, nuevo correo en Authentication y perfil, rol y demás campos conservados. La contraseña no se modificó.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
