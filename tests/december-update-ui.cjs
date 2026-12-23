const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.cwd()+'/tools/node_modules/playwright');
const root=process.cwd(),out=path.join(root,'research/uefn/december23/combined-ui');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{for(const shell of ['index.html','classic.html'])for(const width of [1440,390,320]){
 const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width<500,isMobile:width<500}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.route('**/data/patch-notes.json*',r=>r.fulfill({json:{notes:[]}}));
 const now=Date.parse('2026-12-26T21:00:00Z');
 page.setDefaultTimeout(7000);
 await page.clock.setFixedTime(new Date(now-1));
 await page.addInitScript(()=>{
   localStorage.setItem('droid-archives-site-help-v1','{"invited":true}');
   if(!localStorage.getItem('droid-archive-super-rebirth-goal'))localStorage.setItem('droid-archive-super-rebirth-goal','50');
 });
 await page.route('**/app.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('app.js','utf8')+'\nwindow.fixture={state,refreshKyberRelease,renderRebirthCapPrompt,critSetting,setCritSetting,profileDataFromState,applyProfileData,blankProfileData,baseExport,validateBaseImport,rebirthGoal,maxRebirth,variantRank,fusionUpgradeTarget,chipsToVariant,luckyChance,rebirthVariantReady,currentEvent,optimiseLayoutSnapshot,route};'}));
 const url='http://127.0.0.1:'+server.address().port+'/'+shell;
 await page.goto(url+'#/syndicate-shop');
 await page.waitForSelector('[data-shop-level="brass-pickaxe"]');
 const get=()=>page.evaluate(()=>{
   const f=window.fixture,s=f.state,mouse=s.droids.find(d=>d.name==='MOUSE');
   return {cap:f.maxRebirth(),goal:f.rebirthGoal(),red:!!mouse.variants.KYBER_RED,redUpgrade:f.fusionUpgradeTarget('KYBER_YELLOW'),hold:f.rebirthVariantReady('KYBER_RED','KYBER_PURPLE'),paths:Object.values(s.rebirths).map(rows=>rows.length),reward:s.novaShop.rebirthRewards.at(-1).novaCrystals,event:f.currentEvent().id,chips:f.chipsToVariant(mouse,'DEFAULT','DIAMOND'),chance:f.luckyChance(mouse),pickaxe:f.critSetting('pickaxe',0)};
 });
 const before=await get();
 assert.equal(before.cap,50);assert.equal(before.red,false);assert.equal(before.hold,false);assert.equal(before.reward,904);assert.equal(before.pickaxe,0);assert.equal(before.chips,35);
 for (const [item,lvl] of [['brass-pickaxe','6'],['feelin-lucky','1'],['cheaper-chips','2']])await page.selectOption('[data-shop-level="'+item+'"]',lvl);
 assert.match(await page.locator('[data-shop-item="brass-pickaxe"]').textContent(),/\+12 pickaxe levels/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await page.locator('[data-shop-item="brass-pickaxe"]').screenshot({path:path.join(out,shell+'-'+width+'-brass.png')});
 const edited=await get();assert.equal(edited.pickaxe,12);assert.equal(edited.chips,32);assert.equal(Math.round(edited.chance*100),42);
 await page.evaluate(()=>{fixture.setCritSetting('pickaxe',39);});
 await page.reload();
 await page.waitForSelector('[data-shop-level="brass-pickaxe"]');
 assert.equal((await get()).pickaxe,39);
 const roundtrip=await page.evaluate(()=>{
   const f=fixture,prev=f.profileDataFromState();
   const back=f.validateBaseImport(JSON.parse(JSON.stringify(f.baseExport())));
   f.applyProfileData(f.blankProfileData());
   const blank=f.critSetting('pickaxe',0);
   f.applyProfileData(prev);
   return [blank,back.syndicateLevels['brass-pickaxe'],f.critSetting('pickaxe',0),f.optimiseLayoutSnapshot().state.syndicateLevels['brass-pickaxe']];
 });
 assert.deepEqual(roundtrip,[0,6,39,6]);
 await page.clock.setFixedTime(new Date(now));
 await page.evaluate(()=>{fixture.refreshKyberRelease();fixture.renderRebirthCapPrompt()});
 await page.waitForSelector('[data-cap-accept]');
 const after=await get();
 assert.equal(after.cap,55);assert.equal(after.goal,50);assert.equal(after.event,'kyber-red-2026');assert.equal(after.red,true);assert.equal(after.hold,true);assert.equal(after.redUpgrade,'KYBER_RED');assert.deepEqual(after.paths,[55,55,55,55,55,55]);assert.equal(after.reward,1129);
 const keep=width===320;
 await page.locator(keep?'[data-cap-keep]':'[data-cap-accept]').click();
 await page.reload();await page.waitForSelector('[data-shop-level="brass-pickaxe"]');
 assert.equal((await get()).goal,keep?50:55);
 await page.evaluate(()=>fixture.renderRebirthCapPrompt());
 assert.equal(await page.locator('.rebirth-cap-prompt').count(),0);
 const navigate=async(hash,target)=>{
   await page.evaluate(h=>location.hash=h,hash);await page.waitForSelector(target,{state:'attached'});
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert(overflow<2,hash+' overflow '+overflow);
 };
 await navigate('#/crit-calc','#critPickaxe');
 assert.equal(await page.inputValue('#critPickaxe'),'39');
 await navigate('#/event','[data-scheduled-event="kyber-red-2026"]');
 for(const id of ['kyber-red-2026','glacial-2027']){
   const card=page.locator('[data-scheduled-event="'+id+'"] .event-featured-title');
   await card.scrollIntoViewIfNeeded();
   await card.screenshot({path:path.join(out,shell+'-'+width+'-'+id+'.png')});
 }
 await page.evaluate(()=>{fixture.state.rebirth=50;fixture.state.superRebirthGoal=55;fixture.state.cycle=0;});
 await navigate('#/rebirth','.rebirth-summary-box');
 await page.waitForFunction(()=>document.querySelector('#app').textContent.includes('Kyber Red'));
 assert((await page.locator('#app').innerText()).includes('AX-L'));
 assert.deepEqual(errors,[]);
 console.log(shell,width,'PASS',after.cap,after.reward,after.pickaxe);
 await page.close();
 }}finally{await browser.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
