#!/usr/bin/env python3
"""Reads or writes the mBot's program over USB, with nothing but Python's standard library.

    python3 tools/mbot-flash.py read  backup.hex          # save what is in the robot
    python3 tools/mbot-flash.py write firmware.hex        # put a program in, and check it
    python3 tools/mbot-flash.py write firmware.hex /dev/cu.usbserial-1110

The mBot's board (mCore) has the Arduino Uno's boot loader, Optiboot. It blinks a light for
about 0.4 s after a reset and chokes on anything sent meanwhile, which is what avrdude does on
this Mac. So this tool resets the board, waits the blinking out, and only then speaks (STK500v1).
The robot must be switched on and plugged in by USB; nothing may be connected to it by Bluetooth.
"""
import fcntl
import glob
import os
import select
import struct
import sys
import termios
import time

PAGE = 128
# The boot loader lives above this address: nothing is ever written there.
PROGRAM_END = 0x7E00
SIGNATURE = bytes([0x1E, 0x95, 0x0F])  # ATmega328P
TIOCMBIS, TIOCMBIC, DTR_RTS = 0x8004746C, 0x8004746B, 0x002 | 0x004
BLINK_S = 0.5


class Board:
    def __init__(self, port):
        self.fd = os.open(port, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
        attrs = termios.tcgetattr(self.fd)
        attrs[0] = attrs[1] = attrs[3] = 0
        attrs[2] = termios.CS8 | termios.CREAD | termios.CLOCAL
        attrs[4] = attrs[5] = termios.B115200
        attrs[6][termios.VMIN] = attrs[6][termios.VTIME] = 0
        termios.tcsetattr(self.fd, termios.TCSANOW, attrs)

    def reset(self):
        """Restarts the board into its boot loader and gets in step with it."""
        for on in (False, True):
            fcntl.ioctl(self.fd, TIOCMBIS if on else TIOCMBIC, struct.pack('I', DTR_RTS))
            time.sleep(0.05)
        time.sleep(BLINK_S)
        termios.tcflush(self.fd, termios.TCIFLUSH)
        self.ask(b'0')
        if self.ask(b'u', 3) != SIGNATURE:
            raise SystemExit('This is not an ATmega328P: not an mBot?')

    def ask(self, command, answer=0, timeout=1.0):
        """Sends a command and returns its answer, without the two bytes that frame it."""
        os.write(self.fd, command + b' ')
        reply, end = b'', time.time() + timeout
        while len(reply) < answer + 2 and time.time() < end:
            if select.select([self.fd], [], [], max(0, end - time.time()))[0]:
                reply += os.read(self.fd, answer + 2 - len(reply))
        if len(reply) != answer + 2 or reply[0] != 0x14 or reply[-1] != 0x10:
            raise SystemExit(f'The boot loader stopped answering (sent {command[:1]!r}, got {reply.hex(" ") or "nothing"}).')
        return reply[1:-1]

    def read_page(self, address):
        self.ask(b'U' + struct.pack('<H', address // 2))
        return self.ask(b't' + struct.pack('>H', PAGE) + b'F', PAGE)

    def write_page(self, address, data):
        self.ask(b'U' + struct.pack('<H', address // 2))
        self.ask(b'd' + struct.pack('>H', PAGE) + b'F' + data)

    def leave(self):
        """Lets the robot's own program start."""
        self.ask(b'Q')
        os.close(self.fd)


def read_hex(path):
    """The program of an Intel HEX file, as bytes from address 0, padded to whole pages."""
    image = bytearray()
    for line in open(path):
        record = bytes.fromhex(line.strip()[1:])
        count, address, kind, data = record[0], record[1] << 8 | record[2], record[3], record[4:-1]
        if sum(record) & 0xFF:
            raise SystemExit(f'{path} is damaged: a line does not add up.')
        if kind == 0:
            image.extend(b'\xff' * (address + count - len(image)))
            image[address:address + count] = data
    image.extend(b'\xff' * (-len(image) % PAGE))
    if len(image) > PROGRAM_END:
        raise SystemExit(f'The program is too large: {len(image)} bytes, and {PROGRAM_END} fit.')
    return bytes(image)


def write_hex(path, image):
    with open(path, 'w') as out:
        for address in range(0, len(image), 16):
            record = bytes([16, address >> 8, address & 0xFF, 0]) + image[address:address + 16]
            out.write(f':{record.hex().upper()}{-sum(record) & 0xFF:02X}\n')
        out.write(':00000001FF\n')


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in ('read', 'write'):
        raise SystemExit(__doc__)
    action, path = sys.argv[1:3]
    ports = sys.argv[3:4] or glob.glob('/dev/cu.usbserial*') + glob.glob('/dev/cu.wchusbserial*')
    if not ports:
        raise SystemExit('No mBot found on USB: is it plugged in and switched on?')
    board = Board(ports[0])
    board.reset()
    if action == 'read':
        image = b''.join(board.read_page(address) for address in range(0, PROGRAM_END, PAGE))
        write_hex(path, image)
        print(f'Saved {len(image.rstrip(bytes([0xff])))} bytes to {path}.')
    else:
        image = read_hex(path)
        pages = range(0, len(image), PAGE)
        for address in pages:
            board.write_page(address, image[address:address + PAGE])
        wrong = [address for address in pages if board.read_page(address) != image[address:address + PAGE]]
        if wrong:
            raise SystemExit(f'{len(wrong)} of {len(pages)} pages came back different: write it again.')
        print(f'Wrote and checked {len(image)} bytes from {path}.')
    board.leave()


if __name__ == '__main__':
    main()
