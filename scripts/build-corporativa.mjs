import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'dist-corporativa');
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function urlSegura(valor,nombre){if(!valor)return '';const u=new URL(valor);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error(nombre+' debe usar HTTPS (salvo pruebas locales).');if(u.username||u.password)throw Error(nombre+' no debe incluir credenciales.');return u.href;}
const app=urlSegura(process.env.CORPORATIVA_APP_URL||'','CORPORATIVA_APP_URL');
const publicUrl=urlSegura(process.env.CORPORATIVA_URL||'','CORPORATIVA_URL');
const contacto=(process.env.CORPORATIVA_CONTACTO||'').trim();
if(contacto&&!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contacto))throw Error('CORPORATIVA_CONTACTO debe ser un correo válido.');
if(app&&publicUrl&&new URL(app).origin===new URL(publicUrl).origin)throw Error('El acceso a la plataforma debe usar una dirección independiente de la web corporativa.');
let html=await readFile(path.join(root,'corporativa.html'),'utf8');
html=html.replace('data-contacto=""',`data-contacto="${esc(contacto)}"`).replace('data-app-url="index.html"',`data-app-url="${esc(app)}"`);
html=html.replaceAll('data-acceso href="index.html"',`data-acceso href="${esc(app||'#contacto')}"`);
const instalar=app?new URL(app):null;
if(instalar)instalar.searchParams.set('instalar','1');
html=html.replaceAll('data-instalar-app href="index.html?instalar=1"',`data-instalar-app href="${esc(instalar?.href||'#contacto')}"`);
html=html.replace('<head>','<head>\n  <meta http-equiv="Content-Security-Policy" content="default-src \'self\'; base-uri \'self\'; object-src \'none\'; form-action \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:; font-src \'self\'; connect-src \'none\'">\n  <meta name="referrer" content="strict-origin-when-cross-origin">');
if(publicUrl)html=html.replace('</head>',`  <link rel="canonical" href="${esc(publicUrl)}">\n  <meta property="og:url" content="${esc(publicUrl)}">\n</head>`);
const files=['css/corporativa.css','js/corporativa.js','js/planes-flexibles.js','img/vectaria-logo-official.png','img/vectaria-symbol-official.png','img/vectaria-favicon-official.png',...['taller','bodega','sheq','programacion'].map(k=>'img/corporativa/'+k+'.jpg')];
await mkdir(out,{recursive:true});
for(const file of files){const target=path.join(out,file);await mkdir(path.dirname(target),{recursive:true});await cp(path.join(root,file),target);}
await writeFile(path.join(out,'index.html'),html,'utf8');
await writeFile(path.join(out,'.htaccess'),`Options -Indexes
DirectoryIndex index.html
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  <FilesMatch "\\.html$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
  </FilesMatch>
</IfModule>
`);
console.log('Web corporativa preparada en '+out);
console.log('Acceso a plataforma: '+(app?'configurado':'pendiente; no redirige a una dirección inventada'));
console.log('Contacto: '+(contacto?'configurado':'pendiente; no se envían ni registran solicitudes'));
