// Keep the ordinary planner's protection decisions, without its rearrangement.
// Current earners stay: selling one would rely on a replacement moving to work.
export function sellFuseProjection(base, planned, {isWorking}) {
  const key = unit => `${unit.source}:${unit.unit}`;
  const originals = new Map([...base.placed, ...(base.overflow || [])].map(unit => [key(unit), unit]));
  const sell = (planned.sell || []).filter(unit => {
    const current = originals.get(key(unit));
    return current && !isWorking(current) && !current.noSell && !current.lockedSlot && current.variant !== 'SCOURGE';
  }).map(unit => ({...unit, ...originals.get(key(unit))}));
  const sold = new Set(sell.map(key));
  const details = new Map([...(planned.placed || []), ...(planned.overflow || [])].map(unit => [key(unit), unit]));
  const keep = unit => ({...details.get(key(unit)), ...unit});
  return {
    sellFuseOnly: true,
    placed: base.placed.filter(unit => !sold.has(key(unit))).map(keep),
    overflow: (base.overflow || []).filter(unit => !sold.has(key(unit))).map(keep),
    sell, fusing: [], returns: [], submissions: []
  };
}
