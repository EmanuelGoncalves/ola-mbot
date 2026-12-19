import { el, svg } from '../dom.js';
import { JINGLES, playJingle } from '../jingles.js';
import { MY_SHOW_ID, playShow, showById, SHOWS } from '../light-shows.js';
import { followLine, Line } from '../robot/line-follower.js';
import { EYES_AHEAD_CM, OUT_OF_SIGHT_CM, turnBetween } from '../robot/mbot.js';
import { COLORS, NOTES } from '../robot/palette.js';
import { distinct, locate, sweep, sweepUntilRepeat } from '../robot/radar.js';
import { saveTuning, squareOf, TUNING_LIMITS } from '../robot/tuning.js';
import { load, save } from '../storage.js';
import { T } from '../texts.js';
import { isAbort, sleep } from '../timing.js';
import { ExploreView } from './explore-view.js';
import { createRobotPortrait } from './robot-figure.js';
import { createShowEditor } from './show-editor.js';
import { StageView } from './stage-view.js';

const SPEEDS = [
  { id: 'slow', icon: '🐢', value: 100 },
  { id: 'normal', icon: '🐕', value: 160 },
  { id: 'fast', icon: '🐇', value: 230 },
];
const TURN_FACTOR = 0.7;
const PIANO_NOTE_MS = 300;
const EYES_POLL_MS = 200;
/** While driving, the eyes only put on the mat what is nearer than this: further away their wide beam no longer tells where a thing is. */
const MAT_SIGHT_CM = 100;
const COMPASS_POLL_MS = 300;
/** While an arrow is held the gyro is asked more often, so that the robot on screen turns with the real one. */
const STEER_POLL_MS = 120;
/** A turn smaller than this is not worth drawing. */
const STEER_LEAST_DEGREES = 0.2;
/** Following a line is steadier at less than the full driving speed, and never slower than the motors can turn. */
const LINE_SPEED = 0.7;
const SLOWEST_LINE_SPEED = 80;
/** The parts of this tab: drive by hand, play with lights and sounds, let the robot work alone, or let it explore. */
const EXPLORE = 'explore';
const MODES = [
  { id: 'drive', icon: '🕹️' },
  { id: 'fun', icon: '🎨' },
  { id: 'alone', icon: '🤖' },
  { id: EXPLORE, icon: '🧭' },
];

/** One part of the controls: only the part of the mode that is on shows. */
const part = (id, ...children) => el('div', { class: 'drive-part', 'data-part': id }, children);

/** Wheel directions (left, right) for each arrow, and the keyboard key that does the same. */
const DIRECTIONS = [
  { id: 'forward', icon: '▲', wheels: [1, 1], key: 'ArrowUp' },
  { id: 'left', icon: '◀', wheels: [-TURN_FACTOR, TURN_FACTOR], key: 'ArrowLeft' },
  { id: 'right', icon: '▶', wheels: [TURN_FACTOR, -TURN_FACTOR], key: 'ArrowRight' },
  { id: 'backward', icon: '▼', wheels: [-1, -1], key: 'ArrowDown' },
];

/**
 * The "Conduzir" tab: hold an arrow to drive, follow a line, map the room, tap lights, piano keys and jingles.
 * Its "Explorar" part (see ExploreView) lets the robot look for the way out of the room.
 */
export class DriveView {
  #hub;
  #simulator;
  #tuning;
  #onFreePlay;
  #arrowsWrite;
  #speed = SPEEDS[1].value;
  /** Arrows being pressed, newest last: the robot follows the newest. */
  #held = [];
  /** The jingle being played and the controller that stops it, or null. */
  #playing = null;
  #pianoKeys = new Map();
  #jingleButtons = new Map();
  /** The light show going round, `{ id, abort, done }`, or null. */
  #show = null;
  /** The latest tap on a show or a colour: an earlier one that was still waiting gives way to it. */
  #lightsTurn = null;
  #showButtons = new Map();
  /** "Parar antes de bater": the eyes stop the robot from driving into things. */
  #eyesOn = load('eyes', false);
  #eyesWatching = false;
  /** The gyro's last angle that the robot on screen has followed, or null while it follows none. */
  #steeredFrom = null;
  /** The square of the mat where the eyes last saw something, as `[x, y]`, or null. */
  #sighted = null;
  #blocked = false;
  #eyesButton = el('button', { class: 'button', type: 'button', onClick: () => this.#setEyes(!this.#eyesOn) }, '👀 ', T.drive.eyesToggle);
  #eyesStatus = el('p', { class: 'hint eyes-status' });
  /** The compass: how far the real robot has turned since it was set to zero, by its gyro. */
  #compassZero = null;
  #compassNeedle = svg('path', { class: 'compass-needle', d: 'M0,-15 L5,6 L0,2 L-5,6 Z' });
  #compassStatus = el('p', { class: 'hint eyes-status' });
  #compass = el(
    'div',
    { class: 'drive-group', hidden: true },
    el('h3', { text: T.drive.compass }),
    el(
      'div',
      { class: 'row' },
      svg('svg', { class: 'compass', viewBox: '-20 -20 40 40', 'aria-hidden': 'true' }, svg('circle', { r: 18 }), this.#compassNeedle),
      this.#compassStatus,
      el('button', { class: 'button', type: 'button', onClick: () => (this.#compassZero = null) }, T.drive.compassZero),
    ),
  );
  /** The radar turn in progress, if any. */
  #scan = null;
  /** Settles when the radar turn in progress, if any, is over. */
  #scanDone = Promise.resolve();
  #scanButton = el('button', { class: 'button', type: 'button', onClick: () => this.#scanRoom() });
  #mapStatus = el('p', { class: 'hint map-status', 'aria-live': 'polite' });
  #scale = el('p', { class: 'hint' });
  /** The line following in progress, if any. */
  #line = null;
  /** Settles when the line following in progress, if any, has let go of the robot. */
  #lineDone = Promise.resolve();
  #lineButton = el('button', { class: 'button', type: 'button', 'aria-pressed': 'false', onClick: () => this.#toggleLine() });
  #lineStatus = el('p', { class: 'hint map-status', 'aria-live': 'polite' });
  #explore;
  /** The panels and the part of each mode, and the button that shows them. */
  #modes;
  #mode = 'drive';

  /**
   * `onFreePlay` closes any lesson or mission, so the mat is the child's own. `arrowsWrite()` is
   * true where the arrow keys already do something else: there, driving needs Shift as well.
   */
  constructor({ hub, simulator, tuning, onFreePlay, arrowsWrite = () => false }) {
    this.#hub = hub;
    this.#simulator = simulator;
    this.#tuning = tuning;
    this.#onFreePlay = onFreePlay;
    this.#arrowsWrite = arrowsWrite;
    const stage = new StageView(simulator, T.tabs.drive);
    stage.editable = false;
    const portrait = createRobotPortrait();
    simulator.addEventListener('change', () => portrait.setLights(simulator.lights));

    this.element = el(
      'div',
      { class: 'drive-view' },
      el(
        'section',
        { class: 'panel' },
        stage.element,
        el('div', { class: 'row' }, el('button', { class: 'button', type: 'button', onClick: () => this.#goHome() }, '🏠 ', T.drive.home)),
        this.#scale,
      ),
      el(
        'section',
        { class: 'panel' },
        part(
          'drive',
          el('h2', { text: T.drive.title }),
          el('p', { class: 'hint', text: T.drive.hint }),
          el('div', { class: 'pad' }, DIRECTIONS.map((direction) => this.#arrow(direction)), el('div', { class: 'pad-centre' }, portrait.element)),
          this.#speedChooser(),
          el('div', { class: 'drive-group' }, el('h3', { text: T.drive.eyes }), el('div', { class: 'row' }, this.#eyesButton, this.#eyesStatus), el('p', { class: 'hint', text: T.drive.eyesDraw })),
          this.#compass,
        ),
        part(
          'alone',
          el('h2', { text: T.drive.aloneTitle }),
          el('p', { class: 'hint', text: T.drive.aloneHint }),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.line }),
            el('p', { class: 'hint', text: T.drive.lineHint }),
            el('p', { class: 'hint', text: T.drive.lineBusy }),
            el('div', { class: 'row' }, this.#lineButton),
            this.#lineStatus,
          ),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.map }),
            el('p', { class: 'hint', text: T.drive.mapHint }),
            el(
              'div',
              { class: 'row' },
              this.#scanButton,
              el('button', { class: 'button', type: 'button', onClick: () => this.#clearMap() }, '🧽 ', T.drive.mapClear),
            ),
            this.#mapStatus,
          ),
        ),
        part(
          'fun',
          el('h2', { text: T.drive.funTitle }),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.lights }),
            el(
              'div',
              { class: 'row' },
              COLORS.map((color) =>
                el('button', {
                  class: 'light-dot',
                  type: 'button',
                  style: `background:${color.hex}`,
                  'aria-label': color.name,
                  onClick: () => this.#setLights(color),
                }),
              ),
              el('button', { class: 'light-dot', type: 'button', 'aria-label': T.drive.lightsOff, onClick: () => this.#setLights(null) }, '🌙'),
            ),
          ),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.shows }),
            el('p', { class: 'hint', text: T.drive.showsHint }),
            el('div', { class: 'jingles' }, [...SHOWS, { id: MY_SHOW_ID, icon: '⭐', name: T.drive.showMine }].map((show) => this.#showButton(show))),
            el('details', { class: 'fold' }, el('summary', { text: `✏️ ${T.drive.showMake}` }), createShowEditor()),
          ),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.piano }),
            el(
              'div',
              { class: 'piano' },
              NOTES.map((note) => this.#pianoKey(note)),
            ),
          ),
          el(
            'div',
            { class: 'drive-group' },
            el('h3', { text: T.drive.jingles }),
            el('p', { class: 'hint', text: T.drive.jinglesHint }),
            el('div', { class: 'jingles' }, JINGLES.map((jingle) => this.#jingleButton(jingle))),
          ),
        ),
      ),
    );

    const [mat, controls] = this.element.children;
    mat.classList.add('drive-mat');
    this.#explore = new ExploreView({ hub, tuning });
    this.#modes = MODES.map((mode) => ({
      ...mode,
      panels: mode.id === EXPLORE ? [this.#explore.mapPanel, this.#explore.controlPanel] : [mat, controls],
      part: controls.querySelector(`[data-part="${mode.id}"]`),
      button: el('button', { class: 'button', type: 'button', onClick: () => this.#showMode(mode.id) }, `${mode.icon} ${T.drive.modes[mode.id]}`),
    }));
    this.element.prepend(el('div', { class: 'choice drive-modes', role: 'group', 'aria-label': T.drive.modesLabel }, this.#modes.map((mode) => mode.button)));
    this.element.append(this.#explore.mapPanel, this.#explore.controlPanel);
    this.#showMode('drive');

    document.addEventListener('keydown', (event) => this.#onKey(event, true));
    document.addEventListener('keyup', (event) => this.#onKey(event, false));
    // A key let go while another window is in front never tells us: let go of the arrows when the window loses focus.
    window.addEventListener('blur', () => {
      if (this.#held.length === 0) return;
      this.#held = [];
      this.#applyDrive();
    });
    this.#setEyes(this.#eyesOn);
    this.#watchCompass();
    this.#showScanning(false);
    this.#showFollowing(false);
    this.showScale();
  }

  /** Lets go of every arrow, stops the robot, the radar, the exploring and the jingle. */
  stop() {
    this.#held = [];
    this.#explore.stop();
    this.#line?.abort();
    this.#scan?.abort();
    this.#show?.abort.abort();
    this.#playing?.abort.abort();
    this.#hub.stop();
  }

  /**
   * Shows one part of the tab. Lights, tunes and the robot's own jobs go on from one part to
   * the next; only going to or from exploring, which has its own map, stops everything.
   */
  #showMode(id) {
    if ((id === EXPLORE) !== (this.#mode === EXPLORE)) this.stop();
    if (this.#held.length > 0) {
      this.#held = []; // the arrows are about to go out of reach
      this.#applyDrive();
    }
    this.#mode = id;
    for (const mode of this.#modes) mode.button.setAttribute('aria-pressed', String(mode.id === id));
    for (const mode of this.#modes) {
      for (const panel of mode.panels) panel.hidden = (mode.id === EXPLORE) !== (id === EXPLORE);
      if (mode.part) mode.part.hidden = mode.id !== id;
    }
  }

  /**
   * Follows the black line of the circuit that comes with the mBot, with the two sensors under
   * the robot. On screen, a round circuit is drawn on the mat for the robot there to follow.
   */
  #toggleLine() {
    if (this.#line) {
      this.#line.abort();
      return;
    }
    this.stop();
    const line = new AbortController();
    this.#line = line; // taken at once, so that a second tap stops this one instead of starting another
    this.#showFollowing(true);
    this.#lineDone = this.#followTheLine(line);
  }

  async #followTheLine(line) {
    try {
      await this.#scanDone.catch(() => {}); // a radar turn that was on lets go of the robot first
      line.signal.throwIfAborted();
      this.#simulator.showCircuit(true);
      this.#lineStatus.textContent = T.drive.lineSeen[Line.BOTH];
      this.#hub.focus(true);
      const ended = await followLine(this.#hub, {
        speed: Math.max(SLOWEST_LINE_SPEED, this.#speed * LINE_SPEED),
        signal: line.signal,
        onSeen: (seen) => (this.#lineStatus.textContent = T.drive.lineSeen[seen]),
      });
      this.#lineStatus.textContent = T.drive.lineEnded[ended];
    } catch (error) {
      if (!isAbort(error)) throw error;
      this.#lineStatus.textContent = T.drive.lineStopped;
    } finally {
      this.#line = null;
      this.#showFollowing(false);
      this.#hub.focus(false);
      await this.#hub.stop();
      this.#simulator.showCircuit(false);
    }
  }

  #showFollowing(following) {
    this.#lineButton.textContent = following ? `■ ${T.drive.lineStop}` : `〰️ ${T.drive.lineStart}`;
    this.#lineButton.setAttribute('aria-pressed', String(following));
  }

  /** Says how big a square of the mat is on the floor. */
  showScale() {
    this.#scale.textContent = `📏 ${T.program.scale(squareOf(this.#tuning).cm)}`;
  }

  /**
   * The radar: the robot turns once around and looks at every stop. What the real
   * mBot sees becomes the boxes of the mat; the robot on screen only shows what it sees.
   */
  #scanRoom() {
    if (this.#scan) {
      this.#scan.abort();
      return;
    }
    this.stop();
    const scan = new AbortController();
    this.#scan = scan; // taken at once, so that a second tap stops this turn instead of starting another
    this.#showScanning(true);
    this.#scanDone = this.#sweepRoom(scan);
  }

  async #sweepRoom(scan) {
    let stops = 0;
    try {
      await this.#lineDone.catch(() => {}); // line following that was on lets go of the robot first
      scan.signal.throwIfAborted();
      const real = this.#hub.connected;
      // With a gyro the real robot measures its turn, as the one on screen does: once round is enough.
      const gyro = real && (await this.#hub.real.findGyro());
      if (real) this.#onFreePlay(); // the mat is about to change
      const pose = { ...this.#simulator.pose };
      this.#simulator.showSightings([]);
      const { scanStops, scanStepMs } = this.#tuning;
      const sighting = (reading) => ({ from: pose, to: locate(pose, reading).spot });
      this.#mapStatus.textContent = T.drive.mapScanning(0, scanStops);
      this.#hub.focus(true);
      if (!real || gyro) {
        const seen = await sweep(this.#hub, {
          stops: scanStops,
          stepMs: scanStepMs,
          signal: scan.signal,
          onStop: (reading) => {
            this.#mapStatus.textContent = T.drive.mapScanning(++stops, scanStops);
            if (reading.range !== null) this.#simulator.showSightings([...this.#simulator.sightings, sighting(reading)]);
          },
        });
        if (gyro && this.#hub.connected) this.#simulator.setBoxes(distinct(seen).map((reading) => locate(pose, reading).cell));
        this.#mapStatus.textContent = !gyro ? T.drive.mapOnScreen : this.#hub.connected ? `${T.drive.mapFound(this.#simulator.boxes.length)} ${T.drive.mapByGyro}` : T.drive.mapStopped;
        return;
      }
      // The real robot cannot measure its turn: it goes on past a full one, and finds where the turn ended by what it saw.
      const { turn, found, seen } = await sweepUntilRepeat(this.#hub, {
        expected: scanStops,
        stepMs: scanStepMs,
        signal: scan.signal,
        onStop: (done, most) => (this.#mapStatus.textContent = T.drive.mapScanning(done, most)),
      });
      if (!this.#hub.connected) {
        this.#mapStatus.textContent = T.drive.mapStopped; // the mBot went away half-way: the readings cannot be trusted
        return;
      }
      const { min, max } = TUNING_LIMITS.scanStops;
      const learnt = Math.round(turn);
      // A turn far from the tuned one is used for this map only: it may come from a view that changed half-way.
      const differs = Math.abs(turn - scanStops) >= 0.75 && Math.abs(turn - scanStops) <= scanStops / 4;
      if (found && differs && learnt >= min && learnt <= max) {
        this.#tuning.scanStops = learnt; // for the next time, and for exploring
        saveTuning(this.#tuning);
      }
      this.#simulator.showSightings(seen.filter((reading) => reading.range !== null).map(sighting));
      this.#simulator.setBoxes(distinct(seen).map((reading) => locate(pose, reading).cell));
      const boxes = this.#simulator.boxes.length;
      const unsure = boxes > 0 ? `${T.drive.mapFound(boxes)} ${T.drive.mapNoRepeat}` : T.drive.mapNothingSure;
      this.#mapStatus.textContent = found ? T.drive.mapFound(boxes) : unsure;
    } catch (error) {
      if (!isAbort(error)) throw error;
      this.#mapStatus.textContent = T.drive.mapStopped;
    } finally {
      this.#scan = null;
      this.#showScanning(false);
      this.#hub.focus(false);
      await this.#hub.stop();
    }
  }

  /** Puts the robot on screen back on its starting square; a radar turn or a line would no longer match. */
  #goHome() {
    this.#scan?.abort();
    this.#line?.abort();
    this.#simulator.reset();
  }

  #showScanning(scanning) {
    this.#scanButton.textContent = scanning ? `■ ${T.drive.mapStop}` : `🗺️ ${T.drive.mapScan}`;
  }

  async #clearMap() {
    this.stop();
    await this.#scanDone.catch(() => {});
    this.#onFreePlay();
    this.#simulator.setBoxes([]);
    this.#simulator.showSightings([]);
    this.#mapStatus.textContent = T.drive.mapCleared;
  }

  #pianoKey(note) {
    const key = el(
      'button',
      { class: 'piano-key', type: 'button', 'aria-label': note.name, onClick: () => this.#hub.playTone(note.hz, PIANO_NOTE_MS) },
      note.name.split(' ')[0],
    );
    this.#pianoKeys.set(note.id, key);
    return key;
  }

  /** One colour, or none, chosen by hand: the show going round, if any, ends first. */
  async #setLights(color) {
    const turn = (this.#lightsTurn = {});
    const show = this.#show;
    show?.abort.abort();
    await show?.done;
    if (this.#lightsTurn === turn) this.#hub.setLights(color);
  }

  #showButton(show) {
    const button = el(
      'button',
      { class: 'button jingle', type: 'button', 'aria-pressed': 'false', onClick: () => this.#toggleShow(show.id) },
      el('span', { 'aria-hidden': 'true', text: show.icon }),
      show.name,
    );
    this.#showButtons.set(show.id, button);
    return button;
  }

  /** Starts a light show going round and round; tapping the one that is on stops it. */
  async #toggleShow(id) {
    const turn = (this.#lightsTurn = {});
    const previous = this.#show;
    previous?.abort.abort();
    await previous?.done;
    // A later tap, on another show or on a colour, wins: two shows never go round together.
    if (this.#lightsTurn !== turn || previous?.id === id || showById(id).steps.length === 0) return;
    const abort = new AbortController();
    this.#show = { id, abort, done: this.#loopShow(id, abort.signal) };
    this.#markShow(id);
  }

  /** The child's own show is read again at every round, so that a change to it shows at once. */
  async #loopShow(id, signal) {
    try {
      while (showById(id).steps.length > 0) await playShow(showById(id), this.#hub, { signal });
    } catch (error) {
      if (!isAbort(error)) throw error;
    } finally {
      if (this.#show?.abort.signal === signal) {
        this.#show = null;
        this.#markShow(null);
      }
    }
  }

  #markShow(id) {
    for (const [show, button] of this.#showButtons) button.setAttribute('aria-pressed', String(show === id));
  }

  #jingleButton(jingle) {
    const button = el(
      'button',
      { class: 'button jingle', type: 'button', 'aria-pressed': 'false', onClick: () => this.#toggleJingle(jingle) },
      el('span', { 'aria-hidden': 'true', text: jingle.icon }),
      jingle.name,
    );
    this.#jingleButtons.set(jingle, button);
    return button;
  }

  /** Plays a jingle; tapping the one that is playing stops it. */
  async #toggleJingle(jingle) {
    const wasPlaying = this.#playing?.jingle === jingle;
    this.#playing?.abort.abort();
    if (wasPlaying) return;
    const abort = new AbortController();
    const current = () => this.#playing?.abort === abort;
    this.#playing = { jingle, abort };
    this.#showPlaying(jingle, null);
    try {
      await playJingle(jingle, this.#hub, {
        signal: abort.signal,
        onNote: (id) => current() && this.#showPlaying(jingle, id),
      });
    } catch (error) {
      if (!isAbort(error)) throw error;
    } finally {
      if (current()) {
        this.#playing = null;
        this.#showPlaying(null, null);
      }
    }
  }

  /** Marks the jingle being played and lights the piano key of its current note. */
  #showPlaying(jingle, noteId) {
    for (const [item, button] of this.#jingleButtons) button.setAttribute('aria-pressed', String(item === jingle));
    for (const [id, key] of this.#pianoKeys) key.classList.toggle('is-playing', id === noteId);
  }

  #arrow(direction) {
    const press = (event) => {
      this.#hold(direction, true);
      event.currentTarget.setPointerCapture(event.pointerId); // keeps driving if the finger slides off the arrow
    };
    const release = () => this.#hold(direction, false);
    return el(
      'button',
      {
        class: `pad-arrow pad-${direction.id}`,
        type: 'button',
        'aria-label': T.drive[direction.id],
        onPointerdown: press,
        onPointerup: release,
        onPointercancel: release,
        onLostpointercapture: release,
        onContextmenu: (event) => event.preventDefault(),
      },
      direction.icon,
    );
  }

  #speedChooser() {
    const buttons = SPEEDS.map((speed) =>
      el(
        'button',
        {
          class: 'button',
          type: 'button',
          'aria-pressed': String(speed.value === this.#speed),
          onClick: () => {
            this.#speed = speed.value;
            buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(SPEEDS[index] === speed)));
          },
        },
        `${speed.icon} ${T.drive.speeds[speed.id]}`,
      ),
    );
    return el('div', { class: 'drive-group' }, el('h3', { text: T.drive.speed }), el('div', { class: 'row' }, buttons));
  }

  /** Presses or lets go of an arrow, then drives the way the newest pressed arrow points. */
  #hold(direction, pressed) {
    this.#held = this.#held.filter((item) => item !== direction);
    if (pressed) this.#held.push(direction);
    this.#applyDrive();
  }

  /** Drives as the newest pressed arrow says; with the eyes on, not forwards into an obstacle. */
  #applyDrive() {
    if (this.#scan || this.#line) return; // the radar or the line is driving the robot
    const direction = this.#held.at(-1);
    const braking = this.#eyesOn && this.#blocked && direction?.id === 'forward';
    const [left, right] = direction && !braking ? direction.wheels : [0, 0];
    this.#hub.drive(left * this.#speed, right * this.#speed);
  }

  #setEyes(on) {
    this.#eyesOn = on;
    save('eyes', on);
    this.#eyesButton.setAttribute('aria-pressed', String(on));
    this.#seen({ blocked: false, cm: null });
    if (on) this.#watch();
  }

  /** Looks ahead a few times a second while the eyes are on and this tab is showing or an arrow is held. */
  async #watch() {
    if (this.#eyesWatching) return;
    this.#eyesWatching = true;
    while (this.#eyesOn) {
      const showing = !document.hidden && (!this.element.closest('[hidden]') || this.#held.length > 0);
      if (showing && !this.#scan && !this.#line && !this.#explore.exploring) {
        const seen = await this.#hub.look();
        this.#seen(seen);
        this.#mark(seen);
      }
      await sleep(EYES_POLL_MS);
    }
    this.#eyesWatching = false;
  }

  /**
   * Puts a box on the mat where the real robot's eyes see something: ahead of the robot on
   * screen, as far as the eyes say. Only what they see twice running in the same square counts,
   * so a passing hand or a look taken in the middle of a turn leaves nothing.
   */
  #mark({ cm }) {
    const near = this.#hub.connected && cm !== null && cm > 0 && cm <= MAT_SIGHT_CM;
    const range = (cm + EYES_AHEAD_CM) / squareOf(this.#tuning).cm;
    const cell = near ? locate(this.#simulator.pose, { degrees: 0, range }).cell : null;
    const again = cell !== null && String(cell) === String(this.#sighted);
    this.#sighted = cell;
    if (!again || this.#simulator.isBlocked(...cell)) return;
    this.#onFreePlay(); // the mat is about to change
    this.#simulator.toggleObstacle(...cell);
  }

  /**
   * Asks the gyro's angle a few times a second, while a real robot has one and nothing else is
   * using the robot: for the compass, and for the robot on screen, which turns as much as the
   * real one did instead of guessing its turn from the time the wheels ran.
   */
  async #watchCompass() {
    for (;;) {
      const here = !this.element.closest('[hidden]');
      const busy = this.#scan || this.#line || this.#explore.exploring;
      const real = !document.hidden && !busy && (here || this.#held.length > 0) ? this.#hub.real : null;
      const bearing = real ? await real.readBearing().catch(() => null) : null;
      if (here && !busy && !document.hidden) this.#showBearing(bearing);
      this.#steer(bearing);
      await sleep(this.#held.length > 0 ? STEER_POLL_MS : COMPASS_POLL_MS);
    }
  }

  /** Turns the robot on screen by what the gyro counted since the last time; a first angle, or one after a pause, only sets where to count from. */
  #steer(bearing) {
    const from = this.#steeredFrom;
    this.#steeredFrom = bearing;
    this.#simulator.steered = bearing !== null;
    if (bearing === null || from === null) return;
    const turned = turnBetween(from, bearing);
    if (Math.abs(turned) >= STEER_LEAST_DEGREES) this.#simulator.turnBy(turned);
    else this.#steeredFrom = from; // slow turning adds up instead of being lost
  }

  #showBearing(bearing) {
    this.#compass.hidden = bearing === null;
    if (bearing === null) return;
    this.#compassZero ??= bearing;
    const turned = Math.round(turnBetween(this.#compassZero, bearing));
    this.#compassNeedle.setAttribute('transform', `rotate(${turned})`);
    this.#compassStatus.textContent = T.drive.compassTurned(turned);
  }

  /** Shows what the eyes see and brakes or lets go as it changes. */
  #seen({ blocked, cm }) {
    const inSight = cm !== null && cm > 0 && cm < OUT_OF_SIGHT_CM;
    const sight = `${blocked ? T.drive.eyesBlocked : T.drive.eyesClear}${inSight ? ` ${T.drive.eyesDistance(cm)}` : ''}`;
    this.#eyesStatus.textContent = this.#eyesOn ? sight : T.drive.eyesOff;
    this.#eyesStatus.classList.toggle('is-blocked', this.#eyesOn && blocked);
    if (blocked === this.#blocked) return;
    this.#blocked = blocked;
    if (this.#held.length > 0) this.#applyDrive(); // with no arrow held, the robot is not ours to stop
  }

  /** Arrow keys drive too, on every tab; where the arrows write a program, with Shift held. */
  #onKey(event, pressed) {
    const direction = DIRECTIONS.find((item) => item.key === event.key);
    if (!direction || event.repeat) return;
    if (!pressed) return this.#hold(direction, false); // an arrow let go is always let go
    const typing = event.target.closest?.('input, select, textarea, [contenteditable], [role="log"]');
    const taken = event.ctrlKey || event.metaKey || event.altKey || (this.#arrowsWrite() && !event.shiftKey);
    if (typing || taken || this.#explore.exploring || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    this.#hold(direction, true);
  }
}
