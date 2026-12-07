const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('Stellar MPH stays reserved when Scourge cannot meet a future Purple requirement',async()=>{
 const {rebirthCandidateRank}=await import('../rebirth-fusion-plan.js');
 const reqs=[{droidName:'MPH',variant:'KYBER_PURPLE',at:46}];
 const units=[{name:'MPH',variant:'SCOURGE',source:0,unit:0,preferred:'BATTLE'},{name:'MPH',variant:'STELLAR',source:1,unit:0,preferred:'LOUNGE'}];
 const ctx=vm.createContext({rebirthCandidateRank,futureRequirements:()=>reqs,rebirthNames:n=>[n],expandedOwned:()=>[...units]});
 const src=fs.readFileSync('app.js','utf8'),ast=require('../tools/node_modules/acorn').parse(src,{ecmaVersion:'latest',sourceType:'module'});
 for(const name of ['rebirthProtectionRank','fusionRebirthProtectedKeys']){const n=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);vm.runInContext(src.slice(n.start,n.end),ctx);}
 assert.deepEqual([...vm.runInContext('fusionRebirthProtectedKeys()',ctx)],['1:0']);
 assert(rebirthCandidateRank('KYBER_PURPLE',reqs)>rebirthCandidateRank('KYBER_GREEN',reqs));
 assert(rebirthCandidateRank('SCOURGE',[{variant:'KYBER'}])>rebirthCandidateRank('STELLAR',[{variant:'KYBER'}]));
});
test('named fusion cannot remove the upgrade path into a required Kyber colour',async()=>{
 const {fusionPreservesRequirements}=await import('../rebirth-fusion-plan.js');
 const inputs=[{name:'MPH',variant:'STELLAR'}],requirements=[{droidName:'MPH',variant:'KYBER_PURPLE'}],covers=n=>n==='AX-L'?['AX-L','MPH','IG']:[n];
 assert.equal(fusionPreservesRequirements(inputs,{name:'AX-L',variant:'SCOURGE'},requirements,covers),false);
 assert.equal(fusionPreservesRequirements(inputs,{name:'AX-L',variant:'STELLAR'},requirements,covers),true);
 assert.equal(fusionPreservesRequirements(inputs,{name:'AX-L',variant:'KYBER_PURPLE'},requirements,covers),true);
});

test('active Kyber copies outrank dormant copies, including Green',async()=>{
 const {rebirthCandidateRank}=await import('../rebirth-fusion-plan.js');
 const variants=['KYBER','KYBER_GREEN','KYBER_BLUE','KYBER_PURPLE','KYBER_YELLOW'];
 for(let i=1;i<variants.length;i++)assert(rebirthCandidateRank(variants[i])>rebirthCandidateRank(variants[i-1]));
 const src=fs.readFileSync('app.js','utf8'),ast=require('../tools/node_modules/acorn').parse(src,{ecmaVersion:'latest',sourceType:'module'});
 const units=[{name:'PROTO-ROLLER',variant:'KYBER',source:0,unit:0},{name:'PROTO-ROLLER',variant:'KYBER_GREEN',source:1,unit:0}],reqs=[{droidName:'PROTO-ROLLER',variant:'KYBER',at:39}];
 const ctx=vm.createContext({rebirthCandidateRank,futureRequirements:()=>reqs,rebirthNames:n=>[n],expandedOwned:()=>units});
 for(const name of ['rebirthProtectionRank','fusionRebirthProtectedKeys']){const n=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);vm.runInContext(src.slice(n.start,n.end),ctx);}
 assert.deepEqual([...vm.runInContext('fusionRebirthProtectedKeys()',ctx)],['1:0']);
 units.reverse();assert.deepEqual([...vm.runInContext('fusionRebirthProtectedKeys()',ctx)],['1:0']);
});
