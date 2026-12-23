import {eventWindow, scheduledEventStatus} from './event-schedule.js?v=2026-11-03-event-archive';
import {escapeHtml as escape} from './ui-text.js?v=2026-11-08-shared';

// The last drop is off the hourly schedule. Its reward window closes with the event.
export function ballDropStatus(event, now = Date.now()) {
  const status = scheduledEventStatus(event, now);
  const drops = event.ballDrops;
  if (status.state === 'ended' || now < Date.parse(drops.countdownFrom)) return status;
  if (status.state === 'upcoming') return {...status, label: 'First ball drop in'};

  const {start,end} = eventWindow(event);
  const interval = drops.intervalSeconds * 1000;
  const final = Date.parse(drops.finalDropAt);
  const last = now >= final ? final : start + Math.floor((now - start) / interval) * interval;
  const landed = last + drops.dropSeconds * 1000;
  const closes = Math.min(landed + drops.giftSeconds * 1000, end);
  if (now < landed) return {...status, label: 'Ball lands in', remainingMs: landed - now};
  if (now < closes) return {...status, label: 'Crate window ends in', remainingMs: closes - now};
  const next = Math.min(last + interval, final);
  return {...status, label: next === final ? 'Final ball drop in' : 'Next ball drop in', remainingMs: next - now};
}

export function newYearPanel(event) {
  const drops = event.ballDrops;
  const local = value => escape(new Date(value).toLocaleString(undefined, {
    day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'
  }));
  return `<div class="new-year-rewards">
    <p>The in-game countdown starts on ${local(drops.countdownFrom)}. The ball drops hourly during the event, with one extra drop at ${local(drops.finalDropAt)}.</p>
    <div>
      <img src="${escape(event.rewardImages['New Year Crate'])}" alt="New Year Crate" width="60" height="60">
      <div><strong><img src="${escape(event.rewardImages["New Year's 2027 Paint"])}" alt="" width="24" height="24">New Year’s 2027 Paint</strong>
        <p>Be in the game during a ${drops.dropSeconds}-second drop or the next ${drops.giftSeconds / 60} minutes. You’ll earn a New Year Crate once per account. Open it at your Base for the paint. The final window closes when the event ends.</p>
      </div>
    </div>
  </div>`;
}
