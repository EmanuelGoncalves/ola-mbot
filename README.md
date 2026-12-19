<p align="center">
  <img src="docs/banner.svg" alt="Olá, mBot! A friendly robot on a blue mat, next to a short program made of coloured blocks." width="100%">
</p>

<p align="center">
  <a href="https://emanuelgoncalves.github.io/ola-mbot/"><b>▶ Open the app</b></a>
  &nbsp;·&nbsp; <a href="#what-it-does">What it does</a>
  &nbsp;·&nbsp; <a href="#screenshots">Screenshots</a>
  &nbsp;·&nbsp; <a href="#connect-a-real-mbot">Connect a robot</a>
  &nbsp;·&nbsp; <a href="#how-it-works">How it works</a>
</p>

<p align="center">
  <img alt="Language: Portuguese (PT-PT)" src="https://img.shields.io/badge/idioma-portugu%C3%AAs%20(PT--PT)-14788f">
  <img alt="No build step" src="https://img.shields.io/badge/build-none-1f9463">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-1f9463">
  <img alt="Tests run in the browser" src="https://img.shields.io/badge/tests-in%20the%20browser-2f73da">
  <img alt="Web Bluetooth: Chrome, Edge, Bluefy" src="https://img.shields.io/badge/Web%20Bluetooth-Chrome%20%C2%B7%20Edge%20%C2%B7%20Bluefy-8456d8">
</p>

A web app in European Portuguese for an eight-year-old to program a
[Makeblock mBot](https://www.makeblock.com/pages/mbot-robot-kit) with blocks.
Every command goes to a robot drawn on screen and, when one is connected over
Bluetooth, to the real mBot too. Without a robot the app is fully usable.

> [!NOTE]
> **Made with generative AI.** The code, the texts and the school exercises in
> this repository were written with an AI assistant (Claude, by Anthropic),
> directed and tried out by a person. They have not been fully reviewed and may
> contain mistakes. The project is provided as is, without warranty of any kind:
> use it at your own risk, and supervise children while the robot is moving. It
> is a personal project, not affiliated with or endorsed by Makeblock.

## What it does

| | Tab | What it is |
| :-: | --- | --- |
| 🎓 | **Aprender** | The tutorial: seven short lessons. The robot says what to do and points at what to tap. |
| 🧩 | **Programar** | Tap blocks to build a program, then watch the robot run it on the mat. Moves, lights and light shows, notes and whole tunes, repeats, and the robot's eyes. |
| 🕹️ | **Conduzir** | Four parts. **Conduzir**: drive with arrows and stop before bumping; what the real robot's eyes see ahead is drawn on the mat as a box. **Luzes e sons**: colours, light shows, a piano and tunes. **Sozinho**: the robot follows the black line of the printed circuit, or maps the room. **Explorar**: it finds the way out of the room by itself. |
| ⭐ | **Missões** | Eight gentle challenges with hints and stars. No timers, no failing. |
| 🗺️ | **Mapas** | Two printed floor maps of six squares by four, 15 cm a square: a house and a fairy-tale kingdom. Twenty-one missions in three levels: go to a thing, pick it up with the «Apanhar» block, carry it somewhere and leave it with «Largar», keeping off the lake, the forest and the river. The robot on screen shows which square the real one should be on. |
| 🎒 | **Escola** | Matemática and Português exercises for the 2.º ano, in three levels. The answer tells the robot what to do. Many draw new numbers each time and earn their star after three right answers. |
| 📡 | **Comando** | The infrared remote that comes in the box, button by button. |
| 🛠️ | **Pais** | For grown-ups. On the left, what every sensor reads, live, above the help: what the robot is made of and what the app can and cannot do with it. On the right, a command line. |

A red **Parar tudo** button, always in the top bar, ends whatever is running
and resets the robot.

With a keyboard, the ⌨️ button of the top bar (or the `?` key) lists the
shortcuts. In Programar the arrow keys write the program: `↑ ↑ ↑ →` gives
"Andar em frente, 3 passos" and "Virar à direita", letters add the other blocks,
`Enter` starts and `Backspace` takes the last block away. The digits open the
tabs and `Esc` stops everything. On every other tab the arrows drive the robot
while they are held; in Programar, `Shift` and an arrow do. The keys and what
they do are one table, `js/shortcuts.js`.

<p align="center"><img src="docs/screenshots/atalhos.png" alt="The list of keyboard shortcuts: keys for every tab, and the keys that add blocks in Programar" width="560"></p>

## Screenshots

| | |
| --- | --- |
| ![The lessons of the Aprender tab, three of them done](docs/screenshots/aprender.png)<br>**Aprender**: the lessons, in order. | ![A lesson: the robot coach points at the next block to tap](docs/screenshots/licao.png)<br>A lesson: the coach points at what to tap next. |
| ![The Programar tab with a program of five blocks and the robot's trail on the mat](docs/screenshots/programar.png)<br>**Programar**: blocks, the program and the mat. | ![The Sozinho part of Conduzir after a radar turn, with rays from the robot to the boxes](docs/screenshots/conduzir.png)<br>**Conduzir**: four parts. Here the robot maps what is around it. |
| ![The Explorar part of Conduzir: a map of a room with the robot's path along the walls and out through a door 85 cm wide](docs/screenshots/explorar.png)<br>**Explorar**: the robot finds the door by itself. | ![The labyrinth mission solved, with its star](docs/screenshots/missao.png)<br>**Missões**: the labyrinth, solved. |
| ![The Escola tab with the Matemática exercises by level](docs/screenshots/escola.png)<br>**Escola**: exercises by subject and level. | ![A Português exercise: a short text, a question and three signs on the mat](docs/screenshots/exercicio.png)<br>An exercise: read, then take the robot to the answer. |
| ![The Mapas tab: the kingdom map square by square, with the river, the lake and the forest marked](docs/screenshots/mapas.png)<br>**Mapas**: a printed map, square by square. | ![A mission on the kingdom map: the robot carries the potion and the book of spells along the bottom row](docs/screenshots/mapa-missao.png)<br>A map mission: the robot carries what it picked up. |
| ![The Comando tab with a drawing of the infrared remote](docs/screenshots/comando.png)<br>**Comando**: the remote, button by button. | ![The Pais tab: what the sensors read, and a command line](docs/screenshots/pais.png)<br>**Pais**: live readings and a command line. |

## Try it

The app is live at <https://emanuelgoncalves.github.io/ola-mbot/>. To run your
own copy there is no build step and nothing to install: plain HTML, CSS and ES
modules.

```bash
python3 -m http.server 8765
```

Then open <http://localhost:8765>. The modules need a web server, so opening
`index.html` straight from the disk does not work.

## Connect a real mBot

The robot must be the Bluetooth version and run the factory firmware (06.01.x),
the one that makes the remote work.

| Device | Browser |
| --- | --- |
| Mac, Windows, Chromebook, Android | Chrome or Edge |
| iPad, iPhone | [Bluefy](https://apps.apple.com/app/id1492822055), a free browser with Web Bluetooth. Safari has none. |

Web Bluetooth only works on `https://` pages (and on `localhost`), so for the
iPad the app is published with GitHub Pages from the `main` branch. Pushing to
`main` updates it.

The mBot has no wheel sensors and, as sold, no gyroscope: a step and a quarter turn are
timed motor runs, which change with the floor and the batteries. "Ligar ao robô
→ Afinar o robô" has sliders for them, and the robot can set them by itself with
its distance sensor:

- **Afinar o passo sozinho**: facing a flat wall about a metre away, it takes one
  step forward and one back, measures both with its eyes, and sets the step time.
  A reading where the two steps disagree is thrown away.
- **Afinar as voltas sozinho**: with things around it at different distances, it
  turns in short spins for almost two turns and finds how many spins a turn
  takes from where the view repeats. From that it sets the radar's spin to a
  twelfth of a turn. Then it makes four quarter turns, sees where it ended, and
  corrects the quarter-turn time, twice over. It takes about a minute and a half.

### With a gyro sensor, turns are measured

With Makeblock's *Me 3-Axis Accelerometer and Gyro Sensor* plugged into any free
port, lying flat, a turn no longer depends on a time: the robot spins until the
gyro has counted almost the angle, comes to rest, and puts right what is missing
or too much with short pushes. On a real mBot quarter and half turns ended
within 2° of what was asked. A short turn can miss by more (up to 4.5° in a
spin of 30°), so what one turn misses the next makes up for: twelve spins of
30° added up to 358.6°.

The gyro is used wherever the robot turns by itself:

- **Programs and maps**: every quarter turn is measured.
- **Conduzir**: a compass shows how far the robot has turned since it was set
  to zero, and while the arrows drive, the robot on screen turns by what the
  gyro counted instead of by the time the wheels ran. So the boxes the eyes
  draw on the mat land where the things are, as far as the distance driven,
  which is still timed, allows.
- **Pais**: the gyro's three angles. X and Y tell how far the sensor leans,
  from where it feels the ground pull; Z is how far the robot has turned on the
  floor. The sensor does not know where the robot is, only how it is turned.
- **Ligar ao robô → Afinar o robô**: «Afinar as voltas com o giroscópio» spins
  the robot to the right and back to the left, measures each spin, and corrects
  the times of the quarter turn and of the radar's spin until they turn 90° and
  a twelfth of a turn. It takes a few seconds and needs nothing around the
  robot: on a real mBot it changed the quarter turn from 0.46 s to 0.49 s in
  five seconds, and a second go left it there. These times are for the robot on screen to keep pace, and for the
  days without the sensor.
- **Mapa da sala**: the radar goes round once, in measured spins, and each look
  is drawn at the angle the robot really reached. It no longer needs to go on
  past a full turn to find where the turn ended.
- **Explorar**: the short spins and the quarter turns are measured, a step that
  swerved is noticed, and the map shows the way the robot really faces.

The factory firmware knows the gyro's question but has the answer commented
out, so the robot needs the factory firmware with the gyro switched on. It is
built from Makeblock's own source, which stays out of this repository, and put
in over USB (not Bluetooth, and not from an iPad):

```bash
brew install arduino-cli
arduino-cli core install arduino:avr
arduino-cli lib install MakeBlockDrive
python3 tools/mbot-flash.py read tools/build/firmware/backup.hex    # what is in the robot now
python3 tools/build-firmware.py                                      # the factory firmware, plus the gyro
python3 tools/mbot-flash.py write tools/build/firmware/mbot_gyro_firmware/mbot_gyro_firmware.ino.hex
```

The remote control and the three button modes stay as they were; the version
becomes `06.01.009g2` (the first one, `06.01.009g`, knew only the angle on the
floor: the app works with it and leaves X and Y empty). `python3 tools/build-firmware.py factory` builds the
firmware as Makeblock wrote it, to go back.

- The sensor is looked for once a second, so it can be plugged in at any time,
  and its turning is added up 200 times a second inside the robot: the app only
  asks for the angle.
- What the sensor reads at rest is learned every time the robot stands still for
  1.3 s. Until the first time, the turns are timed, as without a gyro.
- Which way up the sensor is mounted does not matter: the first turn shows it.
- `tools/mbot-flash.py` talks to the board's boot loader itself because avrdude
  speaks too soon after the reset for this board, and the upload fails.

The times the app starts with were measured this way on a real mBot: 1.26 s for a
20 cm step, 0.46 s for a quarter turn. Batteries and the floor change them, so
run the two buttons again when the robot stops short or turns too far. The robot
on screen never plays slower than a brisk robot when no real one is connected.

The mBot turns around the middle of its wheel axle, which sits about 4 cm behind
the middle of its body (the axle is 4 cm from the back and 11.5 cm from the
front of the eyes). A turn on the spot would swing the body off its square: half
a turn leaves it 8 cm away, half a square of a printed map. So for every turn of
a program the robot first drives forward until the axle is where the middle of
its body was, turns, and drives back by as much. "Rodas atrás do meio do robô"
sets that distance; 0 switches it off.

The same section has two switches for a robot that drives or turns the wrong
way, which happens when the two motors were plugged into each other's sockets.

## How it works

<details>
<summary><b>The mat and the real floor</b></summary>

The mat for playing freely, in Programar and Conduzir, is 15 squares by 15 with
the robot starting in the middle, so a room of three metres fits on it. Lessons,
missions and school exercises keep their own mat of 6 by 6, which their tasks
were written for. One square of the mat stands for a square of floor, 20 cm wide unless changed in
"Afinar o robô". One step should cover one square. The eyes call something an
obstacle when it is less than one square away, as on screen.

"Conduzir → Mapa da sala" turns the robot in short spins. At each stop it reads
the distance 7 times and keeps the average of the middle readings, so a missed
echo or a wild value does not count. Each distance becomes a point on the mat,
and the squares with something in them become boxes. The sensor sees in a wide
cone, so one thing seen by neighbouring looks is counted once (`distinct` in
`js/robot/radar.js`).

A short spin turns the robot less than its time suggests, because the motors
need a moment to get going (about 26 ms on a real mBot), and the robot cannot
measure the angle. So the real robot spins for more than a full turn, and
`spinsInATurn` finds how often the looks repeat: that is one turn, however many
spins it took, and it need not be a whole number. Two turns repeat as well as
one, so a half of the best fit wins when it fits too, and a repeat seen in fewer
than six pairs of looks is not believed. A turn within a quarter of the tuned
one is kept for next time and for exploring. With nothing to recognise around
it, or with somebody walking by, the robot says the map may be off. It stays a
coarse map: the cone is about 30° wide, and a smooth wall seen at a slant sends
no echo back. Without a robot connected, the radar only draws what the robot on
screen sees. A robot with a gyro skips all of this: it measures each spin, goes
round once, and its looks are drawn at the angles it really reached.

</details>

<details>
<summary><b>Printed maps</b></summary>

The Mapas tab is for floor maps printed with a grid, such as the ones that come
with other toy robots. `js/maps.js` describes two of them, six squares by four:
which thing is on which square, which things are too big to carry, and which
squares are a lake, a forest or a river. The pictures on screen are emoji, not
the maps' own artwork. The maps are drawn with their long side across the
screen; the robot starts on the START square, facing up.

A mission opens in Programar with the map in place of the mat. While a map is
open a step is one of its squares, 15 cm: the step time follows from the one
tuned for the mat (`squareOf` in `js/robot/tuning.js`), so one tuning serves
both. The robot has no way to know where it is on the map: the robot on screen
moves with it and shows the square it should be on, which is right as long as
the steps and the turns are well tuned. The Mapas tab has its own tuning for
that, which uses the printed squares as a ruler: send the robot three squares,
say how many it really went, and the step time is corrected; then nudge the
quarter turn until four of them bring the robot back in line with the grid.

Two blocks only show on a map. «Apanhar» picks up what lies on the robot's
square, and «Largar» puts down everything it carries. The real robot has no
hand, so its lights blink: green when it took something, blue when it left
something, red when there was nothing. Both go through `RobotHub.pick` and
`drop`, the one place to ask a sensor later whether the robot was really given
the thing. Going onto a lake, a forest or a river, or off the map, ends the run
at once: nothing holds the real robot at the edge of a sheet of cardboard. The
blocks that use the eyes are hidden on a map, because the real eyes would see
whatever stands around it.

A mission is data: its level, what to do, a hint, a `check` on where the things
and the robot ended, and a `solution` the tests run.

</details>

<details>
<summary><b>Following the line</b></summary>

"Conduzir → Seguir a linha" follows the black line of the paper circuit that
comes in the box, with the two sensors under the robot
(`js/robot/line-follower.js`). On the line it drives straight. With the line
under one sensor only, the wheel on that side slows down. Off the line, it turns
on the spot towards the side it last saw the line on, as the robot's own mode C
does. Over Bluetooth each look takes some tens of milliseconds, so start with
the slow speed. On screen, a round circuit is drawn on the mat for the robot
there to follow.

</details>

<details>
<summary><b>Finding the way out</b></summary>

"Conduzir → Explorar" makes the robot look for a doorway, 80 cm to 1 m wide, and
drive through it. Its eyes only look ahead and it cannot measure how far it
went, so it uses the one thing it can measure well, the distance to a wall it
faces squarely (`js/robot/explorer.js`):

1. It turns once around and walks to the nearest thing it sees.
2. It follows that wall, keeping it on its right. After every step it turns to
   look at the wall, and steers by how the distance changed.
3. Where the wall is missing it counts the steps. That is a rough width, so any
   opening that is not clearly too small is tried.
4. It goes to the middle of the opening, turns in and stands on the wall's line.
   The distances to the two sides of the frame add up to the true width.
5. If that is a door, it centres itself, drives through, and checks that the
   frame is behind it: a passage that goes on between two walls is a corridor.

A corner or a piece of furniture ahead becomes the wall to follow. The end of a
wall is gone round. After a full lap with no door, it gives up.

A map shows where the robot thinks it is, by dead reckoning, so it bends over
time. Without an mBot connected, the robot on screen explores one of four
pretend rooms (`js/robot/room.js`), whose sonar has a wide cone and gets no echo
from walls seen at a slant. In those rooms the door is found in every test run
with moves and turns up to 4% off, and in most with 8%. On a real floor expect
it to be slow (about three seconds a step) and to fail sometimes: a door left
half open, a rug, or a wide passage will fool it.

</details>

<details>
<summary><b>The Bluetooth link, and a robot that does one thing at a time</b></summary>

The link (`js/robot/bluetooth.js`) writes one packet at a time and gives up a
write that does not end in 1.5 s. Of the packets of one kind still waiting
(wheels, lights, notes), only the newest is written, so a slow link does not
fall behind. A robot that goes away by itself, or a link that takes nothing any
more, is reconnected without asking, three times at most. On an iPad the search
lists every device nearby, because the browsers there do not find the mBot by
its name or its service. The dialog shows how the link is doing: packets sent
and failed, the slowest write, and how often the link was started again.

The firmware can do one thing at a time. It plays a note with a blocking loop
and reads its 64-byte serial buffer only between commands, so packets that
arrive during a note can overflow the buffer, and a garbled packet can be taken
for anything, such as a very long note that leaves the robot beeping and deaf.
It also holds every note about 1.28 times as long as it is asked to (measured on
a real mBot, at every pitch). A tune sent at its written pace therefore piles
up: after six half-second notes the robot was half a second behind and answered
no questions in time.

So `MBot` asks for each note shorter by that factor, sends nothing while a note
plays, and of the packets that waited sends only the newest of each kind. After
a colour change it waits 40 ms; a real mBot lost nothing sent right behind one,
so that is only a margin.

The red "Parar tudo" button of the top bar is the way out when the robot does
too much at once. It ends every activity in the app, forgets the packets still
waiting, and sends the firmware's own reset (`ff 55 02 00 04`, which stops the
motors and the buzzer) three times, in case the robot is in the middle of a
garbled packet, then puts the lights out.

Following a line, exploring and the radar need the sensors read all the time.
They ask for the robot's full attention (`hub.focus`): meanwhile the real buzzer
stays silent (tunes still play on the device) and the real lights change at most
twice a second. The line follower also says its wheel speeds again every 300 ms,
so that one lost order is put right.

</details>

<details>
<summary><b>The protocol</b></summary>

Packets follow the factory firmware's parser
([source](https://github.com/Makeblock-official/Makeblock-Libraries/blob/master/examples/Firmware_For_mBlock/mbot_factory_firmware/mbot_factory_firmware.ino)):
`ff 55 <length> <index> <action> <device> <data…>`.

| Command | Bytes |
| --- | --- |
| Both wheels | `ff 55 07 00 02 05 <left int16> <right int16>` (left is mirrored) |
| Both LEDs | `ff 55 09 00 02 08 07 02 00 <r> <g> <b>` |
| Buzzer | `ff 55 07 00 02 22 <hz int16> <ms int16>` |
| Read distance | `ff 55 04 <index> 01 01 03` → `ff 55 <index> 02 <float32> 0d 0a` |
| Read line sensors | `ff 55 04 <index> 01 11 02` → same reply; 0 both on the line, 1 left only, 2 right only, 3 neither |
| Read light sensor | `ff 55 04 <index> 01 03 06` → same reply; 0 dark, about 1000 bright |
| Read the button | `ff 55 05 <index> 01 23 07 00` → `ff 55 <index> 01 <0 or 1> 0d 0a` |
| Read the gyro's angle | `ff 55 05 <index> 01 06 01 03` → a float32 from −180 to 180; only with the gyro firmware |
| Is the gyro ready? | `ff 55 05 <index> 01 06 01 04` → 2 when the sensor is plugged in and has stood still once (1 from the first gyro firmware, which does not answer the next row) |
| How far the gyro leans | `ff 55 05 <index> 01 06 01 <axis>` → a float32 in degrees, for axis 1 (X) or 2 (Y); 0 lying flat |
| Firmware version | `ff 55 03 <index> 01 00` → `ff 55 <index> 04 <length> <text> 0d 0a` |
| Stop everything | `ff 55 02 00 04` (motors and buzzer off) |

Bluetooth service `ffe1`; write to characteristic `ffe3`, notifications on `ffe2`.

The board is an Arduino, but its serial port is not a text console: the
factory firmware only understands these packets. The **Pais** tab has a command
line that turns words into them (`andar 2`, `luz azul`, `rgb 0 60 120`, `tom
440 300`, `distancia`), reads any sensor the firmware knows by device number
and port (`ler 7 4` is a sound sensor on port 4), sends raw bytes (`hex ff 55
02 00 04`), and can show every byte that goes to the robot and comes back.

</details>

## Project layout

```
index.html            entry page
artifact.html         the same page as a fragment, for publishing as a Claude Artifact
css/                  tokens (both themes), base, and one file per area
js/main.js            builds the page and switches tabs
js/texts.js           interface text (PT-PT)
js/tutorial.js        the tutorial's lessons, step by step
js/missions.js        the missions and the star board
js/school.js          the school exercises, by subject, year and level
js/maps.js            the printed maps, square by square, and their missions
js/jingles.js         short tunes and sirens for the buzzer (also the «Tocar a música» block), and their player
js/shortcuts.js       the keyboard shortcuts
js/wheelie.js         the space bar's secret, in no list: a wheelie and a horse's neigh
js/light-shows.js     colour sequences for the two lights (also the «Espetáculo de luzes» block), the child's own show, and their player
js/remote-guide.js    what each remote button does
js/parents-guide.js   the help of the Pais tab
js/program/           block catalogue, program model, interpreter
js/robot/             protocol, Bluetooth link, real mBot, simulator, hub, radar, line follower,
                      explorer and its pretend rooms, and the command line
js/ui/                one module per tab, plus shared pieces
tests/                browser tests
tests/robot/          tests that run the app's code on a real mBot
tools/                a bridge from a browser without Web Bluetooth to the robot (macOS)
docs/                 the banner and the screenshots of this README
```

A lesson is data: each step has its text, what to point at and a test that
tells when it is done. `js/ui/coach.js` shows the first step that is not done
yet, so a child who undoes something is simply walked through it again.

The interpreter talks to one `RobotHub`, which forwards each command to the
`Simulator` and to the `MBot`. Both implement the same commands: `move`, `turn`,
`rotate`, `moveUntilObstacle`, `setLights`, `playTone`, `obstacleAhead`, `drive`,
`stop`. The hub also answers `look`, `range` and `readLine` from the real
robot's sensors when one is connected, and from the one on screen otherwise.

A school exercise is a mission with a subject: a question, a mat with signs
(squares holding a number or a word), a `check` on what the robot did, and a
`solution` the tests run. An exercise with `make(random)` draws new numbers for
every round: `make` returns that round's question, mat, check and solution, and
the star comes after `rounds` right answers, each on a different round (the
`MissionBoard` counts them). A wrong answer keeps the same numbers. To add a
school year, add its key next to `2` in `js/school.js` and list it in `YEARS`.

## Tests

With the server running, open <http://localhost:8765/tests/>. The tests run in
the browser, in about twenty seconds. They cover:

- the protocol, the program model and the interpreter;
- the Bluetooth link: newest packet wins, time limits, reconnecting;
- a reference solution for every mission and school exercise, with forty random
  rounds of each exercise that draws numbers;
- every lesson, from first step to last;
- the radar: averaging, finding its own full turn (also in what a real mBot
  saw), telling where in the turn it is, measuring quarter turns;
- the line follower, with the robot on screen going all the way round its
  circuit;
- the explorer finding the door of each pretend room, also on a slippery floor;
- the printed maps: a solution for every mission, the squares to keep off, the
  edge of the map, picking up and putting down, steps of 15 cm;
- the keyboard shortcuts: the arrows writing a program, driving from every
  tab, and when a key is not a shortcut;
- tunes, light shows and the command line.

### On the real robot

`tests/robot/` runs the app's own classes against a real mBot: the firmware
version, thirty questions in a row, every sensor, a colour change with a packet
right behind it, and a reset. Two boxes add more:

- "also the tests that play notes": how long the robot really holds a note, and
  a tune with the lights changing.
- "also the tests that move the robot": the robot finds its own full turn, makes
  four quarter turns and checks where it ended, and measures a step. These stop
  the robot at once if the line sensors under its nose see nothing, as over an
  edge.

In Chrome or Edge, open <http://localhost:8765/tests/robot/> and press "Run with
this browser's Bluetooth". Where the browser has no Web Bluetooth, a small
bridge stands in for it on a Mac:

```bash
tools/build-bridge.sh
open -n "tools/build/mBot Bridge.app"
```

macOS asks once whether "mBot Bridge" may use Bluetooth. Then open
<http://localhost:8765/tests/robot/?run> (add `&sound` and `&move` for the tests
that play notes and that move the robot). The
bridge listens on `127.0.0.1:8766` for pages served from this computer only, and
`tests/robot/bridge.js` makes it look like Web Bluetooth to the app's
`BluetoothLink`. Stop it with `pkill -x mbot-bridge`.
