const path=require('node:path'),fs=require('node:fs/promises');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
(async()=>{
 const options={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true};const auth=cli('auth.js'),account=auth.getProjectDefaultAccount(process.cwd());if(account)auth.setActiveAccount(options,account);await cli('requireAuth.js').requireAuth(options);
 const client=new (cli('apiv2.js').Client)({urlPrefix:'https://firestore.googleapis.com'});
 const response=await client.get('/v1/projects/overtrack-42387/databases/(default)/collectionGroups/empresas/indexes');
 const index=response.body.indexes?.find(i=>i.fields?.some(f=>f.fieldPath==='pruebaGratuita.estado')&&i.fields?.some(f=>f.fieldPath==='pruebaGratuita.finEn'));
 await fs.writeFile('tmp/prepublicacion-firebase/indice-prueba-estado.json',JSON.stringify(index||{},null,2));
 if(!index)throw Error('No aparece el índice de pruebas gratuitas.');
 console.log('Índice de vencimiento de prueba gratuita: '+index.state);
 if(index.state!=='READY')process.exitCode=2;
})().catch(e=>{console.error(e.message);process.exitCode=1});
