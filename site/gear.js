// Positions reported by the device, counted from the easiest gear. Virtual gears have no such positions.
export function gearPositions(gear) {
  if (!gear || gear.virtual) return null;
  return { chainring: `${gear.front}/${gear.fronts}`, sprocket: `${gear.rear}/${gear.rears}` };
}

export function gearText(gear) {
  const positions = gearPositions(gear);
  return positions ? `Chainring ${positions.chainring} · Sprocket ${positions.sprocket}` : '';
}
