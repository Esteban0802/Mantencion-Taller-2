const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.VECTARIA_PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const manifest=JSON.parse(await fs.readFile('dist/manifest.webmanifest','utf8'));
  assert.equal(manifest.display,'standalone'); assert.equal(manifest.start_url,'./index.html');
  for(const icon of manifest.icons) await fs.access(path.join('dist',icon.src));
  const version=JSON.parse(await fs.readFile('dist/pwa-version.json','utf8')).version;
  for(const file of ['index','dashboard','empresa-admin','super-admin','ordenes','flujo','inventario','programacion','sheq','cambiar-password']) {
   const html=await fs.readFile(`dist/${file}.html`,'utf8');
   assert.ok(html.includes('manifest.webmanifest'));assert.ok(html.includes(`content="${version}"`));
  }
  assert.ok(!(await fs.readFile('dist/corporativa.html','utf8')).includes('js/pwa.js'));
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];let current=version;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());assert.equal(u.hostname,'localhost');assert.equal(route.request().method(),'GET');
   if(u.pathname==='/fixture.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<html><head><meta name="vectaria-version" content="${version}"><link rel="stylesheet" href="css/pwa.css"><script defer src="js/pwa.js"></script></head><body><input aria-label="Trabajo" value="Avance sin guardar"></body></html>`});
   if(u.pathname==='/pwa-version.json')return route.fulfill({contentType:'application/json',body:JSON.stringify({version:current})});
   const file=path.resolve('dist','.'+u.pathname);assert.ok(file.startsWith(path.resolve('dist')+path.sep));
   return route.fulfill({body:await fs.readFile(file),contentType:file.endsWith('.js')?'text/javascript; charset=utf-8':file.endsWith('.css')?'text/css':'image/png'});
  });
  await page.goto('http://localhost/fixture.html?instalar=1');
  assert.equal(await page.locator('dialog').evaluate(d=>d.open),true);
  assert.equal(new URL(page.url()).searchParams.has('instalar'),false);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Instalar Vectaria',exact:true}).click();
  assert.equal(await page.locator('dialog').evaluate(d=>d.open),true);
  assert.equal(await page.locator('[data-native]').isVisible(),false);
  await page.screenshot({path:'tmp/pwa-instalacion-mobile.png'});
  await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').evaluate(d=>d.open),false);
  await page.evaluate(()=>{window.installCalls=0;const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.installCalls++};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)});
  await page.getByRole('button',{name:'Instalar Vectaria',exact:true}).click();await page.getByRole('button',{name:'Instalar ahora'}).click();
  assert.equal(await page.evaluate(()=>window.installCalls),1);
  await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});window.dispatchEvent(new Event('offline'))});
  assert.equal(await page.locator('[data-offline]').isVisible(),true);
  current='nueva-version';
  await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});window.dispatchEvent(new Event('online'))});
  await page.locator('[data-update]').waitFor({state:'visible'});
  page.once('dialog',d=>d.dismiss());await page.locator('[data-reload]').click();
  assert.equal(await page.getByLabel('Trabajo').inputValue(),'Avance sin guardar');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'tmp/pwa-mobile.png'});
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
  assert.equal(await page.locator('[data-install]').isVisible(),false);
  await page.setExtraHTTPHeaders({});
  const ios=await browser.newPage({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',viewport:{width:390,height:844}});
  await ios.route('**/*',async route=>{const u=new URL(route.request().url());if(u.pathname==='/fixture.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<script defer src="js/pwa.js"></script>'});return route.fulfill({body:await fs.readFile(path.resolve('dist','.'+u.pathname)),contentType:u.pathname.endsWith('.js')?'text/javascript':'image/png'});});
  await ios.goto('http://localhost/fixture.html');await ios.locator('[data-install]').click();assert.ok((await ios.locator('dialog').innerText()).includes('Safari'));
  assert.deepEqual(errors,[]);
  console.log('PWA: manifiesto y 10 páginas, instalación simulada, instrucciones iPhone, pérdida de conexión, aviso de versión sin recarga y conservación del formulario: correctos. Sin Firebase.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
