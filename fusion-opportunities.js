import {fusionInputEligible} from './fusion-inputs.js?v=2026-11-29-owned-fusions';
import {fusionTargetPlan} from './fusion-target.js?v=2026-11-29-owned-fusions';
import {fusionPreservesRequirements} from './rebirth-fusion-plan.js?v=2026-11-29-fusion-outlook';
import {rebirthVariantReady} from './droid-rules.js?v=2026-11-27-protocol';

// Rebirth cards, Base notices and the detail dialog share actual-copy routes.
// A chance to roll the target never becomes a guaranteed named recipe.
export function rebirthFusionGuidance({req,droids,recipes,units,requirements,outcome,upgradeCost,coveredNames}){
 const routes=[],missing=[];
 const protectedNames=new Set(requirements.map(use=>use.droidName));
 const spareUnits=units.filter(unit=>!coveredNames(unit.name).some(name=>protectedNames.has(name)));
 const targetNames=[req.droidName,...recipes.filter(r=>r.inputs.includes(req.droidName)).map(r=>r.name)];
 for(const name of [...new Set(targetNames)]){
  const target=droids.find(d=>d.name===name);if(!target)continue;
  // Random rolls may only spend spares. Keep target copies available for a
  // guaranteed three-identical upgrade, and full stock for named recipes.
  const recipe=recipes.find(recipe=>recipe.name===name);
  const candidates=recipe?units:units.filter(unit=>unit.name===name||spareUnits.includes(unit));
  const plan=fusionTargetPlan({target,variant:req.variant==='KYBER'?'KYBER_GREEN':req.variant,droids,recipes,units:candidates,outcome,upgradeCost,acceptVariant:variant=>rebirthVariantReady(variant,req.variant)});
  for(const route of plan.ready){
   const result=outcome(route.inputs);
   const safe=route.guaranteed?fusionPreservesRequirements(route.inputs,result,requirements,coveredNames):route.inputs.every(unit=>!requirements.some(use=>coveredNames(unit.name).includes(use.droidName)));
   if(safe)routes.push({...route,name,ready:rebirthVariantReady(route.resultVariant,req.variant)});
  }
  if(plan.recipe&&!plan.ready.length){
   const counts=new Map();for(const input of plan.recipe.inputs)counts.set(input,(counts.get(input)||0)+1);
   const absent=[...counts].map(([name,count])=>({name,count:Math.max(0,count-units.filter(unit=>unit.name===name&&fusionInputEligible(unit)).length)})).filter(part=>part.count);
   missing.push({name,parts:absent});
  }
 }
 routes.sort((a,b)=>Number(b.guaranteed)-Number(a.guaranteed)||Number(b.ready)-Number(a.ready)||(a.upgrade?.chips||0)-(b.upgrade?.chips||0)||a.name.localeCompare(b.name));
 return {routes,missing};
}
