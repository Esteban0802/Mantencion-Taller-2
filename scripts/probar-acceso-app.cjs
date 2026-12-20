// Prueba visual aislada: tamaños iPhone/tablet/escritorio, sin autenticación ni Firebase.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.VECTARIA_PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const root=path.resolve('dist'),browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  let checks=0;
  for(const scheme of ['light','dark']){
   const context=await browser.newContext({colorScheme:scheme,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'});
   await context.addInitScript(()=>Object.defineProperty(navigator,'standalone',{get:()=>true}));
   const page=await context.newPage(),missing=[];
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!=='https://app.vectaria.test')return route.abort();
    assert.equal(route.request().method(),'GET');
    const target=path.resolve(root,'.'+u.pathname);assert.ok(target.startsWith(root+path.sep));
    try{await route.fulfill({body:await fs.readFile(target),contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'})[path.extname(target)]||'application/octet-stream'});}catch{missing.push(u.pathname);await route.fulfill({status:404,body:'No encontrado'});}
   });
   for(const pathname of ['index.html','cambiar-password.html']){
    await page.goto('https://app.vectaria.test/'+pathname);
    for(const size of [{width:370,height:800},{width:393,height:852},{width:768,height:900},{width:1440,height:900},{width:852,height:393}]){
     await page.setViewportSize(size);
     const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,root:getComputedStyle(document.documentElement).backgroundColor,body:getComputedStyle(document.body).backgroundColor,attachment:getComputedStyle(document.body).backgroundAttachment,panel:getComputedStyle(document.querySelector('.login-panel')).backgroundColor,scheme:getComputedStyle(document.documentElement).colorScheme,input:getComputedStyle(document.querySelector('input')).fontSize}));
     assert.equal(state.overflow,false,JSON.stringify({pathname,size,state}));
     assert.equal(state.root,'rgb(7, 20, 38)',JSON.stringify({pathname,size,state}));assert.equal(state.body,'rgb(7, 20, 38)',JSON.stringify({pathname,size,state}));assert.equal(state.attachment,'scroll');assert.equal(state.panel,'rgb(15, 30, 48)');assert.equal(state.scheme,'dark');
     if(size.width<=768)assert.ok(parseFloat(state.input)>=16);
     assert.equal(await page.locator('[data-install]').isVisible(),false);
     if(pathname==='index.html'&&size.width===393)await page.screenshot({path:`tmp/acceso-iphone-${scheme}.png`,fullPage:true});
     checks++;
    }
   }
   assert.deepEqual(missing,[]);await context.close();
  }
  console.log(`${checks} comprobaciones de apariencia: fondo oscuro opaco en temas claro/oscuro, modo instalado simulado, orientación y tamaños sin desborde. No sustituye la prueba física en Safari/iPhone.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
