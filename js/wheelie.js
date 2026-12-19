import { sleep } from './timing.js';

/**
 * A horse's neigh for the buzzer, as `[hertz, milliseconds]`: a squeal that climbs, then a
 * stutter that wavers on its way down.
 */
export const NEIGH = [
  [900, 110], [1300, 110], [1800, 280],
  [1700, 90], [1500, 90], [1600, 90], [1350, 90], [1450, 90], [1200, 90], [1250, 90], [1000, 90],
  [850, 110], [700, 160],
];

/** The secret of the space bar: `robot` (see RobotHub) does a wheelie and then neighs like a horse. */
export async function wheelie(robot, signal) {
  await robot.wheelie(signal);
  for (const [hz, ms] of NEIGH) {
    signal?.throwIfAborted();
    await robot.playTone(hz, ms);
    await sleep(ms, signal);
  }
}
