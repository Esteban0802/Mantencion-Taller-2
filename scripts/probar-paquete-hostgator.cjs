const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.VECTARIA_PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const root=(await fs.readFile('tmp/hostgator-paquete.txt','utf8')).trim();
 async function imports(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,e.name);if(e.isDirectory()){await imports(file);continue;}if(!file.endsWith('.js'))continue;
  for(const m of (await fs.readFile(file,'utf8')).matchAll(/(?:from\s*|import\s*\()\s*['"](\.[^'"]+)['"]/g))await fs.access(path.resolve(path.dirname(file),m[1].split(/[?#]/)[0]));
 }}
 await imports(path.join(root,'js'));
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),missing=[],errors=[];let externas=0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!=='https://app.vectaria.cl'){externas++;return route.abort();}
   assert.equal(route.request().method(),'GET');
   const target=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));assert.ok(target.startsWith(root+path.sep));
   try{const body=await fs.readFile(target);await route.fulfill({body,contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});}catch{missing.push(u.pathname);await route.fulfill({status:404,body:'No encontrado'});}
  });
  await page.goto('https://app.vectaria.cl/?instalar=1');
  await page.getByRole('heading',{name:'Acceso al sistema'}).waitFor();
  assert.equal(await page.locator('dialog.vectaria-app-dialog').evaluate(d=>d.open),true);
  await page.keyboard.press('Escape');
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:900});
   await page.screenshot({path:`tmp/hostgator-login-${width}.png`});
   const desborde=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,elementos:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>({tag:e.tagName,clase:e.className,right:e.getBoundingClientRect().right})).slice(0,12)}));
   assert.ok(desborde.scroll<=desborde.width+1,JSON.stringify(desborde));
   await page.screenshot({path:`tmp/hostgator-login-${width}.png`});
  }
  assert.deepEqual(missing,[]);assert.deepEqual(errors,[]);
  console.log('Paquete HostGator: imports locales, acceso, instalación y 3 anchos correctos. Conexiones externas bloqueadas ('+externas+'); no se inició sesión ni se modificaron datos.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
