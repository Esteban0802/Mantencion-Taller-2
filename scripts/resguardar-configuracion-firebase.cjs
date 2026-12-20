// Copia local de las reglas publicadas antes del despliegue. No lee documentos.
const path=require('node:path'),fs=require('node:fs/promises');
const cli=name=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',name));
(async()=>{
 const project='overtrack-42387';
 const options={project,projectRoot:process.cwd(),nonInteractive:true};
 const auth=cli('auth.js'),account=auth.getProjectDefaultAccount(process.cwd());
 if(account)auth.setActiveAccount(options,account);
 await cli('requireAuth.js').requireAuth(options);
 const rules=cli('gcp/rules.js'),releases=await rules.listAllReleases(project);
 const destino=path.resolve('tmp/prepublicacion-firebase',process.argv.includes('--actual')?'verificacion':'.');await fs.mkdir(destino,{recursive:true});
 const inventory=[];
 for(const release of releases.filter(r=>/\/releases\/(cloud\.firestore|firebase\.storage)(\/|$)/.test(r.name))){
  const files=await rules.getRulesetContent(release.rulesetName);
  const name=release.name.split('/releases/')[1].replaceAll('/','_');
  await fs.writeFile(path.join(destino,name+'.json'),JSON.stringify({release,files},null,2));
  inventory.push({release:release.name,ruleset:release.rulesetName,archivos:files.length});
 }
 await fs.writeFile(path.join(destino,'reglas-resguardadas.json'),JSON.stringify({fecha:new Date().toISOString(),project,reglas:inventory},null,2));
 console.log('Configuración publicada resguardada localmente: '+inventory.length+' versiones de reglas. Sin lectura ni cambios de datos.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
