/**
 * A horse's neigh for the buzzer, as `[hertz, milliseconds]`, played without a gap between the
 * notes: a squeal that climbs, wavers at the top and then falls, still wavering, to a low snort.
 */
export const NEIGH = neigh();

function neigh() {
  const notes = [];
  for (let hz = 1100; hz < 2300; hz *= 1.2) notes.push([Math.round(hz), 30]);
  for (let waver = 0; waver < 8; waver++) notes.push([waver % 2 ? 2000 : 2300, 35]);
  for (let hz = 2150; hz > 700; hz *= 0.93) notes.push([Math.round(notes.length % 2 ? hz * 0.86 : hz), 40]);
  return [...notes, [560, 60], [450, 70], [380, 90]];
}

/** The secret of the space bar: `robot` (see RobotHub) does a wheelie and then neighs like a horse. */
export async function wheelie(robot, signal) {
  await robot.wheelie(signal);
  await robot.playRun(NEIGH, signal);
}
