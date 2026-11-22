#!/usr/bin/env python3
"""Inspect, verify and re-sign Holiday Hack Z .hhz saves.
Derived from SaveFileManager GDScript in statemanagers.pck.
"""
import argparse, base64, hashlib, hmac, json, struct, zlib
from pathlib import Path

MAGIC = b'HHZ\x01'
KEY = b'SaNtA-sNoWbAlL-jAcK-fRoSt-2026!'
HEADER_LEN = 9
SIG_LEN = 64


def decode(text: str):
    raw = base64.b64decode(''.join(text.split()), validate=True)
    if len(raw) < HEADER_LEN + SIG_LEN or raw[:4] != MAGIC:
        raise ValueError('Invalid HHZ save magic or truncated save')
    schema = raw[4]
    size = struct.unpack_from('<I', raw, 5)[0]
    if not size or HEADER_LEN + size + SIG_LEN != len(raw):
        raise ValueError(f'payload length mismatch: header={size}, actual={len(raw)-HEADER_LEN-SIG_LEN}')
    payload = raw[HEADER_LEN:HEADER_LEN + size]
    signature = raw[HEADER_LEN + size:].decode('ascii')
    expected = hmac.new(KEY, payload, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected):
        raise ValueError('invalid signature')
    obj = json.loads(zlib.decompress(payload))
    if not isinstance(obj, dict):
        raise ValueError('Save JSON must be an object')
    return schema, obj


def encode(obj, schema=1):
    # Godot JSON.stringify emits compact JSON; byte-for-byte match with Godot
    # is unnecessary because the HMAC authenticates freshly compressed bytes.
    data = json.dumps(obj, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    payload = zlib.compress(data)
    sig = hmac.new(KEY, payload, hashlib.sha256).hexdigest().encode('ascii')
    blob = MAGIC + bytes([schema]) + struct.pack('<I', len(payload)) + payload + sig
    return base64.b64encode(blob).decode('ascii')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest='cmd', required=True)
    d = sub.add_parser('decode', help='Verify and decode .hhz to JSON')
    d.add_argument('save', type=Path)
    d.add_argument('-o', '--output', type=Path)
    e = sub.add_parser('encode', help='Encode edited JSON into signed .hhz')
    e.add_argument('json', type=Path)
    e.add_argument('-o', '--output', type=Path, required=True)
    v = sub.add_parser('verify', help='Verify save and print schema')
    v.add_argument('save', type=Path)
    args = p.parse_args()
    if args.cmd in ('decode', 'verify'):
        schema, obj = decode(args.save.read_text(encoding='utf-8'))
        print(f'Valid HMAC-SHA256 signature; schema={schema}')
        if args.cmd == 'decode':
            data = json.dumps(obj, ensure_ascii=False, indent=2)
            if args.output:
                args.output.write_text(data + '\n', encoding='utf-8')
                print(f'Wrote {args.output}')
            else:
                print(data)
    else:
        obj = json.loads(args.json.read_text(encoding='utf-8'))
        signed = encode(obj)
        assert decode(signed)[1] == obj
        args.output.write_text(signed + '\n', encoding='utf-8')
        print(f'Wrote {args.output}; verified signature and round-trip')

if __name__ == '__main__':
    main()
