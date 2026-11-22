#!/usr/bin/env python3
"""Extract unencrypted entries from Godot PCK v3 with a cleartext directory.
Verified against Holiday Hack Z's statemanagers.pck.
"""
import argparse
import struct
from pathlib import Path


def u32(data, pos): return struct.unpack_from('<I', data, pos)[0]
def u64(data, pos): return struct.unpack_from('<Q', data, pos)[0]


def extract(path: Path, destination: Path):
    data = path.read_bytes()
    if data[:4] != b'GDPC' or u32(data, 4) != 3:
        raise ValueError('Expected a standard Godot PCK v3 header (GDPC)')
    flags = u32(data, 20)
    if flags & 1:
        raise ValueError('Encrypted directory: this minimal extractor cannot read it')
    base = u64(data, 24)
    directory = u64(data, 32)
    n = u32(data, directory)
    pos = directory + 4
    for _ in range(n):
        name_size = u32(data, pos); pos += 4
        name = data[pos:pos+name_size].rstrip(b'\0').decode('utf-8'); pos += name_size
        offset = u64(data, pos); size = u64(data, pos+8); pos += 16
        pos += 16  # stored digest
        entry_flags = u32(data, pos); pos += 4
        if entry_flags & 1:
            print(f'SKIP encrypted: {name}'); continue
        rel = Path(name.replace('res://', ''))
        if rel.is_absolute() or '..' in rel.parts:
            raise ValueError(f'Unsafe path: {name}')
        start = base + offset
        if start + size > len(data):
            raise ValueError(f'Entry out of bounds: {name}')
        out = destination / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data[start:start+size])
        print(f'{name}: {size} bytes')

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('pck', type=Path)
    p.add_argument('-o','--output', type=Path, default=Path('extracted'))
    a = p.parse_args()
    extract(a.pck, a.output)
