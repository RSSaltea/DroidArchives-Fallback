import {escapeHtml as escape} from './ui-text.js?v=2026-11-08-shared';

let artworkId=0;
// Some event banners ship their lettering separately. Keep every placement together.
export function eventArtwork(event){
  if(!event.image)return '';
  if(event.artworkStyle==='glacial')return `<div class="event-artwork-layered event-artwork-glacial" role="img" aria-label="${escape(event.name)}"><img src="${escape(event.image)}" alt=""></div>`;
  if(event.artworkStyle==='red')return `<div class="event-artwork-layered event-artwork-red" role="img" aria-label="${escape(event.name)}"><img src="${escape(event.image)}" alt=""><img class="event-red-title" src="${escape(event.titleImage)}" alt=""></div>`;
  if(!event.titleImage)return `<img src="${escape(event.image)}" alt="${escape(event.name||'')}">`;
  const id=`event-title-${++artworkId}`;
  if(event.artworkStyle==='winter')return `<div class="event-artwork-layered event-artwork-winter" role="img" aria-label="${escape(event.name||'')}"><span class="event-artwork-galaxy" aria-hidden="true"></span><img src="${escape(event.image)}" alt=""><svg class="event-artwork-winter-title" viewBox="0 0 1024 256" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}-color"><stop stop-color="#baffff"/><stop offset=".42" stop-color="#74fff0"/><stop offset="1" stop-color="#30ee72"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="256" style="mask-type:alpha"><image href="${escape(event.titleImage)}" width="1024" height="256"/></mask></defs><rect width="1024" height="256" fill="url(#${id}-color)" mask="url(#${id})"/></svg></div>`;
  return `<div class="event-artwork-layered" role="img" aria-label="${escape(event.name||'')}"><img src="${escape(event.image)}" alt=""><svg class="event-artwork-title" viewBox="220 25 600 190" aria-hidden="true" focusable="false"><defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="256" style="mask-type:alpha"><image href="${escape(event.titleImage)}" width="1024" height="256"/></mask></defs><rect x="220" y="25" width="600" height="190" fill="currentColor" mask="url(#${id})"/></svg></div>`;
}
