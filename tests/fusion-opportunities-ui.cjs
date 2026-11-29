const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'app.js'),'utf8');
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'});res.end(data);});
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const context=await browser.newContext(),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
 await page.route('**/app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+'\nwindow.t={state,save,applyProfileData,blankProfileData,placements,optimiseBase,incomeForPlaced,optimisedPlacements,safeOptimiseStepPlan,optimiseFusionChain,optimiseFusionBatches,showFusionSettings,basePageV2,fusionGuidanceFor,baseFusionOpportunities,fusionOutcome,hasRequirement,profileDataFromState,baseExport,validateBaseImport,autoPurchaseEligibleSlots,refreshBackgroundOptimise,optimiseInputStamp,rebirthFusionPlan,prepareScourgeSubmissions,stationSlotIndices,readPreview:()=>optimisePreviewCache?.preview};'}));
 await page.addInitScript(notes=>localStorage.setItem('droid-archive-seen-patch-notes',JSON.stringify(notes)),JSON.parse(fs.readFileSync(path.join(root,'data/patch-notes.json'))).notes.map(n=>n.id));
 const url=`http://127.0.0.1:${server.address().port}`;
 await page.addInitScript(()=>localStorage.setItem('droid-archives-site-help-v1',JSON.stringify({invited:true})));
 await page.goto(url);await page.waitForFunction(()=>window.t?.state.droids.length);
 const setup=async(mode='ready')=>page.evaluate(mode=>{
  t.applyProfileData(t.blankProfileData());
  Object.assign(t.state,{rebirth:26,cycle:0,superRebirthGoal:40,novaUpgrades:{'fusion-tank':2},fusionPreferences:{keepRebirthFusions:true,baseFusionAlerts:true},groupTradeProtection:{},optimiseKeepDroidex:false});
  t.state.rebirths={0:[{to:27,creditsCost:1,requiredDroids:[{droidName:'R7',variant:'DIAMOND'}]}]};t.autoPurchaseEligibleSlots();
  t.state.owned=['R7','B-U4D','B-U4D'].map((name,slot)=>({name,variant:'GOLD',qty:1,preferred:'LOUNGE',preferredSlot:slot,built:true}));
  if(mode==='missing')t.state.owned.shift();
  if(mode==='random'){
   const ladder=['COMMON','RARE','EPIC','LEGENDARY','MYTHIC'],target=t.state.droids.find(d=>d.name==='R7'),pool=t.state.droids.filter(d=>d.rarity===ladder[ladder.indexOf(target.rarity)-1]&&d.variants?.DIAMOND);
   let picked;
   for(const a of pool)for(const b of pool){const inputs=[a,a,b].map(d=>({name:d.name,variant:'DIAMOND'})),out=t.fusionOutcome(inputs);if(out.kind==='rarity'&&out.rarity===target.rarity&&!out.requiredClass){picked=inputs;break;}}
   if(!picked)throw Error('No real random-fusion fixture found');
   t.state.owned=picked.map((u,slot)=>({...u,qty:1,preferred:'LOUNGE',preferredSlot:slot,built:true}));
  }
  t.save();t.basePageV2();
  return {guide:t.fusionGuidanceFor({droidName:'R7',variant:'DIAMOND',at:27}),ready:t.hasRequirement({droidName:'R7',variant:'DIAMOND'}),notices:t.baseFusionOpportunities().length};
 },mode);
 const shots=path.join(root,'tests','screenshots','fusion-opportunities');fs.mkdirSync(shots,{recursive:true});
 for(const shell of ['index.html','classic.html']){
  await page.goto(`${url}/${shell}#/base`);await page.waitForFunction(()=>window.t?.state.droids.length);
  let result=await setup();assert(result.guide.routes.some(r=>r.name==='FUS-3'&&r.upgrade));assert(!result.ready);assert(result.notices>0);
  assert.match(await page.locator('.outlook-next-grid [data-fusion-help]').innerText(),/Fuse FUS-3.*upgrade: 1,200 chips/i);
  assert.match(await page.locator('#neededGroups [data-fusion-help]').first().innerText(),/FUS-3/);
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});await page.locator('.base-fusion-notice').scrollIntoViewIfNeeded();
   assert(await page.locator('.base-fusion-notice').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1;}));
   await page.screenshot({path:path.join(shots,`${shell}-${width}-base.png`)});
   await page.locator('[data-base-fusion-ready]').click();assert.match(await page.locator('.fusion-ready-modal').innerText(),/FUS-3/);assert.match(await page.locator('.fusion-ready-modal').innerText(),/Lounge/);
   assert(await page.locator('.fusion-ready-modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.screenshot({path:path.join(shots,`${shell}-${width}-dialog.png`)});await page.locator('[data-close-base-fusions]').click();
   await page.locator('.outlook-next-grid').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,`${shell}-${width}-outlook.png`)});
  }
  await page.locator('.outlook-next-grid [data-fusion-help]').click();assert.match(await page.locator('.rebirth-fusion-modal').innerText(),/1,200 chips/);await page.locator('[data-close-fusion-help]').click();
  await page.locator('.base-fusion-notice [data-fusion-settings]').click();await page.locator('#fusionBaseAlerts').uncheck();await page.locator('#saveFusionSettings').click();
  assert.equal(await page.locator('.base-fusion-notice').count(),0);assert.equal(await page.evaluate(()=>t.state.fusionPreferences.keepRebirthFusions),true);
  assert.equal(await page.evaluate(()=>t.validateBaseImport(t.baseExport()).fusionPreferences.baseFusionAlerts),false);
  await page.reload();await page.waitForFunction(()=>window.t?.state.droids.length);assert.equal(await page.evaluate(()=>t.state.fusionPreferences.baseFusionAlerts),false);
  result=await setup('missing');assert.equal(result.guide.routes.length,0);assert.match(await page.locator('.outlook-next-grid [data-fusion-help]').innerText(),/still need 1 x R7/i);assert.equal(await page.locator('.base-fusion-notice').count(),0);
  result=await setup('random');assert(result.guide.routes.length);assert(result.guide.routes.every(r=>!r.guaranteed));assert(!result.ready);assert.match(await page.locator('.outlook-next-grid [data-fusion-help]').innerText(),/not guaranteed/i);
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.base-fusion-notice').evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
 }
 await page.reload();await page.waitForFunction(()=>window.t?.state.droids.length);
 const fixture=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/fusion-frees-slots.json')));
 console.log('Full Base fixture render',await page.evaluate(f=>{t.applyProfileData(t.validateBaseImport(f));const start=performance.now();t.basePageV2();return {copies:t.state.owned.reduce((n,u)=>n+(u.qty||1),0),ms:Math.round(performance.now()-start)};},fixture));
 assert.deepEqual(errors,[]);console.log('PASS: actual-copy outlook routes; upgrade cost; missing R7; random roll honesty; Base notice and dialog; alert toggle persistence; reduced motion; both shells at 1440/390/320');
 }finally{await browser.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
