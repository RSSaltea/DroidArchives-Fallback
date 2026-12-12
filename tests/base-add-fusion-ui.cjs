const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.cwd()+'/tools/node_modules/playwright');
const root=process.cwd(),out=path.join(root,'research/ui-dec10');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{for(const shell of ['index.html','classic.html'])for(const width of [1440,390,320]){
 const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width<500,isMobile:width<500}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.route('**/data/patch-notes.json*',r=>r.fulfill({json:{notes:[]}}));
 await page.addInitScript(()=>{localStorage.setItem('droid-archive-rebirth','40');localStorage.setItem('droid-archive-super-rebirth-goal','40');localStorage.setItem('droid-archives-site-help-v1','{"invited":true}');});
 await page.route('**/app.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('app.js','utf8')+'\nwindow.fixture={state,route,rebirthGoal,maxRebirth,planningRebirthGoal,groupProfileOutlookModel,renderRebirthCapPrompt,applyProfileData,profileDataFromState,neededCardHtml,placements,blankProfileData,novaLevelFor,rebirthProtectedKeys,capacity,requestAdd,commitOwned,isBuilding,showCardVariantModal};'}));
 await page.goto(`http://127.0.0.1:${server.address().port}/${shell}#/base`);await page.waitForSelector('.rebirth-summary-box');

 const press=async loc=>width<500?loc.tap():loc.click();
 await page.evaluate(()=>{const f=fixture;f.applyProfileData({...f.blankProfileData(),rebirth:7,autoCompleteBuilds:true});const d=f.state.droids.find(d=>d.name==='UTIL-TEC');f.state.owned=[{name:'UTIL-TEC',variant:'DEFAULT',qty:f.capacity(d.type),preferred:d.type,built:true},{name:'R3',variant:'DEFAULT',qty:f.capacity('BUILD'),preferred:'BUILD',built:true}];f.requestAdd('UTIL-TEC','GOLD',1,f.route);});
 await press(page.locator('#forceAdd'));assert(await page.evaluate(()=>fixture.state.owned.find(u=>u.name==='UTIL-TEC'&&u.variant==='GOLD').built===true));
 // An automatic Build landing must be complete and allow immediate quality changes.
 await page.evaluate(()=>{const f=fixture;f.state.owned=f.state.owned.filter(u=>u.name==='UTIL-TEC'&&u.variant==='DEFAULT');f.commitOwned('UTIL-TEC','GOLD');f.route();const u=f.placements().placed.find(u=>u.name==='UTIL-TEC'&&u.variant==='GOLD');if(!u||u.station!=='BUILD'||f.isBuilding(u))throw Error('Automatic Build landing unfinished');f.showCardVariantModal(u,f.route);});
 await press(page.locator('#modalRoot [data-card-variant=DIAMOND]'));assert(await page.evaluate(()=>fixture.state.owned.some(u=>u.name==='UTIL-TEC'&&u.variant==='DIAMOND'&&u.built)));
 await page.evaluate(()=>{document.querySelector('#modalRoot').innerHTML='';const f=fixture;f.state.autoCompleteBuilds=false;f.commitOwned('R3','GOLD',1,'BUILD',1);if(f.state.owned.at(-1).built)throw Error('Auto-complete off ignored');});
 await page.evaluate(()=>{const f=fixture;f.applyProfileData({...f.blankProfileData(),cycle:1,rebirth:42,superRebirthGoal:50,owned:[{name:'R2',variant:'STELLAR',qty:1},{name:'B2 SUPER',variant:'STELLAR',qty:1}]});f.route();});
 const ingredients=page.locator('#outstandingPanel section').filter({has:page.getByRole('heading',{name:'Ingredients for missing rebirth fusions',exact:true})});
 assert((await ingredients.innerText()).includes('2 \u00d7 needed for OPT-AR'));assert((await ingredients.innerText()).includes('B2 SUPER'));
 const spare=page.locator('#outstandingPanel section').filter({has:page.getByRole('heading',{name:'Nothing left in this cycle needs these',exact:true})});assert(!(await spare.innerText()).includes('R2'));assert(!(await spare.innerText()).includes('B2 SUPER'));
 assert(await ingredients.evaluate(e=>e.scrollWidth<=e.clientWidth+1));await ingredients.screenshot({path:path.join(out,`${shell}-ingredients-detail-${width}.png`)});await page.locator('#outstandingPanel').screenshot({path:path.join(out,`${shell}-fusion-ingredients-${width}.png`)});
 await page.locator('#neededSearch').fill('R2');assert(await page.locator('#neededGroups .needed-card[data-needed-name="opt-ar"]').isVisible());
 await page.evaluate(()=>{const f=fixture;f.state.owned.push({name:'OPT-AR',variant:'STELLAR',qty:1});f.route();});
 assert(!(await page.locator('#outstandingPanel').innerText()).includes('needed for OPT-AR'));

 await page.evaluate(()=>{const f=fixture;const cycle=Object.keys(f.state.rebirths).find(c=>f.state.rebirths[c].some(r=>r.to===43&&r.requiredDroids.some(d=>d.droidName==='SCRP-R')));if(cycle===undefined)throw Error('Missing SCRP-R cycle');f.applyProfileData({...f.blankProfileData(),cycle:Number(cycle),rebirth:41,superRebirthGoal:50,owned:[{name:'R6',variant:'KYBER_BLUE',qty:1}]});f.route();});
 await page.locator('#neededSearch').fill('');
 const r6=page.locator('#neededGroups .rebirth-group').filter({hasText:'Rebirth: 42'}).locator('[data-needed-name="r6"]');
 assert.equal(await r6.locator('.needed-sell').count(),0);assert((await r6.innerText()).includes('Keep for SCRP-R fusion'));
 await r6.scrollIntoViewIfNeeded();await r6.screenshot({path:path.join(out,`${shell}-r6-keep-${width}.png`)});
 await page.evaluate(()=>{fixture.state.owned.push({name:'SCRP-R',variant:'STELLAR',qty:1});fixture.route();});
 assert.equal(await r6.locator('.needed-sell').count(),1);
 assert.deepEqual(errors,[]);console.log('PASS',shell,width);await page.close();}
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

