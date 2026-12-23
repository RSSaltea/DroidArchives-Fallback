// Run with node --test tests/protocol.test.cjs.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=require('./app-rule-source.cjs')();
const validation=fs.readFileSync(path.join(__dirname,'../optimise-plan-validation.js'),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/droids.json'),'utf8'));
// Select complete top-level functions by the next top-level declaration.
function fn(name){const at=src.indexOf(`function ${name}(`);assert(at>=0,name);const tail=src.slice(at);const end=tail.slice(1).search(/\n(?:function |const |let |async function |\/\/)/);return end<0?tail:tail.slice(0,end+1);}
function setup(){
 const state={droids:structuredClone(data),owned:[],protocolPriority:'credits'};
 const caps={WORKER:1,ASTROMECH:1,BATTLE:1,BUILD:3,FUSION_BUILD:3,LOUNGE:1};
 // No companion activity is on in these layouts, so nothing is reserved for a seat.
 const ctx=vm.createContext({...require('../droid-rules.js'),...require('../scourge.js'),...require('../optimise-layout-score.js'),...require('../crafting.js'),...require('../traits.js'),...require('../mission-economy.js'),state,console,companionActivityPicks:()=>({id:null,picks:[],missing:[],locked:[]}),ASTROMECH_MISSION_SLOTS:[0,2,4,6,8],optimiseMoveLambda:()=>0,PRODUCTIVE_STATIONS:['WORKER','ASTROMECH','BATTLE'],
  effectiveMultiplier:()=>1,isIconic:d=>d?.rarity==='ICONIC',iconicIncome:d=>d?.rarity==='ICONIC'?(d.special?.incomePercent??.15):0,
  placedBaseIncome:placed=>placed.reduce((n,x)=>n+(state.droids.find(d=>d.name===x.name)?.variants[x.variant]?.income||0),0),
  expandedOwned:()=>state.owned.flatMap((x,source)=>Array.from({length:x.qty||1},(_,unit)=>({...x,source,unit}))),
  isBuilding:x=>['BUILD','FUSION_BUILD'].includes(x.station)&&!x.built,
  productiveStations:()=>Object.entries(caps).filter(([station])=>['WORKER','ASTROMECH','BATTLE'].includes(station)).flatMap(([station,n])=>Array.from({length:n},(_,slot)=>({station,slot}))),
  stationSlotIndices:station=>Array.from({length:caps[station]??(station.startsWith('PROTOCOL_')?1:0)},(_,i)=>i),
  slotFillOrder:station=>Array.from({length:caps[station]||0},(_,i)=>i).reverse(),
  optimiseAssignmentMoves:()=>[],sparedFromSelling:()=>state.spared||[],keepForFusion:x=>(state.fusionKept||[]).includes(x.name+' '+x.variant),
  stabiliseAssignments:x=>x,
  optimiseCreditBase:()=>({income:0,assignments:[],moves:[]}),
  unitName:x=>x.name,slotLabel:x=>x?`${x.station} ${x.slot+1}`:'Roster',withFusionSteps:x=>x
 });
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../economy.js'),'utf8').replace(/^export /gm,''),ctx);
 vm.runInContext(src.slice(src.indexOf('const PROTOCOL_REGIONS='),src.indexOf('const SLOT_RULES=')),ctx);
 require('./app-rule-source.cjs').installPlacementRules(ctx,fn);
 vm.runInContext(fn('stabiliseProjectedPlacements'),ctx);
 vm.runInContext(fn('normaliseProjectedForSteps'),ctx);
 vm.runInContext(validation,ctx);
 vm.runInContext(fn('resolveOptimiseProjection'),ctx);
 ctx.isProtocolStation=s=>s.startsWith('PROTOCOL_');ctx.optimiseStepStyle=()=> 'route';
 vm.runInContext(src.slice(src.indexOf('const optimisedRows='),src.indexOf('function optimisedPlacements(')),ctx);
 return {state,caps,run:code=>vm.runInContext(code,ctx),ctx};
}
test('new source stats, eight qualities and five activated Kyber forms, portraits and C-3PO type',()=>{
 assert.equal(data.find(d=>d.name==='C-3PO').type,'PROTOCOL');
 assert.equal(new Set(data.map(d=>d.name)).size,data.length);
 for(const name of ['SA-5','LOM','PZ','TDA']){const d=data.find(x=>x.name===name);assert.equal(d.type,'PROTOCOL');assert.equal(Object.keys(d.variants).length,14);for(const p of Object.values(d.portraits))assert(fs.existsSync(path.join(__dirname,'..',p)));}
 assert.equal(data.find(d=>d.name==='SA-5').variants.STELLAR.protocolCpsBonusPercent,56);
 assert.equal(data.find(d=>d.name==='LOM').variants.DIAMOND.protocolCraftingBonusPercent,540);
});
test('generic Stellar loader preserves explicit Protocol stats and bonuses',()=>{
 const {ctx,run}=setup();vm.runInContext(fn('applyStellarData'),ctx);
 const result=run(`applyStellarData(state.droids.filter(d=>d.type==='PROTOCOL'),{_rules:{costMultiplier:{RARE:999},incomeMultiplier:{RARE:999},craftingMultiplier:999}})`);
 const sa=result.find(d=>d.name==='SA-5').variants.STELLAR;
 assert.equal(sa.income,448);assert.equal(sa.protocolCpsBonusPercent,56);assert.equal(sa.craftingSeconds,982.26);
});
test('1.56x adds 56% only to its region; craft is local and not income',()=>{
 const {run}=setup();
 const r=run(`regionalIncome([{name:'MOUSE',variant:'DEFAULT',station:'WORKER'}, {name:'MOUSE',variant:'DEFAULT',station:'BATTLE'}, {name:'SA-5',variant:'STELLAR',station:'PROTOCOL_WORKER_CREDITS'}, {name:'LOM',variant:'DIAMOND',station:'PROTOCOL_BATTLE_CRAFTING'}])`);
 assert.equal(r.WORKER.beforeBonus,2.2);assert(Math.abs(r.WORKER.total-3.432)<1e-8);assert.equal(r.BATTLE.total,2);
 assert.equal(run(`protocolCraftBonus([{name:'LOM',variant:'DIAMOND',station:'PROTOCOL_BATTLE_CRAFTING'}],2)`),5.4);
 assert.equal(run(`protocolCraftBonus([{name:'LOM',variant:'DIAMOND',station:'PROTOCOL_BATTLE_CRAFTING'}],0)`),0);
});
test('ordinary station matching and unique Iconic income remain unchanged',()=>{
 const {run}=setup();const total=run(`incomeForPlaced([{name:'MOUSE',variant:'DEFAULT',station:'WORKER'},{name:'PIT',variant:'DEFAULT',station:'BATTLE'},{name:'C-3PO',variant:'DEFAULT',station:'ASTROMECH'}])`);
 assert(Math.abs(total-5.2)<1e-8);
});
test('credit priority puts the strongest bonus in the highest earning locked region',()=>{
 const {state,run}=setup();state.owned=[{name:'SA-5',variant:'STELLAR'},{name:'LOM',variant:'STELLAR'}];
 const result=run(`optimiseBase({placed:[{name:'PIT',variant:'DEFAULT',station:'WORKER',slot:0,source:99,unit:0,lockedSlot:true},{name:'MECHA-DROID',variant:'GALACTIC',station:'BATTLE',slot:0,source:98,unit:0,lockedSlot:true}]},0)`);
 assert(result.assignments.some(x=>x.name==='LOM'&&x.station==='PROTOCOL_BATTLE_CREDITS'));
 assert(!result.assignments.some(x=>x.source===99||x.station==='BATTLE'));
});
test('craft priority reserves scarce strongest Protocol for crafting',()=>{
 const {state,run}=setup();state.owned=[{name:'LOM',variant:'DIAMOND'}];state.protocolPriority='crafting';
 const result=run('optimiseBase({placed:[]},0)');assert.equal(result.assignments.length,1);assert(result.assignments[0].station.endsWith('_CRAFTING'));
 assert.equal(run("canUseStation(state.droids.find(d=>d.name==='MOUSE'),'PROTOCOL_WORKER_CREDITS')"),false);
});
test('locked and unfinished Protocol droids never become candidates',()=>{
 const {state,run}=setup();state.protocolPriority='crafting';state.owned=[{name:'LOM',variant:'DIAMOND'},{name:'TDA',variant:'STELLAR'}];
 const result=run(`optimiseBase({placed:[{name:'LOM',variant:'DIAMOND',station:'PROTOCOL_BATTLE_CREDITS',slot:0,source:0,unit:0,lockedSlot:true},{name:'TDA',variant:'STELLAR',station:'BUILD',slot:0,source:1,unit:0}]},0)`);
 assert.equal(result.assignments.length,0);
});
test('craft speed ties put the strongest boost behind the longest active build',()=>{
 const {state,run}=setup();state.protocolPriority='crafting';state.owned=[{name:'SA-5',variant:'DEFAULT'},{name:'LOM',variant:'DEFAULT'},{name:'TDA',variant:'DEFAULT'}];
 const result=run(`optimiseBase({placed:[{name:'MOUSE',variant:'DEFAULT',station:'BUILD',slot:0,source:99,unit:0},{name:'TDA',variant:'STELLAR',station:'BUILD',slot:2,source:98,unit:0}]},0)`);
 assert(result.assignments.some(x=>x.name==='TDA'&&x.station==='PROTOCOL_BATTLE_CRAFTING'));
});
test('mission Iconics are reserved before Protocol credit and crafting searches',()=>{
 for(const priority of ['credits','crafting']){
 const {state,caps,run}=setup();caps.ASTROMECH=3;state.protocolPriority=priority;
 state.owned=[{name:'CB-23',variant:'DEFAULT'},{name:'R2-D2',variant:'DEFAULT'},{name:'DRFT-R',variant:'STELLAR'},{name:'C-3PO',variant:'DEFAULT'}];
 const result=run(`optimiseBase({placed:[{...state.owned[0],source:0,unit:0,station:'ASTROMECH',slot:0},{...state.owned[1],source:1,unit:0,station:'ASTROMECH',slot:1}]},0)`);
 for(const name of ['CB-23','R2-D2']){const pick=result.assignments.find(x=>x.name===name);assert(pick?.missionPriority);assert.equal(pick.station,'ASTROMECH');assert([0,2].includes(pick.slot));}
 assert.equal(result.assignments.find(x=>x.name==='CB-23').slot,0);
 assert.equal(new Set(result.assignments.map(x=>`${x.station}:${x.slot}`)).size,result.assignments.length);
 }
});
test('mission priority respects locks and unfinished Iconics',()=>{
 const {state,run}=setup();state.owned=[{name:'CB-23',variant:'DEFAULT'},{name:'R2-D2',variant:'DEFAULT'}];
 const result=run(`optimiseBase({placed:[{...state.owned[0],source:0,unit:0,station:'WORKER',slot:0,lockedSlot:true},{...state.owned[1],source:1,unit:0,station:'BUILD',slot:0,built:false}]},0)`);
 assert.equal(result.assignments.length,0);
});

test('C-3PO triples regional credits without also applying his work bonus',()=>{
 const {run}=setup();
 const total=run(`incomeForPlaced([{name:'MOUSE',variant:'DEFAULT',station:'WORKER'},{name:'C-3PO',variant:'DEFAULT',station:'PROTOCOL_WORKER_CREDITS'}])`);
 assert(Math.abs(total-6.6)<1e-8);
 assert.equal(run(`protocolBonus(state.droids.find(d=>d.name==='C-3PO'),'DEFAULT','CREDITS')`),200);
});
test('C-3PO takes regional support when it wins, or work when another Protocol makes work better',()=>{
 for(const strongSupport of [false,true]){
  const {state,caps,ctx,run}=setup();caps.WORKER=2;
  state.droids.push({name:'EARNER',type:'WORKER',rarity:'COMMON',variants:{DEFAULT:{income:1000}}});
  state.owned=[{name:'C-3PO',variant:'DEFAULT'}];
  if(strongSupport){state.droids.push({name:'SUPPORT',type:'PROTOCOL',rarity:'COMMON',variants:{DEFAULT:{income:0,protocolCpsBonusPercent:190}}});state.owned.push({name:'SUPPORT',variant:'DEFAULT',qty:3});}
  const result=run(`optimiseBase({placed:['WORKER','ASTROMECH','BATTLE'].map((station,i)=>({name:'EARNER',variant:'DEFAULT',source:99+i,unit:0,station,slot:0,lockedSlot:true}))},0)`);
  const pick=result.assignments.find(x=>x.name==='C-3PO');assert(pick);
  assert.equal(pick.station,strongSupport?'WORKER':'PROTOCOL_WORKER_CREDITS');
 }
});

test('C-3PO gives +40/s only to his regional Build and wins crafting priority',()=>{
 const {state,run}=setup();state.protocolPriority='crafting';state.owned=[{name:'C-3PO',variant:'DEFAULT'}];
 assert.equal(run(`protocolCraftBonus([{name:'C-3PO',variant:'DEFAULT',station:'PROTOCOL_BATTLE_CRAFTING'}],2)`),40);
 assert.equal(run(`protocolCraftBonus([{name:'C-3PO',variant:'DEFAULT',station:'PROTOCOL_BATTLE_CRAFTING'}],0)`),0);
 assert.equal(run(`protocolCraftBonus([{name:'C-3PO',variant:'DEFAULT',station:'PROTOCOL_BATTLE_CREDITS'}],2)`),0);
 const result=run(`optimiseBase({placed:[]},0)`);
 assert(result.assignments.find(x=>x.name==='C-3PO').station.endsWith('_CRAFTING'));
});


test('Astromech Iconics use individual Mission or Credit Gain preferences',()=>{
 const {state,ctx,run}=setup();
 state.owned=['R2-D2','CB-23','BB-8','CHOPPER'].map(name=>({name,variant:'DEFAULT'}));
 state.astromechIconicRoles={'R2-D2':'credits','BB-8':'credits'};
 // Observe the reservation layer independently of the earning solver.
 run('optimiseUnreservedBase=(p)=>({assignments:[],fixed:p.placed})');
 ctx.p={placed:[]};
 const result=run('optimiseBase(p,0)');
 assert.deepEqual(Array.from(result.assignments,x=>x.name),['CB-23']);
 assert(result.assignments.every(x=>x.missionPriority));
 state.astromechIconicRoles=Object.fromEntries(state.owned.map(x=>[x.name,'credits']));
 assert.equal(run('optimiseBase(p,0)').assignments.length,0);
 state.astromechIconicRoles={};
 assert.equal(run('optimiseBase(p,0)').assignments[0].name,'R2-D2');
});
test('Astromech role validation defaults invalid and missing preferences to Mission',()=>{
 const {state,run}=setup();
 for(const value of [null,[],5,'credits',{'R2-D2':'invalid'}]){
  state.astromechIconicRoles=value;assert.equal(run("astromechIconicRole('R2-D2')"),'mission');
 }
 state.astromechIconicRoles={'R2-D2':'credits','CB-23':'mission'};
 assert.equal(run("astromechIconicRole('R2-D2')"),'credits');
 assert.equal(run("astromechIconicRole('CB-23')"),'mission');
});

test('duplicate matching preserves locks, unfinished builds, manual Keep and copy counts',()=>{
 const {ctx,run}=setup();
 for(const protection of [{lockedSlot:true},{keepReason:'manual'},{station:'BUILD',built:false}]){
  const a={name:'LOM',variant:'RAINBOW',source:0,unit:0,station:'PROTOCOL_WORKER_CRAFTING',slot:0,...protection};
  const b={name:'LOM',variant:'RAINBOW',source:1,unit:0,station:'PROTOCOL_ASTROMECH_CRAFTING',slot:0};
  ctx.base={placed:[a,b]};ctx.target={placed:[{...a,station:b.station}],sell:[b],overflow:[]};
  const result=run('normaliseProjectedForSteps(base,target)');
  assert.equal(result.placed[0].source,0);assert.equal(result.sell[0].source,1);
 }
 ctx.base={placed:[{name:'LOM',variant:'RAINBOW',source:0,unit:0,station:'LOUNGE',slot:0},{name:'LOM',variant:'RAINBOW',source:1,unit:0,station:'PROTOCOL_WORKER_CRAFTING',slot:0}]};
 ctx.target={placed:[{...ctx.base.placed[0],station:'PROTOCOL_WORKER_CRAFTING',slot:0}],sell:[ctx.base.placed[1]],overflow:[]};
 const result=run('normaliseProjectedForSteps(base,target)');assert.equal(result.sell[0].source,0);assert.equal(result.placed[0].source,1);
});
test('with more Protocol droids than slots the weakest is the one left over to sell',()=>{
 // Six SA-5 Default fill every Protocol slot and a TDA Stellar waits in the Lounge.
 // No earner is on the base, so no swap gains a credit and the move threshold alone
 // would leave the TDA out and send it to the Sell list.
 const stations=['WORKER','ASTROMECH','BATTLE'].flatMap(region=>['CREDITS','CRAFTING'].map(role=>`PROTOCOL_${region}_${role}`));
 const placed=JSON.stringify([...stations.map((station,source)=>({name:'SA-5',variant:'DEFAULT',station,slot:0,source,unit:0})),{name:'TDA',variant:'STELLAR',station:'LOUNGE',slot:0,source:6,unit:0}]);
 const owned=[...stations.map(()=>({name:'SA-5',variant:'DEFAULT'})),{name:'TDA',variant:'STELLAR'}];
 const first=setup();first.state.owned=owned;first.ctx.optimiseMoveLambda=()=>1e9;
 const result=first.run(`optimiseBase({placed:${placed}},0)`),inSlots=result.assignments.filter(x=>x.station.startsWith('PROTOCOL_'));
 assert.equal(inSlots.length,6);assert(inSlots.some(x=>x.name==='TDA'),'the strongest Protocol droid takes a slot');
 assert.equal(inSlots.filter(x=>x.name==='SA-5').length,5,'one SA-5 is the leftover');
 // A leftover you are saving for fusion is left alone.
 const kept=setup();kept.state.owned=owned;kept.state.fusionKept=['TDA STELLAR'];kept.ctx.optimiseMoveLambda=()=>1e9;
 const untouched=kept.run(`optimiseBase({placed:${placed}},0)`);
 assert(!untouched.assignments.some(x=>x.name==='TDA'));assert.equal(untouched.assignments.filter(x=>x.name==='SA-5').length,6);
});

test('Protocol search reports moves when no mission or activity reservations exist',()=>{
 const {state,ctx,run}=setup();
 vm.runInContext(fn('optimiseAssignmentMoves'),ctx);
 state.owned=[{name:'LOM',variant:'STELLAR'}];
 const plan=run(`optimiseBase({placed:[{...state.owned[0],source:0,unit:0,station:'LOUNGE',slot:0}]},0)`);
 assert(plan.gain>0);
 assert(plan.moves.some(move=>move.unit.name==='LOM'&&move.current==='LOUNGE'&&move.targetStation!=='LOUNGE'));
});

test('spare cleanup cannot replace an adapted Iconic with a higher raw but lower effective bonus',()=>{
 const {state,caps,ctx,run}=setup();
 for(const region of ['WORKER','ASTROMECH','BATTLE'])for(const role of ['CREDITS','CRAFTING'])caps[`PROTOCOL_${region}_${role}`]=0;
 caps.PROTOCOL_WORKER_CREDITS=1;caps.PROTOCOL_BATTLE_CREDITS=1;
 caps.WORKER=1;caps.ASTROMECH=0;caps.BATTLE=0;
 state.owned=[{name:'MOUSE',variant:'DEFAULT',qty:1},{name:'C-3PO',variant:'DEFAULT',qty:1},...Array.from({length:2},()=>({name:'KL-NK',variant:'KYBER_YELLOW',qty:1}))];
 ctx.reportPlaced=state.owned.map((u,source)=>({...u,source,unit:0,slot:0,station:['WORKER','PROTOCOL_WORKER_CREDITS','PROTOCOL_BATTLE_CREDITS','LOUNGE'][source],lockedSlot:source===0}));
 const plan=run('optimiseUnreservedBase({placed:reportPlaced},incomeForPlaced(reportPlaced))');
 assert(plan.assignments.some(u=>u.name==='C-3PO'&&u.station==='PROTOCOL_WORKER_CREDITS'),'keep the +270% Iconic in the earning region');
 assert(plan.assignments.some(u=>u.name==='KL-NK'&&u.station==='PROTOCOL_BATTLE_CREDITS'),'retain the +225% supporting Protocol');
 ctx.reportPlan=plan;assert.equal(plan.income,run('incomeForPlaced(reportPlaced)'));
});

test('a better layout never becomes Already optimal when move details are absent',()=>{
 const {ctx,run,state}=setup();
 Object.assign(ctx,{escapeAttr:String,variantLabel:String,stationName:String,fmt:String});
 vm.runInContext(fn('optimiseSettledHtml'),ctx);
 let html=run(`optimiseSettledHtml({gain:100,moves:[]},{placed:[]})`);
 assert.match(html,/A better layout was found/);
 assert.doesNotMatch(html,/Already optimal/);
 // Fusion storage remains an explicit opt-in, not a hidden settings change.
 state.fusionAsLounge=false;ctx.stationSlotIndices=()=>[0,1,2];
 html=run(`optimiseSettledHtml({gain:100,moves:[]},{placed:[]})`);
 assert.match(html,/Allow Fusion storage and recalculate/);
 assert.equal(state.fusionAsLounge,false);
 state.fusionAsLounge=true;
 assert.doesNotMatch(run(`optimiseSettledHtml({gain:100,moves:[]},{placed:[]})`),/optimiseAllowFusionStorage/);
});

test('mission selection compares actual quality and Mission Efficiency progress',()=>{
 const {state,run}=setup();
 state.droids.push({name:'TEST-FAST',type:'ASTROMECH',rarity:'RARE',variants:{DIAMOND:{income:1}}},{name:'TEST-SLOW',type:'ASTROMECH',rarity:'EPIC',variants:{DEFAULT:{income:2}}});
 state.owned=[{name:'TEST-FAST',variant:'DIAMOND',trait:{id:9,tier:'Rainbow'},built:true},{name:'TEST-SLOW',variant:'DEFAULT',built:true}];
 const result=run(`optimiseBase({placed:state.owned.map((u,source)=>({...u,source,unit:0,station:'LOUNGE',slot:source}))},0)`);
 assert.equal(result.assignments.find(u=>u.station==='ASTROMECH'&&u.slot===0).name,'TEST-FAST');
});


test('Prime regrouping beats class matching when amplified Hive income is higher',()=>{
 const {state,caps,ctx,run}=setup();
 caps.WORKER=2;caps.BATTLE=2;caps.ASTROMECH=0;
 ctx.effectiveMultiplier=()=>100;
 state.scourgedex={completed:20};
 state.droids.push(
  {name:'Test Iconic',rarity:'ICONIC',type:'WORKER',special:{incomePercent:0},variants:{DEFAULT:{income:100}}},
  {name:'Test Mythic',rarity:'MYTHIC',type:'BATTLE',variants:{KYBER:{income:100}}}
 );
 state.owned=[{name:'Test Iconic',variant:'DEFAULT',qty:2},{name:'Test Mythic',variant:'KYBER',qty:2}];
 const placed=[
  {name:'SCOURGE PRIME',variant:'DEFAULT',station:'PROTOCOL_WORKER_CREDITS',slot:0,source:90,unit:0,lockedSlot:true},
  {name:'C-3PO',variant:'DEFAULT',station:'PROTOCOL_BATTLE_CREDITS',slot:0,source:91,unit:0,lockedSlot:true},
  ...state.owned.flatMap((u,source)=>[0,1].map(slot=>({...u,source,unit:slot,slot,station:source?'BATTLE':'WORKER'})))
 ];
 state.owned.push({name:'SCOURGE PRIME',variant:'DEFAULT'},{name:'C-3PO',variant:'DEFAULT'});
 placed[0].source=2;placed[1].source=3;
 ctx.reportPlaced=placed;
 const result=run('optimiseUnreservedBase({placed:reportPlaced},incomeForPlaced(reportPlaced))');
 for(const u of result.assignments)assert.equal(u.station,u.name==='Test Mythic'?'WORKER':'BATTLE');
 assert.equal(result.assignments.length,4);
 // Two linked Mythics + Prime + 20 permanent members: 22 extra members.
 const expected=200*(1+22*.1045)*100*3+200*100*3;
 ctx.reportResult=[...placed.filter(u=>u.lockedSlot),...result.assignments];
 assert(Math.abs(run('incomeForPlaced(reportResult)')-expected)<1e-7);
});
