// Legacy declaration-level tests read the production declarations from both sources.
// New feature tests should import the public modules directly instead.
const fs=require('node:fs'),path=require('node:path');
module.exports=()=>{
 const rules=require('../droid-rules.js');
 const source=fs.readFileSync(path.join(__dirname,'../droid-rules.js'),'utf8').replace(/^export /gm,'');
 // Legacy VM tests take snapshots of individual declarations, including live rule lists.
 return fs.readFileSync(path.join(__dirname,'../app.js'),'utf8')+'\n'+source.replace(/^let (KYBER_COLOURS,.*);$/m,
   (_,names)=>names.split(',').map(name=>'const '+name+'='+JSON.stringify(rules[name])+';').join('\n'));
};

// Reservation helpers now participate in every placement pass, including profiles
// with no future rebirths or fusion preferences. Use the application's defaults.
module.exports.installPlacementRules=(ctx,fn)=>{
 const vm=require('node:vm');
 ctx.rebirthCandidateRank=require('../rebirth-fusion-plan.js').rebirthCandidateRank;
 ctx.futureRequirements??=()=>[];
 for(const name of ['normaliseFusionPreferences','normaliseFusionRebirthRanges','fusionKeepRuleActive','rebirthFusionPlan','rebirthProtectionRank'])
  vm.runInContext(fn(name),ctx);
};
