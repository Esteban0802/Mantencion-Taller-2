// Rasteriza el símbolo vectorial existente para Android, Windows y Apple.
const fs = require('node:fs/promises');
const {chromium} = require(process.env.VECTARIA_PLAYWRIGHT_PATH || 'playwright');
(async () => {
 const svg = await fs.readFile('img/vectaria-symbol.svg','utf8');
 const browser = await chromium.launch({channel:'msedge',headless:true});
 try {
  const page = await browser.newPage();
  await fs.mkdir('img/pwa',{recursive:true});
  for (const size of [180,192,512]) {
   const data = await page.evaluate(async ({svg,size}) => {
    const source = new Image(); source.src = 'data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(svg))); await source.decode();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'); ctx.fillStyle='#0b2134'; ctx.fillRect(0,0,size,size);
    const scale = Math.min(size*.64/source.width,size*.64/source.height);
    const w=source.width*scale,h=source.height*scale; ctx.drawImage(source,(size-w)/2,(size-h)/2,w,h);
    return canvas.toDataURL('image/png').split(',')[1];
   },{svg,size});
   await fs.writeFile(`img/pwa/icon-${size}.png`,Buffer.from(data,'base64'));
  }
  await fs.copyFile('img/pwa/icon-512.png','img/pwa/icon-maskable-512.png');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
