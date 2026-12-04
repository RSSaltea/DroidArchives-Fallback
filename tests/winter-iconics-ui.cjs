const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'research/uefn/december04/ui');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {for(const shell of ['index.html','classic.html']){
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.clock.install({time:new Date('2026-12-04T20:00:00Z')});await page.addInitScript(()=>localStorage.setItem('droid-archives-site-help-v1','{"invited":true}'));
 for(const [slug,trait] of [['b2emo','Salvage Burst'],['b1-mercenary','On Retainer']]){
 await page.goto(`http://127.0.0.1:${server.address().port}/${shell}?companion=1#/droid/${slug}`);await page.waitForSelector('.droid-traits');assert(await page.locator('#addThis').isDisabled());assert(await page.locator('#addBlueprintThis').isDisabled());assert((await page.locator('.droid-traits').innerText()).includes(trait));
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:1000});await page.screenshot({path:path.join(out,`${shell}-${slug}-${width}.png`)});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 }assert.deepEqual(errors,[]);await page.close();}console.log('Winter Iconic pages passed in both shells at 1440/390/320');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
