// Solo metadatos de la clave pública y estado de API; no autentica usuarios.
const fs=require('node:fs/promises'),path=require('node:path');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
(async()=>{
 const options={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true};const auth=cli('auth.js'),account=auth.getProjectDefaultAccount(process.cwd());if(account)auth.setActiveAccount(options,account);await cli('requireAuth.js').requireAuth(options);
 const Client=cli('apiv2.js').Client;
 const source=await fs.readFile('js/firebase-config.js','utf8'),publicKey=source.match(/apiKey:\s*"([^"]+)"/)[1];
 const keys=new Client({urlPrefix:'https://apikeys.googleapis.com',apiVersion:'v2'});
 const lookup=await keys.get('/keys:lookupKey',{queryParams:{keyString:publicKey},skipLog:{reqQuery:true,resBody:true}});
 const metadata=(await keys.get('/'+lookup.body.name)).body;
 try{await fs.writeFile('tmp/prepublicacion-firebase/clave-publica-configuracion-anterior.json',JSON.stringify(metadata,null,2),{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
 if(process.argv.includes('--aplicar')){
  if(!metadata.name.startsWith('projects/104475806754/'))throw Error('La clave no pertenece al proyecto esperado.');
  const restrictions=structuredClone(metadata.restrictions||{});
  if(!Array.isArray(restrictions.browserKeyRestrictions?.allowedReferrers))throw Error('No se modificará una clave sin restricciones web existentes.');
  const refs=restrictions.browserKeyRestrictions.allowedReferrers;
  for(const ref of ['https://app.vectaria.cl','https://app.vectaria.cl/*'])if(!refs.includes(ref))refs.push(ref);
  const operation=await keys.patch('/'+metadata.name,{name:metadata.name,restrictions,etag:metadata.etag},{queryParams:{updateMask:'restrictions'},skipLog:{resBody:true}});
  await fs.writeFile('tmp/prepublicacion-firebase/clave-publica-operacion.json',JSON.stringify(operation.body,null,2));
  console.log('Solicitada incorporación exclusiva de app.vectaria.cl. Se conservan APIs y orígenes previos.');return;
 }
 if(process.argv.includes('--verificar')){
  const anterior=JSON.parse(await fs.readFile('tmp/prepublicacion-firebase/clave-publica-configuracion-anterior.json','utf8'));
  const refs=metadata.restrictions?.browserKeyRestrictions?.allowedReferrers||[];
  const ok={dominioNuevoAutorizado:refs.includes('https://app.vectaria.cl/*'),dominiosAnterioresConservados:anterior.restrictions.browserKeyRestrictions.allowedReferrers.every(r=>refs.includes(r)),restriccionesApiConservadas:JSON.stringify(anterior.restrictions.apiTargets)===JSON.stringify(metadata.restrictions.apiTargets)};
  await fs.writeFile('tmp/prepublicacion-firebase/clave-publica-configuracion-actual.json',JSON.stringify(metadata,null,2));
  console.log(JSON.stringify(ok));if(Object.values(ok).some(v=>!v))throw Error('La configuración no coincide con el cambio previsto.');return;
 }
 const usage=new Client({urlPrefix:'https://serviceusage.googleapis.com',apiVersion:'v1'});
 const services=[];
 for(const service of ['identitytoolkit.googleapis.com','securetoken.googleapis.com']){
  const r=await usage.get('/projects/104475806754/services/'+service);services.push({service,state:r.body.state});
 }
 console.log(JSON.stringify({clave:metadata.displayName,eliminada:!!metadata.deleteTime,restricciones:metadata.restrictions,servicios:services}));
})().catch(e=>{console.error(e.message);process.exitCode=1});
