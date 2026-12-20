// Navegación pública con contexto nuevo, sin iniciar sesión ni usar perfiles existentes.
const fs=require('node:fs/promises');
const {chromium}=require(process.env.VECTARIA_PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}}),errores=[],fallos=[];
  await page.addInitScript(()=>{window.violacionesCSP=[];document.addEventListener('securitypolicyviolation',e=>window.violacionesCSP.push({directiva:e.effectiveDirective,recurso:e.blockedURI,origen:e.sourceFile}));});
  page.on('pageerror',e=>errores.push(e.message));
  page.on('requestfailed',r=>fallos.push({url:r.url().split('?')[0],error:r.failure()?.errorText}));
  await page.goto('https://app.vectaria.cl/',{waitUntil:'networkidle'});
  const csp=await page.evaluate(()=>window.violacionesCSP);
  const resultado={titulo:await page.title(),errores,csp,fallos};
  await fs.writeFile('tmp/prepublicacion-firebase/diagnostico-acceso-publico.json',JSON.stringify(resultado,null,2));
  console.log(JSON.stringify(resultado));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
