// Empaqueta exclusivamente el frontend ya construido; nunca funciones ni credenciales.
import {cp,mkdir,readdir,readFile,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=process.cwd();
const sello=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
const destino=path.join(root,'outputs','publicacion',`vectaria-plataforma-${sello}`);
const pages=['index','dashboard','empresa-admin','super-admin','ordenes','flujo','inventario','programacion','sheq','cambiar-password'].map(n=>n+'.html');
const files=[...pages,'.htaccess','manifest.webmanifest','pwa-version.json'];
const dirs=['css','js','img','vendor'];
await mkdir(destino,{recursive:true});
for(const file of [...files,...dirs])await cp(path.join(root,'dist',file),path.join(destino,file),{recursive:true});
const lista=[];
async function revisar(dir){
 for(const e of await readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,e.name),rel=path.relative(destino,file).replaceAll('\\','/');
  if(e.isDirectory()){await revisar(file);continue;}
  if(!e.isFile()||/backup|\.pre-|\.env|\.log$|\.zip$|\.pem$|\.key$/i.test(rel))throw Error('Archivo no público: '+rel);
  if(!['.html','.htaccess'].includes(e.name)&&!['.html','.css','.js','.png','.jpg','.jpeg','.svg','.webp','.gif','.ico','.webmanifest','.json','.woff','.woff2','.ttf','.map'].includes(path.extname(e.name)))throw Error('Formato inesperado: '+rel);
  lista.push({archivo:rel,bytes:(await stat(file)).size,sha256:createHash('sha256').update(await readFile(file)).digest('hex')});
 }
}
await revisar(destino);
const version=JSON.parse(await readFile(path.join(destino,'pwa-version.json'),'utf8')).version;
for(const page of pages){const html=await readFile(path.join(destino,page),'utf8');if(!html.includes(`name="vectaria-version" content="${version}"`))throw Error('Versión incoherente: '+page);}
const config=await readFile(path.join(destino,'js/firebase-config.js'),'utf8');
if(!config.includes('projectId: "overtrack-42387"'))throw Error('El destino Firebase no es el esperado.');
await writeFile(destino+'.inventario.json',JSON.stringify({destino:'https://app.vectaria.cl/',firebase:'overtrack-42387',version,archivos:lista.length,bytes:lista.reduce((s,f)=>s+f.bytes,0),contenido:lista},null,2));
await writeFile(path.join(root,'tmp/hostgator-paquete.txt'),destino);
console.log(JSON.stringify({carpeta:destino,version,archivos:lista.length,MiB:(lista.reduce((s,f)=>s+f.bytes,0)/1048576).toFixed(2)}));
