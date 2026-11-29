// Consumption protection is separate from movement: No sell copies may work
// and move, but cannot be offered as inputs to a fusion.
export function fusionInputEligible(unit){
 return !unit.noSell&&!unit.lockedSlot&&!unit.locked&&!unit.lockedCompanion&&
  !(['BUILD','FUSION_BUILD'].includes(unit.station||unit.preferred)&&!unit.built);
}
