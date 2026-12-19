import { correctedSpinTime } from './radar.js';

/** A timed spin is corrected at most this many times, or until the gyro sees it this close to what is wanted. */
const CHECKS = 3;
const CLOSE_DEGREES = 2;
/** A spin that turned less than this part of what was wanted was no spin: the robot is held, or its wheels are in the air. */
const LEAST_TURNED = 0.25;

/**
 * Finds, with the gyro, how long the wheels must run for a timed spin of `degrees`: the robot
 * spins to the right and back to the left during `ms`, sees how far each went, corrects the time
 * and tries again. `fit(ms)` gives the nearest time the tuning may take. Resolves with
 * `{ ms, right, left }`, the time found and what the last two spins turned, or with null when
 * the gyro did not see the robot turn.
 */
export async function fitSpin(mbot, { ms, degrees, fit = (value) => value, signal }) {
  for (let check = 0; ; check++) {
    const right = await mbot.measureSpin(1, ms, signal);
    const left = await mbot.measureSpin(-1, ms, signal);
    if (right === null || left === null) return null;
    const turned = (right + left) / 2;
    if (turned < degrees * LEAST_TURNED) return null;
    const next = fit(correctedSpinTime(ms, turned, degrees));
    if (Math.abs(turned - degrees) <= CLOSE_DEGREES || check === CHECKS || next === ms) return { ms, right, left };
    ms = next;
  }
}
