import { TRAITS, traitEligible } from './traits.js?v=2026-12-23-syndicate';
const tiers=['Default','Gold','Diamond','Rainbow'];
export function traitRollPool(droid,current=null){
  const groups=tiers.map(tier=>TRAITS.filter(t=>traitEligible(t,droid)&&Object.hasOwn(t.values,tier)&&!(t.id===current?.id&&tier===current?.tier)).map(t=>({id:t.id,tier}))).filter(g=>g.length);
  return groups.flatMap(g=>g.map(t=>({...t,probability:1/groups.length/g.length})));
}
// Absorbing-state calculation: every unsuccessful roll becomes the next
// excluded combination. A fixed geometric probability would be inaccurate.
export function rerollEstimate(droid,current,target,attempts=10){
  const exclusive=TRAITS.find(t=>t.exclusive_droids?.length&&traitEligible(t,droid));
  const pity=exclusive?{id:exclusive.id,tier:Object.keys(exclusive.values)[0],probability:1}:null;
  const rollsDone=current?Math.max(0,current.rerolls||0)+1:0;
  const key=t=>`${t.id}:${t.tier}`,hit=t=>t.id===target.id&&t.tier===target.tier;
  if(current&&hit(current))return {already:true,nextChance:0,expectedRolls:0,expectedNova:0,chance:1};
  const all=traitRollPool(droid);
  const nextPool=pity&&rollsDone+1>=60?[pity]:traitRollPool(droid,current);
  if(!all.some(hit))return null;
  let dist=new Map([[current?key(current):'none',1]]),expectedRolls=0,expectedNova=0,chance=0;
  const states=new Map(all.map(t=>[key(t),t]));if(current)states.set(key(current),current);
  const transitions=new Map([...states].map(([k,t])=>[k,traitRollPool(droid,t)]));transitions.set('none',all);
  const base={COMMON:2,RARE:4,EPIC:6,LEGENDARY:8,MYTHIC:10,ICONIC:200}[droid.rarity];
  for(let n=1;n<=4000;n++){
    const remaining=[...dist.values()].reduce((a,b)=>a+b,0);
    if(remaining<1e-12){if(n<=attempts)chance=1;break;}
    expectedRolls+=remaining;
    expectedNova+=remaining*(droid.rarity==='ICONIC'?200:(droid.variants?.[droid.variant||'DEFAULT']?.cost||0)*(current||n>1?1.25**((current?.rerolls||0)+n-1):3));
    if(pity&&rollsDone+n>=60&&!hit(pity)){return {nextChance:nextPool.filter(hit).reduce((s,t)=>s+t.probability,0),expectedRolls:Infinity,expectedNova:Infinity,chance:attempts<n?chance:1-remaining,pityBlocked:true};}
    const next=new Map();
    for(const [k,mass] of dist)for(const t of pity&&rollsDone+n>=60?[pity]:transitions.get(k)||[]){if(hit(t))continue;const id=key(t);next.set(id,(next.get(id)||0)+mass*t.probability);}
    dist=next;
    if(n===attempts)chance=1-[...dist.values()].reduce((a,b)=>a+b,0);
  }
  return {nextChance:nextPool.filter(hit).reduce((s,t)=>s+t.probability,0),expectedRolls,expectedNova,chance};
}
export const ICONIC_TRAIT_ADVICE=[
 ['BOSS B9',28,'Syndicate Tokens while working','With Family Business, Boss B9 doubles Syndicate Tokens from completed contracts while working, leaving a companion seat free.'],
 ['B2EMO',27,'Upgrade Chips from scrap','Salvage Burst awards 5 Upgrade Chips per full scrap repair while equipped. Compare Scrap Specialist if your priority is the highest credit payout.'],
 ['B1 MERCENARY',29,'Kyber Crystals while working','With On Retainer, B1 Mercenary doubles Kyber Crystal rewards from a work slot, leaving a companion seat free.'],
  ['SCOURGE PRIME',26,'Hive Mind income','Hive Mind Master adds five effective Hive Mind members while working or in a Protocol slot. A credit Protocol slot also links eligible regional droids.'],
  ['CB-23',24,'Mission rewards','Hyperdrive triples the chip and Nova amounts in its mission reward pool. Use an Astromech mission slot.'],
  ['R2-D2',19,'Mission crates','Recommended for your mission team: station R2-D2 in a mission slot to give other one-crate missions a 50% chance of two crates. R2-D2 keeps its usual two crates; the highest active chance applies without stacking.'],
  ['D-O',17,'Fusion','Fusion Master activates its companion perk while working, freeing a Companion slot.'],
  ['BB-8',21,'Upgrade chips','Upgrade Chip Master activates its companion perk while working, freeing a Companion slot.'],
  ['C-3PO',20,'Selling droids','Droid Sell Master activates its companion perk while working.'],
  ['DJ R-3X',22,'World missions','World Mission Master activates its companion perk while working.'],
  ['CHOPPER',18,'Critical hits','Crit Expert guarantees the first extra crit after a successful crit, and adds one Multi Crit level, while equipped as a companion.'],
  ['WG-22',23,'Flawless builds','Flawless Duplicator rewards a blueprint on a flawless build while equipped.'],
  ['MISTER BONES',15,'Combat','Lifesteal restores 20% of maximum health per kill while equipped.'],
  ['IG-11 MARSHAL',16,'Blueprint protection','Blueprint Protector is a utility choice while equipped.']
];

// Initial reveal and rerolls on this particular droid, not account-wide rolls.
export const iconicTraitPrice=current=>Math.max(0,3000-50*Math.min(60,current?1+Math.max(0,Math.floor(Number(current.rerolls)||0)):0));
