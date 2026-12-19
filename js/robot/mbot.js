import { sleep } from '../timing.js';
import { buttonRequest, distanceRequest, GYRO_LEANS, gyroRequest, headingRequest, leanRequest, lightRequest, lightsPacket, lineRequest, ReplyParser, resetPacket, sensorRequest, tonePacket, versionRequest, wheelsPacket } from './protocol.js';
import { driveTime, FULL_SPEED, SPIN_LOST_MS, squareOf, turnTime, WHEELIE_SQUARES } from './tuning.js';

const REPLY_TIMEOUT_MS = 400;
/** Each question carries a number, so answers are not mixed up when two are waiting. */
const LAST_INDEX = 250;
/** The sensor answers 400 cm when it sees nothing, and 0 when it could not measure. */
export const OUT_OF_SIGHT_CM = 400;
/** The distance between the mBot's two wheels. */
const WHEEL_GAP_CM = 11.5;
/** About how far the eyes sit in front of the point the mBot turns around. */
export const EYES_AHEAD_CM = 10;
const SEEK_LIMIT_MS = 8000;
const SEEK_POLL_MS = 80;
const LIGHTS_OFF = [0, 0, 0];
/**
 * The robot holds a note longer than it is asked to: about 1.28 times, at every pitch (measured
 * on a real mBot with firmware 06.01.009). So it is asked for less.
 */
const NOTE_STRETCH = 1.28;
/** Time for a note to reach the robot and for the robot to start listening again after it. */
const NOTE_MARGIN_MS = 55;
const SHORTEST_NOTE_MS = 30;
/**
 * In a run of notes each one is sent this long before the one before it ends, so that it is
 * waiting in the robot when its turn comes. Two or three short notes wait at a time, well inside
 * the 64 bytes the robot can keep.
 */
const RUN_LEAD_MS = 80;
/** What to ask the robot for, so that a note is over `ms` after it was sent. */
export const noteLength = (ms) => Math.max(SHORTEST_NOTE_MS, Math.round((ms - NOTE_MARGIN_MS) / NOTE_STRETCH));
/**
 * To change its lights the firmware switches its interrupts off for a moment, and could lose a
 * byte that arrives right then. A real mBot answered 60 of 60 questions sent in the same write
 * as a colour change, so this pause is only a small margin.
 */
const LIGHTS_DEAF_MS = 40;
/**
 * A reset is said this many times, this far apart: a robot in the middle of a garbled packet
 * swallows the first one.
 */
const RESET_TIMES = 3;
const RESET_GAP_MS = 120;
/** While a job has the robot's full attention, its lights change no more often than this. */
const ATTENTIVE_LIGHTS_EVERY_MS = 500;
/** Between the short drive that puts the axle in place and the turn, the robot rests this long. */
const PIVOT_REST_MS = 100;
/** A turn measured by the gyro is left alone when it is this close to what was asked. */
const GYRO_CLOSE_DEGREES = 2;
/** After the wheels stop, the robot takes this long to stand still. */
const GYRO_SETTLE_MS = 150;
/** A turn is put right at most this many times. */
const GYRO_FIXES = 3;
/** How far the robot turns after it is told to stop, until it has been seen doing it. */
const GYRO_COAST_DEGREES = 12;
/** A gyro that stops answering must not keep the robot spinning: the wheels stop after this many times the timed turn. */
const GYRO_PATIENCE = 1.3;
/** What a measured turn missed is made up for by the next one, unless it is more than this: then the gyro is not to be believed. */
const GYRO_MOST_OWED = 45;

/** The shortest way from one heading to another, in degrees: −180 to 180. */
export const turnBetween = (from, to) => ((((to - from + 180) % 360) + 360) % 360) - 180;

/** A waiting note goes this much later than the other waiting packets, which it would otherwise keep waiting. */
const NOTE_GOES_LAST_MS = 20;

/** The real mBot, driven over a link that has `send(bytes)` and `data` events. */
export class MBot {
  #link;
  #tuning;
  #parser = new ReplyParser();
  #waiting = new Map();
  #index = 0;
  /** When the robot will have finished its note and listens again. */
  #listensAt = 0;
  /** A job that needs the sensors all the time is on: see `focus`. */
  #focused = false;
  #lightsSentAt = 0;
  /** The newest packet of each kind that is waiting for the robot to listen. */
  #newest = {};
  /** True when a gyro sensor was found the last time it was looked for: see `findGyro`. */
  gyro = false;
  /** True when the firmware also tells how far the sensor leans: see `readLean`. */
  leans = false;
  /** True when the firmware knows the gyro, with or without a sensor plugged in. */
  #gyroFirmware = false;
  /** 1 when the gyro counts a turn to the right as positive, −1 when it is mounted the other way up, 0 until a turn showed which. */
  #gyroWay = 0;
  #coast = GYRO_COAST_DEGREES;
  /** Degrees the last measured turn fell short (or, negative, went too far). Driving forgets it. */
  #owed = 0;

  constructor(link, tuning) {
    this.#link = link;
    this.#tuning = tuning;
    link.addEventListener('data', (event) => this.#receive(event.detail));
  }

  /** Wheel speeds from −255 to 255; positive is forwards. */
  drive(left, right) {
    this.#owed = 0;
    const { flipDrive, flipTurn } = this.#tuning;
    const ahead = ((left + right) / 2) * (flipDrive ? -1 : 1);
    const spin = ((left - right) / 2) * (flipTurn ? -1 : 1);
    return this.#send(wheelsPacket(ahead + spin, ahead - spin), { kind: 'wheels' });
  }

  stop() {
    return this.drive(0, 0);
  }

  /**
   * Positive steps go forwards, negative go backwards. `bend` turns the robot that many degrees
   * to the right on the way: one wheel then covers more ground than the other, by the turn
   * times the gap between them.
   */
  move(steps, signal, bend = 0) {
    const speed = Math.sign(steps) * this.#tuning.speed;
    const square = squareOf(this.#tuning);
    const cm = Math.abs(steps) * square.cm;
    const extra = cm > 0 ? (((bend * Math.PI) / 180) * WHEEL_GAP_CM) / (2 * cm) : 0;
    return this.#driveFor(speed * (1 + extra), speed * (1 - extra), driveTime(this.#tuning, Math.abs(steps)), signal);
  }

  /**
   * A wheelie: the robot runs back at full power, about a square, and shoots forward at once
   * for as long, which lifts its front. It ends about where it began. Nothing looks behind it.
   */
  async wheelie(signal) {
    const ms = (driveTime(this.#tuning, WHEELIE_SQUARES) * this.#tuning.speed) / FULL_SPEED;
    try {
      await this.drive(-FULL_SPEED, -FULL_SPEED);
      await sleep(ms, signal);
      await this.drive(FULL_SPEED, FULL_SPEED);
      await sleep(ms, signal);
    } finally {
      await this.stop();
    }
  }

  /**
   * Positive quarter turns go right, negative go left. The mBot turns around the middle of its
   * wheel axle, which sits `pivotCm` behind the middle of its body: a turn on the spot would
   * swing the body off its square. So the robot first drives forward until the axle is where
   * the middle of its body was, turns, and drives back by as much.
   */
  async turn(quarters, signal) {
    const { cm } = squareOf(this.#tuning);
    const ahead = cm > 0 ? (this.#tuning.pivotCm ?? 0) / cm : 0;
    if (ahead > 0) {
      await this.move(ahead, signal);
      await sleep(PIVOT_REST_MS, signal);
    }
    await this.spin(quarters, signal);
    if (ahead > 0) {
      await sleep(PIVOT_REST_MS, signal);
      await this.move(-ahead, signal);
    }
  }

  /**
   * Quarter turns around the wheel axle, without minding where the body ends. With a gyro the
   * turn is measured, and this resolves with the degrees it counted; without one it is timed.
   */
  async spin(quarters, signal) {
    const turned = await this.turnBy(quarters * 90, signal);
    if (turned === null) await this.rotate(quarters, turnTime(this.#tuning, Math.abs(quarters)), signal);
    return turned;
  }

  /**
   * Turns `degrees` to the right (to the left when negative) by the gyro, and resolves with how
   * far the robot really turned. What one turn misses the next makes up for, unless the robot
   * drove in between: turns in a row add up to what was asked. Resolves with null, without
   * moving, when no gyro is ready.
   */
  async turnBy(degrees, signal) {
    // The sensor may have been plugged in, or have come to rest, since the last look.
    if (!this.#gyroFirmware || !(await this.findGyro())) return null;
    const want = degrees + this.#owed;
    if (Math.abs(want) <= GYRO_CLOSE_DEGREES) {
      this.#owed = want;
      return 0;
    }
    const turned = await this.#spinTo(want, signal);
    if (turned !== null && Math.abs(want - turned) <= GYRO_MOST_OWED) this.#owed = want - turned;
    return turned;
  }

  /**
   * Looks for the gyro sensor: true when the firmware reads one that is plugged in and has
   * stood still once, which is when its angle can be trusted.
   */
  async findGyro() {
    const ready = await this.#ask(gyroRequest);
    this.#gyroFirmware = ready !== null;
    this.gyro = ready >= 1;
    this.leans = ready === 2;
    return this.gyro;
  }

  /** How far the sensor leans around its two flat axes, `{ x, y }` in degrees; null without a gyro whose firmware tells, or if no answer. */
  async readLean() {
    if (!this.gyro || !this.leans) return null;
    const [x, y] = [await this.#ask((index) => leanRequest(index, GYRO_LEANS[0])), await this.#ask((index) => leanRequest(index, GYRO_LEANS[1]))];
    return x === null || y === null ? null : { x, y };
  }

  /**
   * Spins by the clock during `ms`, to the right when `direction` is positive, and resolves with
   * the degrees the gyro saw the robot turn; null without a gyro.
   */
  async measureSpin(direction, ms, signal) {
    const before = this.gyro ? await this.readHeading() : null;
    if (before === null) return null;
    await this.rotate(direction, ms, signal);
    await sleep(2 * GYRO_SETTLE_MS, signal);
    const after = await this.readHeading();
    return after === null ? null : Math.abs(turnBetween(before, after));
  }

  /** How far the robot has turned on the floor, in degrees from −180 to 180, by the gyro; null if no answer. */
  readHeading() {
    return this.#ask(headingRequest);
  }

  /**
   * How far the robot has turned to the right, in degrees from −180 to 180, by the gyro; null
   * without one. Until a measured turn has shown which way up the sensor is mounted, it is taken
   * to count turns to the right as positive.
   */
  async readBearing() {
    const heading = this.gyro ? await this.readHeading() : null;
    return heading === null ? null : heading * (this.#gyroWay || 1);
  }

  /**
   * Turns `degrees` to the right (to the left when negative) by what the gyro sees: spins until
   * just short of the angle, lets the robot come to rest, and puts right what is missing or too
   * much with short pushes. Resolves with the degrees really turned, or with null, without
   * moving, when the gyro does not answer.
   */
  async #spinTo(degrees, signal) {
    const [way, want] = [Math.sign(degrees), Math.abs(degrees)];
    const { speed, quarterTurnMs } = this.#tuning;
    let heading = await this.readHeading();
    if (heading === null) return null;
    /** What the gyro has counted since the start, its own way round. */
    let counted = 0;
    /** Degrees turned the way that was asked. Until a turn has shown which way up the sensor is, any turning counts. */
    const turned = () => (this.#gyroWay === 0 ? Math.abs(counted) : counted * this.#gyroWay * way);
    const look = async () => {
      const now = await this.readHeading();
      if (now === null) return false;
      counted += turnBetween(heading, now);
      heading = now;
      return true;
    };
    const push = (direction, ms) => this.#driveFor(direction * way * speed, -direction * way * speed, ms, signal);

    /** Degrees a millisecond: the timed turn's to begin with, then what the gyro sees. */
    let rate = 90 / Math.max(1, quarterTurnMs - SPIN_LOST_MS);
    let [seen, seenAt, lookMs] = [0, performance.now(), 0];
    const giveUp = seenAt + GYRO_PATIENCE * turnTime(this.#tuning, want / 90) + REPLY_TIMEOUT_MS;
    await this.drive(way * speed, -way * speed);
    try {
      for (;;) {
        const left = want - this.#coast - seen;
        if (left <= 0 || performance.now() >= giveUp) break;
        if (left / rate <= lookMs) {
          // The next look would come too late: wait out what is left.
          await sleep(Math.max(0, left / rate - (performance.now() - seenAt)), signal);
          break;
        }
        const asked = performance.now();
        const answered = await Promise.race([look(), sleep(Math.max(0, giveUp - asked), signal).then(() => false)]);
        if (!answered) continue;
        const now = performance.now();
        // The first clear movement tells which way up the sensor is mounted.
        if (this.#gyroWay === 0 && Math.abs(counted) > 10) this.#gyroWay = Math.sign(counted) * way;
        if (turned() > seen && seen > 0) rate = (turned() - seen) / (now - seenAt);
        [seen, seenAt, lookMs] = [turned(), now, now - asked];
      }
    } finally {
      await this.stop();
    }
    const stoppedAt = seen + rate * (performance.now() - seenAt);
    /** The time a push loses getting going, and the last push: its length and where it began. */
    let [lost, pushed, from] = [SPIN_LOST_MS, 0, 0];
    for (let fix = 0; ; fix++) {
      await sleep(GYRO_SETTLE_MS, signal);
      if (!(await look())) break;
      // What the robot turned after it was told to stop is how early to stop the next time.
      if (fix === 0) this.#coast = Math.max(0, Math.min(45, (this.#coast + turned() - stoppedAt) / 2));
      // A push that went too far or not far enough lost less or more time than was thought.
      else lost = Math.max(0, Math.min(2 * SPIN_LOST_MS, pushed - Math.abs(turned() - from) / rate));
      const missing = want - turned();
      if (Math.abs(missing) <= GYRO_CLOSE_DEGREES || fix === GYRO_FIXES) break;
      [pushed, from] = [lost + Math.abs(missing) / rate, turned()];
      await push(Math.sign(missing), pushed);
    }
    return way * turned();
  }

  /** Spins on the spot during `ms`, clockwise when `degrees` is positive. The mBot cannot measure the angle. */
  rotate(degrees, ms, signal) {
    const speed = Math.sign(degrees) * this.#tuning.speed;
    return this.#driveFor(speed, -speed, ms, signal);
  }

  async moveUntilObstacle(signal) {
    const { speed } = this.#tuning;
    await this.drive(speed, speed);
    try {
      const deadline = performance.now() + SEEK_LIMIT_MS;
      while (performance.now() < deadline && !(await this.obstacleAhead())) {
        await sleep(SEEK_POLL_MS, signal);
      }
    } finally {
      await this.stop();
    }
  }

  /** `color` comes from the palette; null switches the lights off. */
  setLights(color) {
    const notBefore = this.#focused ? this.#lightsSentAt + ATTENTIVE_LIGHTS_EVERY_MS : 0;
    return this.#send(lightsPacket(color?.rgb ?? LIGHTS_OFF), { kind: 'lights', deafMs: LIGHTS_DEAF_MS, notBefore });
  }

  /**
   * Starts from a clean slate: forgets everything that was waiting to be sent, then stops the
   * wheels and the buzzer and switches the lights off.
   */
  async reset() {
    for (const kind of Object.keys(this.#newest)) this.#newest[kind] = {}; // what was waiting is no longer the newest
    this.#listensAt = 0;
    this.#focused = false;
    this.#link.clear?.();
    for (let time = 0; time < RESET_TIMES; time++) {
      await this.#link.send(resetPacket());
      await sleep(RESET_GAP_MS);
    }
    await this.setLights(null);
  }

  /**
   * Gives a job the robot's full attention, or ends that. Following a line or exploring a room
   * needs the sensors read all the time, and the robot reads nothing while it plays a note or
   * changes its lights. So meanwhile the buzzer stays silent and the lights change slowly.
   */
  focus(on) {
    this.#focused = on;
  }

  /** The note stops by itself after `ms`; until then the robot does nothing else. */
  playTone(hz, ms) {
    if (this.#focused) return Promise.resolve();
    // The note is cut short, so that the robot is listening again when the next one is due.
    const sounding = noteLength(ms);
    const deafMs = Math.max(ms, Math.ceil(sounding * NOTE_STRETCH) + NOTE_MARGIN_MS);
    return this.#send(tonePacket(hz, sounding), { kind: 'tone', deafMs, last: true });
  }

  /**
   * Plays `[[hz, ms], …]` with no gap between the notes, for a sound that glides, like a neigh.
   * A note alone is followed by a silence, the time the robot takes to be told the next one. So
   * here each note is sent while the one before still sounds, and waits inside the robot. Until
   * the run is over nothing else is sent.
   */
  async playRun(notes, signal) {
    if (this.#focused || notes.length === 0) return;
    const asked = ([hz, ms]) => tonePacket(hz, Math.max(1, Math.round(ms / NOTE_STRETCH)));
    const whole = notes.reduce((sum, [, ms]) => sum + ms, 0);
    await this.#send(asked(notes[0]), { kind: 'tone', deafMs: whole + NOTE_MARGIN_MS, last: true });
    let due = performance.now();
    try {
      for (let i = 1; i < notes.length; i++) {
        due += notes[i - 1][1];
        await sleep(Math.max(0, due - RUN_LEAD_MS - performance.now()), signal);
        await this.#link.send(asked(notes[i]));
      }
      await sleep(Math.max(0, due + notes.at(-1)[1] - performance.now()), signal);
    } finally {
      // Stopped half-way, the robot is only busy with the notes it already has.
      this.#listensAt = Math.min(this.#listensAt, performance.now() + RUN_LEAD_MS + 2 * NOTE_MARGIN_MS);
    }
  }

  /**
   * What the ultrasonic "eyes" see: `{ blocked, cm }`, or null if the robot did not answer.
   * Blocked means something is less than one square away, as for the robot on screen.
   */
  async look() {
    const cm = await this.readDistance();
    return cm === null ? null : { blocked: cm > 0 && cm < squareOf(this.#tuning).cm, cm };
  }

  async obstacleAhead() {
    return (await this.look())?.blocked ?? false;
  }

  /** Distance seen by the ultrasonic sensor in cm, or null if the robot did not answer. */
  readDistance() {
    return this.#ask(distanceRequest);
  }

  /**
   * What the two line sensors underneath see: 0 both over the black line, 1 only the left one,
   * 2 only the right one, 3 neither. Null if the robot did not answer.
   */
  async readLine() {
    const seen = await this.#ask(lineRequest);
    return seen === null ? null : Math.round(seen);
  }

  /** The version of the firmware in the robot, such as "06.01.009", or null. */
  readVersion() {
    return this.#ask(versionRequest);
  }

  /** How much light falls on the board: 0 in the dark, about 1000 in full light. Null if no answer. */
  readLight() {
    return this.#ask(lightRequest);
  }

  /** True while the button on the board is pressed; null if no answer. */
  async readButton() {
    const pressed = await this.#ask(buttonRequest);
    return pressed === null ? null : pressed === 1;
  }

  /** Asks any sensor by its device number and port, for the command line; null if no answer. */
  read(device, ...data) {
    return this.#ask((index) => sensorRequest(index, device, ...data));
  }

  /** Sends bytes just as they are, for the command line. */
  sendRaw(bytes) {
    return this.#send(Uint8Array.from(bytes));
  }

  /** Sends a question made by `request(index)` and waits for its answer, or null if none comes. */
  async #ask(request) {
    const index = (this.#index = (this.#index % LAST_INDEX) + 1);
    const reply = new Promise((resolve) => this.#waiting.set(index, resolve));
    await this.#send(request(index));
    const value = await Promise.race([reply, sleep(REPLY_TIMEOUT_MS).then(() => null)]);
    this.#waiting.delete(index);
    return value;
  }

  /**
   * Sends a packet when the robot is listening. The factory firmware does nothing else while it
   * plays a note, and hears nothing while it changes its lights: what arrives meanwhile can
   * overflow its 64-byte buffer or lose bytes, and a garbled packet can be taken for a very long
   * note. So packets wait until the robot listens again, and of several waiting packets of one
   * `kind` only the newest is sent. `deafMs` is how long this packet keeps the robot from
   * listening; `last` lets the other waiting packets go first; `notBefore` is the earliest
   * moment it may go.
   */
  async #send(bytes, { kind = null, deafMs = 0, last = false, notBefore = 0 } = {}) {
    const ticket = {};
    if (kind) this.#newest[kind] = ticket;
    const wait = () => Math.max(this.#listensAt + (last ? NOTE_GOES_LAST_MS : 0), notBefore) - performance.now();
    while (wait() > 0) await sleep(wait());
    if (kind && this.#newest[kind] !== ticket) return;
    if (deafMs > 0) this.#listensAt = performance.now() + deafMs;
    if (kind === 'lights') this.#lightsSentAt = performance.now();
    await this.#link.send(bytes, kind);
    // The packet may have waited its turn at the link: the robot is deaf from when it really went.
    if (deafMs > 0) this.#listensAt = Math.max(this.#listensAt, performance.now() + deafMs);
  }

  async #driveFor(left, right, ms, signal) {
    await this.drive(left, right);
    try {
      await sleep(ms, signal);
    } finally {
      await this.stop();
    }
  }

  #receive(bytes) {
    for (const { index, value } of this.#parser.push(bytes)) {
      this.#waiting.get(index)?.(value);
      this.#waiting.delete(index);
    }
  }
}
