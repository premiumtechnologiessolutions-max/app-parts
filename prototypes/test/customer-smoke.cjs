/* Optional browser smoke test. Requires Playwright and Chromium; starts a
 * local-only static server so the ES module loads over HTTP, not file://. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const types = {'.json':'application/json','.html':'text/html','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.glb':'model/gltf-binary'};
async function decodeGallery(page){
 await page.locator('.asset-card img').evaluateAll(async imgs=>{
  for(const img of imgs)img.loading='eager';
  let timer;
  try{await Promise.race([Promise.all(imgs.map(img=>img.decode())),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('gallery image decode timed out')),15000)})]);}
  finally{clearTimeout(timer);}
 });
}
async function main() {
 const server=createServer(async(req,res)=>{
  try {
   if(req.url==='/favicon.ico'){res.writeHead(204).end();return;}
   const name=path.resolve(root,'.'+new URL(req.url,'http://127.0.0.1').pathname);
   if(!name.startsWith(root+path.sep)||!types[path.extname(name)]){res.writeHead(404).end();return;}
   const content=await readFile(name);res.writeHead(200,{'Content-Type':types[path.extname(name)]});res.end(content);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try {
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  for (const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:700}]) {
   const page=await browser.newPage({viewport});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
   await page.goto('http://127.0.0.1:'+server.address().port+'/prototypes/customer-mobile.html');
   await page.waitForSelector('#explore:not([hidden])');
   await page.locator('img:visible').evaluateAll(async imgs=>await Promise.all(imgs.map(x=>x.decode())));
   assert.equal(await page.locator('img:visible').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0)),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ap-'+viewport.width+'.png'),fullPage:true});
   await page.locator('#garage-action').click();
   await page.waitForFunction(()=>document.querySelector('#vehicle-makes').options.length>0);
   await page.locator('#make').fill('Toyota'); await page.locator('#model').fill('Corolla'); await page.locator('#year').fill('2016'); await page.locator('#engine').fill('1.8 petrol');
   await page.getByRole('button',{name:'Save vehicle draft'}).click();
   assert.match(await page.locator('#garage-vehicle-image').getAttribute('src'),/lb-toyota-corolla-2016-v1.webp$/);
   assert.match(await page.locator('#garage-visual-status').textContent(),/Generated model\/year/);
   await page.locator('#garage-vehicle-image').evaluate(img=>img.decode());
   await page.locator('#language-switch').click();
   assert.match(await page.locator('#garage-visual-status').textContent(),/صورة مولّدة/);
   await page.locator('#language-switch').click();
   await page.locator('#make').fill('Demo make'); await page.locator('#model').fill('Demo model'); await page.locator('#year').fill('2022');await page.locator('#engine').fill('2.0 petrol');
   await page.getByRole('button',{name:'Save vehicle draft'}).click(); assert.match(await page.locator('#garage-status').textContent(),/session only/);
   assert.match(await page.locator('#garage-visual-status').textContent(),/No matching model\/year/);
   assert.match(await page.locator('#garage-vehicle-image').getAttribute('src'),/garage-crossover-v1.webp$/);
   await page.locator('.brand').click(); assert.match(await page.locator('#vehicle-summary').textContent(),/Demo model/);
   await page.locator('#query').fill('brakes'); await page.getByRole('button',{name:'Search',exact:true}).click(); assert.match(await page.locator('#search-result').textContent(),/educational brake assembly/);
   await page.locator('.roadside-link').click(); await page.locator('#issue').selectOption('Battery'); await page.locator('#description').fill('Synthetic symptom'); await page.locator('#location').fill('Example town'); await page.locator('input[name=consent]').check();
   await page.getByRole('button',{name:'Review request draft'}).click();
   assert.match(await page.locator('#roadside-review').textContent(),/Draft only — no request sent/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.locator('#language-switch').click();
   assert.equal(await page.locator('html').getAttribute('lang'),'ar');
   assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
   assert.match(await page.locator('#roadside-review').textContent(), /مسودة فقط/);
   assert.match(await page.locator('#roadside-review').textContent(), /Synthetic symptom/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.locator('.brand').click();
   assert.match(await page.locator('#vehicle-summary').textContent(),/Demo model/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ap-rtl-'+viewport.width+'.png'),fullPage:true});
   await page.locator('#query').fill('مكابح');
   await page.getByRole('button',{name:'بحث',exact:true}).click();
   assert.match(await page.locator('#search-result').textContent(),/نظام المكابح التعليمي/);
   await page.locator('#language-switch').click();
   assert.equal(await page.locator('html').getAttribute('lang'),'en');
   assert.match(await page.locator('#search-result').textContent(),/educational brake assembly/);
   await page.goto('http://127.0.0.1:'+server.address().port+'/prototypes/visual-library.html');
   await page.waitForSelector('.asset-card');
   assert.equal(await page.locator('.asset-card').count(),36);
   await decodeGallery(page);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), true);
   await page.locator('#search').fill('Picanto');
   assert.equal(await page.locator('.asset-card').count(),1);
   await page.locator('#locale').click();
   assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
   assert.match(await page.locator('.asset-card h2').textContent(), /بيكانتو/);
   await page.locator('#search').fill('');
   await page.locator('[data-group=models]').first().click();
   assert.equal(await page.locator('.asset-card').count(),3);
   assert.equal(await page.locator('.asset-card a[href$=".glb"]').count(),3);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), true);
   await decodeGallery(page);
   if(process.env.SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ap-library-rtl-'+viewport.width+'.png'),fullPage:true});
   await page.locator('[data-group=lebanon]').first().click();
   await page.locator('#locale').click();
   await decodeGallery(page);
   if(process.env.SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ap-library-'+viewport.width+'.png'),fullPage:true});
   assert.deepEqual(errors,[]);
   console.log('PASS',viewport.width,'px — image load, no overflow, garage draft, catalog, roadside draft, EN/AR locale and state preservation');
   await page.close();
  }
 } finally {if(browser)await browser.close(); await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
