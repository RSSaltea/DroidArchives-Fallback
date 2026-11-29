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
 await page.route('**/app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+'\nwindow.t={fusionLabPage,fusionChainFromSpares,runFusion,route,state,save,applyProfileData,blankProfileData,placements,optimiseBase,incomeForPlaced,optimisedPlacements,safeOptimiseStepPlan,optimiseFusionChain,optimiseFusionBatches,showFusionSettings,basePageV2,fusionGuidanceFor,baseFusionOpportunities,fusionOutcome,hasRequirement,profileDataFromState,baseExport,validateBaseImport,autoPurchaseEligibleSlots,refreshBackgroundOptimise,optimiseInputStamp,rebirthFusionPlan,prepareScourgeSubmissions,stationSlotIndices,readPreview:()=>optimisePreviewCache?.preview};'}));
 await page.addInitScript(notes=>localStorage.setItem('droid-archive-seen-patch-notes',JSON.stringify(notes)),JSON.parse(fs.readFileSync(path.join(root,'data/patch-notes.json'))).notes.map(n=>n.id));
 const url=`http://127.0.0.1:${server.address().port}`;
 await page.addInitScript(()=>localStorage.setItem('droid-archives-site-help-v1',JSON.stringify({invited:true})));
 await page.goto(url);await page.waitForFunction(()=>window.t?.state.droids.length);

 const fixture=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):{base:{owned:[{name:'LOW-MO',variant:'KYBER_YELLOW',qty:1,preferred:'WORKER',preferredSlot:6,built:true},{name:'R4',variant:'BESKAR',qty:1,preferred:'LOUNGE',preferredSlot:12,built:true,noSell:true},{name:'HOV-R',variant:'BESKAR',qty:1,preferred:'LOUNGE',built:true},{name:'VECT-ARM',variant:'BESKAR',qty:1,preferred:'LOUNGE',built:true}],cycle:0,rebirth:10,novaUpgrades:{'fusion-tank':2}}};
 const shots=path.join(root,'tests/screenshots/fusion-owned');fs.mkdirSync(shots,{recursive:true});
 for(const shell of ['index.html','classic.html']){
  await page.goto(`${url}/${shell}#/fusion-lab?view=rebirth`);await page.waitForFunction(()=>window.t?.state.droids.length);
  await page.evaluate(f=>{t.applyProfileData(t.validateBaseImport(f));t.save();t.fusionLabPage();},fixture);
  await page.locator('[data-fusion-view="rebirth"]').click();await page.locator('[data-coverage-from]').fill('11');
  assert.equal(await page.locator('[data-coverage-recipe="LOW-MO"]').count(),0);
  await page.locator('[data-coverage-owned-upgrades]').check();assert.equal(await page.locator('[data-coverage-recipe="LOW-MO"]').count(),0);
  const notices=await page.evaluate(()=>t.baseFusionOpportunities());assert(notices.every(n=>n.inputs.every(u=>!u.noSell)));
  assert(await page.evaluate(()=>t.state.owned.some(u=>u.name==='R4'&&u.noSell)));
  await page.evaluate(()=>{t.state.owned.find(u=>u.name==='LOW-MO').variant='GOLD';t.save();t.fusionLabPage();});
  const card=page.locator('[data-coverage-recipe="LOW-MO"]');assert(await card.isVisible());assert.match(await card.innerText(),/Owned: Gold/i);assert.match(await card.locator('[data-coverage-plan]').innerText(),/Plan Upgrade/i);
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:950});await page.locator('.fusion-coverage').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,`${shell}-${width}-filters.png`)});
   await card.scrollIntoViewIfNeeded();await card.screenshot({path:path.join(shots,`${shell}-${width}-owned.png`)});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await card.locator('[data-coverage-plan]').click();assert.match(await page.locator('.fusion-owned-upgrades').innerText(),/LOW-MO/);
  await page.locator('[data-fusion-view="rebirth"]').click();await page.locator('[data-coverage-owned-upgrades]').uncheck();assert.equal(await card.count(),0);
  await page.reload();await page.waitForSelector('[data-coverage-owned-upgrades]');assert(!await page.locator('[data-coverage-owned-upgrades]').isChecked());assert.equal(await card.count(),0);
  await page.locator('[data-coverage-owned-upgrades]').check();await page.reload();await page.waitForSelector('[data-coverage-owned-upgrades]');assert(await page.locator('[data-coverage-owned-upgrades]').isChecked());assert(await card.isVisible());
  await page.evaluate(()=>{t.state.owned=[{name:'R4',variant:'BESKAR',qty:1,preferred:'FUSION',preferredSlot:0,built:true,noSell:true},{name:'HOV-R',variant:'BESKAR',qty:1,preferred:'FUSION',preferredSlot:1,built:true},{name:'VECT-ARM',variant:'BESKAR',qty:1,preferred:'FUSION',preferredSlot:2,built:true}];const placed=t.placements();if(t.fusionChainFromSpares([...placed.placed,...placed.overflow],placed.placed).length)throw Error('Protected copy offered to random fusion');const before=JSON.stringify(t.state.owned);t.runFusion();if(JSON.stringify(t.state.owned)!==before)throw Error('Protected copy consumed');});
 }
 assert.deepEqual(errors,[]);console.log('PASS: export LOW-MO hidden; lower variant toggle, upgrade link and persistence; protected R4 absent from Base suggestions and manual fusion; both shells at 1440/390/320');
 }finally{await browser.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
