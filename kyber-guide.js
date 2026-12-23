import {KYBER_COLOURS,variantLabel,RARITY_LADDER,CHIP_COSTS,KYBER_ACTIVATION as activation} from './droid-rules.js?v=2026-12-23-syndicate';
import {RED_KYBER_RELEASE_AT} from './release-gate.js?v=2026-12-23-syndicate';
export {kyberActivationCost} from './droid-rules.js?v=2026-12-23-syndicate';
const rarities=RARITY_LADDER.map(r=>r[0]+r.slice(1).toLowerCase());
const table=(head,rows)=>`<div class="kyber-table"><table><thead><tr>${head.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const colour=c=>variantLabel(c.variant).slice(6);
const launch=new Date(RED_KYBER_RELEASE_AT).toLocaleString('en-GB',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});

export function kyberDroidDetails(d,fmt){
  if(!d.variants.KYBER)return '';
  const [crystals,nova,vbucks]=activation[RARITY_LADDER.indexOf(d.rarity)];
  const forms=[['Dormant','KYBER'],...KYBER_COLOURS.map(c=>[`${colour(c)} &middot; ${c.chance}%`,c.variant])];
  return `<section class="kyber-detail"><h2>Kyber activation</h2>
<p>After your first Rebirth, equip this droid as a companion and take it to Huyang. Activate it for <strong>${crystals} Kyber Crystal${crystals===1?'':'s'}</strong>, ${nova.toLocaleString('en-GB')} Nova Crystals or ${vbucks} V-Bucks.</p>
${table(['Form','Credits / second','Credits / hour'],forms.map(([label,v])=>[label,fmt(d.variants[v].income),fmt(d.variants[v].income*3600)]))}
<p>These are the initial roll chances and income before player and room bonuses. Choose the colour you own in Base to include it in Optimise.</p>
<a href="#/kyber">Kyber colours and rerolls →</a></section>`;
}

export function kyberGuide(){
 const redLive=KYBER_COLOURS.some(c=>c.variant==='KYBER_RED');
 return `<div class="breadcrumbs"><a href="#/">Homepage</a> / Kyber</div><article class="kyber-guide">
<p class="eyebrow">Droid quality</p><h1>How Kyber works</h1>
<p class="lead">Kyber comes after Stellar. A Kyber droid starts dormant. Activate it with Huyang to roll a colour and increase its income.</p>
<nav class="kyber-links"><a class="btn" href="#/droids">Droid costs &amp; income</a><a class="btn secondary" href="#/rebirth">Rebirth requirements</a><a class="btn secondary" href="#/nova-shop/kyber-auto-reroller">Kyber Auto Reroller</a></nav>
<h2>Activation colours</h2>
${redLive?'<p>Collect 60 Red Kyber droids to unlock Kyber Red Paint for your Base.</p>':`<p>Red Kyber unlocks on ${launch} UTC. The table shows the colours available now.</p>`}
${table(['Colour','First roll','Income'],KYBER_COLOURS.map(c=>[`<span class="kyber-swatch ${c.variant.slice(6).toLowerCase()}"></span>${colour(c)}`,`${c.chance}%`,`${c.incomeMultiplier}&times;`]))}
<p>${redLive?'Yellow and Red each add':'Yellow adds'} one power level. This improves companion attributes, Upgrade Chip production and Protocol station bonuses. ${redLive?'Red earns more credits than Yellow, with the same power bonus.':''}</p>
<h2>How to activate a droid</h2>
<ol class="kyber-steps"><li><strong>1. Get a Kyber droid</strong><span>Build a Kyber blueprint or upgrade a Stellar droid with Upgrade Chips.</span></li><li><strong>2. Visit Huyang</strong><span>After your first Rebirth, equip the dormant droid as a companion. Pay one of the prices below to activate it.</span></li><li><strong>3. Record its colour</strong><span>Choose the result in <a href="#/base">Base</a> so Optimise uses the right income and bonuses.</span></li></ol>
${table(['Rarity','Kyber Crystals','Nova Crystals','V-Bucks'],rarities.map((r,i)=>[r,...activation[i].map(n=>n.toLocaleString('en-GB'))]))}
<p>Equip B1 Mercenary as a companion for double Kyber Crystals. With the Rainbow trait On Retainer, the same perk works from a work slot.</p>
<h2>Rerolls and fusion</h2>
<p>Huyang rerolls an activated droid to a different colour. The odds change because your current colour is excluded. After 14 rolls without ${colour(KYBER_COLOURS.at(-1))} on that droid, the next roll guarantees it.</p>
<p>With the <a href="#/nova-shop/kyber-auto-reroller">Kyber Auto Reroller</a>, choose a target colour. Rolls stop when you get it or run out of crystals.</p>
<p>Fuse three copies of the same droid with the same active colour to reach the next colour, up to ${colour(KYBER_COLOURS.at(-1))}. Check the result in the <a href="#/fusion-lab">Fusion Lab</a> before using a droid you need for a Rebirth.</p>
<h2>Rebirth requirements</h2>
<p><strong>Kyber (active)</strong> accepts any activated colour or Scourge. A named colour requires that colour or higher. For example, Purple counts for Blue, but Scourge does not. Dormant Kyber cannot meet either requirement.</p>
<p><a href="#/rebirth">Check your Rebirth path</a> for the droids and colours you need.</p>
<h2>Blueprint costs and Upgrade Chips</h2>
${table(['Rarity','Cost vs Default','Dormant income vs Default','Stellar → Kyber chips'],rarities.map((r,i)=>[r,[36,36,4500,87000,168000][i].toLocaleString('en-GB')+'×',[35.2,35.2,88,165,137.5][i]+'×',CHIP_COSTS[RARITY_LADDER[i]].KYBER.toLocaleString('en-GB')]))}
<p>Kyber takes 36× the base crafting time. Every colour uses the same blueprint. Activation costs extra.</p>
<h2>Kyber events</h2><p>See the <a href="#/event">event schedule and rewards</a> for limited-time bonuses.</p>
</article>`;}
