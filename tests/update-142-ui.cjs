const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'research/uefn/december04/ui');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{for(const shell of ['index.html','classic.html']){
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('droid-archives-site-help-v1','{"invited":true}'));
 await page.route('https://**/*',r=>r.abort());await page.route('**/data/patch-notes.json*',r=>r.fulfill({json:{notes:[]}}));
 await page.route('**/app.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('app.js','utf8')+'\nwindow.fixture={state,route,hasRequirement,profileRequirementReady};'}));
 await page.goto(`http://127.0.0.1:${server.address().port}/${shell}?companion=1#/fusion-lab`);await page.waitForSelector('[data-shopping-mode]');
 await page.evaluate(()=>{fixture.state.rebirth=40;fixture.state.superRebirthGoal=50;fixture.route()});
 assert(await page.locator('[data-shopping-results] tbody tr').count()>0);
 await page.locator('[data-shopping-mode]').selectOption('tracked');assert((await page.locator('[data-shopping-results]').innerText()).includes('No missing'));
 await page.locator('[data-shopping-mode]').selectOption('all');assert(await page.locator('[data-shopping-results] tbody tr').count()>0);
 for(const route of ['fusion-lab','event','cantina-shop','rebirth']){
 await page.evaluate(route=>{location.hash='/'+route},route);
 await page.waitForTimeout(300);
 if(route==='event')assert((await page.locator('.event-reward-group').count())>=3);
 if(route==='cantina-shop'){
 await page.locator('[data-cantina-category="packs"]').click();await page.locator('[data-cantina-select="auto-reroller-bundle"]').click();await page.locator('#cantinaOwned').check();
 assert(await page.evaluate(()=>fixture.state.novaUpgrades['trait-auto-reroller']===1&&fixture.state.novaUpgrades['kyber-auto-reroller']===1));
 }
 for(const width of [1440,390,320]){
 await page.setViewportSize({width,height:1000});
 if(route==='fusion-lab')await page.locator('.fusion-shopping').evaluate(el=>scrollTo(0,el.getBoundingClientRect().top+scrollY-200));
 if(route==='event')await page.locator('.event-reward-group').first().scrollIntoViewIfNeeded();
 await page.screenshot({path:path.join(out,`${shell}-${route}-${width}.png`)});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${shell} ${route} overflow ${width}`);
 }
 }
 await page.evaluate(()=>location.hash='/event');await page.waitForTimeout(300);await page.locator('.event-reward-group').nth(1).scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,`${shell}-calendar.png`)});assert.deepEqual(errors,[]);await page.close();
 }console.log('Both shells: fusion list, event rewards, Cantina unlocks and rebirth at 1440/390/320 passed');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
