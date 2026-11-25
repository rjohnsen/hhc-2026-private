"""Reconstruct the Godot pack from a saved manifest and locally downloaded chunks."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path


def sha(data):
    return hashlib.sha256(data).hexdigest()


def reconstruct(manifest, directory, output):
    if manifest['version'] != 1 or manifest['encoding'] != 'gzip':
        raise ValueError('Unsupported manifest')
    offset = 0
    digest = hashlib.sha256()
    temporary = output.with_name(output.name + '.partial')
    if output.exists() or temporary.exists():
        raise FileExistsError('Output or partial file already exists')
    try:
        with temporary.open('xb') as target:
            for i, chunk in enumerate(manifest['chunks']):
                if chunk['index'] != i or chunk['offset'] != offset:
                    raise ValueError(f'Invalid layout at chunk {i}')
                source = directory / Path(chunk['url']).name
                data = source.read_bytes()
                if data.startswith(b'\x1f\x8b'):
                    if len(data) != chunk['encodedBytes'] or sha(data) != chunk['encodedSha256']:
                        raise ValueError(f'Encoded integrity failure: {i}')
                    data = gzip.decompress(data)
                if len(data) != chunk['rawBytes'] or sha(data) != chunk['rawSha256']:
                    raise ValueError(f'Decoded integrity failure: {i}')
                target.write(data)
                digest.update(data)
                offset += len(data)
                print(f'Chunk {i:03d}: verified ({len(data)} bytes)')
        if offset != manifest['rawBytes'] or digest.hexdigest() != manifest['rawSha256']:
            raise ValueError('Complete pack integrity failure')
        temporary.rename(output)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    print(f'{output}: {offset} bytes; SHA-256 {digest.hexdigest()}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    parser.add_argument('chunks', type=Path, help='Directory containing downloaded chunk files')
    parser.add_argument('--output', type=Path, default=Path('index.pck'))
    args = parser.parse_args()
    reconstruct(json.loads(args.manifest.read_text()), args.chunks, args.output)
