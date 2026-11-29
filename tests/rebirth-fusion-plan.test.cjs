const {test}=require('node:test');
const assert=require('node:assert/strict');
const recipes=[{name:'X-ONK',inputs:['KX','KX','GONK']},{name:'RIV-3T',inputs:['KX','IG','RIC']}];
const coveredNames=name=>[name,...(recipes.find(recipe=>recipe.name===name)?.inputs||[])];
const unit=(name,source,variant='GOLD')=>({name,variant,source,unit:0,station:'LOUNGE'});
const base={enabled:true,recipes,coveredNames,requirements:[{droidName:'KX',variant:'GOLD',at:27}],units:[unit('KX',0),unit('KX',1),unit('GONK',2)],outcome:inputs=>({kind:'recipe',name:inputs.some(unit=>unit.name==='IG')?'RIV-3T':'X-ONK',variant:'GOLD'})};
const run=async options=>(await import('../rebirth-fusion-plan.js')).planRebirthFusions({...base,...options});
test('keeps a passed ingredient and the exact repeated recipe counts',async()=>{
 const result=await run({units:[...base.units,unit('GONK',3)]});
 assert.equal(result.plans.length,1);assert.equal(result.plans[0].name,'X-ONK');assert.equal(result.plans[0].safe,true);
 assert.deepEqual([...result.reservations.keys()],['0:0','1:0','2:0']);
});
test('off, goal reached, and an already-owned result need no new reserves',async()=>{
 for(const changes of [{enabled:false},{requirements:[]},{units:[...base.units,unit('X-ONK',3)]}])assert.equal((await run(changes)).reservations.size,0);
});
test('releases a recipe after its last use even while unrelated rebirths remain',async()=>{
 const before=await run({});assert.equal(before.reservations.size,3);
 const after=await run({requirements:[{droidName:'R7',variant:'DIAMOND',at:35}]});
 assert.equal(after.reservations.size,0);assert.equal(after.plans.length,0);
 // Reservations are recalculated, never carried forward from a previous plan.
 const returning=await run({});assert.equal(returning.reservations.size,3);
});
test('incomplete recipes retain inputs without claiming a fusion is ready',async()=>{
 const result=await run({units:[base.units[0],base.units[2]]});
 assert.equal(result.reservations.size,2);assert.deepEqual(result.plans[0].missing,[{name:'KX',count:1}]);assert(!result.plans[0].safe);
});
test('a required copy cannot lose readiness or quality, even below its requirement',async()=>{
 for(const required of ['GOLD','STELLAR']){
  const result=await run({requirements:[{droidName:'KX',variant:required,at:27}],outcome:()=>({kind:'recipe',name:'X-ONK',variant:'DEFAULT'})});
  assert.equal(result.plans[0].safe,false);assert.equal(result.reservations.size,3);
 }
 const dormant=await run({units:base.units.map(u=>({...u,variant:'KYBER_GREEN'})),requirements:[{droidName:'KX',variant:'KYBER',at:27}],outcome:()=>({kind:'recipe',name:'X-ONK',variant:'KYBER'})});
 assert.equal(dormant.plans[0].safe,false);
});
test('overlapping recipes do not reserve several batches for the same requirement',async()=>{
 const result=await run({units:[...base.units,unit('IG',3),unit('RIC',4)]});
 assert.equal(result.plans.length,1);assert.equal(result.reservations.size,3);
});
test('a fusion covering multiple future names wins and exact-copy exclusions apply',async()=>{
 const result=await run({units:[...base.units,unit('IG',3),unit('RIC',4)],requirements:[...base.requirements,{droidName:'IG',variant:'GOLD',at:30}]});
 assert.equal(result.plans[0].name,'RIV-3T');assert.equal(result.reservations.has('2:0'),false);
 const excluded=await run({eligible:u=>u.source!==2});assert(!excluded.reservations.has('2:0'));assert(!excluded.plans[0].safe);
});
test('planning does not mutate inputs and uses the supplied canonical result',async()=>{
 const before=JSON.stringify(base);let calls=0;
 const result=await run({outcome:units=>{calls++;assert.equal(units.length,3);return {kind:'unknown'};}});
 assert.equal(calls,1);assert(!result.plans[0].safe);assert.equal(JSON.stringify(base),before);
});
