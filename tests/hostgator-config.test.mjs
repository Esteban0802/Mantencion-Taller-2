import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const config=await readFile(new URL('../.htaccess',import.meta.url),'utf8');
const bloques=[...config.matchAll(/<FilesMatch "([^"]+)">\s*Require all denied\s*<\/FilesMatch>/g)];
assert.ok(bloques.length,'Debe existir protección de archivos internos.');
const reglas=bloques.map(m=>new RegExp(m[1]));
const bloqueado=nombre=>reglas.some(r=>r.test(nombre));

test('HostGator permite los módulos públicos de Firebase, sesión, cuotas y archivos',()=>{
 for(const nombre of ['firebase-config.js','storage-seguro.js','storage-quota.js','storage-indicador.js','session.js','login.js','pwa.js','pwa-version.json','manifest.webmanifest'])assert.equal(bloqueado(nombre),false,nombre);
});
test('HostGator conserva protección de reglas, configuración interna, respaldos y credenciales',()=>{
 for(const nombre of ['.env','.env.overtrack-42387','.htaccess','firebase.json','firebase.ensayo.json','firestore.rules','firestore.indexes.json','storage.rules','storage.rules.backup','index.backup.html','firebase-config.backup.js','package.json','package-lock.json','cors.json','firestore-debug.log'])assert.equal(bloqueado(nombre),true,nombre);
 assert.ok(config.includes('(functions|tests|docs|node_modules|'));
});
test('HostGator mantiene HTTPS limitado al dominio de la plataforma',()=>{
 assert.ok(config.includes('RewriteCond %{HTTP_HOST} ^app\\.vectaria\\.cl$ [NC]'));
 assert.ok(config.includes('RewriteCond %{HTTPS} !=on'));
 assert.ok(config.includes('RewriteRule ^ https://app.vectaria.cl%{REQUEST_URI} [R=302,L]'));
});
