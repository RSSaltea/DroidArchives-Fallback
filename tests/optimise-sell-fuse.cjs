const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'app.js'),'utf8');
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'});res.end(data);});
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
 await page.route('**/app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+'\nwindow.t={state,save,applyProfileData,blankProfileData,placements,prepareOptimiseLayout,createOptimisePreview,applyOptimisedLayout,optimisePage,profileDataFromState,baseExport,validateBaseImport,autoPurchaseEligibleSlots,refreshBackgroundOptimise,optimiseInputStamp,readPreview:()=>optimisePreviewCache?.preview};'}));
 await page.addInitScript(notes=>{localStorage.setItem('droid-archive-seen-patch-notes',JSON.stringify(notes));localStorage.setItem('droid-archives-site-help-v1',JSON.stringify({invited:true}));},JSON.parse(fs.readFileSync(path.join(root,'data/patch-notes.json'))).notes.map(n=>n.id));
 const url=`http://127.0.0.1:${server.address().port}`;
 const setup=async(mode='fusion')=>page.evaluate(mode=>{
  const t=window.t;t.applyProfileData(t.blankProfileData());
  Object.assign(t.state,{rebirth:20,superRebirthGoal:40,cycle:0,novaUpgrades:{'fusion-tank':2},fusionPreferences:{keepRebirthFusions:mode!=='sell',recipes:true},fusionKeepRules:[],optimiseFuseFirst:mode!=='sell',optimiseKeepDroidex:false,optimiseIncludeIconics:true,optimiseSellFuseOnly:true,groupTradeProtection:{}});
  t.state.rebirths={0:[{to:1,requiredDroids:[{droidName:'GONK',variant:'DEFAULT'}]},{to:27,requiredDroids:[{droidName:'KX',variant:'GOLD'}]}]};t.autoPurchaseEligibleSlots();
  t.state.owned=[{name:'CHOPPER',variant:'DEFAULT',qty:1,preferred:'COMPANION',preferredSlot:0,built:true},...['KX','KX','GONK'].map((name,i)=>({name,variant:'GOLD',qty:1,preferred:'LOUNGE',preferredSlot:i,built:true,noSell:mode==='protected'&&i===0})),{name:'R4',variant:'BESKAR',qty:1,preferred:'ASTROMECH',preferredSlot:0,built:true,noSell:true},{name:'BDX EXPLORER',variant:'DEFAULT',qty:1,preferred:'BATTLE',preferredSlot:0,built:true},{name:'R4',variant:'SCOURGE',qty:1,preferred:'LOUNGE',preferredSlot:4,built:true}];
  if(mode==='empty')t.state.owned=[];
  if(mode==='sell')t.state.owned.push({name:'BDX EXPLORER',variant:'DEFAULT',qty:80,built:true});
  if(mode==='tanks')for(let i=0;i<3;i++)t.state.owned.push({name:'DROIDEKA',variant:'DEFAULT',qty:1,preferred:'FUSION_BUILD',preferredSlot:i,built:false,lockedSlot:true});
  const base=t.placements(),owned=JSON.stringify(t.state.owned),preview=t.createOptimisePreview(base);
  return {base,preview,unchanged:owned===JSON.stringify(t.state.owned)};
 },mode);
 const verify=result=>{
  const {base,preview}=result;assert(result.unchanged,'preview must not modify owned');assert(preview.projected.planComplete,JSON.stringify(preview.projected.planIssues));
  assert(!preview.steps.some(s=>['submit','buy','return'].includes(s.type)));
  for(const unit of preview.projected.placed){
   const old=base.placed.find(x=>x.source===unit.source&&x.unit===unit.unit);
   if(!old||old.station==='FUSION_BUILD')continue;
   assert.equal(unit.station,old.station,unit.name);assert.equal(unit.slot,old.slot,unit.name);
  }
  assert(!preview.projected.sell.some(x=>x.noSell||x.variant==='SCOURGE'||x.source===5));
 };
 await page.goto(url);await page.waitForFunction(()=>window.t?.state.droids.length);
 let result=await setup();verify(result);assert(result.preview.steps.some(s=>s.type==='fuse'));
 for(const mode of ['protected','tanks','sell','empty']){result=await setup(mode);verify(result);if(mode!=='empty'&&mode!=='sell')assert(!result.preview.steps.some(s=>s.type==='fuse'),mode);if(mode==='sell')assert(result.preview.steps.some(s=>s.type==='sell'));}
 // Real worker and Apply, using a known recipe so no random-result prompt is required.
 await setup();await page.evaluate(()=>{t.save();t.refreshBackgroundOptimise();});
 await page.waitForFunction(()=>t.readPreview()?.inputStamp===t.optimiseInputStamp()&&t.readPreview()?.projected.planComplete,null,{timeout:65000});
 result=await page.evaluate(()=>({base:t.readPreview().baseP,preview:t.readPreview(),unchanged:true}));verify(result);assert(result.preview.steps.some(s=>s.type==='fuse'));
 page.on('dialog',dialog=>dialog.accept());
 await page.evaluate(()=>t.applyOptimisedLayout(t.readPreview()));
 assert(await page.evaluate(()=>t.state.owned.some(x=>x.name==='X-ONK')));
 assert.equal(await page.evaluate(()=>t.state.owned.find(x=>x.name==='BDX EXPLORER').preferred),'BATTLE');
 const shots=path.join(root,'tests/screenshots/optimise-sell-fuse');fs.mkdirSync(shots,{recursive:true});
 for(const shell of ['index.html','classic.html']){
  await page.goto(`${url}/${shell}`);await page.waitForFunction(()=>window.t?.state.droids.length);await setup();
  await page.evaluate(()=>{t.state.optimiseSellFuseOnly=false;t.save();location.hash='#/optimise';});
  await page.locator('[data-optimise-sell-fuse]').check();
  await page.waitForFunction(()=>t.readPreview()?.inputStamp===t.optimiseInputStamp()&&t.readPreview()?.projected.planComplete,null,{timeout:65000});
  await page.evaluate(()=>t.optimisePage());
  assert.equal(await page.locator('.typed-stations').count(),0);assert.equal(await page.locator('[data-companion-activity]').count(),0);
  const persisted=await page.evaluate(()=>({profile:t.profileDataFromState().optimiseSellFuseOnly,imported:t.validateBaseImport(t.baseExport()).optimiseSellFuseOnly}));assert.deepEqual(persisted,{profile:true,imported:true});
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   const overlap=await page.locator('.fuse-first-list>li').evaluateAll(rows=>rows.some(row=>{const a=row.querySelector('.fuse-first-out').getBoundingClientRect(),b=row.querySelector('.fuse-first-why').getBoundingClientRect();return Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);}));assert.equal(overlap,false,'fusion result and explanation must not overlap');
   await page.locator('.fuse-first').screenshot({path:path.join(shots,`${shell}-${width}-fusion.png`)});
   await page.screenshot({path:path.join(shots,`${shell}-${width}.png`),fullPage:true});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+shell+' '+width);
  }
  await page.reload();await page.waitForFunction(()=>window.t?.state.droids.length);assert.equal(await page.evaluate(()=>t.state.optimiseSellFuseOnly),true);
  await page.locator('[data-optimise-sell-fuse]').uncheck();assert.equal(await page.evaluate(()=>t.state.optimiseSellFuseOnly),false);
  await page.waitForFunction(()=>t.readPreview()?.inputStamp===t.optimiseInputStamp()&&t.readPreview()?.projected.planComplete,null,{timeout:65000});
  await page.evaluate(()=>t.optimisePage());assert.equal(await page.locator('.typed-stations').count(),1);
  assert(await page.locator('[data-companion-activity]').count()>0);
  await page.evaluate(()=>t.applyProfileData(t.blankProfileData()));assert.equal(await page.evaluate(()=>t.state.optimiseSellFuseOnly),false);
 }
 if(process.argv[2]){
  const exported=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  await page.evaluate(data=>{t.applyProfileData(t.validateBaseImport(data));t.state.optimiseSellFuseOnly=true;t.save();t.refreshBackgroundOptimise();},exported);
  await page.waitForFunction(()=>t.readPreview()?.inputStamp===t.optimiseInputStamp()&&t.readPreview()?.projected.planComplete,null,{timeout:90000});
  const actual=await page.evaluate(()=>({base:t.readPreview().baseP,preview:t.readPreview(),unchanged:true}));
  for(const u of actual.preview.projected.placed){const old=actual.base.placed.find(x=>x.source===u.source&&x.unit===u.unit);if(old&&old.station!=='FUSION_BUILD'){assert.equal(u.station,old.station,u.name);assert.equal(u.slot,old.slot,u.name);}}
  assert(!actual.preview.steps.some(s=>['buy','return','submit'].includes(s.type)));console.log('PASS: external Base export, '+actual.preview.steps.length+' steps, retained copies keep their slots');
 }
 assert.deepEqual(errors,[]);console.log('PASS: sell/fuse only, fixed survivors, no purchases/submissions, protections, occupied tanks, worker and Apply, saved toggle, both shells 1440/390/320');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

