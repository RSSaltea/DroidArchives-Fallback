const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {ranks, levels, contracts, reputationImages, normaliseReputation, reputationProgress, standingTier, contractRewards} = require('../data/reputation.js');
const {SYNDICATE_SHOP} = require('../syndicate-shop.js');

test('Syndicate rank thresholds use the current XP table and stop at level 50', () => {
  assert.equal(levels.length, 50);
  assert.deepEqual(ranks.map(rank => levels[rank.level - 1].total), [0, 2185, 6935, 21685, 60735]);
  assert.deepEqual(levels.at(-1), {total:230735, next:0});
  for (const rank of ranks) {
    const progress = reputationProgress({level:rank.level});
    assert.equal(progress.rank.name,rank.name);
    if (rank.level > 1) {
      const before = reputationProgress({level:rank.level - 1, xp:levels[rank.level - 2].next - 1});
      assert.equal(before.toRank,1);
      assert.equal(before.target.name,rank.name);
    }
    if (rank.shop) assert.equal(SYNDICATE_SHOP.find(item => item.id === rank.shop).levels[0].reputation,rank.level);
  }
  assert.equal(reputationProgress({level:49,xp:35599}).toRank,1);
  assert.equal(reputationProgress({level:50}).toRank,0);
});

test('Older, invalid and full Reputation profiles are normalised without resetting valid values', () => {
  assert.deepEqual(normaliseReputation(),{level:1,xp:0,standing:1});
  assert.deepEqual(normaliseReputation({level:-3,xp:170,standing:12}),{level:1,xp:169,standing:1});
  assert.deepEqual(normaliseReputation({level:80,xp:7,standing:1.5}),{level:50,xp:0,standing:1.5});
  const valid = {level:24, xp:717, standing:1.00325};
  assert.deepEqual(normaliseReputation(JSON.parse(JSON.stringify(valid))),valid);
  assert.deepEqual([0.5,0.7,0.95,1.05,1.3].map(standingTier),['Notorious','Suspect','Neutral','Respected','Honored']);
});

test('Contract payouts apply standing before the token-only companion bonus and preserve custom rewards', () => {
  assert.equal(new Set(contracts.map(c=>c.id)).size,64);
  assert.deepEqual(['Easy','Medium','Hard','Special'].map(d=>contracts.filter(c=>c.difficulty===d).length),[16,16,20,12]);
  assert.ok(contracts.every(c => c.task && c.name && c.minutes>0 && c.xp>0 && c.tokens>0));
  const base = contracts.find(c=>c.id===100);
  assert.deepEqual(contractRewards(base,1.05,true),{xp:21,tokens:66});
  assert.deepEqual(contractRewards(contracts.find(c=>c.id===200)),{xp:35,tokens:64});
  const special = contracts.find(c=>c.id===407);
  assert.equal(special.level,40);
  assert.deepEqual(contractRewards(special,1.5,true),{xp:3225,tokens:12000});
  assert.equal(contracts.find(c=>c.id===411).minutes,120);
  for (const image of Object.values(reputationImages)) assert.ok(fs.existsSync(path.join(__dirname,'..',image)),image);
});
