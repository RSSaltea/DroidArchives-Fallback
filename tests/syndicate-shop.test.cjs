const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('older profiles start without Syndicate bonuses, and level imports only grant permanent items', async () => {
  const {normaliseSyndicateLevels, syndicateBonuses} = await import('../syndicate-shop.js');
  const base = syndicateBonuses();
  assert.equal(base.pickaxeLevels, 0);
  assert.equal(base.dailyLuckyTries, 1);
  assert.equal(base.dailyNovaCrates, 3);
  assert.equal(base.cantinaMultiplier, 1);
  const raw = {'brass-pickaxe':99, 'cheaper-chips':-3, 'feelin-lucky':'2', 'credit-boost':1, 'unknown':1};
  assert.deepEqual(normaliseSyndicateLevels(raw), {'brass-pickaxe':6, 'feelin-lucky':2});
  assert.equal(raw['brass-pickaxe'], 99);
  const bonuses = syndicateBonuses(raw);
  assert.equal(bonuses.pickaxeLevels, 12);
  assert.equal(bonuses.chipDiscount, 0);
  assert.equal(bonuses.luckyChanceBonus.MYTHIC, .02);
});

test('the complete Syndicate catalogue includes its art and its upgrade totals reconcile', async () => {
  const {SYNDICATE_SHOP, syndicateBonuses} = await import('../syndicate-shop.js');
  assert.equal(new Set(SYNDICATE_SHOP.map(item => item.id)).size, SYNDICATE_SHOP.length);
  for (const item of SYNDICATE_SHOP) {
    assert(fs.existsSync(item.icon), item.icon);
    assert(item.levels.every(tier => tier.reputation >= 1 && tier.reputation <= 50 && tier.cost > 0), item.name);
  }
  const upgrades = SYNDICATE_SHOP.filter(row => row.category === 'upgrades');
  assert.equal(upgrades.flatMap(row => row.levels).reduce((sum, tier) => sum + tier.cost, 0), 127110);
  const bonuses = syndicateBonuses(Object.fromEntries(upgrades.map(row => [row.id, row.levels.length])));
  assert.equal(bonuses.chipDiscount, .20);
  assert.equal(bonuses.cantinaMultiplier, 1.5);
  assert.equal(bonuses.dailyLuckyTries, 4);
  assert.equal(bonuses.doubleTokenChance, .25);
  assert.equal(bonuses.dailyContractCancels, 3);
  assert.equal(bonuses.dailyNovaCrates, 6);
});

test('Cantina offers distinguish the temporary Boost Pack from permanent Nova grants', () => {
  const items = require('../data/cantina-shop.json').items;
  const pack = items.find(item => item.id === 'boost-pack');
  assert.equal(pack.category, 'boosts');
  assert.equal(pack.vbucksCost, 500);
  assert.equal(pack.durationMinutes, 15);
  assert(fs.existsSync(pack.icon));
  assert.equal(pack.novaLevels, undefined);
  const crit = items.find(item => item.id === 'crit-pack');
  assert.equal(crit.vbucksCost, 1900);
  assert.equal(crit.novaLevels['critical-chance'], 4);
});

test('both Holiday Boosted weekends use the right windows and all reward art exists', async () => {
  const {scheduledEventStatus} = await import('../event-schedule.js');
  const {events} = require('../data/events/index.json');
  for (const [file, date] of [['holiday-boosted-december.json', '2026-12-19'], ['holiday-boosted.json', '2027-01-02']]) {
    assert(events.includes(file));
    const event = require('../data/events/' + file);
    const start = Date.parse(date + 'T21:00:00Z');
    assert.equal(scheduledEventStatus(event, start - 1).state, 'upcoming');
    assert.equal(scheduledEventStatus(event, start).remainingMs, 86400000);
    assert.equal(scheduledEventStatus(event, start + 86400000).state, 'ended');
    assert(fs.existsSync(event.image));
    const labels = new Set(event.rewardGroups?.flatMap(group => group.rows.flat()));
    for (const [label, icon] of Object.entries(event.rewardImages || {})) {
      assert(labels.has(label));
      assert(fs.existsSync(icon), icon);
    }
  }
});
