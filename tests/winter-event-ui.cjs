const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('../tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'research/uefn/november29/ui');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(e,data)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',({'.js':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
try{for(const shell of ['index.html','classic.html']){
 const c=await browser.newContext(),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://**/*',r=>r.abort());
 await c.addInitScript(ids=>{Date.now=()=>Date.parse('2026-11-29T22:00:00Z');localStorage.setItem('droid-archive-seen-patch-notes',JSON.stringify(ids));localStorage.setItem('droid-archives-site-help-v1',JSON.stringify({invited:true}));},JSON.parse(fs.readFileSync('data/patch-notes.json')).notes.map(n=>n.id));
 for(const route of ['/','/event']){
  await p.goto(`http://127.0.0.1:${server.address().port}/${shell}?companion=1#${route}`);
  const art=p.locator('.event-artwork-winter').first();await art.waitFor();
  await p.waitForFunction(()=>[...document.querySelectorAll('.event-artwork-winter img')].every(i=>i.complete&&i.naturalWidth));
  for(const width of [1440,390,320]){
   await p.setViewportSize({width,height:1000});await p.waitForTimeout(120);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${shell} ${route} overflow ${width}`);
   const card=art.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," event-card ") or contains(concat(" ",normalize-space(@class)," ")," event-featured ")][1]');
   await card.screenshot({path:path.join(out,`${shell}-${route==='/'?'home':'event'}-${width}.png`)});
   assert.match(await card.innerText(),/B2EMO Winter Event/);
   assert.equal(await art.locator('svg image').getAttribute('href'),'assets/events/b2emo-winter/title.png');
  }
 }
 await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await p.locator('.event-artwork-galaxy').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.deepEqual(errors,[]);await c.close();console.log('PASS',shell,'Winter artwork, Home/Event, 1440/390/320, reduced motion');
}}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
