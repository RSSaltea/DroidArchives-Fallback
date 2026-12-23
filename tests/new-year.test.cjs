const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {ballDropStatus,newYearPanel} = require('../new-year.js');
const event = require('../data/events/new-year.json');
const start = Date.parse(event.startsAt), end = Date.parse(event.endsAt), final = Date.parse(event.ballDrops.finalDropAt);

test('New Year countdown follows the hourly ball and reward window boundaries',()=>{
  assert.equal(ballDropStatus(event,Date.parse('2026-12-27T21:00:00Z')).label,'First ball drop in');
  assert.equal(ballDropStatus(event,start-1).state,'upcoming');
  for (let hour=0; hour<24; hour++) {
    const drop = start + hour*3600000;
    assert.deepEqual(ballDropStatus(event,drop),{state:'active',label:'Ball lands in',remainingMs:10000});
    assert.deepEqual(ballDropStatus(event,drop+10000),{state:'active',label:'Crate window ends in',remainingMs:300000});
    const after = ballDropStatus(event,drop+310000);
    assert.equal(after.label,hour===23?'Final ball drop in':'Next ball drop in');
    assert.equal(after.remainingMs,Math.min(drop+3600000,final)-drop-310000);
  }
});

test('The extra drop ends at midnight, with no timer leaking into the archive',()=>{
  assert.equal(final,Date.parse('2027-01-01T23:56:05Z'));
  assert.equal(ballDropStatus(event,final).label,'Ball lands in');
  assert.equal(ballDropStatus(event,final+10000).remainingMs,225000);
  assert.equal(ballDropStatus(event,end-1).remainingMs,1);
  assert.deepEqual(ballDropStatus(event,end),{state:'ended',label:'Ended',remainingMs:0});
  const panel = newYearPanel(event);
  for (const image of [event.image,...Object.values(event.rewardImages)]) {
    assert.ok(fs.existsSync(path.join(__dirname,'..',image)),image);
    if (image!==event.image) assert.ok(panel.includes(image));
  }
});
