import {rebirthVariantReady} from './droid-rules.js?v=2026-12-23-syndicate';
import {escapeHtml as esc} from './ui-text.js?v=2026-11-08-shared';

export function fusionShoppingList({recipes,requirements=[],units=[],owned=units,targets=null}){
 const wanted=targets===null?new Set(requirements.map(r=>r.droidName)):new Set(targets);
 const selected=recipes.filter(r=>wanted.has(r.name)).filter(r=>{
  const uses=requirements.filter(q=>q.droidName===r.name);
  return !owned.some(u=>u.name===r.name&&(uses.length?uses.every(q=>rebirthVariantReady(u.variant,q.variant)):true));
 });
 const parts=new Map();
 for(const recipe of selected)for(const name of recipe.inputs){
  if(!parts.has(name))parts.set(name,{name,total:0,results:new Map()});
  const part=parts.get(name);part.total++;part.results.set(recipe.name,(part.results.get(recipe.name)||0)+1);
 }
 return {selected,parts:[...parts.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(part=>{
  const have=units.filter(u=>u.name===part.name).reduce((sum,u)=>sum+Number(u.qty??1),0);
  return {...part,have,missing:Math.max(0,part.total-have),results:[...part.results].map(([name,qty])=>({name,qty}))};
 })};
}

export function mountFusionShopping(host,{recipes,requirements,units,owned=units,tracked,droids,picture}){
 host.innerHTML=`<section class="fusion-shopping"><div class="fusion-shopping-heading"><h2>Fusion ingredients</h2><label>Plan<select data-shopping-mode><option value="rebirth">Remaining rebirths</option><option value="tracked">Tracked fusions</option><option value="all">All recipes</option></select></label></div><p class="muted">One copy of each required fusion. Finished results can be reused for later rebirths. Counts use available ingredients at any quality; check the recipe planner for the required variants.</p><div data-shopping-results></div></section>`;
 const draw=()=>{
  const mode=host.querySelector('select').value;
  const result=fusionShoppingList({recipes,requirements,units,owned,targets:mode==='rebirth'?null:mode==='tracked'?[...tracked]:recipes.map(r=>r.name)});
  host.querySelector('[data-shopping-results]').innerHTML=result.parts.length?`<div class="fusion-shopping-scroll"><table><thead><tr><th>Ingredient</th><th>Total</th><th>Available</th><th>Missing</th><th>Builds into</th></tr></thead><tbody>${result.parts.map(p=>`<tr><th scope="row"><span class="fusion-shopping-droid">${picture(droids.find(d=>d.name===p.name),'DEFAULT')}${esc(p.name)}</span></th><td>${p.total}</td><td>${p.have}</td><td>${p.missing}</td><td>${p.results.map(r=>`${r.qty} for <a href="#/fusion-lab?target=${encodeURIComponent(r.name)}">${esc(r.name)}</a>`).join(', ')}</td></tr>`).join('')}</tbody></table></div>`:'<p>No missing fusion builds for this selection.</p>';
 };
 host.querySelector('select').onchange=draw;draw();
}
