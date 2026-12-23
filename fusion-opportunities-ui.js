import {escapeHtml as esc} from './ui-text.js?v=2026-11-08-shared';
import {variantLabel} from './droid-rules.js?v=2026-12-23-syndicate';

export function fusionRouteSummary(route){
 if(!route.guaranteed)return `Fusion chance for ${route.name} (not guaranteed)`;
 const upgrade=route.upgrade;
 return `Fuse ${route.name} ${variantLabel(route.resultVariant)}${upgrade?` - then ${upgrade.chips?`upgrade: ${Number(upgrade.chips).toLocaleString('en-GB')} chips`:''}${upgrade.activation?`${upgrade.chips?' + ':''}activate: ${upgrade.activationCrystals} Kyber Crystals`:''}`:''}`;
}
export function fusionHintHtml(req,guide,{showMissing=true}={}){
 const route=guide.routes[0],missing=guide.missing.filter(row=>row.parts.length).sort((a,b)=>a.parts.reduce((sum,x)=>sum+x.count,0)-b.parts.reduce((sum,x)=>sum+x.count,0))[0];
 const text=route?fusionRouteSummary(route):showMissing&&missing?`Fusion recipe: still need ${missing.parts.map(part=>`${part.count} x ${part.name}`).join(' + ')}`:'';
 return text?`<button type="button" class="rebirth-fusion-help fusion-outlook-hint" data-fusion-help="${esc(JSON.stringify(req))}">${esc(text)} &rarr;</button>`:'';
}
export function fusionRoutesHtml(routes,{droid,picture,locationLabel}){
 return `<div class="fusion-opportunity-list">${routes.map(route=>`<article class="fusion-opportunity"><header>${droid(route.name)?picture(droid(route.name),route.resultVariant):''}<div><strong>${esc(fusionRouteSummary(route))}</strong><small>${route.guaranteed?'Three copies become one, freeing two spaces once the build finishes.':'Random result: this may produce another droid.'}${route.uses?` Rebirth uses: ${esc(route.uses)}.`:''}</small></div></header><ul>${route.inputs.map(unit=>`<li>${picture(droid(unit.name),unit.variant)}<span><strong>${esc(unit.name)} ${esc(variantLabel(unit.variant))}</strong><small>${esc(locationLabel(unit))}</small></span></li>`).join('')}</ul></article>`).join('')}</div>`;
}
export function fusionNoticeHtml(count){
 return count?`<aside class="base-fusion-notice" aria-label="Available fusions"><button type="button" class="base-fusion-open" data-base-fusion-ready><strong>Fusion ready <span aria-hidden="true">&rarr;</span></strong><span>${count} option${count===1?'':'s'} from your recorded droids</span></button><button class="btn secondary" type="button" data-fusion-settings aria-label="Fusion alert settings">Settings</button></aside>`:'';
}
