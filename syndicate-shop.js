import {escapeHtml} from './ui-text.js';

// Each price is for that level alone. Reputation is never spent.
const item = (id, name, category, description, prices, reputation, icon) => Object.freeze({
  id, name, category, description, icon,
  levels: Object.freeze(prices.map((cost, i) => Object.freeze({level: i + 1, cost, reputation: reputation[i]})))
});
const shopIcon = name => `assets/syndicate-shop/T_Reputation_Shop_Icon_${name}.png`;
const luckyPerLevel = Object.freeze({COMMON:10, RARE:8, EPIC:5, LEGENDARY:3, MYTHIC:1});
const luckDescription = Object.entries(luckyPerLevel).map(([name, pct]) => `${name[0]}${name.slice(1).toLowerCase()} +${pct}%`).join(', ');
export const SYNDICATE_SHOP = Object.freeze([
  item('brass-pickaxe', 'Brass Pickaxe', 'upgrades', 'Adds 2 pickaxe levels per upgrade, up to 12.',
    [310,630,1000,1500,2130,3750], [1,10,20,20,30,43], shopIcon('BrassPickaxe')),
  item('cantina-cut', 'Cantina Cut', 'upgrades', 'Earn 10% more Credits, Upgrade Chips and Kyber Crystals from Cantina requests per level.',
    [380,750,1250,1880,3630], [1,10,20,30,41], shopIcon('CantinaCut')),
  item('cheaper-chips', 'Cheaper Chips', 'upgrades', 'Each level cuts droid upgrade costs by 4%, up to 20%.',
    [750,1250,2000,3000,5500], [1,10,20,30,42], shopIcon('CheaperChips')),
  item('feelin-lucky', "Feelin' Lucky", 'upgrades', `Lucky Pit bonus per level · ${luckDescription}.`,
    [2500,3750,5000,9000], [10,20,30,44], shopIcon('FeelinLucky')),
  item('contract-specialist', 'Contract Specialist', 'upgrades', 'Adds a 5% chance per level to earn double tokens from a contract, up to 25%.',
    [1250,2250,3380,4750,8130], [20,20,30,30,46], shopIcon('ContractSpecialist')),
  item('second-chances', 'Second Chances', 'upgrades', 'Adds one Lucky Pit attempt per level, up to four tries every 22 hours.',
    [5000,9750,14630], [30,48,50], shopIcon('SecondChances')),
  item('contract-cancel', 'Contract Cancel', 'upgrades', 'Cancel one extra contract a day per level. Cancelling clears progress on that contract.',
    [1880,3750,6250], [10,25,40], shopIcon('SpecialContracts')),
  item('more-nova-crates', 'More Nova Crates', 'upgrades', 'Raises the daily Nova Crate limit from three to six, one per level.',
    [2500,5000,8000], [10,20,30], shopIcon('MoreNovaCrates')),
  item('special-contracts', 'Special Contracts', 'upgrades', 'Unlocks Special contracts. Your next new contract is guaranteed to be Special.',
    [630], [20], shopIcon('SpecialContracts')),
  item('credit-boost', 'Credit Boost', 'items', 'Doubles droid Credits for 30 minutes.', [4000], [30], shopIcon('CreditBoost')),
  item('crafting-boost', 'Crafting Boost', 'items', 'Doubles depot crafting speed and pickaxe level for 15 minutes.', [4000], [40], shopIcon('CraftingBoost')),
  item('rush-token', 'Rush Token', 'items', 'Finishes one active Astromech mission.', [1000], [20], shopIcon('RushToken')),
  item('rebirth-blueprint', 'Rebirth Blueprint', 'items', 'Gives a blueprint for a droid you still need for Rebirth. A shield protects it for 60 seconds.', [10000], [30], shopIcon('RebirthBlueprint')),
  item('syndicate-elite', 'Syndicate Elite', 'cosmetics', 'Base paint.', [5000], [10], shopIcon('Paint')),
  item('syndicate-leader', 'Syndicate Leader', 'cosmetics', 'Base paint. Requires Syndicate Elite.', [15000], [30], shopIcon('Paint')),
  item('syndicate-high-command', 'Syndicate High Command', 'cosmetics', 'Base paint. Requires Syndicate Leader.', [40000], [50], shopIcon('Paint')),
  item('syndicate-fx', 'Syndicate Crit Effect', 'cosmetics', 'A new effect for critical hits.', [20000], [20], shopIcon('CritVFX'))
]);

const permanent = SYNDICATE_SHOP.filter(row => row.category !== 'items');
export function normaliseSyndicateLevels(levels) {
  const owned = {};
  for (const {id, levels: tiers} of permanent) {
    const value = Number(levels?.[id]);
    if (Number.isFinite(value) && value >= 1) owned[id] = Math.min(Math.floor(value), tiers.length);
  }
  return owned;
}

export function syndicateBonuses(levels) {
  const owned = normaliseSyndicateLevels(levels);
  const level = id => owned[id] || 0;
  return {
    pickaxeLevels: 2 * level('brass-pickaxe'),
    cantinaMultiplier: 1 + level('cantina-cut') / 10,
    chipDiscount: 4 * level('cheaper-chips') / 100,
    luckyChanceBonus: Object.fromEntries(Object.entries(luckyPerLevel).map(([rarity, pct]) => [rarity, pct * level('feelin-lucky') / 100])),
    dailyLuckyTries: 1 + level('second-chances'),
    doubleTokenChance: level('contract-specialist') / 20,
    dailyContractCancels: level('contract-cancel'),
    dailyNovaCrates: 3 + level('more-nova-crates')
  };
}

const number = value => value.toLocaleString('en-GB');
const categories = [
  ['upgrades', 'Permanent upgrades'],
  ['items', 'Boosts & items'],
  ['cosmetics', 'Cosmetics']
];

function upgradeEffects(owned) {
  const bonuses = syndicateBonuses(owned);
  const percent = value => Math.round(value * 100) + '%';
  return {
    'brass-pickaxe': `+${bonuses.pickaxeLevels} pickaxe levels`,
    'cantina-cut': `+${percent(bonuses.cantinaMultiplier - 1)} request rewards`,
    'cheaper-chips': `${percent(bonuses.chipDiscount)} off upgrades`,
    'contract-specialist': `${percent(bonuses.doubleTokenChance)} double token chance`,
    'second-chances': `${bonuses.dailyLuckyTries} tries every 22 hours`,
    'contract-cancel': `+${bonuses.dailyContractCancels} cancels per day`,
    'more-nova-crates': `${bonuses.dailyNovaCrates} crates per day`,
    'feelin-lucky': Object.entries(bonuses.luckyChanceBonus).map(([rarity, bonus]) =>
      `${rarity[0]}${rarity.slice(1).toLowerCase()} +${percent(bonus)}`).join(' · ')
  };
}

function shopRow(row, owned, readOnly, effects) {
  const {id, name, description, icon, levels, category} = row;
  const current = owned[id] || 0;
  const next = levels[current];
  const single = levels.length === 1;
  const label = single ? 'Owned' : 'Owned level';
  const control = category === 'items' ? '' : single
    ? `<label class="syndicate-toggle"><input type="checkbox" data-shop-level="${id}" ${current ? 'checked' : ''} ${readOnly ? 'disabled' : ''} aria-label="Own ${escapeHtml(name)}">${label}</label>`
    : `<label class="syndicate-level">${label}<select data-shop-level="${id}" aria-label="Owned level for ${escapeHtml(name)}" ${readOnly ? 'disabled' : ''}>
        ${Array.from({length: levels.length + 1}, (_, level) => `<option value="${level}" ${level === current ? 'selected' : ''}>${level} / ${levels.length}</option>`).join('')}
      </select></label>`;
  const price = next || levels[0];
  const status = !next && !single
    ? '<strong class="syndicate-max">Max level</strong>'
    : `<span class="syndicate-price"><strong>${number(price.cost)} tokens</strong> · Rep ${price.reputation}</span>`;
  const table = single ? '' : `<details>
    <summary>All levels</summary>
    <table aria-label="${escapeHtml(name)} prices"><thead><tr><th>Level</th><th>Rep</th><th>Tokens</th></tr></thead>
    <tbody>${levels.map(tier => `<tr class="${tier.level <= current ? 'syndicate-purchased' : ''}"><td>${tier.level}${tier.level <= current ? ' ✓' : ''}</td><td>${tier.reputation}</td><td>${number(tier.cost)}</td></tr>`).join('')}</tbody></table>
  </details>`;
  return `<div class="syndicate-item" data-shop-item="${id}">
    <div class="syndicate-product"><img class="game-icon-screen" src="${icon}" alt=""><div><strong>${escapeHtml(name)}</strong>${status}</div></div>
    <p>${escapeHtml(description)}${current && effects[id] ? ` <strong class="syndicate-purchased">Current bonus · ${escapeHtml(effects[id])}</strong>` : ''}</p>
    ${control ? `<div class="syndicate-actions">${control}${table}</div>` : ''}
  </div>`;
}

// Recording a level changes the active profile only. Consumables are a price reference.
export function mountSyndicateShop(host, {levels = {}, onChange, readOnly = false} = {}) {
  let owned = normaliseSyndicateLevels(levels);
  const render = () => {
    const effects = upgradeEffects(owned);
    const expanded = new Set([...host.querySelectorAll('.syndicate-item details[open]')].map(el => el.closest('[data-shop-item]').dataset.shopItem));
    const remaining = permanent.filter(row => row.category === 'upgrades')
      .reduce((sum, row) => sum + row.levels.slice(owned[row.id] || 0).reduce((cost, tier) => cost + tier.cost, 0), 0);
    host.innerHTML = `<section class="syndicate-shop">
      <div class="syndicate-heading"><h2>Shop with Boss B9</h2><strong aria-live="polite"><img src="assets/syndicate-shop/T_Icon_SyndicateToken.png" width="24" height="24" alt="">${remaining ? `${number(remaining)} tokens to finish upgrades` : 'All upgrades owned'}</strong></div>
      <p>Earn tokens from <a href="#/reputation">Reputation contracts</a>. Each upgrade shows the price and Reputation level required for your next purchase. Permanent upgrades carry over through Super Rebirth.</p>
      ${categories.map(([category, title]) => `<section><h3>${title}</h3><div class="syndicate-grid">
        ${SYNDICATE_SHOP.filter(row => row.category === category).map(row => shopRow(row, owned, readOnly, effects)).join('')}
      </div></section>`).join('')}
    </section>`;
    for (const id of expanded) host.querySelector(`[data-shop-item="${id}"] details`).open = true;
    if (readOnly) return;
    for (const control of host.querySelectorAll('[data-shop-level]')) control.onchange = () => {
      const id = control.dataset.shopLevel;
      const next = control.type === 'checkbox' ? Number(control.checked) : Number(control.value);
      owned = normaliseSyndicateLevels({...owned, [id]: next});
      render();
      host.querySelector(`[data-shop-level="${id}"]`)?.focus({preventScroll: true});
      onChange?.({...owned});
    };
  };
  render();
}
