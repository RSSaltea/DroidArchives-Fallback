const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const droids=require('../data/droids.json'),shop=require('../data/nova-shop.json'),cantina=require('../data/cantina-shop.json');
test('all six cycles reach 50 with canonical droids and explicit Kyber minima',()=>{
 for(let n=1;n<=6;n++){
  const rows=require(`../data/rebirth-cycles/cycle-${n}.json`).filter(row=>row.to<=50);assert.equal(rows.length,50);assert.equal(rows.at(-1).creditsCost,2.1e18);
  for(const r of rows)for(const q of r.requiredDroids)assert(droids.some(d=>d.name===q.droidName),q.droidName);
  assert(rows.slice(40).some(r=>r.requiredDroids.some(q=>q.variant==='KYBER_YELLOW')));
 }
 assert.equal(shop.rebirthRewards.find(row=>row.rebirth===50).regularNovaCrystals,500);
 assert.equal(shop.rebirthRewards.find(row=>row.rebirth===50).novaCrystals,904);
});
test('Kyber colours are minimum requirements; dormant and Scourge cannot substitute',async()=>{
 const {rebirthVariantReady:r}=await import('../droid-rules.js');
 assert(r('KYBER_PURPLE','KYBER_GREEN'));assert(r('KYBER_PURPLE','KYBER_BLUE'));assert(r('KYBER_PURPLE','KYBER_PURPLE'));
 assert(!r('KYBER_GREEN','KYBER_PURPLE'));assert(!r('KYBER','KYBER_GREEN',true));assert(!r('SCOURGE','KYBER_GREEN'));
 assert(r('SCOURGE','KYBER'));assert(!r('KYBER','KYBER'));
});
test('shopping list sums shared and repeated ingredients without counting later uses twice',async()=>{
 const {fusionShoppingList}=await import('../fusion-shopping.js');
 const recipes=[{name:'A',inputs:['R7','R7','X']},{name:'B',inputs:['R7','Y','Y']},{name:'C',inputs:['R7','R7','R7']},{name:'D',inputs:['R7','Z','Z']}];
 const requirements=['A','B','C','D','A'].map(droidName=>({droidName,variant:'KYBER_BLUE'}));
 let p=fusionShoppingList({recipes,requirements,units:[{name:'R7',qty:2,variant:'DEFAULT'}]});
 const r=p.parts.find(p=>p.name==='R7');assert.equal(r.total,7);assert.equal(r.have,2);assert.equal(r.missing,5);assert.equal(r.results.length,4);
 p=fusionShoppingList({recipes,requirements,units:[{name:'A',variant:'KYBER_PURPLE'}]});assert.equal(p.parts.find(p=>p.name==='R7').total,5);
});
test('Cantina bundle grants both Nova upgrades and preserves existing levels on repeated sync',()=>{
 const acorn=require('../tools/node_modules/acorn'),source=fs.readFileSync('app.js','utf8'),ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'module'});
 const state={novaShop:shop,cantinaShop:cantina,cantinaPurchases:{'auto-reroller-bundle':true},novaUpgrades:{'trait-auto-reroller':1},cantinaPackGrants:{}};
 const context=vm.createContext({state,novaLevelFor:id=>state.novaUpgrades[id]||0});
 for(const name of ['novaUpgrade','cantinaPack','ownedCantinaPacks','syncCantinaPackUpgrades']){
  const n=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name||n.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name));vm.runInContext(source.slice(n.start,n.end),context);
 }
 vm.runInContext('syncCantinaPackUpgrades();syncCantinaPackUpgrades()',context);
 assert.equal(state.novaUpgrades['trait-auto-reroller'],1);assert.equal(state.novaUpgrades['kyber-auto-reroller'],1);
 assert.equal(cantina.items.find(x=>x.id==='auto-reroller-bundle').vbucksCost,2000);
});
test('a non-recipe random roll can target a fusion droid',async()=>{
 const {fusionTargetPlan}=await import('../fusion-target.js'),{recipes}=require('../data/fusion.json');
 const target=droids.find(d=>d.name==='X-ONK');
 const units=['SNOW MOUSE','DRFT-R','CYCLENS'].map((name,i)=>({name,variant:'STELLAR',station:'LOUNGE',source:i,unit:0}));
 const result=fusionTargetPlan({target,variant:'STELLAR',droids,recipes,units,outcome:()=>({kind:'rarity',rarity:'MYTHIC',variant:'STELLAR'}),upgradeCost:()=>0});
 assert(result.ready.some(r=>!r.guaranteed));
});

test('Winter Iconics have exclusive traits and working/companion perk rules',async()=>{
 const {TRAITS,traitEligible,companionPerkActive,scrapCreditMultiplier}=await import('../traits.js');
 for(const [name,id] of [['B2EMO',27],['B1 MERCENARY',29]]){
  const d=droids.find(d=>d.name===name),t=TRAITS.find(t=>t.id===id);assert.equal(d.rarity,'ICONIC');assert(fs.existsSync(d.portraits.DEFAULT));assert(fs.existsSync(`assets/traits/${id}.png`));assert(traitEligible(t,d));assert(!traitEligible(t,{name:'R9',rarity:'COMMON'}));assert.deepEqual(Object.keys(t.values),['Rainbow']);
 }
 const merc={name:'B1 MERCENARY',station:'BATTLE',trait:{id:29,tier:'Rainbow'}};
 assert(companionPerkActive(merc,merc.name));assert(!companionPerkActive({...merc,station:'LOUNGE'},merc.name));assert(!companionPerkActive({...merc,trait:null},merc.name));
 const b2={name:'B2EMO',station:'COMPANION',trait:{id:7,tier:'Rainbow'}};
 assert.equal(scrapCreditMultiplier([b2]),2*(1+TRAITS.find(t=>t.id===7).values.Rainbow));assert.equal(scrapCreditMultiplier([{...b2,station:'WORKER'}]),1);
});

test('Winter Iconics unlock at the event start and Calendar Day 20, inclusive',async()=>{
 const {isComingSoonDroid, droidReleaseTime}=await import('../coming-soon-droids.js');
 for(const name of ['B2EMO','B1 MERCENARY']){const t=droidReleaseTime(name);assert(isComingSoonDroid(name,t-1));assert(!isComingSoonDroid(name,t));assert(!isComingSoonDroid(name,t+1));}
 assert.equal(droidReleaseTime('B1 MERCENARY')-droidReleaseTime('B2EMO'),19*86400000);
});
