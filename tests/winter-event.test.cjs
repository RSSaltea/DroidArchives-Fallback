const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const event=require('../data/events/b2emo-winter.json');
test('Winter event follows the confirmed December schedule and has all artwork layers',async()=>{
 const {scheduledEventStatus,eventSections}=await import('../event-schedule.js');
 assert.equal(Date.parse(event.startsAt)/1000,1796504400);
 assert.equal(Date.parse(event.endsAt)/1000,1796590800);
 assert.equal(scheduledEventStatus(event,Date.parse(event.startsAt)-1).state,'upcoming');
 assert.equal(scheduledEventStatus(event,Date.parse(event.startsAt)).state,'active');
 assert.deepEqual(eventSections([event],Date.parse(event.endsAt)).past,[event]);
 assert(require('../data/events/index.json').events.includes('b2emo-winter.json'));
 for(const file of [event.image,event.titleImage,'assets/events/b2emo-winter/stars.png'])assert(fs.existsSync(file));
 const {eventArtwork}=await import('../event-artwork.js');
 const first=eventArtwork(event),second=eventArtwork(event);
 assert.match(first,/event-artwork-galaxy/);assert.match(first,/event-artwork-winter-title/);
 assert.notEqual(first.match(/<mask id="([^"]+)/)[1],second.match(/<mask id="([^"]+)/)[1]);
 const life=eventArtwork(require('../data/events/life-day-28.json'));
 assert.match(life,/event-artwork-title/);assert.doesNotMatch(life,/event-artwork-winter/);
});
