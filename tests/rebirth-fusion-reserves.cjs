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
 await page.route('**/app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+'\nwindow.t={state,save,applyProfileData,blankProfileData,placements,optimiseBase,incomeForPlaced,optimisedPlacements,safeOptimiseStepPlan,optimiseFusionChain,optimiseFusionBatches,showFusionSettings,profileDataFromState,baseExport,validateBaseImport,autoPurchaseEligibleSlots,refreshBackgroundOptimise,optimiseInputStamp,rebirthFusionPlan,prepareScourgeSubmissions,stationSlotIndices,readPreview:()=>optimisePreviewCache?.preview};'}));
 await page.addInitScript(notes=>localStorage.setItem('droid-archive-seen-patch-notes',JSON.stringify(notes)),JSON.parse(fs.readFileSync(path.join(root,'data/patch-notes.json'))).notes.map(n=>n.id));
 const url=`http://127.0.0.1:${server.address().port}`;
 await page.goto(url);await page.waitForFunction(()=>window.t?.state.droids.length);
 const setup=async(mode='ready')=>page.evaluate(mode=>{
  const t=window.t;t.applyProfileData(t.blankProfileData());
  Object.assign(t.state,{rebirth:20,superRebirthGoal:40,cycle:0,novaUpgrades:{'fusion-tank':2},fusionPreferences:{keepRebirthFusions:mode!=='off',recipes:true},fusionKeepRules:[],optimiseFuseFirst:mode!=='no-fuse',optimiseKeepDroidex:false,optimiseIncludeIconics:false,groupTradeProtection:{}});
  t.state.rebirths={0:[{to:1,requiredDroids:[{droidName:'GONK',variant:'DEFAULT'}]},{to:27,requiredDroids:[{droidName:'KX',variant:'GOLD'}]}]};t.autoPurchaseEligibleSlots();
  t.state.owned=[{name:'CHOPPER',variant:'DEFAULT',qty:1,preferred:'COMPANION',preferredSlot:0,lockedSlot:true,built:true},...['KX','KX','GONK'].map((name,i)=>({name,variant:mode==='downgrade'&&name==='GONK'?'DEFAULT':'GOLD',qty:1,preferred:mode==='building'&&i===0?'FUSION_BUILD':'LOUNGE',preferredSlot:i,built:!(mode==='building'&&i===0),lockedSlot:mode==='locked'&&i===0,noSell:mode==='no-sell'&&i===0}))];
  if(mode==='incomplete')t.state.owned.splice(2,1);
  if(mode==='goal')t.state.rebirth=40;
  if(mode==='past'){t.state.rebirth=27;t.state.rebirths[0].push({to:35,requiredDroids:[{droidName:'R7',variant:'DIAMOND'}]});}
  if(mode==='owned')t.state.owned.push({name:'X-ONK',variant:'GOLD',qty:1,preferred:'LOUNGE',preferredSlot:3,built:true});
  if(mode==='trade')t.state.groupTradeProtection={'3:0':'Test'};
  if(mode==='scourge'){t.state.owned[3].variant='SCOURGE';t.state.optimiseFuseFirst=false;}
  if(mode==='working')for(const [index,unit] of t.state.owned.entries())if(index){unit.preferred=unit.name==='GONK'?'PROTOCOL_WORKER_CREDITS':'BATTLE';unit.preferredSlot=unit.name==='GONK'?0:index-1;}
  if(mode==='full-tanks')for(const slot of t.stationSlotIndices('FUSION_BUILD'))t.state.owned.push({name:'DROIDEKA',variant:'DEFAULT',qty:1,preferred:'FUSION_BUILD',preferredSlot:slot,built:false,lockedSlot:true});
  const base=t.placements(),assignments=mode==='working'?base.placed.filter(unit=>unit.name!=='CHOPPER').map(unit=>({key:`${unit.source}:${unit.unit}`,station:unit.station,slot:unit.slot})):[],target=t.optimisedPlacements(base,{assignments});
  const before=structuredClone(target),chain=t.optimiseFusionChain(target,base),steps=t.safeOptimiseStepPlan(base,target);
  return {reservations:[...t.rebirthFusionPlan(base).reservations.keys()],before,chain,complete:target.planComplete,issues:target.planIssues,steps,placed:target.placed,sell:target.sell,results:target.fusionResults};
 },mode);
 let result=await setup();assert.equal(result.complete,true,JSON.stringify(result.issues));assert.equal(result.steps.filter(s=>s.type==='fuse').length,1,JSON.stringify(result));assert(result.results.some(x=>x.name==='X-ONK'&&x.variant==='GOLD'&&!x.built));assert.match(result.steps.find(s=>s.type==='fuse').text,/R27/);
 result=await setup('no-sell');assert(result.steps.some(s=>s.type==='fuse'),'sale protection still permits fusion');
 result=await setup('working');assert.equal(result.complete,true,JSON.stringify(result.issues));assert(result.steps.some(s=>s.type==='fuse'),'space-saving preference fuses working ingredients');assert(result.results.some(unit=>unit.name==='X-ONK'));
 for(const mode of ['incomplete','locked','building','no-fuse','downgrade','full-tanks','scourge']){
  result=await setup(mode);assert.equal(result.complete,true,mode+JSON.stringify(result.issues));assert(!result.steps.some(s=>s.type==='fuse'),mode);assert(!result.sell.some(x=>x.name==='GONK'),mode);assert(result.before.placed.some(x=>x.name==='GONK'&&/X-ONK/.test(x.keepDetail)),mode);
 }
 assert(!result.steps.some(s=>s.type==='submit'&&s.unit?.name==='GONK'),'Scourge recipe input must not be submitted');
 for(const mode of ['off','goal','owned','past']){result=await setup(mode);assert.equal(result.reservations.length,0,mode);assert(!result.chain.some(step=>step.rebirthUses),mode);assert(!result.before.placed.some(unit=>/Kept for X-ONK fusion/.test(unit.keepDetail)),mode);}
 result=await setup('trade');assert(!result.reservations.includes('3:0'));assert(!result.steps.some(s=>s.type==='fuse'));
 // In a real layout, producing copies stay useful and protected; the worker
 // must preserve the same setting and reserve even when no spare batch exists.
 await setup('incomplete');await page.evaluate(()=>{t.save();t.refreshBackgroundOptimise();});
 await page.waitForFunction(()=>{const p=t.readPreview();return p?.inputStamp===t.optimiseInputStamp()&&p.projected.planComplete;},{},{timeout:65000});
 assert.equal(await page.evaluate(()=>t.readPreview().projected.sell.some(x=>x.name==='GONK')),false);
 const shots=path.join(root,'tests','screenshots','rebirth-fusion');fs.mkdirSync(shots,{recursive:true});
 for(const shell of ['index.html','classic.html']){
  await page.goto(`${url}/${shell}`);await page.waitForFunction(()=>window.t?.state.droids.length);await setup('incomplete');
  await page.evaluate(()=>{t.state.fusionPreferences.keepRebirthFusions=false;t.showFusionSettings();});
  assert.equal(await page.locator('#fusionKeepRebirth').isChecked(),false);await page.locator('#fusionKeepRebirth').check();await page.locator('#saveFusionSettings').click();
  const persisted=await page.evaluate(()=>({profile:t.profileDataFromState().fusionPreferences,imported:t.validateBaseImport(t.baseExport()).fusionPreferences}));
  assert.equal(persisted.profile.keepRebirthFusions,true);assert.deepEqual(persisted.profile,persisted.imported);
  await page.reload();await page.waitForFunction(()=>window.t?.state.droids.length);assert.equal(await page.evaluate(()=>t.state.fusionPreferences.keepRebirthFusions),true);
  await page.evaluate(()=>t.showFusionSettings());
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   assert(await page.locator('#modalRoot .modal').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;}),'modal fits '+shell+' '+width);
   await page.locator('#fusionKeepRebirth').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,`${shell}-${width}.png`)});
  }
  await page.locator('#fusionKeepRebirth').uncheck();await page.locator('#saveFusionSettings').click();assert.equal(await page.evaluate(()=>t.state.fusionPreferences.keepRebirthFusions),false);
 }
 assert.deepEqual(errors,[]);console.log('PASS: rebirth fusion toggle; exact reserves; safe route and result; incomplete/locked/building/off/quality/trade guards; real worker; profile save/import/reload; both shells at 1440/390/320');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
