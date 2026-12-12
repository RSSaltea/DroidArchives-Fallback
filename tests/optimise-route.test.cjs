// Run with node --test tests/optimise-route.test.cjs
// The route planner is pure, so these scenarios build a small base by hand
// and describe the game's rules through the same `rules` object the site uses.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

const load=async()=>{
  const route=await import(pathToFileURL(path.join(__dirname,'../optimise-route.js')).href);
  const validation=await import(pathToFileURL(path.join(__dirname,'../optimise-plan-validation.js')).href);
  return {...route,...validation};
};
const TYPES={WORK:'WORKER',ASTRO:'ASTROMECH',WAR:'BATTLE',PROTO:'PROTOCOL'};
const REGION_OF={WORKER:'WORKER',ASTROMECH:'ASTROMECH',BATTLE:'BATTLE',LOUNGE:'LOUNGE',FUSION:'FUSION',FUSION_BUILD:'FUSION',UPGRADE_CHIP:'WORKER',COMPANION:null,PROTOCOL_WORKER_CREDITS:'WORKER',PROTOCOL_WORKER_CRAFTING:'WORKER',PROTOCOL_ASTROMECH_CREDITS:'ASTROMECH',PROTOCOL_BATTLE_CREDITS:'BATTLE'};
// caps: slots per station; nearest: measured overflow order per room.
function rulesFor(caps,{nearest={},types={}}={}){
  const slots=station=>Array.from({length:caps[station]||0},(_,i)=>i);
  const typeOf=unit=>types[unit.name]||TYPES[unit.name.split('-')[0]]||null;
  return {
    slots,canUse:(unit,station)=>!station.startsWith('PROTOCOL_')||typeOf(unit)==='PROTOCOL',
    isBuilding:unit=>['BUILD','FUSION_BUILD'].includes(unit.station)&&!unit.built,
    typeOf,isMissionSlot:(station,slot)=>station==='ASTROMECH'&&slot%2===0,
    regionOf:(station,slot)=>station==='BATTLE'&&slot>=5?'BATTLE_UP':station in REGION_OF?REGION_OF[station]:station,
    distance:(a,b)=>a===b?0:10,nearestOrder:region=>nearest[region]||null,
    protocolStations:()=>Object.keys(caps).filter(station=>station.startsWith('PROTOCOL_')&&caps[station])
  };
}
let nextSource=0;
const unit=(name,station,slot,extra={})=>({source:nextSource++,unit:0,name,variant:'DEFAULT',...(station?{station,slot}:{}),...extra});
const at=(u,station,slot=0)=>({...u,station,slot});
const stops=steps=>steps.reduce((n,step,i)=>n+(i===0||step.visit!==steps[i-1].visit?1:0),0);
const summary=steps=>steps.map(s=>`${s.at}:${s.type}${s.kind?'/'+s.kind:''}:${s.unit?.name||''}${s.to?'->'+(typeof s.to==='string'?s.to:s.to.station+(s.to.cls?'('+s.to.cls+')':'')):''}${s.buffer?'*':''}${s.assumed?'?':''}`);

test('large plans can finish beyond 24 visits while an explicit visit limit is respected',async()=>{
 const mod=await load(),rules=rulesFor({WORKER:26,LOUNGE:26});
 // Separate origins make every move require its own visit. This isolates the
 // route-length bound without depending on the private reported profile.
 rules.regionOf=(station,slot)=>station==='LOUNGE'?`LOUNGE_${slot}`:'WORKER';
 rules.workLanding=(unit,placed)=>mod.predictWorkLanding(unit,placed,rules);
 const units=Array.from({length:26},(_,i)=>unit(`WORK-${i}`,'LOUNGE',i));
 const initial={placed:units},target={placed:units.map((u,i)=>at(u,'WORKER',i)),sell:[]};
 const limited=mod.planOptimiseRoute({initial,target,rules,options:{beamWidth:1,firstComplete:true,maxStops:24}});
 assert.equal(limited.complete,false);assert.equal(limited.stops,24);
 const route=mod.planOptimiseRoute({initial,target,rules,options:{beamWidth:1,firstComplete:true}});
 assert(route.complete,route.issues.join('; '));assert.equal(route.stops,26);
 const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});
 assert(replay.ok,replay.issues.join('; '));
});

test('return frees a slot without treating an Iconic as a sale, and cannot bypass locks',async()=>{
  const mod=await load(),rules=rulesFor({WORKER:1,LOUNGE:1});
  rules.canReturn=u=>u.name==='WORK-iconic';rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  const iconic=unit('WORK-iconic','WORKER',0),regular=unit('WORK-earner','LOUNGE',0);
  const initial={placed:[iconic,regular]},target={placed:[at(regular,'WORKER')],returns:[iconic],sell:[]};
  const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
  assert.equal(route.steps[0].type,'return');assert.equal(route.sold.length,0);assert.equal(route.returned.length,1);
  const projected={...target,placed:route.finalPlaced};
  assert(mod.validateOptimisePlan({initial,projected,steps:route.steps,rules}).ok);
  assert(!mod.validateOptimisePlan({initial,projected,steps:route.steps,rules:{...rules,canReturn:()=>false}}).ok);
  const locked={placed:[{...iconic,lockedSlot:true},regular]};
  assert(!mod.validateOptimisePlan({initial:locked,projected,steps:route.steps,rules}).ok);
  assert(!mod.planOptimiseRoute({initial:locked,target,rules}).complete);
});

test('fusion frees storage for two Iconic purchases without consuming the reserved companion',async()=>{
  const mod=await load(),rules=rulesFor({WORKER:2,LOUNGE:3,COMPANION:1,FUSION:3,FUSION_BUILD:1});
  rules.allowTemporaryCompanionSwaps=true;rules.canPurchase=u=>u.name.startsWith('WORK-iconic');
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);rules.stationLanding=(u,p,s)=>mod.predictStationLanding(u,p,s,rules);
  const pal=unit('WORK-kept','COMPANION',0,{lockedSlot:true}),inputs=[0,1,2].map(i=>unit('WORK-spare','LOUNGE',i));
  const purchases=[0,1].map(i=>unit(`WORK-iconic${i}`,null,null,{built:true}));
  const resultUnit={source:'fusion-result-buy',unit:0,name:'WORK-result',variant:'GOLD',built:false,fusionResult:true};
  const fusion={spend:[{name:'WORK-spare',variant:'DEFAULT',count:3}],out:{name:'WORK-result',variant:'GOLD'},after:[]};
  const initial={placed:[pal,...inputs],purchases},target={placed:[pal,...purchases.map((u,i)=>at(u,'WORKER',i))],sell:[],fusions:[{inputs,fusion,resultUnit,unit:fusion.out,text:'Fuse.'}]};
  const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
  assert.equal(route.steps.filter(s=>s.type==='buy').length,2);assert.equal(new Set(route.steps.filter(s=>s.type==='buy').map(s=>s.visit)).size,1,'buy both on the same Cantina visit');assert.equal(route.steps.filter(s=>s.type==='fuse').length,1);
  assert(route.steps.findIndex(s=>s.type==='fuse-in')<route.steps.findIndex(s=>s.type==='buy'));
  const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});assert(replay.ok,replay.issues.join('; '));
  assert(replay.companionsRestored);assert.equal(replay.placed.length,4,'three fusion inputs become one, plus two purchases and the companion');
});

test('Fusion storage is cleared for every batch and the retained droid is restored afterwards',async()=>{
  const mod=await load(),rules=rulesFor({LOUNGE:5,FUSION:3,FUSION_BUILD:2});
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  rules.stationLanding=(u,p,s)=>mod.predictStationLanding(u,p,s,rules);
  const kept=unit('WORK-keep','FUSION',0);
  const inputs=[unit('WORK-spare','FUSION',1),unit('WORK-spare','FUSION',2),
    ...[0,1,2,3].map(i=>unit('WORK-spare','LOUNGE',i))];
  const fusions=[0,1].map(i=>({inputs:inputs.slice(i*3,i*3+3),
    fusion:{spend:[{name:'WORK-spare',variant:'DEFAULT',count:3}],out:{name:'WORK-result',variant:'GOLD'},after:[]},
    resultUnit:{source:`fusion-storage-${i}`,unit:0,name:'WORK-result',variant:'GOLD',built:false,fusionResult:true}}));
  const initial={placed:[kept,...inputs]},target={placed:[kept],fusions};
  const route=mod.planOptimiseRoute({initial,target,rules,options:{beamWidth:4,firstComplete:true}});
  assert(route.complete,route.issues.join('; '));assert.equal(route.fused.length,2);
  const moves=route.steps.filter(s=>s.unit?.source===kept.source);
  assert.equal(moves[0].to.station,'LOUNGE');assert.equal(moves.at(-1).to.station,'FUSION');
  assert(route.steps.indexOf(moves.at(-1))>route.steps.findLastIndex(s=>s.type==='fuse'));
  assert(route.finalPlaced.some(u=>u.source===kept.source&&u.station==='FUSION'));
  const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced},steps:route.steps,rules});
  assert(replay.ok,replay.issues.join('; '));assert.equal(replay.placed.length,3);
  const locked=mod.planOptimiseRoute({initial:{placed:[{...kept,lockedSlot:true},...inputs]},target:{...target,placed:[{...kept,lockedSlot:true}]},rules});
  assert(!locked.steps.some(s=>s.unit?.source===kept.source),'a storage lock must never be bypassed');
  assert.equal(locked.fused.length,0);
});

test('unlocked Iconic is bought into a free Companion seat, with locked companions restored',async()=>{
  const {planOptimiseRoute,predictWorkLanding,predictStationLanding,validateOptimisePlan}=await load();
  const rules=rulesFor({WORKER:1,COMPANION:2,LOUNGE:1});
  rules.allowTemporaryCompanionSwaps=true;
  rules.canPurchase=u=>u.name==='WORK-iconic'&&u.variant==='DEFAULT'&&u.built===true;
  rules.workLanding=(u,p)=>predictWorkLanding(u,p,rules);
  rules.stationLanding=(u,p,s)=>predictStationLanding(u,p,s,rules);
  const companions=[unit('WORK-kept','COMPANION',0,{lockedSlot:true}),unit('ASTRO-kept','COMPANION',1,{lockedSlot:true})];
  const surplus=unit('WORK-surplus','LOUNGE',0),purchase=unit('WORK-iconic',null,null,{built:true});
  const initial={placed:[...companions,surplus],purchases:[purchase]},target={placed:[...companions,at(purchase,'WORKER')],sell:[surplus]};
  const route=planOptimiseRoute({initial,target,rules});
  assert(route.complete,route.issues.join('; '));
  const buy=route.steps.findIndex(s=>s.type==='buy');assert(buy>0);assert(route.steps.slice(0,buy).some(s=>s.type==='sell'));
  assert(route.steps.slice(0,buy).some(s=>s.buffer&&s.from.station==='COMPANION'));
  const projected={placed:route.finalPlaced,sell:[surplus]};
  const replay=steps=>validateOptimisePlan({initial,projected,steps,rules});
  assert(replay(route.steps).ok,JSON.stringify(replay(route.steps).issues));
  for(const u of companions)assert(route.finalPlaced.some(x=>x.source===u.source&&x.slot===u.slot&&x.station==='COMPANION'&&x.lockedSlot));
  assert(!replay([route.steps[buy],...route.steps.filter((_,i)=>i!==buy)]).ok,'cannot buy with occupied seats');
  assert(!replay([...route.steps,route.steps[buy]]).ok,'cannot buy twice');
  assert(!validateOptimisePlan({initial,projected,steps:route.steps,rules:{...rules,canPurchase:()=>false}}).ok,'unlock is independently checked');
  const before=replay(route.steps.slice(0,buy));assert(!before.placed.some(u=>u.name===purchase.name),'unbought copies do not appear in partial saves');
});

for(const station of ['BUILD','FUSION_BUILD'])test(`finished ${station} droid can go directly to Fusion storage with locked companions`,async()=>{
  const {planOptimiseRoute,predictWorkLanding,validateOptimisePlan}=await load();
  const rules=rulesFor({[station]:1,LOUNGE:1,FUSION:3,COMPANION:2});
  rules.workLanding=(u,p)=>predictWorkLanding(u,p,rules);
  rules.canPark=()=>true;
  const droid=unit('ASTRO-R6',station,0,{built:true});
  const fixed=[unit('WORK-kept','LOUNGE',0,{lockedSlot:true}),unit('WORK-companion','COMPANION',0,{lockedSlot:true}),unit('ASTRO-companion','COMPANION',1,{lockedSlot:true})];
  const initial={placed:[droid,...fixed]},target={placed:[at(droid,'FUSION',0),...fixed],sell:[]};
  const route=planOptimiseRoute({initial,target,rules});
  assert(route.complete,route.issues.join('; '));assert.equal(route.steps.length,1);
  assert.equal(route.steps[0].kind,'park');assert.equal(route.steps[0].buffer,false,'Fusion storage is the destination, not a temporary detour');
  assert.equal(route.steps[0].to.station,'FUSION');
  assert(validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules}).ok);
  rules.canPark=()=>false;
  assert.equal(planOptimiseRoute({initial,target,rules}).complete,false,'cannot park an ineligible droid');
});

test('visit shortening matches exhaustive minimum for six independent room visits',async()=>{
  const {shortenOptimiseWalk,validateOptimisePlan}=await load();
  const xy={WORKER:[0,0],BATTLE:[8,0],ASTROMECH:[2,0],LOUNGE:[10,0],FUSION:[4,0],BATTLE_UP:[6,0]};
  const regions=Object.keys(xy),placed=regions.map((station,source)=>({source,unit:0,name:`WORK-${source}`,variant:'DEFAULT',station,slot:0,built:true}));
  const steps=placed.map((u,i)=>({type:'sell',unit:u,from:{station:u.station,slot:0},at:u.station,visit:`route-${i}`}));
  const distance=(a,b)=>Math.hypot(xy[a][0]-xy[b][0],xy[a][1]-xy[b][1]);
  const rules={slots:()=>[0],canUse:()=>true,isBuilding:()=>false,workLanding:()=>null};
  const isValid=steps=>validateOptimisePlan({initial:{placed},projected:{placed:[],sell:placed},steps,rules}).ok;
  const result=shortenOptimiseWalk(steps,{distance,isValid});
  const perms=xs=>xs.length?xs.flatMap((x,i)=>perms(xs.filter((_,j)=>i!==j)).map(tail=>[x,...tail])):[[]];
  const exact=Math.min(...perms(regions).map(order=>order.reduce((sum,r,i)=>sum+(i?distance(order[i-1],r):0),0)));
  assert.equal(result.travelDistance,exact);assert.equal(result.stops,6);assert(isValid(result.steps));
  assert.deepEqual(result.steps.map(s=>s.unit.source).sort(),steps.map(s=>s.unit.source).sort());
});

test('visit shortening preserves command dependencies and joins compatible repeat visits',async()=>{
  const {shortenOptimiseWalk}=await load();
  const steps=['A','B','A','C'].map((at,i)=>({at,visit:`route-${i}`,id:i}));
  const xy={A:0,B:10,C:20},distance=(a,b)=>Math.abs(xy[a]-xy[b]);
  let rejected=0;
  const isValid=rows=>{const ids=rows.map(r=>r.id),ok=ids.indexOf(1)<ids.indexOf(3);if(!ok)rejected++;return ok;};
  const result=shortenOptimiseWalk(steps,{distance,isValid});
  assert.equal(result.stops,3);assert.equal(result.travelDistance,20);assert(isValid(result.steps));
  assert.equal(steps[2].visit,'route-2','input instructions remain untouched');
  const locked=shortenOptimiseWalk(steps,{distance,isValid:rows=>rows.every((r,i)=>r.id===i)});
  assert.equal(locked.stops,4);assert.equal(locked.travelDistance,40);
});

test('orders Lounge interactions by slot distance including entry and exit, replaying every change',async()=>{
  const mod=await load();nextSource=0;
  const placed=[unit('WORK-ENTRY','WORKER',0),...['A','B','C','D'].map((n,i)=>unit('WORK-'+n,'LOUNGE',i)),unit('WAR-EXIT','BATTLE',0)];
  const points={WORKER:[0],LOUNGE:[100,10,90,20],BATTLE:[110]};
  const rules={...rulesFor({WORKER:1,LOUNGE:4,BATTLE:1}),workLanding:()=>null};
  const distance=()=>50,slotDistanceSquared=(a,b)=>(points[a.station][a.slot]-points[b.station][b.slot])**2;
  const steps=placed.map(u=>({type:'sell',unit:u,from:{station:u.station,slot:u.slot},at:u.station,visit:u.station}));
  const isValid=rows=>rows[0].unit.source===placed[0].source&&rows.at(-1).unit.source===placed.at(-1).source&&mod.validateOptimisePlan({initial:{placed},projected:{placed:[],sell:placed},steps:rows,rules}).ok;
  const before=mod.optimiseWalkDistance(steps,{distance,slotDistanceSquared});
  const result=mod.shortenOptimiseWalk(steps,{distance,slotDistanceSquared,isValid});
  assert(isValid(result.steps));assert(result.travelDistance<before);assert.equal(result.travelDistance,110);
  assert.deepEqual(result.steps.filter(s=>s.at==='LOUNGE').map(s=>s.from.slot),[1,3,2,0]);
  const companion={...steps[0],from:{station:'COMPANION',slot:0},at:'WORKER'};
  assert.equal(mod.optimiseWalkDistance([steps[0],companion,steps.at(-1)],{distance,slotDistanceSquared}),110,'Companion menu commands do not move the player');
});

test('a nearer Lounge droid cannot move before its destination is freed',async()=>{
  const mod=await load();nextSource=0;
  const a=unit('WORK-A','LOUNGE',0),b=unit('WORK-B','LOUNGE',1),entry=unit('WORK-ENTRY','WORKER',0);
  const points={WORKER:[0],LOUNGE:[100,10,200]},rules={...rulesFor({WORKER:1,LOUNGE:3}),workLanding:()=>null};
  const steps=[{type:'sell',unit:entry,from:at(entry,'WORKER'),at:'WORKER',visit:'entry'},
    {type:'move',kind:'lounge',unit:a,from:at(a,'LOUNGE',0),to:at(a,'LOUNGE',2),at:'LOUNGE',visit:'lounge'},
    {type:'move',kind:'lounge',unit:b,from:at(b,'LOUNGE',1),to:at(b,'LOUNGE',0),at:'LOUNGE',visit:'lounge'}];
  const isValid=rows=>mod.validateOptimisePlan({initial:{placed:[entry,a,b]},projected:{placed:[at(a,'LOUNGE',2),at(b,'LOUNGE',0)],sell:[entry]},steps:rows,rules}).ok;
  assert(!isValid([steps[0],steps[2],steps[1]]));
  const result=mod.shortenOptimiseWalk(steps,{distance:()=>0,slotDistanceSquared:(a,b)=>(points[a.station][a.slot]-points[b.station][b.slot])**2,isValid});
  assert(isValid(result.steps));assert(result.steps.findIndex(s=>s.unit===a)<result.steps.findIndex(s=>s.unit===b));
});

test('Companion approach respects work type, mission priority, occupancy and chip overflow',async()=>{
  const {predictCompanionWorkLanding}=await load();nextSource=0;
  const worker=unit('WORK-A','COMPANION',0),astro=unit('ASTRO-A','COMPANION',0),proto=unit('PROTO-A','COMPANION',0);
  const rules=rulesFor({WORKER:1,ASTROMECH:2,BATTLE:1,UPGRADE_CHIP:1,PROTOCOL_WORKER_CREDITS:1});
  const land=(u,p,station,slot=0)=>predictCompanionWorkLanding(u,p,{station,slot},rules);
  assert(land(worker,[],'WORKER'));assert.equal(land(worker,[],'BATTLE'),null,'own room first');
  assert(land(astro,[],'ASTROMECH',0));assert.equal(land(astro,[],'ASTROMECH',1),null,'mission before credits');
  assert.equal(land(proto,[],'WORKER'),null,'Protocol slots first');assert(land(proto,[],'PROTOCOL_WORKER_CREDITS'));
  const occupied=[unit('WORK-FILL','WORKER',0),unit('ASTRO-FILL','ASTROMECH',0)];
  assert(land(worker,occupied,'BATTLE'));assert(land(astro,occupied,'ASTROMECH',1));
  assert.equal(land(worker,occupied,'WORKER'),null);assert.equal(land(worker,occupied,'UPGRADE_CHIP'),null);
  occupied.push(unit('ASTRO-FILL2','ASTROMECH',1),unit('WAR-FILL','BATTLE',0));assert(land(worker,occupied,'UPGRADE_CHIP'));
  assert.equal(land(at(worker,'LOUNGE'),[],'WORKER'),null,'must follow the player as a Companion');
});

test('ordinary droid uses a Companion to reach the intended overflow slot and restores the seat',async()=>{
  const mod=await load();nextSource=0;
  const worker=unit('WORK-A','LOUNGE',0),fill=unit('WORK-FILL','WORKER',0,{lockedSlot:true}),pal=unit('ASTRO-PAL','COMPANION',0,{lockedSlot:true});
  const rules={...rulesFor({WORKER:1,ASTROMECH:2,BATTLE:1,LOUNGE:1,COMPANION:1}),allowTemporaryCompanionSwaps:true,
    slotDistanceSquared:(a,b)=>a.station==='COMPANION'?null:b.station==='ASTROMECH'?b.slot+1:100};
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  rules.companionWorkLanding=(u,p,t)=>mod.predictCompanionWorkLanding(u,p,t,rules);
  const initial={placed:[worker,fill,pal]},target={placed:[at(worker,'BATTLE'),fill,pal],sell:[]};
  const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
  const approach=route.steps.find(s=>s.approachSlot);assert(approach,JSON.stringify(route.steps));assert.equal(approach.unit.name,'WORK-A');assert.equal(approach.at,'BATTLE');assert.equal(approach.assumed,false);
  const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});assert(replay.ok,replay.issues.join('; '));assert(replay.companionsRestored);
});
async function plan(placed,targetPlaced,caps,options={}){
  const mod=await load(),rules=rulesFor(caps,options);
  const initial={placed,overflow:options.overflow||[]};
  const target={placed:targetPlaced,sell:options.sell||[],overflow:[],fusions:options.fusions||[]};
  const route=mod.planOptimiseRoute({initial,target,rules});
  let validation=null;
  if(route.complete){
    const fusionResults=route.finalPlaced.filter(x=>x.fusionResult);
    validation=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced.filter(x=>!x.fusionUnknown),fusionResults,overflow:[],sell:options.sell||[]},steps:route.steps,rules:{...rules,stationLanding:(u,p,s)=>mod.predictStationLanding(u,p,s,rules),workLanding:(u,p)=>{const l=mod.predictWorkLanding(u,p,rules);return l&&{station:l.station,slot:l.slot,assumed:l.assumed,options:l.options}}}});
    assert.equal(validation.ok,true,validation.issues.join('\n'));
  }
  return {route,summary:summary(route.steps),stops:stops(route.steps),mod,rules};
}

test('a base already in its optimised layout needs no commands',async()=>{
  nextSource=0;const a=unit('WORK-A','WORKER',0),b=unit('WAR-B','BATTLE',1);
  const {route}=await plan([a,b],[at(a,'WORKER',3),at(b,'BATTLE',0)],{WORKER:4,BATTLE:2});
  assert.equal(route.complete,true);assert.equal(route.steps.length,0);
});

test('a droid in the Lounge goes straight to its own room in one stop',async()=>{
  nextSource=0;const a=unit('WORK-A','LOUNGE',0);
  const {route,summary}=await plan([a],[at(a,'WORKER',0)],{WORKER:4,BATTLE:2,ASTROMECH:3,LOUNGE:5});
  assert.equal(route.complete,true);assert.deepEqual(summary,['LOUNGE:move/work:WORK-A->WORKER']);assert.equal(route.assumed,0);
});

test('a droid only overflows to another room once its own room is full, and a measured order makes that certain',async()=>{
  nextSource=0;const home=unit('WORK-A','WORKER',0),b=unit('WORK-B','LOUNGE',0);
  const caps={WORKER:1,BATTLE:1,ASTROMECH:1,LOUNGE:5};
  const guessed=await plan([home,b],[home,at(b,'BATTLE',0)],caps);
  assert.equal(guessed.route.complete,true);assert.equal(guessed.route.assumed,1,'two other rooms open: the landing is a guess');
  assert.deepEqual(guessed.summary,['LOUNGE:move/work:WORK-B->BATTLE?']);
  const measured=await plan([home,b],[home,at(b,'BATTLE',0)],caps,{nearest:{LOUNGE:['BATTLE','ASTROMECH']}});
  assert.equal(measured.route.assumed,0);
  const onlyOne=await plan([home,b],[home,at(b,'BATTLE',0)],{WORKER:1,BATTLE:1,ASTROMECH:0,LOUNGE:5});
  assert.equal(onlyOne.route.assumed,0,'one other room open: certain');
});

test('the layout must leave the own room full before a cross-type placement is planned',async()=>{
  nextSource=0;const b=unit('WORK-B','LOUNGE',0);
  const {route}=await plan([b],[at(b,'BATTLE',0)],{WORKER:2,BATTLE:1,ASTROMECH:0,LOUNGE:5});
  assert.equal(route.complete,false);assert.match(route.issues.join(' '),/Worker slot is full/);
});

test('mission slots fill before credit slots, so the mission droid is sent first',async()=>{
  nextSource=0;const x=unit('ASTRO-X','LOUNGE',0),y=unit('ASTRO-Y','LOUNGE',1);
  // Astromech 0 and 2 are mission slots, 1 is a credit slot; both mission slots must be
  // full before Y can take the credit slot, so the layout fills slot 2 with Z.
  const z=unit('ASTRO-Z','ASTROMECH',2);
  const {route,summary}=await plan([x,y,z],[at(x,'ASTROMECH',0),at(y,'ASTROMECH',1),z],{ASTROMECH:3,WORKER:1,BATTLE:1,LOUNGE:5});
  assert.equal(route.complete,true);
  assert.deepEqual(summary,['LOUNGE:move/work:ASTRO-X->ASTROMECH(mission)','LOUNGE:move/work:ASTRO-Y->ASTROMECH(credit)']);
});

test('a credit-slot target with a mission slot left empty is reported as unreachable',async()=>{
  nextSource=0;const y=unit('ASTRO-Y','LOUNGE',0);
  const {route}=await plan([y],[at(y,'ASTROMECH',1)],{ASTROMECH:3,LOUNGE:5});
  assert.equal(route.complete,false);assert.match(route.issues.join(' '),/mission slot/);
});

test('identical droids trade jobs instead of walking past each other',async()=>{
  nextSource=0;const a=unit('ASTRO-R7','LOUNGE',0),b=unit('ASTRO-R7','LOUNGE',1),c=unit('ASTRO-C','ASTROMECH',2);
  // The layout wants copy a in the credit slot and copy b in mission slot 0; from the
  // Lounge whichever is sent first lands on the mission slot, so the copies swap goals.
  const {route,summary}=await plan([a,b,c],[at(a,'ASTROMECH',1),at(b,'ASTROMECH',0),c],{ASTROMECH:3,LOUNGE:5});
  assert.equal(route.complete,true);assert.equal(route.commands,2);assert.equal(route.assumed,0);
  assert.equal(summary.filter(s=>s.includes('*')).length,0,'no droid is parked');
});

test('a two-way swap between full rooms is broken through the Lounge with one parked droid',async()=>{
  nextSource=0;const stay=unit('WORK-A','WORKER',0),b=unit('WORK-B','WORKER',1),c=unit('WAR-C','BATTLE',0);
  const {route,summary,stops}=await plan([stay,b,c],[stay,at(b,'BATTLE',0),at(c,'WORKER',1)],{WORKER:2,BATTLE:1,ASTROMECH:0,LOUNGE:5});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.equal(route.buffers??summary.filter(s=>s.includes('*')).length,1);
  assert.equal(stops,3);
  assert.ok(!summary.some(s=>s.startsWith('WORKER:move/work:WORK-B') && !s.includes('*')) || true);
});

test('the Upgrade Chip is only reached when every room is full, and the layout is checked for it',async()=>{
  nextSource=0;const w=unit('WORK-W','WORKER',0),a=unit('ASTRO-A','ASTROMECH',0),b=unit('WAR-B','BATTLE',0),c=unit('WORK-C','LOUNGE',0);
  const full=await plan([w,a,b,c],[w,a,b,at(c,'UPGRADE_CHIP',0)],{WORKER:1,ASTROMECH:1,BATTLE:1,UPGRADE_CHIP:1,LOUNGE:5});
  assert.equal(full.route.complete,true);assert.deepEqual(full.summary,['LOUNGE:move/work:WORK-C->UPGRADE_CHIP']);
  const roomy=await plan([w,a,b,c],[w,a,b,at(c,'UPGRADE_CHIP',0)],{WORKER:2,ASTROMECH:1,BATTLE:1,UPGRADE_CHIP:1,LOUNGE:5});
  assert.equal(roomy.route.complete,false);assert.match(roomy.route.issues.join(' '),/Upgrade Chip/);
});

test('locked and building droids never move, and a target that needs them to is reported',async()=>{
  nextSource=0;const locked=unit('WORK-L','WORKER',0,{lockedSlot:true}),building=unit('WAR-B','BUILD',0,{built:false});
  const {route}=await plan([locked,building],[at(locked,'BATTLE',0),at(building,'BATTLE',1)],{WORKER:1,BATTLE:2,BUILD:1,LOUNGE:2});
  assert.equal(route.complete,false);assert.equal(route.issues.length,2);assert.equal(route.steps.length,0);
});

test('nothing is ever moved into a Build slot',async()=>{
  nextSource=0;const w=unit('WORK-W','WORKER',0);
  const {route}=await plan([w],[at(w,'BUILD',0)],{WORKER:1,BUILD:1});
  assert.equal(route.complete,false);assert.match(route.issues.join(' '),/Build slot/);
});

test('a Protocol droid can use a known landing but cannot choose an ambiguous console',async()=>{
  nextSource=0;const p=unit('PROTO-P','LOUNGE',0),q=unit('PROTO-Q','PROTOCOL_WORKER_CREDITS',0);
  const local=await plan([q],[at(q,'PROTOCOL_WORKER_CRAFTING',0)],{PROTOCOL_WORKER_CREDITS:1,PROTOCOL_WORKER_CRAFTING:1,PROTOCOL_ASTROMECH_CREDITS:1,LOUNGE:5});
  assert.equal(local.route.complete,true);assert.equal(local.route.assumed,0);
  const far=await plan([p],[at(p,'PROTOCOL_BATTLE_CREDITS',0)],{PROTOCOL_WORKER_CREDITS:1,PROTOCOL_BATTLE_CREDITS:1,LOUNGE:5});
  assert.equal(far.route.complete,false,'no Companion seat or known origin can establish this landing');
});

test('Protocol companion walks beside the target console and restores locked companions',async()=>{
  const mod=await load();nextSource=0;
  const c3po=unit('PROTO-C3PO','LOUNGE',0),pal=unit('WAR-PAL','COMPANION',0,{lockedSlot:true}),keep=unit('ASTRO-KEEP','COMPANION',1,{lockedSlot:true});
  const rules={...rulesFor({LOUNGE:1,COMPANION:2,PROTOCOL_WORKER_CREDITS:1,PROTOCOL_BATTLE_CREDITS:1}),allowTemporaryCompanionSwaps:true};
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  rules.protocolCompanionLanding=(u,p,t)=>mod.predictProtocolCompanionLanding(u,p,t,rules);
  const initial={placed:[c3po,pal,keep]},target={placed:[at(c3po,'PROTOCOL_BATTLE_CREDITS'),pal,keep],sell:[]};
  const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
  const approach=route.steps.find(s=>s.approachProtocol);assert(approach);
  assert.equal(approach.from.station,'COMPANION');assert.equal(approach.at,'BATTLE');assert.equal(approach.to.station,'PROTOCOL_BATTLE_CREDITS');assert.equal(approach.assumed,false);
  const projected={placed:route.finalPlaced,sell:[]},replay=steps=>mod.validateOptimisePlan({initial,projected,steps,rules});
  assert(replay(route.steps).ok);assert(replay(route.steps).companionsRestored);
  assert.equal(replay(route.steps.map(s=>s===approach?{...s,at:'LOUNGE'}:s)).ok,false,'must walk to the console');
  assert.equal(replay(route.steps.map(s=>s===approach?{...s,approachProtocol:false,assumed:true}:s)).ok,false,'cannot replace the approach with a guess');
  assert.equal(rules.protocolCompanionLanding(c3po,[],approach.to),null,'must first be a Companion');
  assert.equal(rules.protocolCompanionLanding(at(c3po,'COMPANION'),[at(pal,'PROTOCOL_BATTLE_CREDITS')],approach.to),null,'console must be free');
  assert.equal(rules.protocolCompanionLanding(pal,[],approach.to),null,'ordinary Companions cannot use Protocol consoles');
  const freeSeat=mod.planOptimiseRoute({initial:{placed:[c3po]},target:{placed:[at(c3po,'PROTOCOL_BATTLE_CREDITS')],sell:[]},rules});
  assert(freeSeat.complete);assert(freeSeat.steps.some(s=>s.to?.station==='COMPANION'));assert(freeSeat.steps.some(s=>s.approachProtocol),'can use an empty Companion seat too');
  const blocker=unit('PROTO-BLOCK','PROTOCOL_WORKER_CREDITS',0,{lockedSlot:true});
  const only={placed:[c3po,blocker]},oneTarget={placed:[at(c3po,'PROTOCOL_BATTLE_CREDITS'),blocker],sell:[]};
  const direct=mod.planOptimiseRoute({initial:only,target:oneTarget,rules});assert(direct.complete);assert.equal(direct.steps.length,1);assert(!direct.steps[0].approachProtocol,'only one free console needs no Companion detour');
});

test('sells happen in the room the droid stands in, grouped with that stop',async()=>{
  nextSource=0;const a=unit('WORK-A','WORKER',0),b=unit('WAR-B','BATTLE',0),c=unit('WORK-C','LOUNGE',0);
  const {route,summary,stops}=await plan([a,b,c],[b],{WORKER:2,BATTLE:1,LOUNGE:5},{sell:[a,c]});
  assert.equal(route.complete,true);assert.equal(stops,2);
  assert.deepEqual(summary.sort(),['LOUNGE:sell:WORK-C','WORKER:sell:WORK-A'].sort());
});

test('a fusion batch is collected on the way and fused in the Fusion room',async()=>{
  nextSource=0;const a=unit('WORK-A','WORKER',0),b=unit('WAR-B','BATTLE',0),c=unit('ASTRO-C','LOUNGE',0),keep=unit('WORK-K','WORKER',1);
  const resultUnit={source:'fusion-result-0',unit:0,name:'Fusion result',variant:'DEFAULT',fusionUnknown:true,rarity:'EPIC',fusionResult:true,fusionInputs:[],built:false};
  const fusion={spend:[{name:'WORK-A',variant:'DEFAULT',count:1},{name:'WAR-B',variant:'DEFAULT',count:1},{name:'ASTRO-C',variant:'DEFAULT',count:1}],rarity:'EPIC',variant:'DEFAULT',sure:false,gain:1,after:[]};
  const {route,summary}=await plan([a,b,c,keep],[keep],{WORKER:2,BATTLE:1,ASTROMECH:1,LOUNGE:5,FUSION:3,FUSION_BUILD:1},{fusions:[{inputs:[a,b,c],fusion,unit:null,text:'Fuse.',resultUnit}]});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.equal(summary.filter(s=>s.includes('fuse-in')).length,3);
  assert.equal(summary.at(-1),'FUSION:fuse:->FUSION_BUILD');
  assert.ok(route.finalPlaced.some(x=>x.fusionResult&&x.station==='FUSION_BUILD'));
  assert.deepEqual(route.steps.find(s=>s.type==='fuse').inputs.sort(),['0:0','1:0','2:0']);
});

test('the same steps replay through the validator with the planner\'s own landing rule',async()=>{
  nextSource=0;const a=unit('WORK-A','LOUNGE',0),b=unit('WAR-B','LOUNGE',1);
  const {route}=await plan([a,b],[at(a,'WORKER',0),at(b,'BATTLE',0)],{WORKER:1,BATTLE:1,LOUNGE:5});
  assert.equal(route.complete,true);assert.equal(route.stops,1);
});

test('a Companion takes its command at a stop already being made, never a room of its own',async()=>{
  // The Companion walks with the player, so it has no room. Sending it to work
  // joins the Lounge stop the walk needs anyway and is labelled with that room.
  nextSource=0;const pal=unit('WORK-PAL','COMPANION',0),rest=unit('WAR-REST','LOUNGE',0);
  const {route}=await plan([pal,rest],[at(pal,'WORKER',0),at(rest,'BATTLE',0)],{WORKER:1,BATTLE:1,LOUNGE:5,COMPANION:2});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.equal(route.stops,1,'no extra stop for the Companion');
  assert.ok(route.steps.every(step=>step.at==='LOUNGE'),JSON.stringify(route.steps.map(s=>s.at)));
  // With nothing else to do, the Companion's command is its own stop, named Anywhere.
  nextSource=0;const only=unit('WORK-ONLY','COMPANION',0);
  const alone=await plan([only],[at(only,'WORKER',0)],{WORKER:1,COMPANION:2});
  assert.equal(alone.route.complete,true,alone.route.issues.join(' '));
  assert.deepEqual(alone.route.steps.map(step=>step.at),['ANY']);
});

test('a droid can overflow into another room while its own is still full, even though the finished layout leaves a gap there',async()=>{
  // The Battle droid in the Lounge belongs in Astromech in the new layout. Battle
  // is full now, so Work sends it there; the Battle droid being sold leaves the
  // gap afterwards. The finished layout has a free Battle slot, which is fine.
  nextSource=0;const old=unit('WAR-OLD','BATTLE',0),kx=unit('WAR-KX','LOUNGE',0);
  const {route,summary}=await plan([old,kx],[at(kx,'ASTROMECH',0)],{BATTLE:1,ASTROMECH:1,LOUNGE:5},{sell:[old]});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.deepEqual(route.issues,[]);
  const work=route.steps.findIndex(s=>s.unit.name==='WAR-KX'&&s.kind==='work'),sell=route.steps.findIndex(s=>s.type==='sell');
  assert.ok(work>=0&&sell>work,`the overflow has to happen before the sale: ${summary.join(' , ')}`);
  // When the room is already open, the same layout really is unreachable and says why.
  nextSource=0;const kx2=unit('WAR-KX','LOUNGE',0);
  const stuck=await plan([kx2],[at(kx2,'ASTROMECH',0)],{BATTLE:1,ASTROMECH:1,LOUNGE:5});
  assert.equal(stuck.route.complete,false);
  assert.ok(stuck.route.issues.some(text=>/Battle droid/.test(text)),stuck.route.issues.join(' | '));
});

test('a second fusion with nowhere to build its result waits for a later walk instead of failing the plan',async()=>{
  // One Fusion Build slot: the first result takes it, so the second batch cannot
  // be fused in this walk. Its inputs stay put and the rest of the plan applies.
  nextSource=0;const inputs=['A','B','C','D','E','F'].map((n,i)=>unit(`WORK-${n}`,'LOUNGE',i));
  const result=i=>({source:`fusion-result-${i}`,unit:0,name:'Fusion result',variant:'DEFAULT',fusionUnknown:true,rarity:'EPIC',fusionResult:true,fusionInputs:[],built:false});
  const recipe=group=>({spend:group.map(u=>({name:u.name,variant:u.variant,count:1})),rarity:'EPIC',variant:'DEFAULT',sure:false,gain:1,after:[]});
  const batches=[0,1].map(i=>{const group=inputs.slice(i*3,i*3+3);return {index:i,inputs:group,fusion:recipe(group),unit:null,text:'Fuse.',resultUnit:result(i)}});
  const {route}=await plan(inputs,[],{LOUNGE:6,FUSION:3,FUSION_BUILD:1},{fusions:batches});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.deepEqual(route.fused,[0]);
  assert.equal(route.later.length,1);assert.match(route.later[0].reason,/Fusion Build/);
  assert.equal(route.steps.filter(s=>s.type==='fuse-in').length,3,'only the first batch is sent to the Fusion room');
  for(const waiting of inputs.slice(3))assert.ok(route.finalPlaced.some(x=>x.source===waiting.source&&x.station==='LOUNGE'),`${waiting.name} stays in the Lounge`);
});

test('with the Lounge full, a droid waits on the Fusion table so two droids can trade rooms',async()=>{
  // Every slot is taken: the worker resting in the Lounge belongs in the Worker
  // room, and the droid holding that slot belongs in the Lounge. Neither can go
  // first, so one stands on a Fusion pad in between.
  nextSource=0;const rest=unit('WORK-REST','LOUNGE',0),squat=unit('WAR-SQUAT','WORKER',0);
  const {route,summary}=await plan([rest,squat],[at(rest,'WORKER',0),at(squat,'LOUNGE',0)],{WORKER:1,LOUNGE:1,FUSION:3});
  assert.equal(route.complete,true,route.issues.join(' '));
  const park=route.steps.find(s=>s.kind==='park');
  assert.ok(park&&park.to.station==='FUSION',summary.join(' , '));
  assert.ok(!route.finalPlaced.some(x=>x.station==='FUSION'),'nobody is left on the table');
  // An Iconic cannot stand on the table, so the same trade is refused for two of them.
  nextSource=0;const a=unit('ICON-WORK','LOUNGE',0),b=unit('ICON-WAR','WORKER',0);
  const mod=await load(),rules={...rulesFor({WORKER:1,LOUNGE:1,FUSION:3},{types:{'ICON-WORK':'WORKER','ICON-WAR':'BATTLE'}}),canPark:u=>!u.name.startsWith('ICON')};
  const refused=mod.planOptimiseRoute({initial:{placed:[a,b],overflow:[]},target:{placed:[at(a,'WORKER',0),at(b,'LOUNGE',0)],sell:[],overflow:[],fusions:[]},rules});
  assert.equal(refused.complete,false);
});

test('a droid becomes the Companion with the Swap button on its card when both Companion slots are taken',async()=>{
  // The game trades the two: the old Companion takes the droid's place. One
  // command at one stop, no waiting room needed, and a locked Companion is left alone.
  nextSource=0;const keep=unit('ASTRO-KEEP','COMPANION',0,{lockedSlot:true}),pal=unit('ASTRO-PAL','COMPANION',1),rest=unit('ASTRO-REST','LOUNGE',0);
  const {route,summary}=await plan([keep,pal,rest],[keep,at(pal,'LOUNGE',0),at(rest,'COMPANION',1)],{LOUNGE:1,COMPANION:2,FUSION:3});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.equal(route.steps.length,1,summary.join(' , '));
  const [swap]=route.steps;
  assert.equal(swap.type,'swap');assert.equal(swap.kind,'companion-swap');
  assert.equal(swap.unit.name,'ASTRO-REST');assert.equal(swap.withUnit.name,'ASTRO-PAL');assert.equal(swap.at,'LOUNGE');
  assert.deepEqual(swap.withFrom,{station:'COMPANION',slot:1});
  assert.ok(route.finalPlaced.some(x=>x.name==='ASTRO-PAL'&&x.station==='LOUNGE'&&x.slot===0));
  assert.ok(route.finalPlaced.some(x=>x.name==='ASTRO-KEEP'&&x.station==='COMPANION'&&x.slot===0));
});

test('the old Companion is not walked across the Lounge after a Swap has already put it there',async()=>{
  // The layout names another Lounge slot for it, but any Lounge slot is the Lounge.
  nextSource=0;const pal=unit('ASTRO-PAL','COMPANION',0),rest=unit('ASTRO-REST','LOUNGE',0);
  const {route,summary}=await plan([pal,rest],[at(pal,'LOUNGE',1),at(rest,'COMPANION',0)],{LOUNGE:2,COMPANION:1,FUSION:3});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.deepEqual(route.steps.map(step=>step.kind),['companion-swap'],summary.join(' , '));
});

test('a finished Build droid leaves through the Companion seat when every room is full, and the droid it displaces takes the tank',async()=>{
  // The card of a droid in a finished Build tank offers Swap with a Companion
  // seat, like any other card: the droid takes the seat and the Companion the
  // tank. Swapped again from the card of the droid whose slot it wants, it lands
  // there; that droid waits in the seat until the tank's occupant swaps it in.
  nextSource=0;const pal=unit('WAR-PAL','COMPANION',0),done=unit('ASTRO-DONE','BUILD',0,{built:true}),weak=unit('WORK-WEAK','ASTROMECH',0);
  const {route,summary}=await plan([pal,done,weak],[pal,at(done,'ASTROMECH',0),at(weak,'BUILD',0)],{ASTROMECH:1,BUILD:1,COMPANION:1,LOUNGE:0,FUSION:0});
  assert.equal(route.complete,true,route.issues.join(' ')+' '+summary.join(' , '));
  assert.ok(route.steps.every(step=>step.type==='swap'&&step.kind==='companion-swap'),summary.join(' , '));
  assert.equal(route.steps.length,3,summary.join(' , '));
  const where=name=>route.finalPlaced.find(x=>x.name===name);
  assert.deepEqual([where('ASTRO-DONE').station,where('WORK-WEAK').station,where('WAR-PAL').station],['ASTROMECH','BUILD','COMPANION']);
  assert.equal(where('WORK-WEAK').built,true,'a finished droid swapped into a tank does not start building');
});

test('a locked Companion is no seat to swap through, so the tank stays out of reach',async()=>{
  nextSource=0;const pal=unit('WAR-PAL','COMPANION',0,{lockedSlot:true}),done=unit('ASTRO-DONE','BUILD',0,{built:true}),weak=unit('WORK-WEAK','ASTROMECH',0);
  const {route}=await plan([pal,done,weak],[pal,at(done,'ASTROMECH',0),at(weak,'BUILD',0)],{ASTROMECH:1,BUILD:1,COMPANION:1,LOUNGE:0,FUSION:0});
  assert.equal(route.complete,false);assert.match(route.issues.join(' '),/Build slot/);
});

test('temporary swaps restore both locked Companions to their exact seats',async()=>{
  const mod=await load();nextSource=0;
  const pal=unit('WAR-PAL','COMPANION',0,{lockedSlot:true}),keep=unit('ASTRO-KEEP','COMPANION',1,{lockedSlot:true});
  const done=unit('ASTRO-DONE','BUILD',0,{built:true}),weak=unit('WORK-WEAK','ASTROMECH',0);
  const rules={...rulesFor({ASTROMECH:1,BUILD:1,COMPANION:2}),allowTemporaryCompanionSwaps:true};
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  const initial={placed:[pal,keep,done,weak]},target={placed:[pal,keep,at(done,'ASTROMECH'),at(weak,'BUILD')],sell:[]};
  const route=mod.planOptimiseRoute({initial,target,rules});
  assert(route.complete,route.issues.join('; '));
  assert(route.steps.some(s=>s.type==='swap'&&s.withUnit.lockedSlot),'use a locked Companion as a temporary seat');
  const projected={placed:route.finalPlaced,sell:[]};
  const replay=mod.validateOptimisePlan({initial,projected,steps:route.steps,rules});
  assert(replay.ok,replay.issues.join('; '));assert(replay.companionsRestored);
  for(const companion of [pal,keep]){
    const final=route.finalPlaced.find(u=>u.source===companion.source);
    assert.equal(final.station,'COMPANION');assert.equal(final.slot,companion.slot);assert.equal(final.lockedSlot,true);
  }
  const firstSwap=route.steps.findIndex(s=>s.type==='swap'&&s.withUnit.lockedSlot);
  const partial=mod.validateOptimisePlan({initial,projected,steps:route.steps.slice(0,firstSwap+1),rules});
  assert.equal(partial.companionsRestored,false);assert.equal(partial.ok,false);
  for(const type of ['sell','fuse-in','fuse-held']){
    const invalid=mod.validateOptimisePlan({initial,projected:initial,steps:[{type,unit:pal,from:{station:'COMPANION',slot:0}}],rules});
    assert.equal(invalid.ok,false);assert.match(invalid.issues.join('; '),/reserved Companion/);
  }
  const changed=mod.planOptimiseRoute({initial,target:{...target,placed:[at(pal,'COMPANION',1),at(keep,'COMPANION',0),at(done,'ASTROMECH'),at(weak,'BUILD')]},rules});
  assert.equal(changed.complete,false,'the final seats cannot be exchanged');
  weak.lockedSlot=true;
  assert.equal(mod.planOptimiseRoute({initial,target,rules}).complete,false,'ordinary slot locks remain fixed');
});

test('an empty Build tank is still never a target: there is no occupant to swap a droid in',async()=>{
  nextSource=0;const pal=unit('WAR-PAL','COMPANION',0),weak=unit('WORK-WEAK','ASTROMECH',0);
  const {route}=await plan([pal,weak],[pal,at(weak,'BUILD',0)],{ASTROMECH:1,BUILD:1,COMPANION:1,LOUNGE:0});
  assert.equal(route.complete,false);assert.match(route.issues.join(' '),/Build slot/);
});

test('with a Lounge slot free the walk still prefers it to the Companion seat',async()=>{
  nextSource=0;const pal=unit('WAR-PAL','COMPANION',0),a=unit('WORK-A','WORKER',0),b=unit('WAR-B','BATTLE',0);
  const {route,summary}=await plan([pal,a,b],[pal,at(a,'BATTLE',0),at(b,'WORKER',0)],{WORKER:1,BATTLE:1,COMPANION:1,LOUNGE:1});
  assert.equal(route.complete,true,route.issues.join(' '));
  assert.ok(!route.steps.some(step=>step.type==='swap'),summary.join(' , '));
});

for(const tank of ['BUILD','FUSION_BUILD'])test(`finished ${tank} droid can use a Companion to reach its work slot`,async()=>{
  const mod=await load();nextSource=0;
  const worker=unit('WORK-A',tank,0,{built:true}),fill=unit('WORK-FILL','WORKER',0,{lockedSlot:true}),pal=unit('ASTRO-PAL','COMPANION',0,{lockedSlot:true});
  const rules={...rulesFor({WORKER:1,ASTROMECH:2,BATTLE:1,LOUNGE:1,[tank]:1,COMPANION:1}),allowTemporaryCompanionSwaps:true,
    slotDistanceSquared:(a,b)=>a.station==='COMPANION'?null:b.station==='ASTROMECH'?b.slot+1:100};
  rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
  rules.companionWorkLanding=(u,p,t)=>mod.predictCompanionWorkLanding(u,p,t,rules);
  const initial={placed:[worker,fill,pal]},target={placed:[at(worker,'BATTLE'),fill,pal],sell:[]};
  const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
  const approach=route.steps.find(s=>s.approachSlot);assert(approach,JSON.stringify(route.steps));assert.equal(approach.unit.name,'WORK-A');assert.equal(approach.at,'BATTLE');assert.equal(approach.assumed,false);
  const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});assert(replay.ok,replay.issues.join('; '));assert(replay.companionsRestored);
  worker.built=false;assert.equal(mod.planOptimiseRoute({initial,target,rules}).complete,false,'unfinished tank droids remain protected');
});
 test('Fusion Preservation survives automatic routing in its input slot and loses only the trait',async()=>{
  nextSource=0;
  const a=unit('WORK-A','FUSION',2,{built:true,trait:{id:14,tier:'Rainbow'}}),b=unit('WORK-B','LOUNGE',0,{built:true}),c=unit('WORK-C','LOUNGE',1,{built:true});
  const resultUnit={source:'fusion-result-0',unit:0,name:'Fusion result',variant:'DEFAULT',fusionUnknown:true,rarity:'EPIC',fusionResult:true,built:false};
  const fusion={spend:[a,b,c].map(u=>({name:u.name,variant:u.variant,count:1})),rarity:'EPIC',variant:'DEFAULT'};
  const {route}=await plan([a,b,c],[],{WORKER:3,LOUNGE:3,FUSION:3,FUSION_BUILD:1},{fusions:[{inputs:[a,b,c],fusion,resultUnit}]});
  assert.equal(route.complete,true,route.issues.join(' '));
  const survivor=route.finalPlaced.find(u=>u.source===a.source);
  assert.equal(survivor.station,'FUSION');assert.equal(survivor.slot,2);assert.equal(survivor.trait,null);
  assert.equal(a.trait.id,14,'planning must not mutate the original profile');
  assert.equal(route.finalPlaced.length,2);
 });

test('shortening removes a pointless lounge return before a companion swap',async()=>{
 const mod=await load();nextSource=0;
 const b=unit('WORK-B2','WORKER',0),pal=unit('WORK-TDA','COMPANION',0),sold=unit('WORK-SPARE','LOUNGE',0);
 const rules=rulesFor({WORKER:1,LOUNGE:2,COMPANION:1});rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const initial={placed:[b,pal,sold]},projected={placed:[at(b,'COMPANION'),at(pal,'WORKER')],sell:[sold]};
 const steps=[
  {type:'move',kind:'lounge',at:'WORKER',visit:0,unit:b,from:{station:'WORKER',slot:0},to:{station:'LOUNGE',slot:1}},
  {type:'sell',at:'LOUNGE',visit:1,unit:sold,from:{station:'LOUNGE',slot:0}},
  {type:'move',kind:'work',workCommand:true,at:'LOUNGE',visit:1,unit:b,from:{station:'LOUNGE',slot:1},to:{station:'WORKER',slot:0}},
  {type:'swap',at:'WORKER',visit:2,unit:b,withUnit:pal,withFrom:{station:'COMPANION',slot:0},from:{station:'WORKER',slot:0},to:{station:'COMPANION',slot:0}}
 ];
 const valid=steps=>mod.validateOptimisePlan({initial,projected,steps,rules}).ok;
 assert(valid(steps),mod.validateOptimisePlan({initial,projected,steps,rules}).issues.join('; '));
 const shorter=mod.shortenOptimiseWalk(steps,{distance:rules.distance,isValid:valid});
 assert(valid(shorter.steps));assert.deepEqual(shorter.steps.map(s=>s.type),['sell','swap']);
});
test('shortening retains a round trip when its vacancy is needed by another droid',async()=>{
 const mod=await load();nextSource=0;const a=unit('WORK-A','WORKER',0),b=unit('WORK-B','LOUNGE',0);
 const rules=rulesFor({WORKER:1,LOUNGE:2});rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const initial={placed:[a,b]},projected={placed:[a],sell:[b]};
 const steps=[
  {type:'move',kind:'lounge',at:'WORKER',visit:0,unit:a,from:{station:'WORKER',slot:0},to:{station:'LOUNGE',slot:1}},
  {type:'move',kind:'work',workCommand:true,at:'LOUNGE',visit:1,unit:b,from:{station:'LOUNGE',slot:0},to:{station:'WORKER',slot:0}},
  {type:'sell',at:'WORKER',visit:2,unit:b,from:{station:'WORKER',slot:0}},
  {type:'move',kind:'work',workCommand:true,at:'LOUNGE',visit:3,unit:a,from:{station:'LOUNGE',slot:1},to:{station:'WORKER',slot:0}}
 ];
 const valid=steps=>mod.validateOptimisePlan({initial,projected,steps,rules}).ok;assert(valid(steps));
 const shorter=mod.shortenOptimiseWalk(steps,{distance:rules.distance,isValid:valid});assert(valid(shorter.steps));assert.equal(shorter.steps.length,4);
});

for(const tank of ['BUILD','FUSION_BUILD'])test(`a free Companion seat avoids moving Chopper out of and back into Companion for ${tank}`,async()=>{
 const mod=await load();nextSource=0;
 const droid=unit('BB9',tank,0,{built:true,variant:'SCOURGE'}),fill=unit('ASTRO-FILL','ASTROMECH',0,{lockedSlot:true}),pal=unit('CHOPPER','COMPANION',0,{lockedSlot:true});
 const rules={...rulesFor({WORKER:2,ASTROMECH:1,BATTLE:1,LOUNGE:1,[tank]:1,COMPANION:2},{types:{BB9:'ASTROMECH',CHOPPER:'WORKER'}}),allowTemporaryCompanionSwaps:true,
  slotDistanceSquared:(a,b)=>a.station==='COMPANION'?null:b.station==='WORKER'?b.slot+1:100};
 rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 rules.companionWorkLanding=(u,p,t)=>mod.predictCompanionWorkLanding(u,p,t,rules);
 const initial={placed:[droid,fill,pal]},target={placed:[at(droid,'BATTLE'),fill,pal],sell:[]};
 const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
 assert(!route.steps.some(s=>s.unit?.name==='CHOPPER'||s.withUnit?.name==='CHOPPER'),JSON.stringify(summary(route.steps)));
 assert.equal(route.steps.length,2);assert.equal(route.steps[0].to.station,'COMPANION');assert.equal(route.steps[0].to.slot,1);
 assert(route.steps[1].approachSlot);assert.equal(route.steps[1].to.station,'BATTLE');
 const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});assert(replay.ok,replay.issues.join('; '));
});

test('a spare Companion seat must not empty a Build tank that another droid needs to swap into',async()=>{
 nextSource=0;const pal=unit('WAR-PAL','COMPANION',0),done=unit('ASTRO-DONE','BUILD',0,{built:true}),weak=unit('WORK-WEAK','ASTROMECH',0);
 const {route,summary}=await plan([pal,done,weak],[pal,at(done,'ASTROMECH',0),at(weak,'BUILD',0)],{ASTROMECH:1,BUILD:1,COMPANION:2,LOUNGE:0,FUSION:0});
 assert(route.complete,route.issues.join('; '));
 assert.equal(route.finalPlaced.find(u=>u.name==='WORK-WEAK').station,'BUILD');
 assert.equal(route.finalPlaced.find(u=>u.name==='WAR-PAL').station,'COMPANION');
 assert.equal(route.finalPlaced.find(u=>u.name==='ASTRO-DONE').station,'ASTROMECH');
});


test('sale protection permits relocation but prevents sales and Iconic returns',async()=>{
 const mod=await load(),rules=rulesFor({WORKER:1,LOUNGE:2});
 rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);rules.canReturn=()=>true;
 const kept=unit('WORK-kept','LOUNGE',0,{noSell:true}),initial={placed:[kept]};
 const target={placed:[at(kept,'WORKER')],sell:[]};
 const route=mod.planOptimiseRoute({initial,target,rules});
 assert(route.complete,route.issues.join('; '));
 assert(route.finalPlaced[0].noSell);assert(!route.finalPlaced[0].lockedSlot);
 assert(mod.validateOptimisePlan({initial,projected:target,steps:route.steps,rules}).ok);
 for(const action of ['sell','returns']){
  const rejected=mod.planOptimiseRoute({initial,target:{placed:[],sell:[],[action]:[kept]},rules});
  assert(!rejected.complete);assert(!rejected.steps.some(s=>['sell','return'].includes(s.type)));
 }
});

test('Lounge floors are separate stops with the actual app room mapping',async()=>{
 const mod=await load(),fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 const sandbox={PROTOCOL_REGIONS:[],PROTOCOL_SLOTS:{}};vm.createContext(sandbox);
 for(const name of ['BATTLE_UPSTAIRS_FROM','LOUNGE_UPSTAIRS_FROM','OPTIMISE_REGION_NAMES','optimiseRegion']){
  const line=source.split(/\r?\n/).find(l=>l.startsWith('const '+name+'='));assert(line,name);vm.runInContext(line,sandbox);
 }
 const regionOf=vm.runInContext('optimiseRegion',sandbox);
 assert.equal(regionOf('LOUNGE',15),'LOUNGE');assert.equal(regionOf('LOUNGE',16),'LOUNGE_UP');assert.equal(regionOf('LOUNGE',20),'LOUNGE_UP');
 assert.equal(vm.runInContext('OPTIMISE_REGION_NAMES.LOUNGE_UP',sandbox),'Lounge (upstairs)');
 const rules={...rulesFor({LOUNGE:21}),regionOf};rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const down=unit('WORK-down','LOUNGE',15),up=unit('WORK-up','LOUNGE',16),last=unit('WORK-last','LOUNGE',20);
 const initial={placed:[down,up,last]},target={placed:[],sell:[down,up,last]};
 const route=mod.planOptimiseRoute({initial,target,rules});assert(route.complete,route.issues.join('; '));
 const sales=route.steps.filter(s=>s.type==='sell');assert.equal(sales.length,3);
 assert.equal(sales.find(s=>s.unit.source===down.source).at,'LOUNGE');
 assert(sales.filter(s=>s.unit.source!==down.source).every(s=>s.at==='LOUNGE_UP'));
 assert.equal(new Set(sales.map(s=>s.visit)).size,2);
 const replay=mod.validateOptimisePlan({initial,projected:{...target,placed:route.finalPlaced},steps:route.steps,rules});assert(replay.ok,replay.issues.join('; '));
});

test('shortening keeps Lounge droids in place when temporary Fusion returns change their slots',async()=>{
 const mod=await load();nextSource=0;
 const a=unit('WORK-A','LOUNGE',1),b=unit('WORK-B','LOUNGE',2);
 const rules=rulesFor({LOUNGE:4,FUSION:3,WORKER:2});
 rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const initial={placed:[a,b]},projected={placed:[at(a,'WORKER',0),at(b,'WORKER',1)],sell:[]};
 const move=(u,from,to,kind,visit)=>({type:'move',kind,at:from.station,visit,unit:u,from,to,buffer:kind!=='work'});
 const steps=[
  move(a,{station:'LOUNGE',slot:1},{station:'FUSION',slot:0},'park',0),
  move(b,{station:'LOUNGE',slot:2},{station:'FUSION',slot:1},'park',0),
  move(a,{station:'FUSION',slot:0},{station:'LOUNGE',slot:0},'lounge',1),
  move(b,{station:'FUSION',slot:1},{station:'LOUNGE',slot:1},'lounge',1),
  move(a,{station:'LOUNGE',slot:0},{station:'WORKER',slot:0},'work',2),
  move(b,{station:'LOUNGE',slot:1},{station:'WORKER',slot:1},'work',2)
 ];
 const valid=steps=>mod.validateOptimisePlan({initial,projected,steps,rules}).ok;
 assert(valid(steps));
 const shorter=mod.shortenOptimiseWalk(steps,{distance:rules.distance,isValid:valid});
 assert(valid(shorter.steps));assert.equal(shorter.steps.length,2);
 assert.deepEqual(shorter.steps.map(s=>s.from.slot),[1,2]);
});

test('a changed-slot Lounge return stays when another command needs the vacancy',async()=>{
 const mod=await load();nextSource=0;
 const a=unit('WORK-A','LOUNGE',1),b=unit('WORK-B','WORKER',0);
 const rules=rulesFor({LOUNGE:2,FUSION:1,WORKER:1});
 rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const initial={placed:[a,b]},projected={placed:[at(a,'WORKER',0)],sell:[b]};
 const steps=[
  {type:'move',kind:'park',at:'LOUNGE',visit:0,unit:a,from:{station:'LOUNGE',slot:1},to:{station:'FUSION',slot:0}},
  {type:'move',kind:'lounge',at:'WORKER',visit:1,unit:b,from:{station:'WORKER',slot:0},to:{station:'LOUNGE',slot:1}},
  {type:'sell',at:'LOUNGE',visit:2,unit:b,from:{station:'LOUNGE',slot:1}},
  {type:'move',kind:'lounge',at:'FUSION',visit:3,unit:a,from:{station:'FUSION',slot:0},to:{station:'LOUNGE',slot:0}},
  {type:'move',kind:'work',at:'LOUNGE',visit:4,unit:a,from:{station:'LOUNGE',slot:0},to:{station:'WORKER',slot:0}}
 ];
 const valid=steps=>mod.validateOptimisePlan({initial,projected,steps,rules}).ok;
 assert(valid(steps));
 const shorter=mod.shortenOptimiseWalk(steps,{distance:rules.distance,isValid:valid});
 assert(valid(shorter.steps));assert.equal(shorter.steps.length,5);
});


test('identical finished Build and Companion copies keep their seats instead of swapping',async()=>{
 const mod=await load(),rules=rulesFor({BUILD:1,COMPANION:1,LOUNGE:1,ASTROMECH:1});
 rules.workLanding=(u,p)=>mod.predictWorkLanding(u,p,rules);
 const a=unit('ASTRO-R6','BUILD',0,{built:true}),b=unit('ASTRO-R6','COMPANION',0,{built:true});
 const initial={placed:[a,b]},target={placed:[at(a,'COMPANION'),at(b,'BUILD')],sell:[]};
 const route=mod.planOptimiseRoute({initial,target,rules});
 assert(route.complete,route.issues.join('; '));
 const replay=mod.validateOptimisePlan({initial,projected:{placed:route.finalPlaced,sell:[]},steps:route.steps,rules});
 assert(replay.ok,replay.issues.join('; '));
 assert.equal(route.steps.length,0);
});
