const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const droids=require('../data/droids.json'),event=require('../data/events/kyber-red.json');
const {RED_KYBER_RELEASE_AT,redKyberReleased}=require('../release-gate.js');
const {TRAITS,companionPerkActive,normaliseTrait}=require('../traits.js');
const rules=require('../droid-rules.js');

test('Boss B9 and B1 Mercenary have distinct exclusive work traits and companion perks',()=>{
 const boss=droids.find(d=>d.name==='BOSS B9');
 assert.equal(boss.rarity,'ICONIC');assert.equal(boss.type,'ASTROMECH');
 assert.equal(boss.special.incomePercent,.15);assert.equal(boss.special.maxQuantity,1);
 assert.deepEqual(Object.keys(boss.variants),['DEFAULT']);assert.match(boss.acquisition.description,/level 40/);
 for(const [name,id,label,reward] of [['BOSS B9',28,'Family Business',/Syndicate Tokens/],['B1 MERCENARY',29,'On Retainer',/Kyber Crystal/]]){
  const d=droids.find(d=>d.name===name),trait=TRAITS.find(t=>t.id===id);
  assert.equal(trait.name,label);assert.match(trait.effect,reward);assert.match(d.special.passive,reward);
  assert.equal(rules.ICONIC_EFFECTS[name],d.special.passive);assert(fs.existsSync(`assets/traits/${id}.png`));
  const unit={name,station:d.type,trait:{id,tier:'Rainbow'}};
  assert.deepEqual(droids.filter(x=>normaliseTrait(unit.trait,x)),[d]);
  assert(companionPerkActive(unit,name));assert(!companionPerkActive({...unit,trait:null},name));
  assert(!companionPerkActive({...unit,station:'LOUNGE'},name));
  assert(companionPerkActive({...unit,station:'COMPANION',trait:null},name));
 }
});

test('the Red unlock refreshes active colours, eligible rebirths, trade charges and fusion in an open tab',()=>{
 const at=RED_KYBER_RELEASE_AT;
 assert.equal(at,Date.parse('2026-12-26T21:00:00Z'));assert(!redKyberReleased(at-1));assert(redKyberReleased(at));
 try{
  rules.refreshKyberColours(at-1);
  const previous=rules.OWNED_VARIANTS;
  assert(!previous.includes('KYBER_RED'));assert(!rules.TRADE_VARIANTS.includes('KYBER_RED'));
  assert(!rules.rebirthVariantReady('KYBER_YELLOW','KYBER_RED'));assert(!rules.rebirthVariantReady('KYBER_RED','KYBER'));
  assert.equal(rules.nextKyberColour('KYBER_YELLOW'),undefined);
  assert.deepEqual(rules.KYBER_COLOURS.map(c=>c.chance),[40,30,20,10]);
  assert(rules.refreshKyberColours(at));assert(!rules.refreshKyberColours(at+1));
  assert(Object.isFrozen(previous));assert(!previous.includes('KYBER_RED'));assert(Object.isFrozen(rules.OWNED_VARIANTS));
  assert.deepEqual(rules.OWNED_VARIANTS.slice(-3),['KYBER_YELLOW','KYBER_RED','SCOURGE']);
  assert.deepEqual(rules.KYBER_COLOURS.map(c=>c.chance),[35,30,20,10,5]);
  assert.equal(rules.nextKyberColour('KYBER_YELLOW'),'KYBER_RED');assert.equal(rules.nextKyberColour('KYBER_RED'),undefined);
  assert(rules.TRADE_VARIANTS.includes('KYBER_RED'));assert.equal(rules.KYBER_TRADE_COLOUR.KYBER_RED,5);
  assert(rules.ACTIVE_KYBER.every(v=>rules.rebirthVariantReady('KYBER_RED',v)));
  assert(!rules.rebirthVariantReady('SCOURGE','KYBER_RED'));assert(!rules.rebirthVariantReady('KYBER_YELLOW','KYBER_RED'));
  assert.equal(rules.tradeVariantLabel('KYBER_RED'),'Kyber (Red)');
 }finally{rules.refreshKyberColours()}
});

test('every non-Iconic has Red income and the same power bonus as Yellow',()=>{
 const {companionAttributeValue}=require('../crafting.js');
 for(const d of droids){
  const {KYBER_RED:red,KYBER_YELLOW:yellow,KYBER:base}=d.variants;
  if(rules.isIconic(d)){assert.equal(red,undefined);continue}
  assert(Math.abs(red.income-base.income*4.8)<.001,d.name);
  assert.deepEqual({...red,income:yellow.income},yellow);
  assert.equal(rules.upgradeChipRate(d,'KYBER_RED'),rules.upgradeChipRate(d,'KYBER_YELLOW'));
  assert.equal(companionAttributeValue(d,'KYBER_RED'),companionAttributeValue(d,'KYBER_YELLOW'));
 }
});

test('Red Kyber banner, rewards and schedule agree with the permanent colour release',()=>{
 assert(require('../data/events/index.json').events.includes('kyber-red.json'));
 assert.equal(Date.parse(event.startsAt),RED_KYBER_RELEASE_AT);
 assert.equal(Date.parse(event.endsAt)-Date.parse(event.startsAt),86400000);
 assert(redKyberReleased(Date.parse(event.endsAt)));
 assert.deepEqual(event.rewardGroups[0].rows.map(r=>Number(r[1])),[1,5,15,30,10]);
 for(const file of [event.image,event.titleImage,...Object.values(event.rewardImages)])assert(fs.existsSync(file),file);
});

test('trade validation and catalogue include each available quality and the same Red launch date',()=>{
 for(const path of ['data/supabase-trading-active-kyber.sql','data/supabase-trading.sql']){
  const sql=fs.readFileSync(path,'utf8');
  assert.equal(Date.parse(sql.match(/'KYBER_RED' and now\(\)<timestamptz '([^']+)'/)[1]),RED_KYBER_RELEASE_AT);
  assert(sql.includes("'KYBER_GREEN','KYBER_BLUE','KYBER_PURPLE','KYBER_YELLOW','KYBER_RED'"));
 }
 const sql=fs.readFileSync('data/supabase-trading-catalogue.sql','utf8');
 const rows=[...sql.matchAll(/,'(\{.*?\})'::jsonb/g)].map(m=>JSON.parse(m[1].replaceAll("''","'")));
 for(const {name,type,rarity,variants} of droids)assert.deepEqual(rows.find(row=>row.name===name),{name,type,rarity,variants});
 for(const t of TRAITS)assert.deepEqual(rows.find(row=>row.id===t.id),t);
});
