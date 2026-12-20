// Paquete temporal para probar instalación móvil sin sesión ni acceso a Firebase.
import {mkdir,cp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const destino=path.resolve('tmp/pwa-movil');
await mkdir(destino,{recursive:true});
for(const file of ['manifest.webmanifest','css/pwa.css','js/pwa.js','img/pwa']){
 const target=path.join(destino,file);await mkdir(path.dirname(target),{recursive:true});await cp(path.resolve(file),target,{recursive:true});
}
const html=`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vectaria · Prueba de instalación</title>
<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#0b2134"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Vectaria"><link rel="apple-touch-icon" href="img/pwa/icon-180.png"><link rel="stylesheet" href="css/pwa.css"><link rel="stylesheet" href="prueba.css"><script src="js/pwa.js" defer></script></head>
<body><main><img src="img/pwa/icon-192.png" alt="Vectaria" width="96" height="96"><p class="label">PRUEBA DE INSTALACIÓN</p><h1>Vectaria en tu dispositivo</h1><p>Esta versión permite comprobar el icono, la instalación y la apertura como aplicación.</p><p>No solicita credenciales y no está conectada a los datos de ninguna empresa.</p><ol><li>Instala Vectaria usando el botón inferior o el menú de tu navegador.</li><li>Vuelve a la pantalla de inicio y abre su icono.</li><li>Comprueba que se abra en una ventana propia y que el contenido se vea correctamente.</li></ol><p class="note">En iPhone: abre este enlace en Safari → Compartir → Añadir a pantalla de inicio. Activa «Abrir como app web» si aparece.</p><p class="note">El enlace es temporal. Al terminar la prueba puedes desinstalar esta versión; la aplicación definitiva se instalará desde su dominio oficial.</p></main></body></html>`;
await writeFile(path.join(destino,'index.html'),html);
await writeFile(path.join(destino,'prueba.css'),'body{margin:0;background:#0b2134;color:#e7f3fc;font:16px/1.7 Arial,sans-serif}main{max-width:600px;margin:auto;padding:40px 24px 150px}h1{font-size:32px;line-height:1.2}.label{color:#77d5f5;font-size:12px;letter-spacing:.14em}li{margin:12px 0}.note{padding:16px;border:1px solid #36566e;border-radius:14px;font-size:14px}ol{padding-left:24px}');
await writeFile(path.resolve('tmp/firebase-pwa-movil.json'),JSON.stringify({hosting:{site:'overtrack-42387',public:'pwa-movil',ignore:['**/.*'],headers:[{source:'**',headers:[{key:'Cache-Control',value:'no-store'},{key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"}]}]}},null,2));
const js=await readFile(path.join(destino,'js/pwa.js'),'utf8');
if(/firebase|gstatic|cloudfunctions/.test(js))throw Error('La prueba no debe conectar a Firebase.');
console.log('Prueba aislada preparada en tmp/pwa-movil. Sin publicación ni conexión a datos.');
