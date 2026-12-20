// Consulta CORS del bucket operativo. No lee archivos ni cambia su configuración.
const path=require('node:path'),fs=require('node:fs/promises');
const cli=n=>require(path.join(process.cwd(),'node_modules/firebase-tools/lib',n));
(async()=>{
 const options={project:'overtrack-42387',projectRoot:process.cwd(),nonInteractive:true};
 const auth=cli('auth.js'),account=auth.getProjectDefaultAccount(process.cwd());if(account)auth.setActiveAccount(options,account);
 await cli('requireAuth.js').requireAuth(options);
 const client=new (cli('apiv2.js').Client)({urlPrefix:'https://storage.googleapis.com'});
 const response=await client.get('/storage/v1/b/overtrack-42387.firebasestorage.app',{queryParams:{fields:'name,cors,metageneration'}});
 if(!process.argv.includes('--aplicar')) {
  await fs.writeFile('tmp/prepublicacion-firebase/cors-anterior.json',JSON.stringify(response.body,null,2));
  console.log(JSON.stringify(response.body));return;
 }
 const origin='https://app.vectaria.cl',cors=structuredClone(response.body.cors||[]);
 if(cors.some(r=>r.method?.includes('GET')&&(r.origin?.includes(origin)||r.origin?.includes('*')))) {console.log('El origen ya está permitido para GET. Sin cambios.');return;}
 const rule=cors.find(r=>r.method?.includes('GET')&&Array.isArray(r.origin));
 if(rule)rule.origin.push(origin);else cors.push({origin:[origin],method:['GET'],maxAgeSeconds:3600});
 await client.patch('/storage/v1/b/overtrack-42387.firebasestorage.app',{cors},{queryParams:{ifMetagenerationMatch:response.body.metageneration}});
 const actual=await client.get('/storage/v1/b/overtrack-42387.firebasestorage.app',{queryParams:{fields:'name,cors,metageneration'}});
 await fs.writeFile('tmp/prepublicacion-firebase/cors-actual.json',JSON.stringify(actual.body,null,2));
 if(!actual.body.cors?.some(r=>r.method?.includes('GET')&&r.origin?.includes(origin)))throw Error('El servidor no confirmó la autorización del nuevo origen.');
 console.log('CORS actualizado: añadido exclusivamente https://app.vectaria.cl para GET. Se conservan los orígenes y opciones existentes.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
