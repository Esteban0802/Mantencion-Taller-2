// Activación puntual autorizada. Solo modifica la bandera de la Empresa Piloto.
const path=require('node:path'),fs=require('node:fs/promises');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
(async()=>{
 const o={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true},a=cli('auth.js'),c=a.getProjectDefaultAccount(process.cwd());
 if(c)a.setActiveAccount(o,c);await cli('requireAuth.js').requireAuth(o);
 const api=new(cli('apiv2.js').Client)({urlPrefix:'https://firestore.googleapis.com'});
 const listado=await api.get('/v1/projects/overtrack-42387/databases/(default)/documents/empresas');
 if(listado.body.nextPageToken)throw Error('Listado incompleto; no se modifica.');
 const candidatos=(listado.body.documents||[]).filter(d=>d.fields?.nombre?.stringValue==='Empresa Piloto OverTrack');
 if(candidatos.length!==1)throw Error('No se identifica inequívocamente la Empresa Piloto; no se modifica.');
 const anterior=candidatos[0],ruta='/v1/'+anterior.name;
 const registro='tmp/activacion-correo-empresa-piloto.json';
 if(anterior.fields.envioCorreosProgramacion?.booleanValue===true){console.log('Empresa Piloto: envío ya habilitado; sin cambios.');return;}
 await fs.writeFile(registro,JSON.stringify({empresa:anterior.name,fecha:new Date().toISOString(),banderaAnterior:anterior.fields.envioCorreosProgramacion??null,updateTime:anterior.updateTime},null,2),{flag:'wx'});
 const queryParams=new URLSearchParams();queryParams.append('updateMask.fieldPaths','envioCorreosProgramacion');queryParams.set('currentDocument.updateTime',anterior.updateTime);
 await api.patch(ruta,{fields:{envioCorreosProgramacion:{booleanValue:true}}},{queryParams});
 const actual=(await api.get(ruta)).body;
 if(actual.fields.envioCorreosProgramacion?.booleanValue!==true)throw Error('La verificación de la bandera no coincide.');
 const {isDeepStrictEqual}=require('node:util');
 const restantes=f=>Object.fromEntries(Object.entries(f).filter(([k])=>k!=='envioCorreosProgramacion'));
 if(!isDeepStrictEqual(restantes(actual.fields),restantes(anterior.fields)))throw Error('Hay cambios concurrentes que requieren revisión.');
 console.log('Empresa Piloto: envío de programación habilitado y verificado. Los demás campos se conservan. No se han creado mensajes ni publicaciones.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
