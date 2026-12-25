// What the device says of its gear: positions counted from the easiest, or teeth. Virtual gears have neither.
export function gearPositions(gear) {
  if (!gear || gear.virtual) return null;
  if (gear.frontTeeth) return { chainring: `${gear.frontTeeth} teeth`, sprocket: `${gear.rearTeeth} teeth` };
  return { chainring: `${gear.front}/${gear.fronts}`, sprocket: `${gear.rear}/${gear.rears}` };
}

export function gearText(gear) {
  const positions = gearPositions(gear);
  return positions ? `Chainring ${positions.chainring} · Sprocket ${positions.sprocket}` : '';
}
