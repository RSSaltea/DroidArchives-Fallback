const {test}=require('node:test'),assert=require('node:assert/strict');
test('No sell blocks consumption while its finished copy remains upgradeable',async()=>{
 const {fusionInputEligible}=await import('../fusion-inputs.js');
 const {fusionTargetPlan}=await import('../fusion-target.js');
 const owned={name:'R4',variant:'GOLD',noSell:true,station:'LOUNGE',built:true};
 assert(!fusionInputEligible(owned));assert(fusionInputEligible({...owned,noSell:false}));
 for(const change of [{lockedSlot:true},{locked:true},{station:'FUSION_BUILD',built:false}])assert(!fusionInputEligible({...owned,noSell:false,...change}));
 const target={name:'R4',rarity:'RARE'},units=[owned,{...owned,source:1,noSell:false},{...owned,source:2,noSell:false}];
 let evaluated=0;
 const result=fusionTargetPlan({target,variant:'DIAMOND',droids:[target],recipes:[],units,outcome:()=>{evaluated++;return {kind:'quality',name:'R4',variant:'DIAMOND'};},upgradeCost:()=>100});
 assert.equal(evaluated,0);assert.equal(result.ready.length,0);assert.equal(result.upgrades.length,3);
 assert.equal(result.upgrades[0].unit.noSell,true);
});
