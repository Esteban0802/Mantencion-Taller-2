import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
await stat(path.join(root,'corporativa.html'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.webmanifest':'application/manifest+json','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 try{const u=new URL(req.url,'http://localhost'),nombre=u.pathname==='/'?'corporativa.html':decodeURIComponent(u.pathname).replace(/^\//,''),file=path.resolve(root,nombre),relative=path.relative(root,file);
  if(relative.startsWith('..')||path.isAbsolute(relative)||!types[path.extname(file)]){res.writeHead(404);res.end();return;}
  const body=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404);res.end();}
});
server.on('error',e=>{if(e.code==='EADDRINUSE')server.listen(0,'127.0.0.1');else{console.error(e.message);process.exitCode=1;}});
server.listen(4180,'127.0.0.1',()=>console.log('Vista local de Vectaria: http://127.0.0.1:'+server.address().port+'/'));
