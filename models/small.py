"""Writes a small version of the cassette: half the texture size, everything else unchanged.

The website uses it, because it has to load it first. The players stay as they are: their textures
are small files already, and stronger compression turns the fine grain of the plastic into blocks.
Run it after building the cassette:  python models/small.py
"""
import io
import json
import struct
from pathlib import Path

from PIL import Image

SOURCE = Path(__file__).parent.parent / 'src/scene/models'
SIZE = 1024
QUALITY = {'color': 90, 'normal': 90, 'orm': 94}


def shrink(data: bytes) -> bytes:
    length, = struct.unpack('<I', data[12:16])
    doc = json.loads(data[20:20 + length])
    blob = data[20 + length + 8:]
    images = {i['bufferView']: i for i in doc['images']}
    out = bytearray()
    for n, view in enumerate(doc['bufferViews']):
        part = blob[view.get('byteOffset', 0):][:view['byteLength']]
        if n in images:
            picture = Image.open(io.BytesIO(part))
            kind = next((k for k in QUALITY if images[n].get('name', '').endswith(k)), 'color')
            if max(picture.size) > SIZE:
                scale = SIZE / max(picture.size)
                picture = picture.resize([round(s * scale) for s in picture.size], Image.LANCZOS)
            packed = io.BytesIO()
            picture.save(packed, 'WEBP', quality=QUALITY[kind], method=6)
            images[n]['mimeType'] = 'image/webp'
            part = min(part, packed.getvalue(), key=len) if picture.size == Image.open(io.BytesIO(part)).size else packed.getvalue()
        out += b'\0' * (-len(out) % 4)
        view['byteOffset'], view['byteLength'] = len(out), len(part)
        out += part
    out += b'\0' * (-len(out) % 4)
    doc['buffers'][0]['byteLength'] = len(out)
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(out)
    return b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(text)) + b'JSON' + text + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out)


if __name__ == '__main__':
    (SOURCE / 'small').mkdir(exist_ok=True)
    for file in [SOURCE / 'cassette.glb']:
        small = shrink(file.read_bytes())
        (SOURCE / 'small' / file.name).write_bytes(small)
        print(f'{file.stem:12} {file.stat().st_size / 1e6:.2f} MB -> {len(small) / 1e6:.2f} MB')
