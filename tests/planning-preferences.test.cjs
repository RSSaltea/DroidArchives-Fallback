const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),src=require('./app-rule-source.cjs')();
const line=key=>src.split(/\r?\n/).find(s=>s.startsWith(key));
const fn=key=>{const start=src.indexOf('function '+key+'(');assert(start>=0,key);let depth=0,end=src.indexOf('{',start);for(;end<src.length;end++){if(src[end]==='{')depth++;if(src[end]==='}'&&!--depth)return src.slice(start,end+1);}};
const state={droids:JSON.parse(fs.readFileSync(path.join(root,'data/droids.json'))),fusion:JSON.parse(fs.readFileSync(path.join(root,'data/fusion.json'))),owned:[],droidex:[],novaUpgrades:{},rebirth:20,rebirths:{},cycle:0,superRebirthGoal:35};
const sb={state,console,...require('../fusion-inputs.js'),...require('../droid-rules.js'),...require('../syndicate-shop.js'),...require('../release-gate.js'),kyberIsReleased:()=>true,capacity:()=>1,rebirthGoal:()=>state.superRebirthGoal,futureRequirements:()=>state.requirements||[],rebirthTrackerStatus:(at,req)=>({selected:state.manualVariant,ready:state.manualReady})};vm.createContext(sb);
for(const name of ['novaLevelFor','CHIP_COSTS','ACTIVE_KYBER','ALL_VARIANTS','VARIANTS','OWNED_VARIANTS','baseVariant','variantRank','RARITY_LADDER','isIconic','isFusion','fusionDroid','fusionRecipes','fusionRecipeWants','fusionKey','fusionRecipeFor','variantStep','rarityStep','nextVariant','nextRarity','fusionPower','lowestVariant','droidRarity','droidIncomeAt','droidexGapFor','PRODUCTIVE_STATIONS'])vm.runInContext(line('const '+name+'=')||line('let '+name+'='),sb);
for(const name of ['fusionResultVariant','fusionRecipeSelection','normaliseFusionRebirthRanges','fusionKeepRuleActive','normaliseFusionKeepRules','fusionReservedForUpgrade','fusionUpgradeTarget','chipsToVariant','normaliseNotificationPreferences','normaliseFusionPreferences','notificationCyclePlan','notificationRecommendations','fusionOutcome','fusionCountFrom','fusionBestVariant','fusionQualitySteps','fusionRaritySteps','fusionSpendFrom','fusionBestFrom','fusionChainFromSpares','typicalIncomeFor','droidexEntry'])vm.runInContext(fn(name),sb);
const run=code=>vm.runInContext(code,sb);
const requirements=[{droidName:'R6',variant:'GALACTIC',at:22},{droidName:'KX',variant:'STELLAR',at:34},{droidName:'RIC',variant:'GALACTIC',at:30},{droidName:'R6',variant:'STELLAR',at:35}];
state.requirements=requirements;
assert.equal(run('notificationRecommendations().recommendations.length'),0,'zero free slots');
state.novaUpgrades['droidex-notifications']=1;
let m=run('notificationRecommendations()');assert.equal(m.recommendations[0].name,'R6');assert.equal(m.recommendations[0].variant,'GALACTIC');assert.equal(m.variantWatch,false);
state.novaUpgrades['variant-watch']=1;assert.equal(run('notificationRecommendations().variantWatch'),true);
state.notificationPreferences={priority:'rare'};m=run('notificationRecommendations()');assert.equal(m.recommendations[0].name,'KX','late Mythic beats nearer low-rarity droid');
state.notificationPreferences={priority:'furthest'};m=run('notificationRecommendations()');assert.equal(m.recommendations[0].name,'R6');assert.equal(m.recommendations[0].variant,'STELLAR');
state.novaUpgrades['droidex-notifications']=10;m=run('notificationRecommendations()');assert.equal(m.recommendations.filter(x=>x.name==='R6').length,1,'one slot per droid');
state.owned=[{name:'R6',variant:'STELLAR',qty:1,built:false}];assert(!run('notificationRecommendations().recommendations').some(x=>x.name==='R6'),'owned or building sufficient droid does not need another spawn');
state.owned=[{name:'R6',variant:'DEFAULT',qty:1}];state.notificationPreferences.ownedPolicy='missing';assert(!run('notificationRecommendations().recommendations').some(x=>x.name==='R6'));
state.notificationPreferences.ownedPolicy='upgrades';assert(run('notificationRecommendations().recommendations').some(x=>x.name==='R6'));
state.novaUpgrades['variant-watch']=0;assert(!run('notificationRecommendations().recommendations').some(x=>x.name==='R6'),'without Variant Watch an owned droid is never a new notification target');
state.novaUpgrades['variant-watch']=1;state.notificationPreferences={priority:'rare',includeUpgrades:true};
assert(!run('notificationRecommendations().recommendations').some(x=>x.name==='R6'),'legacy default migrates to missing-only');
state.notificationPreferences={priority:'rare',tracked:[{name:'KX',variant:'STELLAR'}]};state.novaUpgrades['droidex-notifications']=2;
m=run('notificationRecommendations()');assert.equal(m.availableSlots,1);assert.equal(m.recommendations.length,1);assert(!m.recommendations.some(x=>x.name==='KX'));
state.notificationPreferences.tracked.push({name:'MOUSE',variant:null});m=run('notificationRecommendations()');assert.equal(m.availableSlots,0);assert.equal(m.recommendations.length,0,'tracking outside the rebirth list uses a slot');
state.owned.push({name:'KX',variant:'STELLAR'});assert.equal(run('notificationRecommendations().tracked.length'),2,'obtaining a droid does not silently free a game notification slot');
state.novaUpgrades['droidex-notifications']=1;assert.equal(run('notificationRecommendations().recommendations.length'),0,'lowered capacity never yields negative or extra recommendations');
assert.equal(run("normaliseNotificationPreferences({tracked:[{name:'R6'},{name:'R6',variant:'GALACTIC'},null]}).tracked.length"),1);
state.notificationPreferences={priority:'rare'};
state.rebirthTracker={notUsingBase:true};state.manualReady=true;assert.equal(run('notificationRecommendations().recommendations.length'),0);state.rebirthTracker=null;
state.novaUpgrades['droidex-notifications']=100;assert.equal(run('notificationRecommendations().slots'),10);
assert.equal(run("normaliseNotificationPreferences({horizon:-3,priority:'bad'}).horizon"),1);
console.log('PASS: notification capacity, priorities, deduplication, upgrades, Variant Watch and manual tracker');

state.requirements=[{droidName:'LEP',variant:'STELLAR',at:35}];
state.notificationPreferences={priority:'rare',ownedPolicy:'upgrades'};
state.owned=[{name:'LEP',variant:'RAINBOW'}];
m=run('notificationRecommendations()');assert.equal(m.recommendations[0].variant,'STELLAR','existing profiles keep the final requirement as their target');
state.notificationPreferences.upgradeTarget='next';
const ladder=['DEFAULT','GOLD','DIAMOND','RAINBOW','BESKAR','GALACTIC','STELLAR'];
for(let i=0;i<ladder.length-1;i++){
  state.owned=[{name:'LEP',variant:ladder[i]}];m=run('notificationRecommendations()');
  assert.equal(m.recommendations[0].variant,ladder[i+1]);assert.equal(m.recommendations[0].requiredVariant,'STELLAR');
}
state.owned=[{name:'LEP',variant:'STELLAR'}];assert.equal(run('notificationRecommendations().recommendations.length'),0);
state.owned=[];m=run('notificationRecommendations()');assert.equal(m.recommendations[0].variant,'DEFAULT','any copy improves on owning none');assert.equal(m.recommendations[0].requiredVariant,'STELLAR');
state.notificationPreferences.upgradeTarget='required';assert.equal(run('notificationRecommendations().recommendations[0].variant'),'STELLAR','required mode still targets the rebirth requirement');
state.notificationPreferences.upgradeTarget='next';state.notificationPreferences.ownedPolicy='missing';assert.equal(run('notificationRecommendations().recommendations[0].variant'),'STELLAR','disabled upgrade setting does not affect missing-only mode');
state.notificationPreferences.ownedPolicy='upgrades';state.novaUpgrades['variant-watch']=0;assert.equal(run('notificationRecommendations().recommendations[0].variant'),'STELLAR','disabled upgrade setting requires Variant Watch');state.novaUpgrades['variant-watch']=1;
state.owned=[{name:'LEP',variant:'GOLD'},{name:'LEP',variant:'RAINBOW',built:false}];
assert.equal(run('notificationRecommendations().recommendations[0].variant'),'BESKAR','use the strongest owned copy, including builds');
state.notificationPreferences.tracked=[{name:'LEP',variant:'BESKAR'}];state.owned=[{name:'LEP',variant:'BESKAR'}];
m=run('notificationRecommendations()');assert.equal(m.tracked[0].variant,'BESKAR','recorded game threshold must not silently change');assert.equal(m.eligible[0].variant,'GALACTIC');
state.novaUpgrades['variant-watch']=0;assert.equal(run('notificationRecommendations().eligible.length'),0);
state.novaUpgrades['variant-watch']=1;state.notificationPreferences.tracked=[];state.rebirthTracker={notUsingBase:true};state.manualReady=false;state.manualVariant='RAINBOW';state.owned=[];
assert.equal(run('notificationRecommendations().recommendations[0].variant'),'BESKAR','manual tracker ownership supports intermediate upgrades');state.rebirthTracker=null;
assert.equal(run("normaliseNotificationPreferences({upgradeTarget:'invalid'}).upgradeTarget"),'required');
console.log('PASS: intermediate upgrade thresholds, final requirements, best owned copies, manual ownership and unchanged tracked records');

state.owned=[];state.rebirth=0;state.cycle=0;
state.notificationPreferences={startRebirth:11,priority:'next',horizon:3};
state.requirements=[{droidName:'R6',variant:'GOLD',at:10},{droidName:'KX',variant:'BESKAR',at:11},{droidName:'LEP',variant:'STELLAR',at:13},{droidName:'RIC',variant:'GALACTIC',at:14}];
m=run('notificationRecommendations()');assert.deepEqual(Array.from(m.eligible,x=>x.name),['KX','LEP'],'start is inclusive and horizon begins there');
state.notificationPreferences.priority='rare';assert.equal(run('notificationRecommendations().eligible.length'),3);
state.rebirth=11;assert(!run('notificationRecommendations().eligible').some(x=>x.name==='KX'),'completed rebirths stay excluded');
state.rebirths={0:[],1:[{to:10,requiredDroids:[{droidName:'R6',variant:'GOLD'}]},{to:11,requiredDroids:[{droidName:'KX',variant:'BESKAR'},{droidName:'LEP',variant:'STELLAR'}]},{to:20,requiredDroids:[{droidName:'RIC',variant:'GALACTIC'}]}]};
state.notificationPreferences={startRebirth:11,cycles:'next',priority:'rare',upgradeTarget:'next'};state.rebirth=34;
state.owned=[{name:'KX',variant:'STELLAR'},{name:'LEP',variant:'RAINBOW'}];state.rebirthTracker={notUsingBase:true};state.manualReady=true;
const before=JSON.stringify(state.owned);m=run('notificationRecommendations()');
assert.equal(m.eligible.length,3,'current ownership and manual readiness cannot cover next cycle');assert(m.eligible.every(x=>x.nextCycleOnly));
assert.equal(m.eligible.find(x=>x.name==='LEP').variant,'STELLAR','next-cycle target does not assume current lower copy survives');
assert.equal(JSON.stringify(state.owned),before,'planning does not alter inventory');
state.novaUpgrades['variant-watch']=0;assert.equal(run('notificationRecommendations().eligible.length'),3,'droid-only notifications can prepare next cycle');
state.notificationPreferences.tracked=[{name:'KX',variant:null}];state.novaUpgrades['droidex-notifications']=2;
m=run('notificationRecommendations()');assert.equal(m.availableSlots,1);assert.equal(m.recommendations.length,1);assert(!m.recommendations.some(x=>x.name==='KX'));
state.rebirthTracker=null;state.notificationPreferences={startRebirth:11,cycles:'both',priority:'rare'};state.rebirth=20;
state.requirements=[{droidName:'R6',variant:'GALACTIC',at:22},{droidName:'RIC',variant:'GALACTIC',at:30}];
m=run('notificationRecommendations()');assert(m.recommendations.every(x=>!x.nextCycleOnly),'current-cycle needs have priority');assert.equal(m.eligible.filter(x=>x.name==='RIC').length,1,'same droid across cycles uses one notification');
assert.equal(m.eligible.find(x=>x.name==='RIC').needs.length,2);
state.superRebirthGoal=12;assert(!run('notificationRecommendations().eligible').some(x=>x.name==='RIC'),'goal applies to both cycles');state.superRebirthGoal=35;
state.cycle=1;state.notificationPreferences.cycles='next';state.rebirths[0]=state.rebirths[1];m=run('notificationRecommendations()');assert.equal(m.cyclePlan.nextCycle,0,'wraps after final configured cycle');assert(m.eligible.every(x=>x.needs.every(n=>n.cycle===0)));
state.rebirths={1:[]};assert.equal(run('notificationRecommendations().eligible.length'),0,'do not invent unavailable next-cycle data');
assert.equal(run("normaliseNotificationPreferences({startRebirth:99,cycles:'bad'}).startRebirth"),sb.redKyberReleased()?55:50);assert.equal(run("normaliseNotificationPreferences({startRebirth:0,cycles:'bad'}).cycles"),'current');
const cycleFiles=JSON.parse(fs.readFileSync(path.join(root,'data/rebirth-cycles/index.json'))).cycles;
state.rebirths=Object.fromEntries(cycleFiles.map((file,i)=>[i,JSON.parse(fs.readFileSync(path.join(root,'data/rebirth-cycles',file)))]));
state.cycle=0;state.notificationPreferences={cycles:'next',priority:'rare',startRebirth:11};state.novaUpgrades['droidex-notifications']=10;
state.owned=state.droids.map(d=>({name:d.name,variant:'STELLAR'}));m=run('notificationRecommendations()');
assert.equal(m.recommendations.length,10,'can use all ten slots for the next real cycle even with a complete Base');assert(m.recommendations.every(x=>x.needs.every(n=>n.cycle===1&&n.at>=11)));
state.cycle=cycleFiles.length-1;assert.equal(run('notificationRecommendations().cyclePlan.nextCycle'),0,'real last cycle wraps to Cycle 1');
state.cycle=0;state.rebirths={};state.rebirthTracker=null;
console.log('PASS: inclusive rebirth start, cycle selection, future ownership, shared capacity, deduplication, goal limits and cycle wrap');

// Automatic rebirth alerts free recommendation space, but only the player can
// remove a real game notification. Keep counting it until they unmark it.
const beforeAlertTests=JSON.parse(JSON.stringify(state));
state.cycle=0;state.rebirth=20;state.owned=[];state.rebirthTracker=null;
state.novaUpgrades={'droidex-notifications':2,'rebirth-droid-alert':1,'variant-watch':1};
state.rebirths={0:[{to:21,requiredDroids:[{droidName:'R6',variant:'GOLD'}]},{to:22,requiredDroids:[{droidName:'KX',variant:'GOLD'}]}],1:[{to:11,requiredDroids:[{droidName:'R6',variant:'STELLAR'},{droidName:'LEP',variant:'GOLD'}]}]};
state.requirements=[{droidName:'R6',variant:'GOLD',at:21},{droidName:'KX',variant:'GOLD',at:22},{droidName:'R6',variant:'STELLAR',at:30}];
state.notificationPreferences={cycles:'both',priority:'rare',startRebirth:11,tracked:[{name:'R6',variant:'STELLAR'}]};
const alertTrackedBefore=JSON.stringify(state.notificationPreferences.tracked);
m=run('notificationRecommendations()');
assert(!m.eligible.some(x=>x.name==='R6'),'current alert excludes the name even when needed again later or next cycle');
assert.deepEqual(Array.from(m.redundantTracked,x=>x.name),['R6']);
assert.equal(m.availableSlots,1,'a removal suggestion does not pretend the game slot is free');
assert.equal(JSON.stringify(state.notificationPreferences.tracked),alertTrackedBefore);
state.notificationPreferences.cycles='next';state.notificationPreferences.startRebirth=11;
assert(!run('notificationRecommendations().eligible').some(x=>x.name==='R6'),'next-cycle-only planning still respects the current alert');
state.novaUpgrades['rebirth-droid-alert']=0;
m=run('notificationRecommendations()');assert(m.eligible.some(x=>x.name==='R6'));assert.equal(m.redundantTracked.length,0);
state.novaUpgrades['rebirth-droid-alert']=1;state.notificationPreferences.cycles='both';state.notificationPreferences.startRebirth=25;
assert.equal(run('notificationRecommendations().redundantTracked.length'),1,'range settings do not change which rebirth the alert covers');
state.rebirth=21;state.notificationPreferences.startRebirth=11;
m=run('notificationRecommendations()');assert(m.eligible.some(x=>x.name==='R6'),'advancing rebirth restores later R6 recommendations');assert(!m.eligible.some(x=>x.name==='KX'));assert.equal(m.redundantTracked.length,0);
state.rebirth=35;assert.equal(run('notificationRecommendations().redundantTracked.length'),0,'no phantom alert after the last rebirth');
Object.assign(state,beforeAlertTests);
console.log('PASS: rebirth alert exclusions, duplicate future needs, tracked removal suggestions, honest slot counts and rebirth changes');

// A tracked droid you now own for the current cycle is flagged for removal, with
// the next recommendation offered in its place. Next-cycle needs still count.
const beforeOwnedTests=JSON.parse(JSON.stringify(state));
state.cycle=0;state.rebirth=20;state.rebirthTracker=null;state.rebirths={};
state.novaUpgrades={'droidex-notifications':1,'variant-watch':1};
state.requirements=[{droidName:'R6',variant:'GOLD',at:21},{droidName:'KX',variant:'GOLD',at:22}];
state.notificationPreferences={priority:'next',horizon:5,tracked:[{name:'R6',variant:'GOLD'}]};
state.owned=[{name:'R6',variant:'DIAMOND'}];
m=run('notificationRecommendations()');
assert.deepEqual(Array.from(m.ownedTracked,x=>x.name),['R6'],'owning the tracked droid flags it for removal');
assert.deepEqual(Array.from(m.replacements,x=>x.name),['KX'],'the next droid is offered in its place');
assert.equal(m.availableSlots,0,'the game slot is not free until it is unmarked');
state.owned=[{name:'R6',variant:'DEFAULT'}];state.notificationPreferences.ownedPolicy='upgrades';
m=run('notificationRecommendations()');assert.equal(m.ownedTracked.length,0,'a lower copy still needs the upgrade notification');assert.equal(m.replacements.length,0);
state.rebirths={1:[{to:11,requiredDroids:[{droidName:'R6',variant:'GOLD'}]}]};state.requirements=[];
state.notificationPreferences={cycles:'next',priority:'rare',startRebirth:11,tracked:[{name:'R6',variant:'GOLD'}]};state.owned=[{name:'R6',variant:'STELLAR'}];
m=run('notificationRecommendations()');assert.equal(m.ownedTracked.length,0,'current ownership does not cover next cycle');
// An owned copy within the chip limit is recommended as an upgrade instead of a notification.
state.rebirths={};state.requirements=[{droidName:'R6',variant:'DIAMOND',at:21},{droidName:'KX',variant:'GOLD',at:22}];state.owned=[{name:'R6',variant:'GOLD'}];
const r6Chips=run("chipsToVariant(state.droids.find(d=>d.name==='R6'),'GOLD','DIAMOND')");assert(r6Chips>0);
state.notificationPreferences={priority:'next',horizon:5,ownedPolicy:'upgrades',upgradeChipLimit:r6Chips,tracked:[{name:'R6',variant:'DIAMOND'}]};
m=run('notificationRecommendations()');
assert.deepEqual(Array.from(m.upgrades,x=>[x.name,x.have,x.variant,x.chips]),[['R6','GOLD','DIAMOND',r6Chips]],'a limit equal to the cost recommends the upgrade');
assert(!m.eligible.some(x=>x.name==='R6'),'the upgrade replaces the notification recommendation');assert.deepEqual(Array.from(m.ownedTracked,x=>x.name),['R6']);
state.notificationPreferences.upgradeChipLimit=r6Chips-1;m=run('notificationRecommendations()');
assert.equal(m.upgrades.length,0,'above the limit keeps the notification');assert(m.eligible.some(x=>x.name==='R6'));
assert.equal(run("normaliseNotificationPreferences({upgradeChipLimit:''}).upgradeChipLimit"),null,'blank turns the limit off');
assert.equal(run("normaliseNotificationPreferences({upgradeChipLimit:'-5'}).upgradeChipLimit"),null);
assert.equal(run("normaliseNotificationPreferences({upgradeChipLimit:'0'}).upgradeChipLimit"),0);
assert.equal(run("normaliseNotificationPreferences({rangeFromTop:true}).rangeFromTop"),true);
// A tracked droid with no need left in range is flagged; so is next-cycle-only
// tracking while a current-cycle droid is still waiting for a slot.
state.rebirths={0:[{to:12,requiredDroids:[{droidName:'R6',variant:'GOLD'}]}]};state.owned=[];state.requirements=[{droidName:'KX',variant:'GOLD',at:22}];
state.notificationPreferences={priority:'next',horizon:5,tracked:[{name:'R6',variant:null}]};
m=run('notificationRecommendations()');
assert.deepEqual(Array.from(m.staleTracked,x=>x.name),['R6'],'no remaining need flags the notification');assert.deepEqual(Array.from(m.replacements,x=>x.name),['KX']);
state.notificationPreferences.tracked=[{name:'LEP',variant:null}];
assert.equal(run('notificationRecommendations().staleTracked.length'),0,'a droid tracked by hand for no rebirth is left alone');
state.rebirths[0].push({to:34,requiredDroids:[{droidName:'R6',variant:'GOLD'}]});state.notificationPreferences.tracked=[{name:'R6',variant:null}];
assert.equal(run('notificationRecommendations().staleTracked.length'),0,'a later rebirth outside the range still needs it');
state.rebirths[0].pop();
state.novaUpgrades['droidex-notifications']=2;
state.rebirths={0:[],1:[{to:11,requiredDroids:[{droidName:'R6',variant:'GOLD'},{droidName:'LEP',variant:'GOLD'}]}]};
state.requirements=[{droidName:'KX',variant:'GOLD',at:22}];
state.notificationPreferences={cycles:'both',priority:'next',horizon:5,startRebirth:11,tracked:[{name:'R6',variant:null},{name:'LEP',variant:null}]};
m=run('notificationRecommendations()');
assert.equal(m.staleTracked.length,0);assert.equal(m.deferredTracked.length,1,'one waiting current-cycle droid displaces one next-cycle notification');
assert.deepEqual(Array.from(m.replacements,x=>x.name),['KX']);assert.equal(m.availableSlots,0);
state.requirements=[];m=run('notificationRecommendations()');assert.equal(m.deferredTracked.length,0,'next-cycle tracking stays when nothing current is waiting');
state.notificationPreferences.tracked=[{name:'R6',variant:null}];state.requirements=[{droidName:'KX',variant:'GOLD',at:22}];
m=run('notificationRecommendations()');assert.equal(m.deferredTracked.length,0,'a free slot takes the current-cycle droid instead');
Object.assign(state,beforeOwnedTests);
console.log('PASS: owned tracked droids flagged for removal with replacements, upgrades and next cycle kept');

state.owned=[];
const batch=(name,count=3,variant='GALACTIC')=>({name,qty:count,variant});
function chain(rows,settings){state.fusionPreferences=settings;sb.rows=rows;return run('fusionChainFromSpares(rows,[])');}
let steps=chain([batch('MECHA-DROID')],{});assert.equal(steps[0].kind,'quality');assert.equal(steps[0].out.variant,'STELLAR');
steps=chain([batch('MECHA-DROID')],{goal:'rarity'});assert.equal(steps.length,0,'cannot relabel three identical droids as a rarity upgrade');
steps=chain([batch('MECHA-DROID'),batch('BB9',2),batch('CYCLO-GRAV',1)],{goal:'rarity'});assert.equal(steps.length,2,'mix all six Legendaries into two Mythic rolls');assert(steps.every(s=>s.kind==='rarity'&&s.rarity==='MYTHIC'&&s.variant==='GALACTIC'));
for(const step of steps){sb.inputs=step.spend.flatMap(p=>Array.from({length:p.count},()=>({name:p.name,variant:p.variant})));assert.equal(run('fusionOutcome(inputs).kind'),'rarity');assert.equal(run('fusionOutcome(inputs).rarity'),'MYTHIC');}
steps=chain([batch('MECHA-DROID'),batch('BB9',2)],{goal:'variant'});assert(steps.every(s=>s.kind==='quality'));
steps=chain([batch('KX',2,'DIAMOND'),batch('RIC',1,'DIAMOND')],{mythics:'reroll'});assert.equal(steps.length,1);assert.equal(steps[0].rarity,'MYTHIC');assert.equal(steps[0].variant,'RAINBOW');assert.equal(steps[0].out,null);
assert.equal(chain([batch('KX',3,'DIAMOND')],{mythics:'reroll'}).length,0,'same-name lower variants are not rerolls');
assert.equal(chain([batch('KX',3,'KYBER')],{mythics:'reroll'})[0].rarity,'MYTHIC');
assert.equal(chain([batch('KX',3,'KYBER')],{mythics:'off'}).length,0);
assert.equal(chain([batch('KX',1),batch('IG',1),batch('RIC',1)],{mythics:'reroll'}).length,0,'known RIV-3T recipe cannot masquerade as a random reroll');
steps=chain([batch('KX',1),batch('IG',1),batch('RIC',1),batch('LOADLIFTER',1)],{mythics:'reroll'});assert(steps.length>0,'alternative triple bypasses named recipe');
const counts=new Map();for(const step of steps)for(const part of step.spend)counts.set(part.name,(counts.get(part.name)||0)+part.count);assert([...counts.values()].every(n=>n===1),'no repeated spend');
console.log('PASS: exact fusion batches, rarity versus variant goals, Mythic rerolls, recipe collisions and stock consumption');

// An already-collected result below every earner still advances fusion goals.
state.droidex=[{name:'KX',variant:'STELLAR'},{name:'MECHA-DROID',variant:'STELLAR'}];
for(const [name,settings] of [['KX',{mythics:'variant'}],['MECHA-DROID',{goal:'balanced'}]]){
 state.fusionPreferences=settings;sb.stock=new Map([[name,new Map([['GALACTIC',3]])]]);
 assert.equal(run('fusionBestFrom(stock,Number.MAX_VALUE,new Map(),null).out.variant'),'STELLAR');
}
const kybers=[batch('SEN-TRI',1,'KYBER_GREEN'),batch('GUNRUNNER',1,'KYBER_BLUE'),batch('OPTI-POD',1,'KYBER_PURPLE')];
steps=chain(kybers,{goal:'rarity'});
assert.equal(steps.length,1);assert.equal(steps[0].rarity,'LEGENDARY');assert.equal(steps[0].variant,'KYBER_BLUE');
assert.deepEqual(Array.from(steps[0].spend,p=>p.variant).sort(),['KYBER_BLUE','KYBER_GREEN','KYBER_PURPLE']);
assert.equal(chain(kybers,{goal:'variant'}).length,0,'a rarity roll cannot satisfy same-droid variant preference');
steps=chain([batch('SEN-TRI',3,'KYBER_GREEN')],{goal:'variant'});
assert.equal(steps[0].out.name,'SEN-TRI');assert.equal(steps[0].out.variant,'KYBER_BLUE');
assert.equal(chain([batch('SEN-TRI',3,'KYBER_BLUE')],{goal:'variant'})[0].out.variant,'KYBER_PURPLE');
const highestColour=sb.ACTIVE_KYBER.at(-1);
assert.equal(chain([batch('SEN-TRI',3,highestColour)],{goal:'rarity'})[0].variant,highestColour);
const greenMythics=[batch('KX',2,'KYBER_GREEN'),batch('CYCLENS',1,'KYBER_GREEN')];
assert.equal(chain(greenMythics,{mythics:'variant'})[0].variant,'KYBER_BLUE','matching Green Mythics advance to a random Blue Mythic');
assert.equal(chain(greenMythics,{mythics:'reroll'}).length,1,'explicit Mythic rerolls still permit Green');
steps=chain([batch('SEN-TRI',1,'KYBER'),batch('GUNRUNNER',1,'KYBER_GREEN'),batch('OPTI-POD',1,'KYBER_BLUE')],{goal:'rarity'});
assert.equal(steps[0].variant,'KYBER_GREEN','dormant colour ID is minus one');
console.log('PASS: zero-income fusion goals, Kyber colour upgrades, mixed colours and exact input consumption');

// Mythic rarity is capped: the mined rarity-average fallback raises the variant.
for(const [from,to] of [['DEFAULT','GOLD'],['GOLD','DIAMOND'],['DIAMOND','RAINBOW'],['RAINBOW','BESKAR'],['BESKAR','GALACTIC'],['GALACTIC','STELLAR'],['STELLAR','KYBER'],...sb.ACTIVE_KYBER.slice(1).map((colour,i)=>[sb.ACTIVE_KYBER[i],colour])]){
 const inputs=[batch('RIC',2,from),batch('CYCLENS',1,from)];
 const result=chain(inputs,{goal:'rarity',mythics:'variant'});
 assert.equal(result.length,1,from);assert.equal(result[0].variant,to);assert.equal(result[0].rarity,'MYTHIC');assert.equal(result[0].out,null,'random identity must not be promised');assert.equal(result[0].variantUpgrade,true);
 assert.equal(chain(inputs,{mythics:'off'}).length,0);
 sb.inputs=inputs.flatMap(p=>Array.from({length:p.qty},()=>({name:p.name,variant:p.variant})));
 assert.equal(run('fusionOutcome(inputs).variant'),to,'table preview and planner agree');
}
assert.equal(chain([batch('RIC',2,highestColour),batch('CYCLENS',1,highestColour)],{mythics:'reroll'}).length,0,'The top Kyber colour cannot upgrade any further at Mythic');
assert.equal(chain([batch('RIC',2,'KYBER_BLUE'),batch('CYCLENS',1,'KYBER_GREEN')],{mythics:'reroll'}).length,0,'mixed Mythic colours cannot use the matching-colour fallback');
console.log('PASS: random Mythic variant upgrades, exact Galactic RIC/CYCLENS regression, preference eligibility and capped colours');

// Exact upgrade reservations take precedence over broad keep rules and goals.
state.fusionKeepRules=[{rarity:'MYTHIC',variant:'BESKAR'},{name:'SNOW MOUSE',variant:'STELLAR',upgradeOnly:true}];
assert.equal(run('normaliseFusionKeepRules(state.fusionKeepRules)[1].upgradeOnly'),true);
const mice=n=>batch('SNOW MOUSE',n,'STELLAR');
steps=chain([mice(2),batch('RIC',1,'STELLAR')],{mythics:'variant'});
assert.equal(steps.length,0,'two reserved mice cannot enter a mixed Mythic batch');
steps=chain([mice(3),batch('RIC',2,'KYBER')],{mythics:'reroll'});
assert.equal(steps.length,1,'the named upgrade result is retained, not rerolled');
assert.equal(steps[0].out.name,'SNOW MOUSE');assert.equal(steps[0].out.variant,'KYBER');
assert.equal(chain([mice(3)],{mythics:'off'}).length,0,'explicit Mythic off still applies');
steps=chain([mice(2),batch('RIC',2,'STELLAR'),batch('CYCLENS',1,'STELLAR')],{mythics:'variant'});
assert.equal(steps.length,1);assert(steps[0].spend.every(p=>p.name!=='SNOW MOUSE'),'other legal fusions remain available');
state.fusionKeepRules=[];
assert.equal(chain([mice(2),batch('RIC',1,'STELLAR')],{mythics:'variant'}).length,1,'removing rule restores mixed fusions');
state.fusionKeepRules=[{name:'SNOW MOUSE',variant:'STELLAR'}];
assert.equal(chain([mice(2),batch('RIC',1,'STELLAR')],{mythics:'variant'}).length,1,'legacy keep rules retain their any-fusion meaning');
state.fusionKeepRules=[{name:'KX',variant:'GALACTIC',upgradeOnly:true}];
assert.equal(chain([batch('KX',1),batch('IG',1),batch('RIC',1)],{mythics:'variant',recipes:true}).length,0,'reserved copies cannot enter named recipes');
state.fusionKeepRules=[{name:'SEN-TRI',variant:'KYBER_GREEN',upgradeOnly:true}];
assert.equal(chain([batch('SEN-TRI',2,'KYBER_GREEN'),batch('GUNRUNNER',1,'KYBER_GREEN')],{goal:'rarity'}).length,0);
assert.equal(chain([batch('SEN-TRI',3,'KYBER_GREEN')],{goal:'rarity'})[0].out.variant,'KYBER_BLUE','specific upgrade overrides general rarity goal');
assert.equal(run("fusionUpgradeTarget('KYBER')"),null);assert.equal(run("fusionUpgradeTarget('KYBER_PURPLE')"),'KYBER_YELLOW');assert.equal(run(`fusionUpgradeTarget('${highestColour}')`),null);
console.log('PASS: exact upgrade reserves, overlapping rules, named recipes, next-variant results, preference precedence and removal');

// October 31 export: named recipes precede Kyber rules; Scourge has Stellar power.
for(const variant of ['KYBER_PURPLE','SCOURGE']){
 sb.inputs=['B2 HEAVY','ARG','ARG'].map(name=>({name,variant}));
 assert.equal(run('fusionOutcome(inputs).name'),'ARM-CORE');
 assert.equal(run('fusionOutcome(inputs).variant'),variant);
 sb.recipe=state.fusion.recipes.find(r=>r.name==='ARM-CORE');
 sb.stock=new Map([['B2 HEAVY',new Map([[variant,1]])],['ARG',new Map([[variant,2]])]]);
 assert.equal(run('fusionRecipeSelection(recipe,stock).variant'),variant);
}
sb.inputs=[{name:'B2 HEAVY',variant:'SCOURGE'},{name:'ARG',variant:'STELLAR'},{name:'ARG',variant:'KYBER_PURPLE'}];
assert.equal(run('fusionOutcome(inputs).variant'),'SCOURGE');
sb.inputs.reverse();assert.equal(run('fusionOutcome(inputs).variant'),'STELLAR');
sb.inputs=[{name:'B2 HEAVY',variant:'KYBER_PURPLE'},{name:'ARG',variant:'KYBER_GREEN'},{name:'ARG',variant:'KYBER_BLUE'}];
assert.equal(run('fusionOutcome(inputs).variant'),'KYBER_BLUE');
sb.inputs=Array(3).fill({name:'GONK',variant:'SCOURGE'});
assert.equal(run('fusionOutcome(inputs).kind'),'rarity');assert.equal(run('fusionOutcome(inputs).variant'),'SCOURGE');
console.log('Named Kyber recipes and Scourge fusion regressions passed.');
