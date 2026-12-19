/**
 * Makeblock serial protocol, as parsed by the mBot factory firmware (06.01.x):
 *   ff 55 <length> <index> <action> <device> <data...>
 * Replies to a GET come back as: ff 55 <index> <type> <value...> 0d 0a
 */
export const SERVICE_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';
export const NOTIFY_UUID = '0000ffe2-0000-1000-8000-00805f9b34fb';
export const WRITE_UUID = '0000ffe3-0000-1000-8000-00805f9b34fb';

const HEADER = [0xff, 0x55];
const LINE_END = [0x0d, 0x0a];
const Action = { GET: 1, RUN: 2, RESET: 4 };
const Device = { VERSION: 0, ULTRASONIC: 1, LIGHT_SENSOR: 3, JOYSTICK: 5, GYRO: 6, RGB_LED: 8, LINE_FOLLOWER: 17, TONE: 34, BUTTON: 35 };
/** The gyro's axis that points up: turning on the floor is turning around it. */
const GYRO_UP = 3;
/** The two axes the sensor leans around. */
export const GYRO_LEANS = [1, 2];
const GYRO_READY = 4;
const Port = { LINE_FOLLOWER: 2, ULTRASONIC: 3, LIGHT_SENSOR: 6, RGB_LED: 7, BUTTON: 7 };
const RGB_SLOT = 2;
const ALL_LEDS = 0;
const MAX_SPEED = 255;

/** Reply value types and their sizes in bytes. A text (type 4) carries its own length first. */
const VALUE_SIZE = { 1: 1, 2: 4, 3: 2 };
const TEXT = 4;

/** Sets both wheels; speeds are −255…255, positive is forwards. */
export function wheelsPacket(left, right) {
  // The left motor is mounted mirrored, so it runs backwards to go forwards.
  return packet(0, Action.RUN, Device.JOYSTICK, ...int16(-clampSpeed(left)), ...int16(clampSpeed(right)));
}

/** Sets both on-board LEDs to an [r, g, b] colour (0…255 each). */
export function lightsPacket([red, green, blue]) {
  return packet(0, Action.RUN, Device.RGB_LED, Port.RGB_LED, RGB_SLOT, ALL_LEDS, red, green, blue);
}

/** Plays a tone on the buzzer; 0 Hz silences it. */
export function tonePacket(hz, ms) {
  return packet(0, Action.RUN, Device.TONE, ...int16(hz), ...int16(ms));
}

/** Asks for the ultrasonic distance; the reply carries the same `index`. */
export function distanceRequest(index) {
  return packet(index, Action.GET, Device.ULTRASONIC, Port.ULTRASONIC);
}

/** Stops both wheels and the buzzer at once: the firmware's own "reset". */
export function resetPacket() {
  return Uint8Array.of(...HEADER, 2, 0, Action.RESET);
}

/**
 * Asks what the two line sensors under the robot see. The reply is a number: 0 when both are
 * over the black line, 1 when only the left one is, 2 when only the right one is, 3 when neither.
 */
export function lineRequest(index) {
  return packet(index, Action.GET, Device.LINE_FOLLOWER, Port.LINE_FOLLOWER);
}

/** Asks for the version of the firmware; the reply is a text such as "06.01.009". */
export function versionRequest(index) {
  return packet(index, Action.GET, Device.VERSION);
}

/** Asks how much light falls on the board's sensor: 0 in the dark, about 1000 in full light. */
export function lightRequest(index) {
  return packet(index, Action.GET, Device.LIGHT_SENSOR, Port.LIGHT_SENSOR);
}

/** Asks whether the button on the board is pressed: the reply is 1 when it is. */
export function buttonRequest(index) {
  return packet(index, Action.GET, Device.BUTTON, Port.BUTTON, 0);
}

/**
 * Asks the gyro sensor how far the robot has turned on the floor, in degrees from −180 to 180.
 * The sensor talks over wires that every port shares, so the port does not matter. The factory
 * firmware does not answer this: only the one built by tools/build-firmware.py does.
 */
export function headingRequest(index) {
  return packet(index, Action.GET, Device.GYRO, 1, GYRO_UP);
}

/**
 * Asks whether the gyro can be trusted: more than 0 when it is plugged in and has stood still
 * once. A firmware that also answers `leanRequest` says 2, an older one 1.
 */
export function gyroRequest(index) {
  return packet(index, Action.GET, Device.GYRO, 1, GYRO_READY);
}

/** Asks how far the sensor leans around one of `GYRO_LEANS`, in degrees: 0 when it lies flat. */
export function leanRequest(index, axis) {
  return packet(index, Action.GET, Device.GYRO, 1, axis);
}

/** Asks any sensor the firmware knows, by its device number and what follows it (a port, a slot). */
export function sensorRequest(index, device, ...data) {
  return packet(index, Action.GET, device, ...data);
}

/** Collects notification bytes and returns the complete replies found so far. */
export class ReplyParser {
  #buffer = [];

  /** @returns {{index: number, value: number | string}[]} */
  push(bytes) {
    this.#buffer.push(...bytes);
    const replies = [];
    for (;;) {
      const start = findHeader(this.#buffer);
      if (start < 0) {
        // Keep a trailing ff: it may be the first half of a header.
        this.#buffer = this.#buffer.at(-1) === HEADER[0] ? [HEADER[0]] : [];
        break;
      }
      this.#buffer.splice(0, start);
      const buffer = this.#buffer;
      if (buffer.length < 4) break;
      if (buffer[2] === LINE_END[0] && buffer[3] === LINE_END[1]) {
        buffer.splice(0, 4); // "ff 55 0d 0a" only acknowledges a RUN
        continue;
      }
      if (buffer[3] === TEXT) {
        const end = 5 + (buffer[4] ?? Infinity);
        if (buffer.length < end) break;
        replies.push({ index: buffer[2], value: String.fromCharCode(...buffer.slice(5, end)) });
        buffer.splice(0, end);
        continue;
      }
      const size = VALUE_SIZE[buffer[3]];
      if (size === undefined) {
        buffer.splice(0, 2); // unknown type: skip this header and resync
        continue;
      }
      if (buffer.length < 4 + size) break;
      replies.push({ index: buffer[2], value: decodeValue(buffer[3], buffer.slice(4, 4 + size)) });
      buffer.splice(0, 4 + size);
    }
    return replies;
  }
}

function packet(index, action, device, ...data) {
  const body = [index, action, device, ...data];
  return Uint8Array.of(...HEADER, body.length, ...body);
}

function int16(value) {
  const bits = Math.round(value) & 0xffff;
  return [bits & 0xff, bits >> 8];
}

function clampSpeed(speed) {
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed));
}

function findHeader(buffer) {
  for (let i = 0; i < buffer.length - 1; i++) {
    if (buffer[i] === HEADER[0] && buffer[i + 1] === HEADER[1]) return i;
  }
  return -1;
}

function decodeValue(type, bytes) {
  const view = new DataView(Uint8Array.from(bytes).buffer);
  if (type === 1) return view.getUint8(0);
  if (type === 2) return view.getFloat32(0, true);
  return view.getInt16(0, true);
}
