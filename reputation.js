import {escapeHtml as esc} from './ui-text.js?v=2026-11-08-shared';
import {SYNDICATE_SHOP} from './syndicate-shop.js?v=2026-12-23-syndicate';
import {
  ranks, levels, contracts, contractMinutes, standingRules, reputationImages,
  normaliseReputation, reputationProgress, standingTier, contractRewards
} from './data/reputation.js?v=2026-12-23-syndicate';

export {normaliseReputation, reputationProgress, standingTier, contractRewards};

const number = value => value.toLocaleString('en-GB', {maximumFractionDigits: 5});
const maxLevel = levels.length;
const pictureIcon = src => src ? `<img src="${esc(src)}" alt="" width="28" height="28">` : '';

const levelRows = levels.map(({total,next},i) => {
  const rank = ranks.find(rank => rank.level === i + 1);
  return `<tr><th scope="row">${i + 1}${rank ? ` · ${esc(rank.name)}` : ''}</th><td>${number(total)}</td><td>${next ? number(next) : 'Max'}</td></tr>`;
}).join('');

function progressHtml({level,standing}, readOnly) {
  const input = (key, label, value, min, max, step = 1) => `<label><span>${label}</span><input type="number" class="form-control" data-reputation="${key}" value="${value}" min="${min}" max="${max}" step="${step}" inputmode="${step === 1 ? 'numeric' : 'decimal'}" required ${readOnly ? 'disabled' : ''}></label>`;
  return `<div class="rep-controls">
    ${input('level', 'Reputation level', level, 1, maxLevel)}
    ${input('xp', 'XP', 0, 0, 0)}
    ${input('standing', 'Standing multiplier', standing, standingRules.min, standingRules.max, 'any')}
    <div class="rep-progress" aria-live="polite"></div>
  </div>
  <ol class="rep-ranks">${ranks.map(item => {
    const unlock = item.unlock || SYNDICATE_SHOP.find(row => row.id === item.shop)?.name;
    return `<li><div><strong>${esc(item.name)}</strong><span>Level ${item.level} · ${number(levels[item.level-1].total)} XP</span>${unlock ? `<small>${esc(unlock)}</small>` : ''}</div></li>`;
  }).join('')}</ol>
  <details class="rep-levels"><summary>XP by level</summary><div><table><thead><tr><th scope="col">Level</th><th scope="col">Total XP</th><th scope="col">To next</th></tr></thead><tbody>${levelRows}</tbody></table></div></details>`;
}

function drawProgress(host, progress, readOnly) {
  const {level, xp, rank, next, target, toRank} = reputationProgress(progress);
  const xpInput = host.querySelector('[data-reputation="xp"]');
  xpInput.previousElementSibling.textContent = next ? `XP out of ${number(next)}` : 'XP at max level';
  xpInput.max = Math.max(0, next - 1);
  xpInput.value = xp;
  xpInput.disabled = readOnly || !next;
  host.querySelector('.rep-progress').innerHTML = `
    <strong>${esc(rank.name)}${next ? ` · ${number(next - xp)} XP to level ${level+1}` : ' · Max level'}</strong>
    <progress value="${next ? xp : 1}" max="${next || 1}" aria-label="Progress towards the next level"></progress>
    ${next ? `<span>${number(toRank)} XP to ${target ? esc(target.name) : 'level '+maxLevel}</span>` : ''}`;
  host.querySelectorAll('[aria-current]').forEach(row => row.removeAttribute('aria-current'));
  host.querySelector('.rep-ranks').children[ranks.indexOf(rank)].setAttribute('aria-current', 'step');
  host.querySelector('tbody').rows[level - 1].setAttribute('aria-current', 'true');
}

export function renderReputation(root,{droids = [],picture,profile,onChange,readOnly = false,bossEquipped = false,shopBonuses = {}} = {}) {
  const boss = droids.find(d => d.name === 'BOSS B9');
  let progress = normaliseReputation(profile);
  root.innerHTML = `<div class="rep-page">
    <header class="rep-heading"><div><h1>${pictureIcon(reputationImages.crest)}Reputation</h1>
      <p>Take a contract in the Cantina and return to the Syndicate Job Board to collect your rewards. Your progress, tokens and purchases carry over through Super Rebirth.</p></div>
      <a class="btn secondary" href="#/syndicate-shop">${pictureIcon(reputationImages.token)}Boss B9’s Shop</a>
    </header>
    <section class="panel rep-panel" aria-label="Your reputation">
      <div data-rep-progress>${progressHtml(progress,readOnly)}</div>
      <div class="rep-boss">${boss ? `<a href="#/droid/boss-b9">${picture(boss,'DEFAULT')}Boss B9</a>` : '<strong>Boss B9</strong>'}
        <span>At level 40, free a companion slot and talk to Boss B9 to recruit him. As a companion, he doubles Syndicate Tokens from contracts.</span>
      </div>
    </section>
    <section class="panel rep-panel">
      <div class="rep-heading"><h2>${pictureIcon(reputationImages.contract)}Contracts</h2>
        <div class="rep-filters"><input type="search" class="form-control" aria-label="Search contracts" placeholder="Search contracts…" autocomplete="off" data-rep-search>
        <select class="form-control" aria-label="Difficulty" data-rep-difficulty><option value="">All difficulties</option>${Object.keys(contractMinutes).map(d => `<option>${d}</option>`).join('')}</select></div>
      </div>
      <p data-rep-reward-note></p>
      <details class="rep-info"><summary>Standing and contract tips</summary>
        <p>${esc(standingRules.help)}</p>
        <p>Take one job at a time. Your offers depend on your rank, unlocks and collection. Special contracts require Trusted and the Special Contracts upgrade. Handing a droid to the Syndicate removes it from your Base.</p>
        <p>Crits and Echo Strikes count as extra hits for Syndicate Associate. On the Ring Challenge, follow the arrow to the next ring before the timer runs out.</p>
      </details>
      <div data-rep-contracts></div>
    </section>
  </div>`;
  const host = root.querySelector('[data-rep-progress]');
  const search = root.querySelector('[data-rep-search]');
  const difficulty = root.querySelector('[data-rep-difficulty]');
  function drawContracts() {
    const q = search.value.trim().toLowerCase();
    const filtered = contracts.filter(c => (!difficulty.value || c.difficulty === difficulty.value) && `${c.name} ${c.task}`.toLowerCase().includes(q));
    const chance = shopBonuses.doubleTokenChance;
    root.querySelector('[data-rep-reward-note]').textContent = `${standingTier(progress.standing)} · ${number(progress.standing)}× rewards${bossEquipped ? ' · Boss B9’s double tokens included' : ''}.${chance ? ` Contract Specialist has a ${number(100 * chance)}% chance to double the tokens shown.` : ''}`;
    root.querySelector('[data-rep-contracts]').innerHTML = filtered.length ? `<ul class="rep-contracts">${filtered.map(c => {
      const rewards = contractRewards(c,progress.standing,bossEquipped);
      return `<li><div class="rep-job"><strong>${esc(c.name)}</strong><small>${esc(c.difficulty)} · ${c.minutes} min${c.level > 1 ? ' · Level '+c.level : ''}</small></div>
      <span>${esc(c.task)}</span><div class="rep-payout"><span>${pictureIcon(reputationImages.xp)}${number(rewards.xp)} XP</span><span>${pictureIcon(reputationImages.token)}${number(rewards.tokens)} tokens</span></div></li>`;
    }).join('')}</ul>` : '<p class="empty">No contracts match these filters.</p>';
  }
  host.addEventListener('change', event => {
    const {target} = event, key = target.dataset.reputation;
    if (!key || readOnly || !target.reportValidity()) return;
    progress = normaliseReputation({...progress, [key]: target.value, ...(key === 'level' ? {xp: 0} : {})});
    onChange?.(progress);
    if (key === 'standing') drawContracts();
    else drawProgress(host,progress,readOnly);
  });
  search.addEventListener('input',drawContracts);
  difficulty.addEventListener('change',drawContracts);
  drawProgress(host,progress,readOnly);
  drawContracts();
}
