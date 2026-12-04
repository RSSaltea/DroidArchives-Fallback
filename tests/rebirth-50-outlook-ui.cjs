const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'research/uefn/december04/ui');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{for(const shell of ['index.html','classic.html']){
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.route('**/data/patch-notes.json*',r=>r.fulfill({json:{notes:[]}}));
 await page.addInitScript(()=>{localStorage.setItem('droid-archive-rebirth','40');localStorage.setItem('droid-archive-super-rebirth-goal','40');localStorage.setItem('droid-archives-site-help-v1','{"invited":true}');});
 await page.route('**/app.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('app.js','utf8')+'\nwindow.fixture={state,route,rebirthGoal,maxRebirth,planningRebirthGoal,groupProfileOutlookModel,renderRebirthCapPrompt,applyProfileData,profileDataFromState};'}));
 await page.goto(`http://127.0.0.1:${server.address().port}/${shell}?companion=1#/base`);await page.waitForSelector('.rebirth-summary-box');
 await page.waitForSelector('.rebirth-cap-prompt');
 assert.deepEqual(await page.evaluate(()=>[fixture.maxRebirth(),fixture.rebirthGoal()]),[50,40]);
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:1000});await page.locator('.rebirth-cap-prompt').screenshot({path:path.join(out,`${shell}-rebirth-cap-prompt-${width}.png`)});assert(await page.locator('.rebirth-cap-prompt').evaluate(el=>el.scrollWidth<=el.clientWidth+1));}
 await page.locator('[data-cap-keep]').click();assert.equal(await page.evaluate(()=>fixture.rebirthGoal()),40);
 await page.reload();await page.waitForSelector('.rebirth-summary-box');await page.waitForTimeout(300);assert.equal(await page.locator('.rebirth-cap-prompt').count(),0);
 assert.equal(await page.evaluate(()=>fixture.profileDataFromState().rebirthGoalCapSeen),50);
 await page.evaluate(()=>{fixture.applyProfileData({...fixture.profileDataFromState(),rebirthGoalCapSeen:40,superRebirthGoal:40,rebirth:41});fixture.route();fixture.renderRebirthCapPrompt()});await page.locator('[data-cap-accept]').click();assert.equal(await page.evaluate(()=>fixture.rebirthGoal()),50);assert((await page.locator('.rebirth-summary-box').innerText()).includes('42'));
 await page.evaluate(()=>{fixture.route();fixture.renderRebirthCapPrompt()});assert.equal(await page.locator('.rebirth-cap-prompt').count(),0);
 await page.evaluate(()=>{fixture.applyProfileData({...fixture.profileDataFromState(),rebirthGoalCapSeen:40,superRebirthGoal:35});fixture.route();fixture.renderRebirthCapPrompt()});assert.equal(await page.locator('.rebirth-cap-prompt').count(),0);assert.equal(await page.evaluate(()=>fixture.rebirthGoal()),35);
 await page.evaluate(()=>{fixture.applyProfileData({...fixture.profileDataFromState(),rebirthGoalCapSeen:50,superRebirthGoal:50});fixture.state.rebirths[0].push({to:60,requiredDroids:[]});fixture.renderRebirthCapPrompt()});assert((await page.locator('.rebirth-cap-prompt').innerText()).includes('60'));await page.locator('[data-cap-keep]').click();assert.equal(await page.evaluate(()=>fixture.rebirthGoal()),50);
 assert.deepEqual(errors,[]);await page.close();}console.log('PASS: accept/decline once, profile persistence, lower goals preserved, future cap prompts and desktop/mobile layouts');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
