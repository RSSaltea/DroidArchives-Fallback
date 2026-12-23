const {test} = require('node:test');
const assert = require('node:assert/strict');
const catalogue = new Map(require('../data/droids.json').map(droid => [droid.name, droid]));
const paths = require('../data/rebirth-cycles/index.json').cycles;
const {rebirthRewards} = require('../data/nova-shop.json');
const {rebirthCreditBonuses} = require('../data/base-progression.json');

test('all six paths include R51–55 and use available portraits for every colour', () => {
  assert.equal(paths.length, 6);
  for (const path of paths) {
    const cycle = require('../data/rebirth-cycles/' + path);
    assert.equal(cycle.length, 55);
    const ranks = cycle.slice(50);
    assert.deepEqual(ranks.map(row => row.to), [51, 52, 53, 54, 55]);
    assert.deepEqual(ranks.map(row => row.creditsCost), [3.5e18, 5.8e18, 9.5e18, 1.55e19, 2.6e19]);
    assert.deepEqual(ranks.map(row => row.requiredDroids.filter(d => d.variant === 'KYBER_RED').length), [0, 0, 1, 1, 2]);
    for (const row of ranks) {
      assert.equal(row.requiredDroids.length, 3);
      for (const {droidName, variant} of row.requiredDroids) {
        const droid = catalogue.get(droidName);
        assert(droid?.variants[variant] && droid.portraits[variant], path + ' R' + row.to + ' ' + droidName);
      }
    }
  }
});

test('regular and Super Rebirth rewards remain separate through R55', () => {
  const ranks = rebirthRewards.filter(row => row.rebirth > 50);
  assert.deepEqual(rebirthCreditBonuses.slice(50), [6.2, 6.4, 6.6, 6.8, 7]);
  assert.deepEqual(ranks.map(row => row.regularNovaCrystals), [500, 500, 550, 550, 600]);
  assert.deepEqual(ranks.map(row => row.novaCrystals), [947, 991, 1036, 1082, 1129]);
  assert.deepEqual(ranks.map(row => row.critAmountPercent || 0), [0, 30, 0, 30, 35]);
  assert.equal(ranks[2].offlineSpeedPercent, 10);
  for (const row of ranks) {
    assert.equal(row.creditMultPercent, 2 * row.novaCrystals);
    assert.equal(row.xpMultPercent, 10 * row.novaCrystals);
  }
});
