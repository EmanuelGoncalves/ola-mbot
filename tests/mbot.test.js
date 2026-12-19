import { MBot, noteLength, turnBetween } from '../js/robot/mbot.js';
import { fitSpin } from '../js/robot/gyro-tuning.js';
import { RobotHub } from '../js/robot/hub.js';
import { gyroRequest, headingRequest, leanRequest, lightsPacket, resetPacket, tonePacket, wheelsPacket } from '../js/robot/protocol.js';
import { DEFAULT_TUNING, driveTime, turnTime } from '../js/robot/tuning.js';
import { NEIGH, wheelie } from '../js/wheelie.js';
import { equal, ok, test } from './harness.js';

/** A link that only writes down the packets it is asked to send. */
function fakeLink() {
  const link = new EventTarget();
  link.sent = [];
  link.send = async (bytes) => link.sent.push([...bytes]);
  return link;
}

/** The packet for a note: it is asked shorter than wanted, to be over when the next one is due. */
const note = (hz, ms) => tonePacket(hz, noteLength(ms));

function robot(tuning = {}) {
  const link = fakeLink();
  return { link, mbot: new MBot(link, { ...DEFAULT_TUNING, ...tuning }) };
}

test('mbot: driving sends the wheel speeds as they are', async () => {
  const { link, mbot } = robot();
  await mbot.drive(100, 100);
  await mbot.drive(70, -70);
  equal(link.sent, [[...wheelsPacket(100, 100)], [...wheelsPacket(70, -70)]]);
});

test('mbot: "flipDrive" swaps forwards and backwards but not the turns', async () => {
  const { link, mbot } = robot({ flipDrive: true });
  await mbot.drive(100, 100);
  await mbot.drive(70, -70);
  equal(link.sent, [[...wheelsPacket(-100, -100)], [...wheelsPacket(70, -70)]]);
});

test('mbot: "flipTurn" swaps left and right but not forwards', async () => {
  const { link, mbot } = robot({ flipTurn: true });
  await mbot.drive(100, 100);
  await mbot.drive(70, -70);
  equal(link.sent, [[...wheelsPacket(100, 100)], [...wheelsPacket(-70, 70)]]);
});

test('mbot: the eyes report the distance and whether it is close', async () => {
  const { link, mbot } = robot();
  // Answer every distance request with 9.5 cm: ff 55 <index> 02 <float32> 0d 0a.
  link.send = async (bytes) => {
    const reply = new Uint8Array(10);
    reply.set([0xff, 0x55, bytes[3], 2]);
    new DataView(reply.buffer).setFloat32(4, 9.5, true);
    reply.set([0x0d, 0x0a], 8);
    link.dispatchEvent(new CustomEvent('data', { detail: reply }));
  };
  equal(await mbot.look(), { blocked: true, cm: 9.5 });
});

test('mbot: two looks at the same time each get their own answer', async () => {
  const { link, mbot } = robot();
  const asked = [];
  link.send = async (bytes) => asked.push(bytes[3]);
  const looks = [mbot.readDistance(), mbot.readDistance()];
  await Promise.resolve();
  // Answer the second question first.
  for (const [index, cm] of [[asked[1], 30], [asked[0], 12]]) {
    const reply = new Uint8Array(10);
    reply.set([0xff, 0x55, index, 2]);
    new DataView(reply.buffer).setFloat32(4, cm, true);
    reply.set([0x0d, 0x0a], 8);
    link.dispatchEvent(new CustomEvent('data', { detail: reply }));
  }
  equal(await Promise.all(looks), [12, 30]);
});

test('mbot: a radar spin runs the wheels in opposite ways, then stops', async () => {
  const { link, mbot } = robot();
  await mbot.rotate(30, 1);
  equal(link.sent, [[...wheelsPacket(150, -150)], [...wheelsPacket(0, 0)]]);
});

test('mbot: nothing is sent while a note plays, and then only the newest of each kind', async () => {
  const { link, mbot } = robot();
  await mbot.playTone(262, 40);
  const waiting = [mbot.drive(100, 100), mbot.playTone(294, 40), mbot.drive(50, 50), mbot.playTone(330, 40)];
  equal(link.sent, [[...note(262, 40)]], 'sent during the note:');
  await Promise.all(waiting);
  equal(link.sent, [[...note(262, 40)], [...wheelsPacket(50, 50)], [...note(330, 40)]]);
});

test('mbot: a step that bends to the right runs the left wheel faster', async () => {
  const { link, mbot } = robot({ stepMs: 1 });
  await mbot.move(1, undefined, 10);
  const extra = (((10 * Math.PI) / 180) * 11.5) / (2 * 20);
  equal(link.sent, [[...wheelsPacket(150 * (1 + extra), 150 * (1 - extra))], [...wheelsPacket(0, 0)]]);
});

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const RED = { rgb: [150, 0, 0] };
const BLUE = { rgb: [0, 0, 150] };

test('mbot: nothing is sent right after a colour change, when the robot cannot hear', async () => {
  const { link, mbot } = robot();
  await mbot.setLights(RED);
  const driving = mbot.drive(100, 100);
  await pause(20);
  equal(link.sent, [[...lightsPacket(RED.rgb)]], 'sent 20 ms after the colour change:');
  await driving;
  equal(link.sent, [[...lightsPacket(RED.rgb)], [...wheelsPacket(100, 100)]]);
});

test('mbot: a job with its full attention silences the buzzer and slows the lights', async () => {
  const { link, mbot } = robot();
  mbot.focus(true);
  await mbot.playTone(262, 40);
  equal(link.sent, [], 'a note was sent:');
  await mbot.setLights(RED);
  const second = mbot.setLights(BLUE);
  await pause(150);
  equal(link.sent, [[...lightsPacket(RED.rgb)]], 'a second colour 150 ms after the first:');
  await second;
  equal(link.sent, [[...lightsPacket(RED.rgb)], [...lightsPacket(BLUE.rgb)]]);
  mbot.focus(false);
  await mbot.playTone(262, 1);
  equal(link.sent.length, 3, 'the buzzer is back:');
});

test('hub: a job asks for the real robot\'s full attention, also one connected later', () => {
  const asked = [];
  const real = { focus: (on) => asked.push(on) };
  const hub = new RobotHub({}, {});
  hub.focus(true);
  hub.attach(real);
  hub.focus(false);
  equal(asked, [true, false]);
});

test('mbot: the reset packet is the firmware\'s own, with no device', () => {
  equal([...resetPacket()], [0xff, 0x55, 2, 0, 4]);
});

test('mbot: a reset forgets what was waiting, stops the robot three times over and puts the lights out', async () => {
  const { link, mbot } = robot();
  await mbot.playTone(262, 300);
  const waiting = [mbot.drive(100, 100), mbot.setLights(RED), mbot.playTone(294, 500)];
  await mbot.reset();
  await Promise.all(waiting);
  equal(link.sent, [[...note(262, 300)], [...resetPacket()], [...resetPacket()], [...resetPacket()], [...lightsPacket([0, 0, 0])]]);
});

test('hub: a reset stops the robot on screen, puts its lights out and resets the real one', async () => {
  const done = [];
  const screen = { stop: () => done.push('stop'), setLights: (color) => done.push(color) };
  const hub = new RobotHub(screen, {});
  hub.attach({ focus() {}, reset: async () => done.push('real') });
  await hub.reset();
  equal(done, ['stop', null, 'real']);
});

test('hub: the robot on screen knows when a real robot moves with it', () => {
  const screen = {};
  const hub = new RobotHub(screen, {});
  hub.attach({ focus() {} });
  equal(screen.alone, false);
  hub.detach();
  equal(screen.alone, true);
});

test('hub: a real-only spin goes either way and leaves the robot on screen alone', async () => {
  const spins = [];
  const hub = new RobotHub({ rotate: () => spins.push('screen') }, {});
  hub.attach({ focus() {}, rotate: async (direction, ms) => spins.push([direction, ms]) });
  await hub.spinReal(170);
  await hub.spinReal(170, undefined, -1);
  equal(spins, [[1, 170], [-1, 170]]);
});

test('mbot: a note is asked shorter than wanted, because the robot holds it longer, and never too short to hear', async () => {
  const { link, mbot } = robot();
  await mbot.playTone(440, 311);
  equal(link.sent, [[...tonePacket(440, 200)]]); // the robot holds 200 ms for about 256 ms
  equal(noteLength(10), 30);
});

test('mbot: after a note too short to cut, nothing is sent until the robot has really finished it', async () => {
  const { link, mbot } = robot();
  await mbot.playTone(440, 10);
  const driving = mbot.drive(100, 100);
  await pause(60);
  equal(link.sent.length, 1, 'sent 60 ms after a 10 ms note:');
  await driving;
  equal(link.sent.length, 2);
});

test('mbot: the robot is deaf from when the packet really went, not from when it was handed over', async () => {
  const { link, mbot } = robot();
  // A link that takes 100 ms to write, as when other packets are ahead in its queue.
  link.send = async (bytes) => {
    await pause(100);
    link.sent.push([...bytes]);
  };
  await mbot.setLights(RED);
  const driving = mbot.drive(100, 100);
  await pause(40);
  equal(link.sent.length, 1, '40 ms after the colour change went out:');
  await driving;
  equal(link.sent.length, 2);
});

/** A link that writes down each packet with the time it was sent. */
function timedLink() {
  const link = new EventTarget();
  link.sent = [];
  link.send = async (bytes) => link.sent.push({ packet: [...bytes], at: performance.now() });
  return link;
}

test('mbot: a turn first puts the wheel axle where the middle of the body was, and afterwards drives back by as much', async () => {
  const tuning = { ...DEFAULT_TUNING, stepMs: 520, cellCm: 20, quarterTurnMs: 60, pivotCm: 4 };
  const link = timedLink();
  await new MBot(link, tuning).turn(2);
  const stop = [...wheelsPacket(0, 0)];
  equal(
    link.sent.map((item) => item.packet),
    [[...wheelsPacket(150, 150)], stop, [...wheelsPacket(150, -150)], stop, [...wheelsPacket(-150, -150)], stop],
  );
  const lasted = (i) => link.sent[i + 1].at - link.sent[i].at;
  // 4 cm of a 20 cm step: a fifth of the time the wheels really turn, plus the time lost getting going.
  const [ahead, around, back] = [driveTime(tuning, 0.2), turnTime(tuning, 2), driveTime(tuning, 0.2)];
  equal([Math.round(ahead), Math.round(around)], [120, 94]);
  for (const [i, wanted, what] of [[0, ahead, 'the drive ahead'], [2, around, 'the half turn'], [4, back, 'the drive back']]) {
    ok(lasted(i) >= wanted - 5 && lasted(i) < wanted + 45, `${what} lasted ${Math.round(lasted(i))} ms instead of ${Math.round(wanted)}`);
  }
});

test('mbot: with the axle in the middle of the body, a turn is only a turn', async () => {
  const { link, mbot } = robot({ quarterTurnMs: 20, pivotCm: 0 });
  await mbot.turn(-1);
  equal(link.sent, [[...wheelsPacket(-150, 150)], [...wheelsPacket(0, 0)]]);
});

test('mbot: on a printed map the drive ahead of a turn is the same distance, in smaller squares', () => {
  const tuning = { ...DEFAULT_TUNING, stepMs: 520, cellCm: 20, mapCm: 15 };
  // 4 cm is 4/15 of a map square, which takes as long as a fifth of a mat square.
  ok(Math.abs(driveTime(tuning, 4 / 15) - driveTime({ ...tuning, mapCm: undefined }, 4 / 20)) < 0.001);
});

test('mbot: the drive ahead and back keeps the middle of the body in place, whatever the turn', () => {
  const offset = 4; // the axle is this far behind the middle of the body
  const facing = (degrees) => [Math.sin((degrees * Math.PI) / 180), -Math.cos((degrees * Math.PI) / 180)];
  /** Where the middle of the body ends, starting at (0, 0) facing up, after a turn made `ahead` cm further on. */
  const middleAfter = (degrees, ahead) => {
    const [fx, fy] = facing(0);
    const axle = [fx * (ahead - offset), fy * (ahead - offset)]; // the robot turns around this point
    const [tx, ty] = facing(degrees);
    return [axle[0] + tx * (offset - ahead), axle[1] + ty * (offset - ahead)];
  };
  for (const degrees of [90, -90, 180, 45]) {
    const [x, y] = middleAfter(degrees, offset);
    ok(Math.hypot(x, y) < 1e-9, `after ${degrees}° the middle is ${Math.hypot(x, y)} cm away`);
  }
  // Without it, a half turn leaves the middle of the body twice the offset away: 8 cm, half a map square.
  equal(Math.round(Math.hypot(...middleAfter(180, 0)) * 10) / 10, 8);
  equal(Math.round(Math.hypot(...middleAfter(90, 0)) * 10) / 10, 5.7);
});


/**
 * A pretend mBot with a gyro: it spins as its wheels say, a fifth of a degree a millisecond at
 * full program speed, and answers the gyro's question a moment later. `way` −1 is a sensor
 * mounted upside down, `dead` one that is not plugged in, `silentAfter` a number of angles
 * after which it stops answering, `firmware` false a robot that does not know the gyro, `leans`
 * one whose firmware also tells how far the sensor leans.
 */
function gyroRobot({ way = 1, dead = false, silentAfter = Infinity, heading = 37.5, firmware = true, leans = false } = {}) {
  const link = fakeLink();
  const state = { heading, rate: 0, at: performance.now(), answers: 0 };
  const settle = () => {
    const now = performance.now();
    state.heading += state.rate * (now - state.at);
    state.at = now;
  };
  const int16 = (low, high) => ((low | (high << 8)) << 16) >> 16;
  link.send = async (bytes) => {
    link.sent.push([...bytes]);
    if (bytes[4] === 2 && bytes[5] === 5) {
      settle();
      state.rate = (((-int16(bytes[6], bytes[7]) - int16(bytes[8], bytes[9])) / 2) * 0.2) / 150;
    }
    if (bytes[4] !== 1 || bytes[5] !== 6 || !firmware) return;
    const ready = bytes[7] === 4;
    if (!ready && state.answers++ >= silentAfter) return;
    setTimeout(() => {
      settle();
      const turnedTo = ((((state.heading * way + 180) % 360) + 360) % 360) - 180;
      const seen = ready ? (dead ? 0 : leans ? 2 : 1) : bytes[7] === 3 ? turnedTo : LEAN[bytes[7] - 1];
      const reply = new Uint8Array(10);
      reply.set([0xff, 0x55, bytes[3], 2]);
      new DataView(reply.buffer).setFloat32(4, seen, true);
      reply.set([0x0d, 0x0a], 8);
      link.dispatchEvent(new CustomEvent('data', { detail: reply }));
    }, 5);
  };
  /** Degrees turned to the right since the start. */
  const turned = () => (settle(), state.heading - heading);
  const tuning = { ...DEFAULT_TUNING, quarterTurnMs: 476 }; // 90° at a fifth of a degree a millisecond, and the 26 ms lost
  return { link, mbot: new MBot(link, tuning), turned };
}

/** How far the fake sensor leans around its two flat axes. */
const LEAN = [3.5, -1.25];

const near = (value, wanted, within, what) => ok(Math.abs(value - wanted) <= within, `${what}: ${value.toFixed(1)}° instead of ${wanted}°`);

test('protocol: the gyro is asked for the angle around the axis that points up', () => {
  equal([...headingRequest(9)], [0xff, 0x55, 5, 9, 1, 6, 1, 3]);
});

test('protocol: the gyro is asked whether it can be trusted', () => {
  equal([...gyroRequest(9)], [0xff, 0x55, 5, 9, 1, 6, 1, 4]);
});

test('mbot: a gyro is found when the firmware says it is ready', async () => {
  equal(await gyroRobot().mbot.findGyro(), true);
  equal(await gyroRobot({ dead: true }).mbot.findGyro(), false, 'a firmware that reads a gyro that is not there:');
  equal(await gyroRobot({ firmware: false }).mbot.findGyro(), false, 'a firmware that does not know the gyro:');
});

test('mbot: a gyro plugged in after the robot was connected is used at the next turn', async () => {
  const { mbot, turned } = gyroRobot();
  await mbot.findGyro();
  mbot.gyro = false; // as it was when the robot was connected
  await mbot.spin(1);
  equal(mbot.gyro, true);
  near(turned(), 90, 4, 'a quarter turn');
});

test('mbot: a measured turn tells how far it went, and turns in a row add up to what was asked', async () => {
  const { mbot, turned } = gyroRobot();
  await mbot.findGyro();
  near(await mbot.turnBy(30), 30, 3, 'what the first turn says it turned');
  for (let spin = 1; spin < 4; spin++) await mbot.turnBy(30);
  near(turned(), 120, 3, 'four spins of 30°');
});

test('mbot: without a gyro, a measured turn does not move the robot and there is no bearing', async () => {
  const { link, mbot } = robot();
  equal(await mbot.turnBy(30), null);
  equal(await mbot.readBearing(), null);
  equal(link.sent, []);
});

test('mbot: the bearing grows to the right, whichever way up the sensor is', async () => {
  const { mbot } = gyroRobot({ way: -1 });
  await mbot.findGyro();
  await mbot.spin(1); // the first turn shows which way up it is
  const before = await mbot.readBearing();
  await mbot.spin(1);
  near(turnBetween(before, await mbot.readBearing()), 90, 4, 'a quarter turn to the right');
});

test('hub: a spin of both robots is measured by the real one when it has a gyro, and timed when it has none', async () => {
  const calls = [];
  let gyro = true;
  const hub = new RobotHub({ rotate: async (degrees, ms) => calls.push(['screen', degrees, ms]) }, {});
  hub.attach({
    focus() {},
    turnBy: async (degrees) => (gyro ? calls.push(['measured', degrees]) && degrees : null),
    rotate: async (degrees, ms) => calls.push(['timed', degrees, ms]),
  });
  equal(await hub.rotate(30, 190), 30, 'the measured spin says how far it went:');
  gyro = false;
  equal(await hub.rotate(30, 190), undefined, 'the timed one does not:');
  equal(calls, [['measured', 30], ['screen', 30, 190], ['screen', 30, 190], ['timed', 30, 190]]);
});

test('mbot: a firmware that does not know the gyro is not asked again at every turn', async () => {
  const { link, mbot } = gyroRobot({ firmware: false });
  await mbot.findGyro();
  link.sent.length = 0;
  await mbot.spin(1);
  equal(link.sent.filter((bytes) => bytes[5] === 6).length, 0, 'questions to the gyro:');
});

test('mbot: with a gyro, a turn is measured: a quarter to the right, then half a turn to the left', async () => {
  const { mbot, turned } = gyroRobot();
  await mbot.findGyro();
  await mbot.spin(1);
  near(turned(), 90, 4, 'a quarter turn to the right');
  await mbot.spin(-2);
  near(turned(), -90, 5, 'then half a turn to the left');
});

test('mbot: a gyro mounted upside down measures the same turns', async () => {
  const { mbot, turned } = gyroRobot({ way: -1 });
  await mbot.findGyro();
  await mbot.spin(-1);
  near(turned(), -90, 4, 'a quarter turn to the left');
  await mbot.spin(1);
  near(turned(), 0, 5, 'and back');
});

test('mbot: wheels that turn slower than tuned still end on the angle', async () => {
  const { link, mbot, turned } = gyroRobot();
  const send = link.send;
  // Weak batteries: every wheel speed arrives a quarter smaller.
  link.send = (bytes) => send(bytes[4] === 2 && bytes[5] === 5 ? wheelsPacket(...[bytes[6] | (bytes[7] << 8), bytes[8] | (bytes[9] << 8)].map((bits, i) => (((bits << 16) >> 16) * (i ? 1 : -1) * 3) / 4)) : bytes);
  await mbot.findGyro();
  await mbot.spin(1);
  near(turned(), 90, 4, 'a quarter turn');
});

test('mbot: a gyro that stops answering does not leave the robot spinning', async () => {
  const { link, mbot, turned } = gyroRobot({ silentAfter: 2 });
  await mbot.findGyro();
  await mbot.spin(1);
  equal(link.sent.filter((bytes) => bytes[5] === 5).at(-1), [...wheelsPacket(0, 0)], 'the last order to the wheels:');
  ok(turned() < 250, `it turned ${turned().toFixed(0)}°`);
});

test('mbot: without a gyro a turn is timed, as before', async () => {
  const { link, mbot } = robot({ quarterTurnMs: 30 });
  await mbot.spin(1);
  equal(link.sent, [[...wheelsPacket(150, -150)], [...wheelsPacket(0, 0)]]);
});

test('protocol: the gyro is asked how far it leans around each flat axis', () => {
  equal([...leanRequest(9, 1)], [0xff, 0x55, 5, 9, 1, 6, 1, 1]);
  equal([...leanRequest(9, 2)], [0xff, 0x55, 5, 9, 1, 6, 1, 2]);
});

test('mbot: how far the sensor leans is read only from a firmware that tells', async () => {
  const { mbot } = gyroRobot({ leans: true });
  equal(await mbot.readLean(), null, 'before the gyro was looked for:');
  await mbot.findGyro();
  equal(await mbot.readLean(), { x: LEAN[0], y: LEAN[1] });
  const older = gyroRobot();
  equal(await older.mbot.findGyro(), true);
  const asked = older.link.sent.length;
  equal(await older.mbot.readLean(), null, 'the first gyro firmware answers 0 for these axes:');
  equal(older.link.sent.length, asked, 'so it is not asked');
});

test('mbot: a timed spin is measured by the gyro, whichever way the sensor is mounted', async () => {
  for (const way of [1, -1]) {
    const { mbot, turned } = gyroRobot({ way });
    equal(await mbot.measureSpin(1, 300), null, 'before the gyro was looked for:');
    await mbot.findGyro();
    near(await mbot.measureSpin(1, 300), 60, 6, 'to the right');
    near(await mbot.measureSpin(-1, 300), 60, 6, 'to the left');
    near(turned(), 0, 8, 'and back where it was');
  }
});

/** A robot that turns a fifth of a degree for each millisecond after the first 26, a little further to the right than to the left. */
const spinner = (spins = []) => ({
  spins,
  measureSpin: async (direction, ms) => (spins.push([direction, ms]), (ms - 26) * 0.2 + direction),
});

test('gyro tuning: a timed spin is corrected until the gyro sees the angle that is wanted', async () => {
  const fit = (ms) => Math.round(ms / 10) * 10;
  const robot = spinner();
  const found = await fitSpin(robot, { ms: 700, degrees: 90, fit });
  equal(found.ms, 480, 'the time for 90°:');
  near(found.right, 91.8, 0.01, 'the last spin to the right');
  near(found.left, 89.8, 0.01, 'the last spin to the left');
  equal(robot.spins, [[1, 700], [-1, 700], [1, 480], [-1, 480]], 'right and back left each time:');
  equal((await fitSpin(spinner(), { ms: 180, degrees: 30, fit })).ms, 180, 'a time that was right stays:');
});

test('gyro tuning: a robot that does not turn, or a gyro that stops answering, is not believed', async () => {
  equal(await fitSpin({ measureSpin: async () => 4 }, { ms: 460, degrees: 90 }), null);
  equal(await fitSpin({ measureSpin: async () => null }, { ms: 460, degrees: 90 }), null);
});

test('mbot: a wheelie runs back at full power, shoots forward at once and stops', async () => {
  const { link, mbot } = robot({ stepMs: 30 });
  const started = performance.now();
  await mbot.wheelie();
  equal(link.sent, [[...wheelsPacket(-255, -255)], [...wheelsPacket(255, 255)], [...wheelsPacket(0, 0)]]);
  ok(performance.now() - started < 100, 'at full power a square takes less time than a step');
});

test('mbot: a wheelie that is stopped half-way leaves the wheels still', async () => {
  const { link, mbot } = robot();
  const stop = new AbortController();
  const done = mbot.wheelie(stop.signal).catch((error) => error.name);
  setTimeout(() => stop.abort(), 20);
  equal(await done, 'AbortError');
  equal(link.sent, [[...wheelsPacket(-255, -255)], [...wheelsPacket(0, 0)]]);
});

test('wheelie: the robot does its wheelie and then neighs, from a squeal down to a low snort', async () => {
  const did = [];
  const fake = { wheelie: async () => did.push('wheelie'), playRun: async (notes) => did.push(notes) };
  await wheelie(fake);
  equal(did, ['wheelie', NEIGH]);
  const pitches = NEIGH.map(([hz]) => hz);
  ok(pitches.indexOf(Math.max(...pitches)) < 8 && pitches.at(-1) === Math.min(...pitches), 'the neigh climbs first and ends at its lowest');
  ok(NEIGH.every(([hz, ms]) => hz >= 50 && hz <= 5000 && ms >= 30), 'every note is one the buzzer can play');
  const whole = NEIGH.reduce((sum, [, ms]) => sum + ms, 0);
  ok(whole > 1000 && whole < 1600, `a neigh lasts a second and a bit, not ${whole} ms`);
});

test('mbot: a run of notes is sent ahead of time, each note shortened by what the robot stretches it', async () => {
  const { link, mbot } = robot();
  const sentAt = [];
  const send = link.send;
  link.send = async (bytes) => (sentAt.push(performance.now()), send(bytes));
  const notes = [[1000, 60], [1200, 60], [900, 60], [700, 120]];
  const started = performance.now();
  await mbot.playRun(notes);
  const took = performance.now() - started;
  equal(link.sent, [[...tonePacket(1000, 47)], [...tonePacket(1200, 47)], [...tonePacket(900, 47)], [...tonePacket(700, 94)]]);
  ok(took >= 295 && took < 400, `the run is over when its last note is: ${Math.round(took)} ms`);
  ok(sentAt[3] - started < 180 - 40, `the last note was sent while the others still sounded: ${Math.round(sentAt[3] - started)} ms`);
  await mbot.drive(100, 100);
  equal(link.sent.length, 5, 'and then the robot listens again');
});

test('mbot: a run of notes is not played while a job has the robot\'s full attention', async () => {
  const { link, mbot } = robot();
  mbot.focus(true);
  await mbot.playRun([[1000, 60], [1200, 60]]);
  equal(link.sent, []);
});
