import {traitAmount} from './traits.js?v=2026-12-23-syndicate';
// Plans the walk that turns the current Base into the optimised one.
//
// The game gives a droid six commands, all issued standing next to it: Work,
// Companion, Fusion, Lounge, Customize and Sell. Work is the only way into a
// Worker, Astromech or Battle slot and the player never picks the slot: the
// droid takes the nearest free slot of its own type (Astromech mission slots
// before credit slots), overflows to the nearest other type only once its own
// type is full, and lands on the Upgrade Chip only when everything is full.
// Lounge and Fusion pick their own slot too. Equivalent earning slots can meet
// the same goal, but their exact positions matter for subsequent moves. Swap, offered on any
// droid's card while both Companion seats are taken, trades it with a seated
// Companion: the droid takes the seat and the Companion takes its slot. That is
// the one way into a finished Build tank, whose card offers Swap as well.
//
// A stop is a region the player walks to. The planner searches over sequences
// of stops, issuing every command that is legal in that region, and keeps the
// route with the fewest stops, then commands, uncertain landings and estimated
// travel distance. The bounded search is not an optimality proof.
//
// Pure: no globals. Everything about the base comes in through `rules`.

const PRODUCTIVE = ['WORKER', 'ASTROMECH', 'BATTLE'];
const keyOf = unit => `${unit.source}:${unit.unit}`;
const same = (a, b) => a && b && a.station === b.station && a.slot === b.slot;

// Slot bookkeeping: which slots each station has and which are taken.
function occupancy(placed, rules) {
  const used = new Map();
  for (const unit of placed) {
    if (!used.has(unit.station)) used.set(unit.station, new Set());
    used.get(unit.station).add(unit.slot);
  }
  const free = station => (rules.slots(station) || []).filter(slot => !used.get(station)?.has(slot));
  return { used, free };
}

const classOf = (station, slot, rules) => station === 'ASTROMECH' ? (rules.isMissionSlot(station, slot) ? 'mission' : 'credit') : null;

// The slot a landing is booked against. The game picks the nearest one, but
// every slot of a class earns the same, so the lowest index stands in for it.
function bookSlot(station, cls, free, rules) {
  const open = free(station);
  if (!open.length) return undefined;
  if (station !== 'ASTROMECH') return open[0];
  const mission = open.filter(slot => rules.isMissionSlot(station, slot));
  const credit = open.filter(slot => !rules.isMissionSlot(station, slot));
  if (cls === 'credit') return credit[0];
  return mission[0] ?? credit[0];
}

const regionOfUnit = (unit, rules) => unit.station ? rules.regionOf(unit.station, unit.slot) : null;

// Compare attachment points only within the highest-priority candidate group.
// Unknown origins/coordinates and exact ties remain conditional predictions.
function chooseSlot(unit, candidates, rules, uncertainAvailability = false) {
  if (!candidates.length) return null;
  const ranked = candidates.map(candidate => ({ ...candidate,
    gap: unit.positionUncertain ? null : rules.slotDistanceSquared(unit, candidate) }));
  const known = ranked.every(x => typeof x.gap === 'number' && Number.isFinite(x.gap) && x.gap >= 0);
  if (known) ranked.sort((a, b) => a.gap - b.gap);
  const possible = known ? ranked.filter(x => Math.abs(x.gap - ranked[0].gap) <= 1e-6) : ranked;
  const { gap, ...pick } = ranked[0];
  return { ...pick, assumed: uncertainAvailability || possible.length > 1,
    options: [...new Set(possible.map(x => x.station))],
    candidates: possible.map(({ gap, ...candidate }) => candidate) };
}

export function predictStationLanding(unit, placed, station, rules) {
  const { free } = occupancy(placed, rules);
  if (!rules.canUse(unit, station)) return null;
  const candidates = free(station).map(slot => ({ station, slot }));
  if (typeof rules.slotDistanceSquared === 'function') return chooseSlot(unit, candidates, rules, placed.some(x => x.positionUncertain));
  return candidates.length ? { ...candidates[0], assumed: false, options: [station] } : null;
}

// A Protocol companion follows the player. Standing beside the chosen empty
// console before Work supplies an explicit origin instead of guessing from Lounge.
export function predictProtocolCompanionLanding(unit, placed, target, rules) {
  if (unit.station !== 'COMPANION' || rules.typeOf(unit) !== 'PROTOCOL' ||
      !rules.protocolStations().includes(target?.station) || !rules.canUse(unit,target.station) ||
      !occupancy(placed,rules).free(target.station).includes(target.slot)) return null;
  return {station:target.station,slot:target.slot,cls:null,assumed:false,options:[target.station]};
}

// Standing beside a slot only chooses distance within the eligible priority
// group. It cannot bypass the droid's own room or Astromech mission priority.
export function predictCompanionWorkLanding(unit, placed, target, rules) {
  if(unit.station!=='COMPANION')return null;
  const pick=workCandidates(unit,placed,rules).find(candidate=>same(candidate,target));
  return pick?{...pick,assumed:false,options:[pick.station]}:null;
}

function workCandidates(unit, placed, rules) {
  const { free } = occupancy(placed, rules), type = rules.typeOf(unit);
  const slots = station => rules.canUse(unit, station) ? free(station).map(slot => ({
    station, slot, cls: classOf(station, slot, rules)
  })) : [];
  if (type === 'PROTOCOL') {
    const protocol = rules.protocolStations().flatMap(slots);
    if (protocol.length) return protocol;
  } else if (!PRODUCTIVE.includes(type)) return [];
  const work = PRODUCTIVE.flatMap(slots).map(candidate => ({ ...candidate,
    priority: candidate.station === type ? (type === 'ASTROMECH' && candidate.cls === 'mission' ? 2 : 1) : 0
  }));
  if (work.length) {
    const priority = Math.max(...work.map(x => x.priority));
    return work.filter(x => x.priority === priority);
  }
  return slots('UPGRADE_CHIP');
}

function predictWorkByDistance(unit, placed, rules) {
  return chooseSlot(unit,workCandidates(unit,placed,rules),rules,placed.some(x=>x.positionUncertain));
}

// Which of several open stations the droid reaches first. A measured order for
// the droid's room settles it; otherwise the map distance is a guess and the
// caller marks the landing "check where it lands".
function nearest(unit, choices, rules) {
  const from = regionOfUnit(unit, rules);
  const order = from && typeof rules.nearestOrder === 'function' ? rules.nearestOrder(from) : null;
  if (Array.isArray(order) && choices.every(choice => order.includes(choice.station))) {
    const pick = order.map(station => choices.find(choice => choice.station === station)).find(Boolean);
    if (pick) return { ...pick, certain: true };
  }
  let best = null, bestGap = Infinity;
  for (const choice of choices) {
    const gap = from && choice.region ? Number(rules.distance(from, choice.region)) || 0 : 0;
    if (gap < bestGap) { best = choice; bestGap = gap; }
  }
  return best && { ...best, certain: false };
}

// Where "go to work" sends `unit` given the current occupancy. Returns
// {station, slot, cls, assumed, options} or null when Work is greyed out.
// `assumed` says the game's own distance rule decides between several
// stations, so the answer is a best guess the player should check.
// The droid's own slot still counts while the game decides (measured: a
// Battle droid in a full Battle room leaves for another room), so a working
// droid whose room has no other free slot overflows rather than staying.
export function predictWorkLanding(unit, placed, rules) {
  if (typeof rules.slotDistanceSquared === 'function') return predictWorkByDistance(unit, placed, rules);
  const { free } = occupancy(placed, rules);
  const type = rules.typeOf(unit);
  const landing = (station, assumed, options) => {
    const cls = station === 'ASTROMECH' ? (free(station).some(slot => rules.isMissionSlot(station, slot)) ? 'mission' : 'credit') : null;
    const slot = bookSlot(station, cls, free, rules);
    return slot === undefined ? null : { station, slot, cls, assumed, options };
  };
  const region = station => { const slot = free(station)[0]; return slot === undefined ? null : rules.regionOf(station, slot); };
  if (type === 'PROTOCOL') {
    const open = rules.protocolStations().filter(station => free(station).length && rules.canUse(unit, station));
    if (open.length) {
      // A Protocol slot in the droid's own room is the nearest; one open slot
      // there is certain, more than one is a guess.
      const here = regionOfUnit(unit, rules), local = open.filter(station => here && region(station) === here);
      if (local.length === 1) return landing(local[0], false, open);
      const choice = nearest(unit, (local.length ? local : open).map(station => ({ station, region: region(station) })), rules);
      return landing(choice.station, open.length > 1 && !choice.certain, open);
    }
    // No Protocol slot left: it works an ordinary slot like any other droid.
  } else if (!PRODUCTIVE.includes(type)) return null;
  else if (free(type).length) return landing(type, false, [type]);
  const others = PRODUCTIVE.filter(station => station !== type && free(station).length && rules.canUse(unit, station));
  if (others.length) {
    const choice = nearest(unit, others.map(station => ({ station, region: region(station) })), rules);
    return landing(choice.station, others.length > 1 && !choice.certain, others);
  }
  if (free('UPGRADE_CHIP').length && rules.canUse(unit, 'UPGRADE_CHIP')) return landing('UPGRADE_CHIP', false, ['UPGRADE_CHIP']);
  return null;
}

// Goal for a droid from where the optimised layout puts it.
function goalFor(unit, rules) {
  return { station: unit.station, cls: classOf(unit.station, unit.slot, rules) };
}

const goalMet = (position, goal, rules) => Boolean(position) && position.station === goal.station &&
  (goal.restoreSlot === undefined || position.slot === goal.restoreSlot) &&
  (goal.station !== 'ASTROMECH' || classOf(position.station, position.slot, rules) === goal.cls);

// A fusion batch needs a free Fusion Build slot for its result at the moment it
// is fused. When a walk cannot be completed only because a batch has nowhere to
// build, that batch waits for a later walk: it is dropped from this one, its
// inputs stay where they are, and the rest is planned again.
export function planOptimiseRoute(args = {}) {
  const batches = [...(args.target?.fusions || [])], waiting = [];
  const solve = input => {
    const route = planOnce(input);
    // Dense bases can need more alternative occupancy states. Retry only a
    // search failure, not an invalid/locked target, and keep the bound explicit.
    if (!route.complete && !input.options?.beamWidth && route.issues.some(text=>text.startsWith('No verified route'))) {
      const wider = planOnce({ ...input, options: { ...input.options, beamWidth: 192, advancedOnly: true } });
      if (wider.complete) return wider;
    }
    return route;
  };
  let result = solve(args);
  while (!result.complete && batches.length && result.fused.length < batches.length) {
    waiting.unshift({ batch: batches.pop(), reason: 'no Fusion Build slot is free for its result during this walk' });
    result = solve({ ...args, target: { ...args.target, fusions: batches } });
  }
  return waiting.length && result.complete ? { ...result, later: [...result.later, ...waiting] } : result;
}

// Reorder visits and nearby interactions only when replay confirms every
// command still lands in the same slot. Include entry and exit slot positions.
// This bounded local improvement preserves all commands and their uncertainty.
export function scourgeSubmissionTrips(steps){
  return steps.reduce((count,step,index)=>count+(step.type==='submit'&&(steps[index-1]?.type!=='submit'||steps[index-1]?.at!==step.at)?1:0),0);
}
export function optimiseWalkDistance(steps, {distance,slotDistanceSquared}) {
  let total=0,previous=null,previousRegion=null;
  for(const step of steps){
    const approach=step.approachSlot||step.approachProtocol;
    // Hand-ins happen at one Scourgedex console, not at the consumed droid's
    // Lounge slot. Its exact coordinates are not mapped, so use region distance.
    const point=step.type==='submit'?null:approach?step.to:step.from;
    // A Companion menu command is issued where the player already stands.
    if(!approach&&point?.station==='COMPANION')continue;
    const region=step.at==='ANY'?previousRegion:step.at;
    if(previousRegion!==null){
      const squared=previous&&point&&!previous.positionUncertain&&!point.positionUncertain?slotDistanceSquared?.(previous,point):null;
      total+=typeof squared==='number'&&Number.isFinite(squared)&&squared>=0?Math.sqrt(squared):Number(distance(previousRegion,region))||0;
    }
    previous=point||null;previousRegion=region;
  }
  return total;
}

export function shortenOptimiseWalk(steps, { distance, isValid, slotDistanceSquared, withinOnly=false, maxPasses=12 }) {
  // Drop a temporary out-and-back only when replaying the whole remaining plan
  // proves it unnecessary. A vacancy needed by an intervening command must stay.
  steps=[...steps];
  const sameSpot=(a,b)=>a&&b&&a.station===b.station&&a.slot===b.slot;
  let removed=true;
  while(removed){
    removed=false;
    outer:for(let i=0;i<steps.length;i++){
      const a=steps[i];if(a.type!=='move'||!a.unit||!a.from||!a.to)continue;
      for(let j=i+1;j<steps.length;j++){
        const b=steps[j];if(b.type!=='move'||!b.unit||keyOf(a.unit)!==keyOf(b.unit))continue;
        if(sameSpot(a.from,b.to)&&sameSpot(a.to,b.from)){
          const candidate=steps.filter((_,k)=>k!==i&&k!==j);
          if(isValid(candidate)){steps=candidate;removed=true;break outer;}
        }
        // Lounge slot numbers can change on a temporary return. Keep the
        // droid in its original slot and update its next command instead of
        // requiring an exact-slot round trip. Full replay checks vacancies,
        // predicted landings, locks and the final layout before accepting it.
        if(a.from.station==='LOUNGE'&&b.to?.station==='LOUNGE'&&sameSpot(a.to,b.from)){
          const next=steps.findIndex((step,k)=>k>j&&step.unit&&keyOf(step.unit)===keyOf(a.unit));
          if(next>=0&&steps[next].at===a.at&&sameSpot(steps[next].from,b.to)){
            const candidate=steps.flatMap((step,k)=>k===i||k===j?[]:
              [k===next?{...step,from:{...a.from}}:step]);
            if(isValid(candidate)){steps=candidate;removed=true;break outer;}
          }
        }
        break;
      }
    }
  }
  const groups = [];
  for (const step of steps) {
    if (!groups.length || groups.at(-1)[0].visit !== step.visit) groups.push([]);
    groups.at(-1).push(step);
  }
  const normalize = order => {
    const joined = [];
    for (const group of order) {
      if (joined.length && joined.at(-1)[0].at === group[0].at) joined.at(-1).push(...group);
      else joined.push([...group]);
    }
    return joined;
  };
  const length = order => slotDistanceSquared?optimiseWalkDistance(order.flat(),{distance,slotDistanceSquared})
    :order.reduce((sum, group, i) => sum + (i ? distance(order[i-1][0].at, group[0].at) : 0), 0);
  const shoppingTrips = order => order.filter(group => group.some(step => step.at === 'ICONIC_SHOP')).length;
  const submissionTrips = order => scourgeSubmissionTrips(order.flat());
  const flatten = order => order.flatMap((group, stop) => group.map(step => ({ ...step, stop, visit: `route-${stop}` }))).map((step, index) => ({ ...step, index }));
  let best = normalize(groups), bestDistance = length(best);
  for (let pass = 0; pass < maxPasses; pass++) {
    let improved = null, improvedDistance = bestDistance;
    const consider = order => {
      order = normalize(order);
      const current = improved || best, gap = length(order);
      // Cantina coordinates are not mapped. Prefer fewer trips there without
      // inventing a distance, then shorten the measured part of the base walk.
      if(shoppingTrips(order)>shoppingTrips(current))return;
      if(shoppingTrips(order)===shoppingTrips(current)){
        // Avoid leaving and reopening Scourgedex just to shorten a slot walk.
        if(submissionTrips(order)>submissionTrips(current))return;
        if(submissionTrips(order)===submissionTrips(current)&&(slotDistanceSquared ? gap>=improvedDistance-1e-6 : order.length > current.length || order.length === current.length && gap >= improvedDistance - 1e-6))return;
      }
      if (!isValid(flatten(order))) return;
      improved = order; improvedDistance = gap;
    };
    // Move the whole hand-in batch at once: single-step moves can get stuck
    // when two already-consecutive batches are separated by ordinary actions.
    for(let g=0;g<best.length;g++){
      if(scourgeSubmissionTrips(best[g])<2)continue;
      const submits=best[g].filter(step=>step.type==='submit'),other=best[g].filter(step=>step.type!=='submit');
      for(let at=0;at<=other.length;at++){
        const order=[...best];order[g]=[...other.slice(0,at),...submits,...other.slice(at)];consider(order);
      }
    }
    if(!withinOnly)for (let i = 0; i < best.length; i++) for (let j = 0; j < best.length; j++) {
      if (i === j) continue;
      const order = [...best], [group] = order.splice(i, 1);
      order.splice(j, 0, group); consider(order);
      if (j > i) consider([...best.slice(0, i), ...best.slice(i, j+1).reverse(), ...best.slice(j+1)]);
    }
    // Within a room, include the previous stop's exit and next stop's entry.
    // Replay the entire plan before accepting an insertion or reversal: a nearby
    // droid may still have to wait until another droid frees its destination.
    if(slotDistanceSquared||submissionTrips(best)>0)for(let g=0;g<best.length;g++)for(let i=0;i<best[g].length;i++)for(let j=0;j<best[g].length;j++){
      if(i===j)continue;
      const moved=[...best[g]],[step]=moved.splice(i,1);moved.splice(j,0,step);
      const order=[...best];order[g]=moved;consider(order);
      if(j>i){const reversed=[...best];reversed[g]=[...best[g].slice(0,i),...best[g].slice(i,j+1).reverse(),...best[g].slice(j+1)];consider(reversed);}
    }
    if (!improved) break;
    best = improved; bestDistance = improvedDistance;
  }
  const result=flatten(best);
  return { steps: result, stops: best.length, travelDistance: bestDistance, commands:result.length, assumed:result.filter(s=>s.assumed).length, buffers:result.filter(s=>s.buffer).length };
}

function planOnce({ initial, target, rules, options = {} } = {}) {
  const beamWidth = options.beamWidth || 64;
  // A fixed 24-stop ceiling truncated valid fusion/shopping plans just before
  // their final Companion swaps. Allow the route length to grow with the job;
  // the worker's time budget still bounds total search effort.
  const rosterSize=(initial?.placed?.length||0)+(initial?.overflow?.length||0)+(initial?.purchases?.length||0);
  const maxStops = options.maxStops || Math.max(24,rosterSize*2+(target?.fusions?.length||0)*2);
  const issues = [], later = [];
  const units = new Map();
  for (const unit of [...(initial?.placed || []), ...(initial?.overflow || [])]) units.set(keyOf(unit), { ...unit });
  const purchases = new Set();
  for (const unit of initial?.purchases || []) {
    const key = keyOf(unit);
    if (units.has(key) || unit.station || !rules.canPurchase?.(unit)) { issues.push('Invalid Iconic purchase.'); continue; }
    units.set(key, { ...unit }); purchases.add(key);
  }

  // ---- goals -------------------------------------------------------------
  const goals = new Map();
  for (const unit of target?.placed || []) if (units.has(keyOf(unit))) goals.set(keyOf(unit), { kind: 'place', ...goalFor(unit, rules) });
  for (const unit of target?.submissions || []) if(units.has(keyOf(unit))) goals.set(keyOf(unit),{kind:'submit'});
  for (const unit of target?.sell || []) if (units.has(keyOf(unit))) goals.set(keyOf(unit), { kind: 'sell' });
  for (const unit of target?.returns || []) if (units.has(keyOf(unit))) goals.set(keyOf(unit), { kind: 'return' });
  for (const key of purchases) if (goals.get(key)?.kind !== 'place') issues.push('A purchased Iconic needs a destination.');
  const fusions = [];
  for (const [index, batch] of (target?.fusions || []).entries()) {
    const inputs = (batch.inputs || []).map(keyOf);
    if (inputs.length !== 3 || inputs.some(key => !units.has(key))) { later.push({ batch, reason: 'inputs are not all on the base yet' }); continue; }
    fusions.push({ index, inputs, batch, done: false });
    for (const key of inputs) goals.set(key, { kind: 'fusion', fusion: index });
  }
  // A droid the layout could not place still stands somewhere in the game;
  // there is no command that takes it off the base.
  for (const unit of target?.overflow || []) {
    const key = keyOf(unit);
    if (units.has(key) && units.get(key).station) issues.push(`${unit.name} has no slot to go to: free a Lounge slot or sell it, then run Optimise again.`);
  }
  // These locks reserve the final companions, while allowing their seats to
  // break movement cycles. Keep the original identities and exact seat numbers.
  const companionLocks = new Map([...units].filter(([,unit])=>rules.allowTemporaryCompanionSwaps&&(unit.lockedSlot||target?.sellFuseOnly)&&unit.station==='COMPANION'&&!(goals.get(keyOf(unit))?.kind==='submit'&&rules.forceSubmit?.(unit))).map(([key,unit])=>[key,unit.slot]));
  for(const [key,slot] of companionLocks){
    const targetUnit=(target?.placed||[]).find(unit=>keyOf(unit)===key);
    if(targetUnit&&(targetUnit.station!=='COMPANION'||targetUnit.slot!==slot))issues.push(`${units.get(key).name} must return to its locked Companion slot.`);
    if(['sell','return','fusion'].includes(goals.get(key)?.kind))issues.push(`${units.get(key).name} is a reserved Companion and cannot be consumed.`);
    goals.set(key,{kind:'place',station:'COMPANION',restoreSlot:slot});
  }
  // In sell/fuse-only mode, a survivor already at its destination is not a
  // buffer for other jobs. Fusion inputs and a tank occupant moved to make
  // room remain movable; temporary companions must return to their exact seat.
  const stationary = new Set(target?.sellFuseOnly ? [...units].filter(([key,unit])=>{
    const goal=goals.get(key);
    return goal?.kind==='place'&&unit.station!=='COMPANION'&&goalMet(unit,goal,rules);
  }).map(([key])=>key) : []);
  const fixed = key => { const unit = units.get(key); return stationary.has(key) || unit.lockedSlot&&!companionLocks.has(key)&&!(goals.get(key)?.kind==='submit'&&rules.forceSubmit?.(unit)) || rules.isBuilding(unit); };
  // A seated Companion that can be swapped out is the only way into a Build
  // tank: the droid waits in the seat until the tank's finished occupant swaps
  // it in. So a tank is a target only while it holds such an occupant.
  const seatToSwap = [...units].some(([key, unit]) => unit.station === 'COMPANION' && !fixed(key));
  const tankToSwap = (station, key) => seatToSwap && [...units].some(([other, unit]) => other !== key && unit.station === station && !fixed(other));
  for (const [key, unit] of units) {
    const goal = goals.get(key);
    if (!goal) { goals.set(key, unit.station ? { kind: 'place', ...goalFor(unit, rules) } : { kind: 'stay' }); continue; }
    if (fixed(key) && (goal.kind !== 'place' || !goalMet(unit, goal, rules))) {
      issues.push(`${unit.name} is ${unit.lockedSlot ? 'locked' : 'still building'} and cannot move.`);
      goals.set(key, unit.station ? { kind: 'place', ...goalFor(unit, rules) } : { kind: 'stay' });
    }
    if (goal.kind === 'place' && ['BUILD', 'FUSION_BUILD'].includes(goal.station) && !goalMet(unit, goal, rules) && !tankToSwap(goal.station, key)) {
      issues.push(`${unit.name} cannot be moved into a Build slot; only a crafted droid appears there, or a Companion swapped in by the droid leaving it.`);
      goals.set(key, unit.station ? { kind: 'place', ...goalFor(unit, rules) } : { kind: 'stay' });
    }
  }

  // ---- feasibility of the target itself ----------------------------------
  // These describe why a droid may be unreachable, judged from the finished
  // layout alone. The walk can still get there when the room is full at the
  // moment of the command (droids sold or fused afterwards leave the gaps), so
  // they only become issues for droids the search really could not place.
  const hints = new Map();
  const hint = (key, text) => { if (!hints.has(key)) hints.set(key, []); hints.get(key).push(text); };
  const finalCount = new Map();
  const bump = (station, cls) => { const k = `${station}|${cls || ''}`; finalCount.set(k, (finalCount.get(k) || 0) + 1); };
  for (const [key, goal] of goals) if (goal.kind === 'place') bump(goal.station, goal.cls);
  const capacityOf = station => (rules.slots(station) || []).length;
  const missionCapacity = (rules.slots('ASTROMECH') || []).filter(slot => rules.isMissionSlot('ASTROMECH', slot)).length;
  const finalFull = station => station === 'ASTROMECH'
    ? (finalCount.get('ASTROMECH|mission') || 0) + (finalCount.get('ASTROMECH|credit') || 0) >= capacityOf(station)
    : (finalCount.get(`${station}|`) || 0) >= capacityOf(station);
  for (const [key, goal] of goals) {
    if (goal.kind !== 'place') continue;
    const unit = units.get(key), type = rules.typeOf(unit);
    if (goalMet(unit, goal, rules)) continue;
    if (goal.station === 'UPGRADE_CHIP' && !PRODUCTIVE.every(finalFull)) hint(key, `${unit.name} can only reach the Upgrade Chip once every Worker, Astromech and Battle slot is full, and the optimised layout leaves some empty.`);
    if (PRODUCTIVE.includes(goal.station) && PRODUCTIVE.includes(type) && goal.station !== type && !finalFull(type)) hint(key, `${unit.name} is a ${type[0] + type.slice(1).toLowerCase()} droid: Work only sends it to ${goal.station[0] + goal.station.slice(1).toLowerCase()} once every ${type[0] + type.slice(1).toLowerCase()} slot is full, and the optimised layout leaves some empty.`);
    if (type === 'ASTROMECH' && goal.station === 'ASTROMECH' && goal.cls === 'credit' && (finalCount.get('ASTROMECH|mission') || 0) < missionCapacity) hint(key, `${unit.name} would take an Astromech mission slot before a credit slot, and the optimised layout leaves a mission slot empty.`);
  }

  // ---- state ---------------------------------------------------------------
  // Goals travel with the state: two identical droids can trade goals, so the
  // one whose Work landing fits takes the job.
  const start = { pos: new Map(), sold: new Set(), staged: new Map(), stagedSlots: new Map(), clearedTraits: new Set(), fused: new Set(), built: new Set(), region: null, goals: new Map(goals) };
  for (const [key, unit] of units) if (unit.station) start.pos.set(key, { station: unit.station, slot: unit.slot, ...(unit.positionUncertain ? { positionUncertain: true } : {}) });
  const clone = state => ({ pos: new Map(state.pos), sold: new Set(state.sold), staged: new Map(state.staged), stagedSlots: new Map(state.stagedSlots), clearedTraits: new Set(state.clearedTraits), fused: new Set(state.fused), built: new Set(state.built), region: state.region, goals: new Map(state.goals) });
  const twins = (a, b) => a.name === b.name && a.variant === b.variant;
  // Copy identities are bookkeeping: keep equivalent copies already in the
  // required seats instead of emitting a swap which changes nothing in-game.
  for(const [key,goal] of start.goals){
    if(goal.kind!=='place'||goalMet(start.pos.get(key),goal,rules)||fixed(key)||companionLocks.has(key))continue;
    const twin=[...start.goals].find(([other,otherGoal])=>other!==key&&otherGoal.kind==='place'&&!fixed(other)&&!companionLocks.has(other)&&
      twins(units.get(key),units.get(other))&&JSON.stringify(units.get(key).trait||null)===JSON.stringify(units.get(other).trait||null)&&
      Boolean(units.get(key).noSell)===Boolean(units.get(other).noSell)&&
      goalMet(start.pos.get(key),otherGoal,rules)&&goalMet(start.pos.get(other),goal,rules));
    if(twin){start.goals.set(key,twin[1]);start.goals.set(twin[0],goal);}
  }

  // A finished droid swapped into a tank is a finished droid there: the walk
  // remembers it per state, and the layout it reports says so.
  const unitAs = (state, key) => ({...units.get(key),...(state.built.has(key)?{built:true}:{}),...(state.clearedTraits.has(key)?{trait:null}:{})});
  const placedOf = state => [...state.pos].map(([key, position]) => ({ ...unitAs(state, key), ...position }));
  const pending = state => {
    let count = 0;
    for (const [key, goal] of state.goals) {
      if (goal.kind === 'sell' || goal.kind === 'return' || goal.kind === 'submit') { if (!state.sold.has(key)) count++; }
      else if (goal.kind === 'fusion') { if (!state.fused.has(goal.fusion) && !state.staged.has(key)) count++; }
      else if (goal.kind === 'place') { if (!goalMet(state.pos.get(key), goal, rules)) count++; }
    }
    for (const fusion of fusions) if (!state.fused.has(fusion.index)) count++;
    return count;
  };
  // The same layout reached in a different room has a different onward walk.
  // Twin goal swaps and finished tanks also affect which commands remain legal.
  const signature = state => [...state.pos].map(([key, p]) => `${key}@${p.station}:${p.slot}:${!!p.positionUncertain}`).sort().join(',') + '|' + [...state.sold].sort().join(',') + '|' + [...state.staged.keys()].sort().join(',') + '|' + [...state.fused].sort().join(',')
    + '|' + [...state.clearedTraits].sort().join(',') + '|' + [...state.stagedSlots].map(([k,v])=>k+':'+v.slot).sort().join(',') + '|' + state.region + '|' + [...state.built].sort().join(',') + '|' + [...state.goals].map(([key, goal]) => `${key}:${goal.kind}:${goal.station || ''}:${goal.cls || ''}:${goal.fusion ?? ''}`).sort().join(',');
  const regionOfKey = (state, key) => { const p = state.pos.get(key); return p ? rules.regionOf(p.station, p.slot) : purchases.has(key) ? 'ICONIC_SHOP' : null; };
  const arrivalsInto = (state, station) => {
    let count = 0;
    for (const [key, goal] of state.goals) if (goal.kind === 'place' && goal.station === station && !goalMet(state.pos.get(key), goal, rules) && !state.sold.has(key) && !state.staged.has(key)) count++;
    return count;
  };

  const needsSubmissionSpace=state=>[...state.goals].some(([key,g])=>g.kind==='submit'&&!state.sold.has(key)&&state.pos.get(key)?.station!=='LOUNGE');
  const landedInTank = (state, key, station) => { if (['BUILD', 'FUSION_BUILD'].includes(station)) state.built.add(key); };
  // One command, applied to a copied state. Returns the step or null.
  const tryCommand = (state, key, kind, allowAssumed, commandRegion) => {
    const unit = unitAs(state,key), from = state.pos.get(key);
    let goal = state.goals.get(key);
    const placed = placedOf(state), { free } = occupancy(placed, rules);
    const step = { unit: { ...unit }, from: from ? { ...from } : undefined, at: (from && rules.regionOf(from.station, from.slot)) || 'ANY' };
    if (purchases.has(key) && !from) {
      if (commandRegion !== 'ICONIC_SHOP' || goal?.kind !== 'place' || !rules.canPurchase?.(unit)) return null;
      const slot = free('COMPANION')[0];
      if (slot === undefined) return null;
      const to = { station: 'COMPANION', slot };
      state.pos.set(key, to);
      return { ...step, type: 'buy', at: 'ICONIC_SHOP', to };
    }
    if (purchases.has(key) && ['sell','return','fusion','park'].includes(kind)) return null;
    // The Cantina is a separate trip. Send bought followers to storage from
    // here when possible, freeing the seat for the rest of the shopping list.
    if (purchases.has(key) && from?.station === 'COMPANION' && commandRegion === 'ICONIC_SHOP' &&
        kind !== 'buffer' && goal.station !== 'COMPANION') {
      return free('LOUNGE').length ? tryCommand(state, key, 'buffer', allowAssumed, commandRegion) : null;
    }
    if(kind==='submit'){
      if(!rules.canSubmit?.(unit)||fixed(key))return null;
      if(from?.station!=='LOUNGE')return tryCommand(state,key,'lounge',allowAssumed,commandRegion);
      state.sold.add(key);state.pos.delete(key);return {...step,type:'submit'};
    }
    if (kind === 'sell') { if(unit.noSell)return null; state.sold.add(key); state.pos.delete(key); return { ...step, type: 'sell' }; }
    if (kind === 'return') {
      if (unit.noSell || !rules.canReturn?.(unit) || fixed(key) || companionLocks.has(key)) return null;
      state.sold.add(key); state.pos.delete(key); return { ...step, type: 'return' };
    }
    if (kind === 'fusion') {
      const onTable = placed.filter(x => x.station === 'FUSION' && keyOf(x) !== key).length;
      if (state.staged.size + onTable >= 3) return null;
      // The table takes one batch at a time: mixing inputs of two batches
      // fills it with nothing to fuse.
      if ([...state.staged.values()].some(index => index !== goal.fusion)) return null;
      const occupied=[...placed,...[...state.stagedSlots].map(([k,p])=>({...unitAs(state,k),...p}))];
      const landing=from?.station==='FUSION'?from:predictStationLanding({...unit,...from},occupied,'FUSION',rules);
      if(!landing)return null;
      const firstVariant=fusions.find(f=>f.index===goal.fusion)?.batch.fusion?.firstVariant;
      if(firstVariant){
        const firstSlot=Math.min(...rules.slots('FUSION'));
        if((landing.slot===firstSlot)!==(unit.variant===firstVariant)||landing.assumed)return null;
      }
      state.stagedSlots.set(key,{station:'FUSION',slot:landing.slot,positionUncertain:Boolean(landing.assumed)});
      state.staged.set(key, goal.fusion); state.pos.delete(key);
      return { ...step, type: from?.station === 'FUSION' ? 'fuse-held' : 'fuse-in', to: 'FUSION', toSlot: landing.slot, assumed:Boolean(landing.assumed) };
    }
    if (kind === 'lounge' || kind === 'buffer') {
      const landing = predictStationLanding({ ...unit, ...from }, placed, 'LOUNGE', rules);
      if (!landing || landing.assumed && !allowAssumed) return null;
      const to = { station: 'LOUNGE', slot: landing.slot, positionUncertain: landing.assumed };
      state.pos.set(key, to);
      return { ...step, type: 'move', kind: 'lounge', buffer: kind === 'buffer', assumed: landing.assumed, to };
    }
    if (kind === 'park') {
      // The Fusion table doubles as a waiting room when the Lounge is full: the
      // Fusion button puts the droid on a free pad, and it is told where to go
      // from there later in the walk. Not while a batch is being gathered.
      if (state.staged.size || (goal.kind === 'place' && goal.station === 'FUSION' && fusions.some(fusion => !state.fused.has(fusion.index))) || (typeof rules.canPark === 'function' && !rules.canPark(unit))) return null;
      const slot = free('FUSION')[0];
      if (slot === undefined) return null;
      const assumed = typeof rules.slotDistanceSquared === 'function' && free('FUSION').length > 1;
      if (assumed && !allowAssumed) return null;
      const to = { station: 'FUSION', slot, positionUncertain: assumed };
      state.pos.set(key, to);
      return { ...step, type: 'move', kind: 'park', buffer: goal.kind !== 'place' || goal.station !== 'FUSION', assumed, to };
    }
    if (kind === 'companion') {
      const slot = goal.restoreSlot===undefined?bookSlot('COMPANION', null, free, rules):free('COMPANION').find(slot=>slot===goal.restoreSlot);
      if (slot === undefined) {
        // Both Companion slots taken: the droid's card offers Swap with a slot
        // instead, and the Companion in that slot takes the droid's old place.
        // Used when that place suits the Companion (its goal, or a room it can
        // simply wait in). A finished Build droid's card offers it too, and the
        // Companion then takes the tank.
        if (!from || from.station === 'COMPANION') return null;
        const leaving = [...state.pos].find(([other, position]) => {
          if(goal.restoreSlot!==undefined&&position.slot!==goal.restoreSlot)return false;
          if (position.station !== 'COMPANION' || other === key || twins(units.get(other),unit) || fixed(other) || state.sold.has(other) || state.staged.has(other)) return false;
          const otherGoal = state.goals.get(other);
          if (!otherGoal || otherGoal.kind !== 'place' || otherGoal.station === 'COMPANION') return false;
          // Let a passenger reach its work slot before restoring the borrowed
          // seat; swapping it back into Lounge would undo the pickup.
          if((rules.companionWorkLanding||rules.protocolCompanionLanding&&rules.typeOf(units.get(other))==='PROTOCOL') && commandFor(otherGoal)==='work' && !goalMet(from,otherGoal,rules))return false;
          // A finished tank is a room to wait in too: the old Companion can be told
          // Work or Lounge from there like any finished droid.
          return rules.canUse(units.get(other), from.station) && (['LOUNGE', 'FUSION', 'BUILD', 'FUSION_BUILD'].includes(from.station) || goalMet(from, otherGoal, rules));
        });
        if (!leaving) return null;
        const [other, seat] = leaving;
        state.pos.set(key, { station: 'COMPANION', slot: seat.slot });
        state.pos.set(other, { ...from });
        landedInTank(state, other, from.station);
        return { ...step, type: 'swap', kind: 'companion-swap', to: { station: 'COMPANION', slot: seat.slot }, withUnit: { ...units.get(other) }, withFrom: { ...seat } };
      }
      state.pos.set(key, { station: 'COMPANION', slot });
      return { ...step, type: 'move', kind: 'direct', to: { station: 'COMPANION', slot } };
    }
    if (kind === 'seat') {
      // The Companion seat as a waiting room: Swap on the droid's card puts it
      // in the seat and the Companion in its slot, whatever that slot is. The
      // droid leaves the seat when the occupant of the slot it wants presses
      // Swap in turn. This is how a finished Build droid gets out with every
      // room full, and how the droid it displaces ends up in the tank.
      // The droid whose goal is the seat gets there with its own Companion
      // command, never as a buffer.
      if (!from || from.station === 'COMPANION' || goal?.kind === 'place' && goal.station === 'COMPANION') return null;
      // The Companion coming out lands in this droid's slot, so it must belong
      // there: the slot is its goal, or it is the real Companion being parked
      // until the seat is free again. Anything else would strand it.
      const seats = [...state.pos].filter(([other, position]) => {
        if (position.station !== 'COMPANION' || other === key || twins(units.get(other),unit) || fixed(other) || state.sold.has(other) || state.staged.has(other)) return false;
        const otherGoal = state.goals.get(other);
        if (!otherGoal || otherGoal.kind !== 'place' || !(otherGoal.station === 'COMPANION' || goalMet(from, otherGoal, rules))) return false;
        return rules.canUse(units.get(other), from.station) && !(from.station === 'FUSION' && typeof rules.canPark === 'function' && !rules.canPark(units.get(other)));
      });
      const usefulSwap = seats.find(([other]) => goalMet(from, state.goals.get(other), rules));
      // Picking up a passenger should not displace a settled Companion when
      // another seat is empty. Preserve a tank occupant only when another
      // droid must swap into that tank; empty Build slots cannot be refilled.
      const preserveTank = ['BUILD', 'FUSION_BUILD'].includes(from.station) && arrivalsInto(state, from.station) > 0;
      const freeSeat = goal?.kind==='place' && commandFor(goal)==='work' ? bookSlot('COMPANION', null, free, rules) : undefined;
      if(!usefulSwap && !preserveTank && freeSeat!==undefined){
        state.pos.set(key, { station: 'COMPANION', slot: freeSeat });
        return { ...step, type: 'move', kind: 'direct', buffer: true, to: { station: 'COMPANION', slot: freeSeat } };
      }
      const seat = usefulSwap || seats[0];
      if (!seat) {
        // No Companion to trade with, but a seat is free: a droid bound for a
        // tank takes it with the Companion command and waits there for the
        // tank's occupant to swap it in.
        const freeSeat = goal?.kind==='place' && commandFor(goal)==='work' ? bookSlot('COMPANION', null, free, rules) : undefined;
        if (freeSeat === undefined) return null;
        state.pos.set(key, { station: 'COMPANION', slot: freeSeat });
        return { ...step, type: 'move', kind: 'direct', buffer: true, to: { station: 'COMPANION', slot: freeSeat } };
      }
      const [other, position] = seat;
      state.pos.set(key, { station: 'COMPANION', slot: position.slot });
      state.pos.set(other, { ...from });
      landedInTank(state, other, from.station);
      return { ...step, type: 'swap', kind: 'companion-swap', buffer: true, to: { station: 'COMPANION', slot: position.slot }, withUnit: { ...units.get(other) }, withFrom: { ...position } };
    }
    if (kind === 'work' || kind === 'transit') {
      let landing = predictWorkLanding({ ...unit, ...(from || {}) }, placed, rules);
      const protocolGoal = rules.typeOf(unit)==='PROTOCOL' && rules.protocolStations().includes(goal.station);
      const ambiguousProtocol = protocolGoal && landing?.assumed && (landing.candidates?.length ?? landing.options?.length ?? 0)>1;
      if(kind==='work'&&from?.station==='COMPANION'&&(rules.companionWorkLanding||protocolGoal&&rules.protocolCompanionLanding)&&(!goalMet(landing,goal,rules)||landing?.assumed)){
        const slot=free(goal.station).find(slot=>rules.regionOf(goal.station,slot)===commandRegion&&goalMet({station:goal.station,slot},goal,rules)),to={station:goal.station,slot};
        if(slot===undefined||commandRegion!==rules.regionOf(goal.station,slot))return null;
        const controlled=(rules.companionWorkLanding||rules.protocolCompanionLanding)?.({...unit,...from},placed,to);
        if(!controlled)return null;
        state.pos.set(key,{...to,positionUncertain:false});
        return {...step,type:'move',kind:'work',workCommand:true,approachSlot:Boolean(rules.companionWorkLanding),approachProtocol:protocolGoal,at:commandRegion,assumed:false,to:controlled};
      }
      // An uncertain Protocol origin cannot be promoted to whichever console
      // the target wants. Use the Companion approach instead.
      if(ambiguousProtocol)return null;
      if (!landing) return null;
      // A guessed landing is planned towards the goal when the goal is one of
      // the rooms the game may pick; the step tells the player to check.
      if (landing.assumed && !goalMet(landing, goal, rules) && goal.kind === 'place' && (landing.options || []).includes(goal.station)) {
        const { free } = occupancy(placed, rules), cls = goal.station === 'ASTROMECH' ? (free('ASTROMECH').some(slot => rules.isMissionSlot('ASTROMECH', slot)) ? 'mission' : 'credit') : null;
        const candidate = landing.candidates?.find(x => goalMet(x, goal, rules));
        const slot = candidate?.slot ?? (landing.candidates ? undefined : bookSlot(goal.station, cls, free, rules));
        if (slot !== undefined) landing = { ...landing, station: goal.station, slot, cls: candidate?.cls ?? cls };
      }
      if (kind !== 'transit' && !goalMet(landing, goal, rules)) {
        // An identical droid may be waiting for exactly this landing: let the
        // two swap jobs rather than walk one past the other.
        const twin = [...state.goals].find(([other, otherGoal]) => !companionLocks.has(key) && !companionLocks.has(other) && other !== key && otherGoal.kind === 'place' && twins(units.get(other), unit) && !fixed(other) &&
          !state.sold.has(other) && !state.staged.has(other) && !goalMet(state.pos.get(other), otherGoal, rules) && goalMet(landing, otherGoal, rules));
        if (!twin) return null;
        state.goals.set(twin[0], goal); state.goals.set(key, twin[1]); goal = twin[1];
      }
      if (landing.assumed && !allowAssumed) return null;
      state.pos.set(key, { station: landing.station, slot: landing.slot, positionUncertain: landing.assumed });
      return { ...step, type: 'move', kind: 'work', workCommand: true, ...(kind === 'transit' ? { buffer: true } : {}), assumed: landing.assumed, options: landing.options, to: { station: landing.station, slot: landing.slot, cls: landing.cls, assumed: landing.assumed, positionUncertain: landing.assumed } };
    }
    return null;
  };
  const commandFor = goal => ['sell','return','submit'].includes(goal.kind) ? goal.kind : goal.kind === 'fusion' ? 'fusion'
    : goal.station === 'LOUNGE' ? 'lounge' : goal.station === 'FUSION' ? 'park' : goal.station === 'COMPANION' ? 'companion' : 'work';
  const tryFuse = (state, region) => {
    if (region !== 'FUSION') return null;
    for (const fusion of fusions) {
      if (state.fused.has(fusion.index) || !fusion.inputs.every(key => state.staged.has(key))) continue;
      const { free } = occupancy(placedOf(state), rules);
      if (placedOf(state).some(x => x.station === 'FUSION')) continue;
      const slot = free('FUSION_BUILD')[0];
      if (slot === undefined) continue;
      for (const key of fusion.inputs) {
        if(traitAmount(unitAs(state,key),14,'FUSION')){state.pos.set(key,state.stagedSlots.get(key));state.clearedTraits.add(key);state.goals.set(key,{kind:'place',station:'FUSION'});}
        else state.goals.set(key,{kind:'done'});
        state.staged.delete(key);state.stagedSlots.delete(key);
      }
      state.fused.add(fusion.index);
      const result = fusion.batch.resultUnit ? { ...fusion.batch.resultUnit, built: false } : null;
      const assumed = typeof rules.slotDistanceSquared === 'function' && free('FUSION_BUILD').length > 1;
      if (result) { units.set(keyOf(result), { ...result }); state.pos.set(keyOf(result), { station: 'FUSION_BUILD', slot, positionUncertain: assumed }); }
      return { type: 'fuse', at: 'FUSION', assumed, fusion: fusion.batch.fusion, unit: fusion.batch.unit || null, resultUnit: result, inputs: [...fusion.inputs], to: 'FUSION_BUILD', toSlot: slot, waitForBuild: false, text: fusion.batch.text };
    }
    return null;
  };

  // Everything worth doing in one region, in a sensible order, until nothing
  // else is legal. Buffers park a droid in the Lounge so its slot frees up.
  const visit = (state, region, policy) => {
    const steps = [], buffered = new Set();
    // A droid with no room of its own (your Companion walks with you) takes its
    // command at whichever stop you are already making.
    const inRegion = key => { const here = regionOfKey(state, key); return here === region || here === null; };
    const open = () => [...state.goals].filter(([key, goal]) => !idle(goal) && !fixed(key) && inRegion(key) && !state.sold.has(key) && !state.staged.has(key) && !(goal.kind === 'place' && goalMet(state.pos.get(key), goal, rules)));
    let progress = true;
    while (progress) {
      progress = false;
      // Make one reusable Lounge space without selling its retained occupant.
      // Hold that occupant in transit until the outstanding hand-ins finish.
      if(needsSubmissionSpace(state)&&!occupancy(placedOf(state),rules).free('LOUNGE').length&&![...state.pos].some(([key,p])=>p.station==='LOUNGE'&&state.goals.get(key)?.kind==='submit')){
        const holder=[...state.pos].find(([key,p])=>p.station==='LOUNGE'&&regionOfKey(state,key)===region&&!fixed(key)&&state.goals.get(key)?.kind==='place'&&state.goals.get(key)?.station==='LOUNGE'&&!buffered.has(key));
        if(holder){
          const moved=(policy.parkFirst?['park','transit','seat']:['transit','park','seat']).reduce((found,kind)=>found||tryCommand(state,holder[0],kind,policy.assumed,region),null);
          if(moved){buffered.add(holder[0]);steps.push({...moved,buffer:true});progress=true;}
        }
      }
      // Storage on the Fusion table is a final destination, not a reason to
      // block every batch. Clear retained copies temporarily, then restore
      // them once all batches finish. Locks still prohibit moving a copy.
      if (region === 'FUSION' && fusions.some(fusion => !state.fused.has(fusion.index))) {
        for (const [key, position] of state.pos) {
          const goal = state.goals.get(key);
          if (position.station !== 'FUSION' || fixed(key) || goal?.kind !== 'place' || goal.station !== 'FUSION') continue;
          const buffer = tryCommand(state, key, 'buffer', policy.assumed, region);
          if (buffer) { steps.push(buffer); progress = true; }
        }
      }
      // Purchases arrive as Companions. Free one seat, then buy immediately so
      // restoring a reserved Companion cannot take the seat back first.
      if (region === 'ICONIC_SHOP') {
        const waiting = [...purchases].find(key => !state.pos.has(key));
        if (waiting && !occupancy(placedOf(state), rules).free('COMPANION').length) {
          const passengers = [...state.pos].filter(([key, p]) => p.station === 'COMPANION' && !fixed(key));
          const passenger = passengers.find(([key]) => purchases.has(key)) || passengers[0];
          if (passenger) {
            const buffer = tryCommand(state, passenger[0], 'buffer', policy.assumed, region);
            if (buffer) {
              steps.push(buffer, tryCommand(state, waiting, 'buy', policy.assumed, region));
              progress = true;
            }
          }
        }
      }
      // A droid bound for another type of room can only leave while its own
      // room is full, so those go first, before anything opens a slot here.
      const choices = open();
      if (policy.reverseTies) choices.reverse();
      const order = choices.sort(([a, ga], [b, gb]) => rank(ga, units.get(a)) - rank(gb, units.get(b)));
      for (const [key, goal] of order) {
        // An earlier command in this pass may already have settled this droid
        // (a Companion Swap drops the old Companion straight into the Lounge).
        if (goal.kind === 'place' && goalMet(state.pos.get(key), goal, rules)) continue;
        if(goal.kind==='place'&&goal.station==='LOUNGE'&&state.pos.get(key)?.station!=='LOUNGE'&&needsSubmissionSpace(state)&&occupancy(placedOf(state),rules).free('LOUNGE').length===1)continue;
        // A finished droid in a tank another droid is bound for must leave by
        // Swap, so that droid is swapped in; Work or Lounge would empty the tank.
        const here = state.pos.get(key);
        // Only those two empty it: a sale, a fusion or the droid's own Companion swap go ahead.
        if (here && ['BUILD', 'FUSION_BUILD'].includes(here.station) && arrivalsInto(state, here.station) > 0 && ['work', 'lounge', 'park', 'submit'].includes(commandFor(goal))) continue;
        const step = tryCommand(state, key, commandFor(goal), policy.assumed, region);
        if (step) { steps.push(step); progress = true; }
      }
      const fuse = tryFuse(state, region);
      if (fuse) { steps.push(fuse); progress = true; }
      if (!progress && steps.filter(step => step.buffer).length < policy.buffers) {
        const { free } = occupancy(placedOf(state), rules);
        // Waiting rooms in the order this policy prefers: the Lounge, a Fusion
        // pad, and the Companion seat (a Swap), which some walks need first.
        const rooms = [policy.transit ? 'transit' : null, free('LOUNGE').length ? 'buffer' : null, free('FUSION').length && !state.staged.size ? 'park' : null, policy.seats ? 'seat' : null].filter(Boolean);
        if (policy.seatsFirst) rooms.sort((a, b) => (a === 'seat' ? -1 : 0) - (b === 'seat' ? -1 : 0));
        if (policy.parkFirst) rooms.sort((a, b) => (a === 'park' ? -1 : 0) - (b === 'park' ? -1 : 0));
        if (!rooms.length) break;
        // The Companion standing in for a droid that took its seat is holding
        // that slot; it goes back to the seat with its own command, never a
        // waiting room. The droid in the seat waits there until the occupant
        // of the slot it wants swaps it out. A droid in a tank leaves only
        // through the seat: parked anywhere else it leaves an empty tank no
        // droid can ever enter.
        // A droid bound for a tank has to wait in the seat first, whether or
        // not anything is waiting for its own slot.
        const candidates = open().filter(([key, goal]) => !buffered.has(key) && goal.kind === 'place' && state.pos.has(key) && state.pos.get(key).station !== 'COMPANION' && goal.station !== 'LOUNGE' && goal.station !== 'COMPANION')
          .filter(([key, goal]) => {
            // An empty tank takes nobody, so a free tank slot is no room for
            // the droids bound there: the occupant still has to swap them in.
            const station = state.pos.get(key).station, room = ['BUILD', 'FUSION_BUILD'].includes(station) ? 0 : free(station).length;
            const companionReposition = (rules.companionWorkLanding||rules.protocolCompanionLanding&&rules.typeOf(units.get(key))==='PROTOCOL') && commandFor(goal)==='work';
            const prediction = predictWorkLanding({ ...units.get(key), ...state.pos.get(key) }, placedOf(state), rules);
            // Finished tank droids also need a Companion approach when Work
            // would land elsewhere. The tank filter below allows only a seat,
            // preserving an occupant for any required return swap.
            const distanceBlocked = (companionReposition || typeof rules.slotDistanceSquared === 'function') && (companionReposition || policy.reposition || !['LOUNGE', 'FUSION'].includes(station)) &&
              commandFor(goal) === 'work' && (!goalMet(prediction, goal, rules) || companionReposition && prediction?.assumed && (prediction.candidates?.length??prediction.options?.length??0)>1);
            return arrivalsInto(state, station) > room || ['BUILD', 'FUSION_BUILD'].includes(goal.station) || distanceBlocked;
          });
        if (policy.reverseTies) candidates.reverse();
        for (const pick of candidates) {
          const inTank = ['BUILD', 'FUSION_BUILD'].includes(state.pos.get(pick[0]).station);
          const fromStation = state.pos.get(pick[0]).station;
          const step = rooms.filter(room => (!inTank || room === 'seat') && !(fromStation === 'LOUNGE' && room === 'buffer') && !(fromStation === 'FUSION' && room === 'park')).reduce((found, room) => found || tryCommand(state, pick[0], room, policy.assumed, region), null);
          if (step) { buffered.add(pick[0]); steps.push(step); progress = true; break; }
        }
      }
    }
    return steps;
  };
  // Search heuristic, not a proven lower bound: a Swap can resolve work in
  // another room without visiting it.
  const stopsLeft = state => regionsWithWork(state).length;
  // A droid bound for a tank must be in the seat before the tank's occupant
  // moves, so it comes right after the storage commands.
  const rank = (goal, unit) => ['sell','return','submit'].includes(goal.kind) ? 0 : goal.kind === 'fusion' ? 1 : goal.station === 'COMPANION' ? 2 : goal.station === 'LOUNGE' ? 3 : ['BUILD', 'FUSION_BUILD'].includes(goal.station) ? 3.5
    : goal.station === 'UPGRADE_CHIP' ? 7 : PRODUCTIVE.includes(goal.station) && goal.station !== rules.typeOf(unit) ? 4 : goal.cls === 'credit' ? 6 : 5;
  const idle = goal => goal.kind === 'stay' || goal.kind === 'done';
  const regionsWithWork = state => {
    const regions = new Set();
    if(needsSubmissionSpace(state)&&!occupancy(placedOf(state),rules).free('LOUNGE').length)for(const [key,p] of state.pos)if(p.station==='LOUNGE'&&!fixed(key)&&state.goals.get(key)?.kind==='place')regions.add(regionOfKey(state,key));
    for (const [key, goal] of state.goals) {
      if (idle(goal) || fixed(key) || state.sold.has(key) || state.staged.has(key)) continue;
      if (goal.kind === 'place' && goalMet(state.pos.get(key), goal, rules)) continue;
        if(goal.kind==='place'&&goal.station==='LOUNGE'&&state.pos.get(key)?.station!=='LOUNGE'&&needsSubmissionSpace(state)&&occupancy(placedOf(state),rules).free('LOUNGE').length===1)continue;
      if(state.pos.get(key)?.station==='COMPANION'&&commandFor(goal)==='work'&&(rules.companionWorkLanding||rules.typeOf(units.get(key))==='PROTOCOL'&&rules.protocolCompanionLanding)){
        for(const slot of rules.slots(goal.station))if(goalMet({station:goal.station,slot},goal,rules))regions.add(rules.regionOf(goal.station,slot));
      }else regions.add(regionOfKey(state, key) || 'ANY');
    }
    // 'Anywhere' is only a stop of its own when no room has work to join.
    if (regions.size > 1) regions.delete('ANY');
    for (const fusion of fusions) if (!state.fused.has(fusion.index)) regions.add('FUSION');
    return [...regions];
  };
  const CERTAIN_POLICIES = [{ assumed: false, buffers: 0 }, { assumed: false, buffers: 1 }, { assumed: false, buffers: 99 }, { assumed: false, buffers: 99, seats: true }, { assumed: false, buffers: 99, seats: true, seatsFirst: true }];
  const ALL_POLICIES = [...CERTAIN_POLICIES, { assumed: true, buffers: 0 }, { assumed: true, buffers: 99 }, { assumed: true, buffers: 99, seats: true, seatsFirst: true }];
  const searches = [CERTAIN_POLICIES, ALL_POLICIES];
  if (typeof rules.slotDistanceSquared === 'function') {
    // A different waiting room can change which free station is nearest.
    CERTAIN_POLICIES.push({ assumed: false, buffers: 99, parkFirst: true });
    ALL_POLICIES.push({ assumed: true, buffers: 99, parkFirst: true });
    // Keep the simpler search independent: extra detours must not crowd its
    // short routes out of the beam. Advanced searches can only improve them.
    searches.push([...CERTAIN_POLICIES.map(p=>({...p,reposition:true})), { assumed: false, buffers: 99, reverseTies: true, reposition: true }, { assumed: false, buffers: 99, transit: true, reposition: true }]);
    searches.push([...ALL_POLICIES.map(p=>({...p,reposition:true})), { assumed: true, buffers: 99, reverseTies: true, reposition: true }, { assumed: true, buffers: 99, transit: true, reposition: true }]);
  }

  // ---- beam search over stops --------------------------------------------
  // Nodes at one depth have made the same number of stops. Rank remaining
  // work first, then commands, uncertainty and travel. Separate simple and
  // certain searches preserve routes that extra detours could crowd out.
  const root = { state: start, steps: [], stops: 0, commands: 0, assumed: 0, buffers: 0, walk: 0 };
  let best = null, bestPending = pending(start), found = null;
  // A temporary placement is extra work until the droid reaches its goal.
  const cost = (a, b) => a.commands - b.commands || a.assumed - b.assumed || a.walk - b.walk || a.buffers - b.buffers;
  const better = (a, b) => a.stopsLeft - b.stopsLeft || a.pendingLeft - b.pendingLeft || cost(a, b);
  if (bestPending === 0) return finish(root);
  const searchOrder = options.advancedOnly && searches.length > 2 ? searches.slice(2)
    : options.firstComplete ? [ALL_POLICIES, ...searches.filter(policies=>policies!==ALL_POLICIES)] : searches;
  for (const POLICIES of searchOrder) {
  let beam = [root];
  const seen = new Map();
  for (let depth = 0; depth < Math.min(maxStops, found?.stops ?? maxStops); depth++) {
    const next = [];
    for (const node of beam) {
      for (const region of regionsWithWork(node.state)) {
        const variants = new Map();
        for (const policy of POLICIES) {
          const state = clone(node.state);
          const steps = visit(state, region, policy);
          if (!steps.length) continue;
          state.region = region;
          const sig = signature(state);
          const prior = variants.get(sig);
          if (prior && (prior.steps.length < steps.length || prior.steps.length === steps.length && prior.steps.filter(s=>s.assumed).length <= steps.filter(s=>s.assumed).length)) continue;
          variants.set(sig, { state, steps });
        }
        for (const [sig, { state, steps }] of variants) {
          const child = {
            state, steps: [...node.steps, ...steps.map(step => ({ ...step, at: step.at === 'ANY' ? region : step.at, stop: depth }))],
            stops: depth + 1, commands: node.commands + steps.length,
            assumed: node.assumed + steps.filter(step => step.assumed).length,
            buffers: node.buffers + steps.filter(step => step.buffer).length,
            walk: node.walk + (node.state.region ? Number(rules.distance(node.state.region, region)) || 0 : 0)
          };
          child.state.region = region;
          child.pendingLeft = pending(child.state);
          child.stopsLeft = child.pendingLeft ? stopsLeft(child.state) : 0;
          const key = sig;
          if (seen.has(key) && (seen.get(key).stops < child.stops || seen.get(key).stops === child.stops && better(seen.get(key), child) <= 0)) continue;
          seen.set(key, child);
          next.push(child);
        }
      }
    }
    if (!next.length) break;
    next.sort(better);
    const complete = next.filter(node => node.pendingLeft === 0).sort(cost);
    if (complete.length) {
      if (options.firstComplete) return finish(complete[0]);
      const rank = node => [node.stops, node.commands, node.assumed, node.walk, node.buffers];
      const lexLess = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
      if (!found || lexLess(rank(complete[0]), rank(found))) found = complete[0];
      break;
    }
    if (next[0].pendingLeft < bestPending) { best = next[0]; bestPending = next[0].pendingLeft; }
    beam = next.slice(0, beamWidth);
  }
  }
  if (found) return finish(found);
  const partial = best || root;
  const blockedKeys = [...partial.state.goals].filter(([key, goal]) => !idle(goal) && !partial.state.sold.has(key) && !partial.state.staged.has(key) && !(goal.kind === 'place' && goalMet(partial.state.pos.get(key), goal, rules)))
    .map(([key]) => key);
  for (const key of blockedKeys) for (const text of hints.get(key) || []) if (!issues.includes(text)) issues.push(text);
  const blocked = blockedKeys.map(key => units.get(key).name);
  if (blocked.length) issues.push(`No verified route was found to the optimised layout for: ${[...new Set(blocked)].join(', ')}.`);
  if (!blocked.length && fusions.some(fusion => !partial.state.fused.has(fusion.index))) issues.push('A fusion in this plan has no free Fusion Build slot for its result. Finish or move a droid out of Fusion Build, then run Optimise again.');
  return finish(partial, false);

  function finish(node, complete = true) {
    const steps = node.steps.map((step, index) => ({ ...step, index }));
    const finalPlaced = placedOf(node.state);
    // Steps issued from the Companion menu or the roster carry no room: they
    // join whichever stop they were issued in.
    let visitIndex = -1, lastStop = null;
    for (const step of steps) {
      if (step.stop !== lastStop) { visitIndex++; lastStop = step.stop; }
      step.visit = `route-${visitIndex}`;
    }
    // Goals as they ended up, after any identical droids traded jobs.
    const resolvedGoals = [...node.state.goals].filter(([, goal]) => goal.kind === 'place').map(([key, goal]) => ({ ...unitAs(node.state, key), ...(node.state.pos.get(key) || { station: goal.station, slot: -1 }) }));
    return { steps, finalPlaced, resolvedGoals, complete: complete && issues.length === 0, stops: node.stops, commands: node.commands, assumed: node.assumed, travelDistance: node.walk, buffers: node.buffers, issues, later,
      sold: [...node.state.sold].filter(key=>!['return','submit'].includes(goals.get(key)?.kind)), submitted:[...node.state.sold].filter(key=>goals.get(key)?.kind==='submit'), returned:[...node.state.sold].filter(key=>goals.get(key)?.kind==='return'), staged: [...node.state.staged.keys()], fused: [...node.state.fused] };
  }
}
