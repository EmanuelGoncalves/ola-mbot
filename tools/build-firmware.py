#!/usr/bin/env python3
"""Builds the mBot's factory firmware with the gyro sensor switched on.

    python3 tools/build-firmware.py            # the factory firmware, plus the gyro
    python3 tools/build-firmware.py factory    # the factory firmware as Makeblock wrote it

Needs arduino-cli with the `arduino:avr` core and Makeblock's library (`MakeBlockDrive`), whose
example `mbot_factory_firmware` is the robot's own program, version 06.01.009. That program
knows the question "how far has the gyro turned?" but has its answer commented out. This puts
an answer back, written for the angle around the upright axis only:

- the sensor (an MPU-6050 on the wires every port shares) is looked for once a second until it
  is found, so it may be plugged in at any time, into any port;
- what it reads at rest is learned again every time the robot stands still for 1.3 s, so it does
  not matter that the robot is being carried when it is switched on;
- its turning is added up 200 times a second, whatever the robot is doing, so the angle is right
  however seldom it is asked for;
- the question for axis 3 answers the angle, from -180 to 180 degrees; the one for axis 4 answers
  1 when the sensor is there and has stood still once, which is when the angle can be trusted.

Everything else is Makeblock's: the remote control and the three button modes stay.
The result is tools/build/firmware/<name>/<name>.ino.hex; put it in with tools/mbot-flash.py.
"""
import pathlib
import shutil
import subprocess
import sys

LIBRARY = pathlib.Path.home() / 'Documents/Arduino/libraries/MakeBlockDrive'
SOURCE = LIBRARY / 'examples/Firmware_For_mBlock/mbot_factory_firmware/mbot_factory_firmware.ino'
BUILD = pathlib.Path(__file__).parent / 'build/firmware'

HEADING = r'''
// --- Olá, mBot!: the gyro sensor, for the angle the robot has turned on the floor ---
#define GYRO_EVERY 5000   // microseconds between readings
#define GYRO_WINDOW 256   // readings in one look at whether the robot stands still: 1.3 s
#define GYRO_STILL 50     // it stands still when they all fit in this much: 0.8 degrees a second
#define GYRO_REST 1500    // and no sensor rests further from zero than this: 23 degrees a second

static uint8_t gyroAddress = 0;     // 0 while there is no sensor
static bool gyroReady = false;      // true once the sensor has been seen at rest
static float gyroRest = 0;          // what the sensor reads when the robot stands still
static float heading = 0;           // degrees, from -180 to 180
static unsigned long gyroAt = 0;    // micros() of the last reading, or of the last look for a sensor
static uint8_t gyroFails = 0;
static uint16_t stillCount = 0;     // the look at stillness under way
static int16_t stillLow, stillHigh;
static long stillSum;

static bool gyroWrite(uint8_t address, uint8_t reg, uint8_t value)
{
  Wire.beginTransmission(address);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

// How fast the robot turns around its upright axis: 65.5 for each degree a second.
static bool gyroRead(int16_t *turning)
{
  Wire.beginTransmission(gyroAddress);
  Wire.write(0x47);
  bool ok = Wire.endTransmission(false) == 0 && Wire.requestFrom(gyroAddress, (uint8_t)2) == 2;
  if(Wire.getWireTimeoutFlag())
  {
    Wire.clearWireTimeoutFlag();
    ok = false;
  }
  if(!ok)
  {
    return false;
  }
  uint8_t first = Wire.read();
  *turning = (int16_t)((first << 8) | Wire.read());
  return true;
}

// Looks for the sensor at its two addresses: wakes it, smooths it a little, sets it to 500 degrees a second.
static void gyroFind()
{
  for(uint8_t address = 0x68; address <= 0x69 && gyroAddress == 0; address++)
  {
    if(gyroWrite(address, 0x6b, 0x00) && gyroWrite(address, 0x1a, 0x03) && gyroWrite(address, 0x1b, 0x08))
    {
      gyroAddress = address;
      gyroFails = 0;
      stillCount = 0;
    }
  }
  Wire.clearWireTimeoutFlag();
}

// The wires run at their standard speed: at 400 kHz this sensor leaves the board waiting.
void gyroBegin()
{
  Wire.begin();
  Wire.setWireTimeout(3000, true);  // wires held down: give up instead of waiting for ever
}

// Learns what the sensor reads at rest from a run of readings that hardly differ.
static void gyroRestFrom(int16_t turning)
{
  if(stillCount == 0)
  {
    stillLow = stillHigh = turning;
    stillSum = 0;
  }
  stillLow = min(stillLow, turning);
  stillHigh = max(stillHigh, turning);
  stillSum += turning;
  stillCount++;
  if((long)stillHigh - stillLow > GYRO_STILL)
  {
    stillCount = 0;
  }
  else if(stillCount == GYRO_WINDOW)
  {
    stillCount = 0;
    if(labs(stillSum / GYRO_WINDOW) < GYRO_REST)
    {
      gyroRest = stillSum / (float)GYRO_WINDOW;
      gyroReady = true;
    }
  }
}

// Adds up the turning since the last reading. Called all the time; acts 200 times a second.
void gyroUpdate()
{
  unsigned long now = micros();
  unsigned long passed = now - gyroAt;
  if(gyroAddress == 0)
  {
    if(passed >= 1000000)
    {
      gyroAt = now;
      gyroFind();
    }
    return;
  }
  if(passed < GYRO_EVERY)
  {
    return;
  }
  gyroAt = now;
  int16_t turning;
  if(!gyroRead(&turning))
  {
    if(++gyroFails > 20)  // unplugged
    {
      gyroAddress = 0;
      gyroReady = false;
    }
    return;
  }
  gyroFails = 0;
  gyroRestFrom(turning);
  if(!gyroReady)
  {
    return;
  }
  heading += (turning - gyroRest) / 65.5 * passed / 1000000.0;
  if(heading > 180)
  {
    heading -= 360;
  }
  else if(heading < -180)
  {
    heading += 360;
  }
}
'''

ANSWER = '''    case  GYRO:
    {
      int axis = readBuffer(7);
      if(axis == 3)
      {
        value = heading;
      }
      else if(axis == 4)
      {
        value = gyroReady ? 1 : 0;
      }
      sendFloat(value);
    }
    break;
'''


def swap(text, old, new):
    if text.count(old) != 1:
        raise SystemExit(f'Makeblock\'s firmware is not the one this was written for: {old!r} was found {text.count(old)} times.')
    return text.replace(old, new)


def with_gyro(text):
    start = text.index('    case  GYRO:')
    end = text.index('    break;\n', start) + len('    break;\n')
    text = text[:start] + ANSWER + text[end:]
    text = swap(text, 'MePort generalDevice;\n', 'MePort generalDevice;\n' + HEADING)
    text = swap(text, '  ir.begin(); \n', '  ir.begin(); \n  gyroBegin();\n')
    text = swap(text, '    get_ir_command();\n    serialHandle();\n', '    get_ir_command();\n    serialHandle();\n    gyroUpdate();\n')
    return swap(text, 'String mVersion = "06.01.009";', 'String mVersion = "06.01.009g";')


def library():
    """A copy of Makeblock's library with the one line put right that today's compiler refuses."""
    copy = BUILD / 'MakeBlockDrive'
    shutil.copytree(LIBRARY, copy, dirs_exist_ok=True, ignore=shutil.ignore_patterns('examples'))
    wrong = copy / 'src/MeSuperVariable.cpp'
    wrong.write_text(swap(wrong.read_text(), '    if (!node)\n    {\n      return false;\n', '    if (!node)\n    {\n      return NULL;\n'))
    return copy


def main():
    factory = sys.argv[1:] == ['factory']
    name = 'mbot_factory_firmware' if factory else 'mbot_gyro_firmware'
    text = SOURCE.read_text()
    if 'String mVersion = "06.01.009";' not in text:
        raise SystemExit('This is not version 06.01.009 of the factory firmware.')
    sketch = BUILD / name
    sketch.mkdir(parents=True, exist_ok=True)
    (sketch / f'{name}.ino').write_text(text if factory else with_gyro(text))
    subprocess.run(['arduino-cli', 'compile', '--fqbn', 'arduino:avr:uno', '--library', str(library()), '--output-dir', str(sketch), str(sketch)], check=True)
    print(f'\nBuilt {sketch / (name + ".ino.hex")}')


if __name__ == '__main__':
    main()
