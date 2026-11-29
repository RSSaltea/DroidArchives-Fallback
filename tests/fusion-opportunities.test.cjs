const {test}=require('node:test'),assert=require('node:assert/strict');
const droids=require('../data/droids.json'),{recipes}=require('../data/fusion.json');
const unit=(name,variant,source)=>({name,variant,source,unit:0,station:'LOUNGE',slot:source,built:true});
async function model(units,variant='GOLD'){
 const {rebirthFusionGuidance}=await import('../fusion-opportunities.js'),rules=await import('../droid-rules.js');
 const req={droidName:'R7',variant,at:27};
 const outcome=inputs=>{const recipe=recipes.find(r=>[...r.inputs].sort().join('|')===inputs.map(u=>u.name).sort().join('|'));return recipe?{kind:'recipe',name:recipe.name,variant:inputs.reduce((lowest,u)=>rules.variantRank(u.variant)<rules.variantRank(lowest)?u.variant:lowest,inputs[0].variant)}:{kind:'unknown'};};
 return rebirthFusionGuidance({req,droids,recipes,units,requirements:[req],outcome,upgradeCost:(d,from,to)=>rules.ALL_VARIANTS.slice(rules.variantRank(from)+1,rules.variantRank(to)+1).reduce((total,v)=>total+(rules.CHIP_COSTS[d.rarity]?.[v]||0),0),coveredNames:name=>[name,...(recipes.find(r=>r.name===name)?.inputs||[])]});
}
test('an absent R7 is never promised by a recipe which still needs R7',async()=>{
 const guide=await model([unit('B-U4D','GOLD',0),unit('B-U4D','GOLD',1)]);
 assert.equal(guide.routes.length,0);assert.deepEqual(guide.missing.find(row=>row.name==='FUS-3').parts,[{name:'R7',count:1}]);
});
test('complete actual ingredients show a fusion result that covers the requirement',async()=>{
 const guide=await model([unit('R7','GOLD',0),unit('B-U4D','GOLD',1),unit('B-U4D','GOLD',2)]);
 assert.equal(guide.routes[0].name,'FUS-3');assert(guide.routes[0].guaranteed);assert(guide.routes[0].ready);assert.equal(guide.routes[0].inputs.length,3);
});
test('higher result variants qualify; lower results show the fusion upgrade cost',async()=>{
 const units=[unit('R7','GOLD',0),unit('B-U4D','GOLD',1),unit('B-U4D','GOLD',2)];
 const higher=await model(units.map(u=>({...u,variant:'DIAMOND'})));assert(higher.routes[0].ready);assert(!higher.routes[0].upgrade);
 const lower=await model(units,'DIAMOND');assert(!lower.routes[0].ready);assert.equal(lower.routes[0].upgrade.chips,(await import('../droid-rules.js')).CHIP_COSTS.LEGENDARY.DIAMOND);
});
test('locked and building ingredients are not advertised as ready',async()=>{
 for(const change of [{lockedSlot:true},{station:'FUSION_BUILD',built:false}]){
  const guide=await model([{...unit('R7','GOLD',0),...change},unit('B-U4D','GOLD',1),unit('B-U4D','GOLD',2)]);assert.equal(guide.routes.length,0);
 }
});
