import {variantRank,rebirthVariantReady,isActiveKyber,ACTIVE_KYBER} from './droid-rules.js?v=2026-12-23-syndicate';

const copyKey=unit=>`${unit.source}:${unit.unit}`;
const stored=unit=>['LOUNGE','FUSION','BUILD','FUSION_BUILD'].includes(unit.station||unit.preferred);

// A Scourge cannot be upgraded or rerolled onto the coloured Kyber path.
export function rebirthCandidateRank(variant,requirements=[]){
  const coloured=requirements.some(req=>isActiveKyber(req.variant));
  if(coloured&&variant==='SCOURGE')return -1;
  return variantRank(variant)+(isActiveKyber(variant)?(ACTIVE_KYBER.indexOf(variant)+1)/10:0);
}

export function fusionPreservesRequirements(inputs,result,requirements,coveredNames){
  if(!result?.name)return false;
  const covers=new Set(coveredNames(result.name));
  return inputs.every(unit=>requirements.filter(req=>coveredNames(unit.name).includes(req.droidName)).every(req=>covers.has(req.droidName)&&!(isActiveKyber(req.variant)&&unit.variant!=='SCOURGE'&&result.variant==='SCOURGE')&&variantRank(result.variant)>=variantRank(unit.variant)&&(!rebirthVariantReady(unit.variant,req.variant)||rebirthVariantReady(result.variant,req.variant))));
}

// Reserve exact copies for a named recipe, not every spare with a matching name.
// The app supplies the canonical outcome resolver and current-cycle requirements.
export function planRebirthFusions({enabled=false,units=[],recipes=[],requirements=[],outcome,coveredNames,eligible=()=>true,canFuse=()=>true}){
  const reservations=new Map(),plans=[];
  if(!enabled||!requirements.length)return {reservations,plans};
  const candidates=[];
  for(const recipe of recipes){
    const covers=new Set(coveredNames(recipe.name));
    const uses=requirements.filter(req=>covers.has(req.droidName));
    if(!uses.length||units.some(unit=>unit.name===recipe.name))continue;
    // Another completed fusion can already perform this recipe's rebirth job.
    if(units.some(unit=>recipes.some(r=>r.name===unit.name)&&uses.every(req=>coveredNames(unit.name).includes(req.droidName)&&rebirthVariantReady(unit.variant,req.variant))))continue;
    const counts=new Map();
    for(const name of recipe.inputs)counts.set(name,(counts.get(name)||0)+1);
    if(recipe.inputs.length!==3)continue;
    const inputs=[],missing=[];
    for(const [name,count] of counts){
      const copies=units.filter(unit=>unit.name===name&&eligible(unit)).sort((a,b)=>Number(canFuse(b))-Number(canFuse(a))||variantRank(b.variant)-variantRank(a.variant)||Number(stored(b))-Number(stored(a))||copyKey(a).localeCompare(copyKey(b)));
      inputs.push(...copies.slice(0,count));
      if(copies.length<count)missing.push({name,count:count-copies.length});
    }
    if(!inputs.length)continue;
    inputs.sort((a,b)=>Number(b.variant==='SCOURGE')-Number(a.variant==='SCOURGE'));
    const result=inputs.length===3?outcome(inputs):null;
    // Do not turn a ready requirement (or its best upgrade candidate) into a
    // lower-quality result. Also preserve all identities each input represents.
    const safe=result?.kind==='recipe'&&result.name===recipe.name&&fusionPreservesRequirements(inputs,result,requirements,coveredNames);
    candidates.push({name:recipe.name,inputs,missing,uses,result,safe,ready:Boolean(safe&&inputs.every(canFuse)),distinct:new Set(uses.map(req=>req.droidName)).size,first:Math.min(...uses.map(req=>req.at))});
  }
  // Prefer recipes that combine several requirements, then fuller batches and
  // nearer uses. Competing recipes cannot hoard the same copy or rebirth job.
  candidates.sort((a,b)=>Number(b.ready)-Number(a.ready)||b.distinct-a.distinct||b.inputs.length-a.inputs.length||a.first-b.first||a.name.localeCompare(b.name));
  const covered=new Set();
  for(const plan of candidates){
    if(plan.inputs.some(unit=>reservations.has(copyKey(unit)))||plan.uses.every(req=>covered.has(req.droidName)))continue;
    plans.push(plan);
    for(const unit of plan.inputs)reservations.set(copyKey(unit),plan);
    for(const req of plan.uses)covered.add(req.droidName);
  }
  return {reservations,plans};
}
