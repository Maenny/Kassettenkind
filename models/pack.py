"""Puts the baked pictures into an exported model once more, each packed the way it needs.

Blender packs everything alike, with losses. That suits the colours, but not the relief: on smooth
plastic it differs by one or two steps from flat, compression turns these into blocks, and every
reflection shows them. So the relief is kept without loss, at half the size, which looks the same.

Occlusion, roughness and metal share one picture as red, green and blue, and lossy compression mixes
colours. So roughness and metal stay exactly as baked, too, and the occlusion becomes a small grey
picture of its own.
"""
import io
import json
import os
import struct

import numpy as np
from PIL import Image


def read(path):
    data = open(path, 'rb').read()
    length, = struct.unpack('<I', data[12:16])
    doc, blob = json.loads(data[20:20 + length]), data[20 + length + 8:]
    return doc, [blob[v.get('byteOffset', 0):][:v['byteLength']] for v in doc['bufferViews']]


def write(path, doc, parts):
    out = bytearray()
    for view, part in zip(doc['bufferViews'], parts):
        out += b'\0' * (-len(out) % 4)
        view['byteOffset'], view['byteLength'] = len(out), len(part)
        out += part
    out += b'\0' * (-len(out) % 4)
    doc['buffers'][0]['byteLength'] = len(out)
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 28 + len(text) + len(out)))
        f.write(struct.pack('<I', len(text)) + b'JSON' + text + struct.pack('<I', len(out)) + b'BIN\0' + out)


def webp(picture, quality=None):
    """Without quality nothing is lost."""
    out = io.BytesIO()
    picture.save(out, 'WEBP', method=6, **({'quality': quality} if quality else {'lossless': True, 'quality': 100}))
    return out.getvalue()


def fit(picture, side):
    return picture if picture.width <= side else picture.resize((side, round(picture.height * side / picture.width)), Image.LANCZOS)


def surface(orm, side):
    """Roughness and metal, exactly as baked."""
    px = np.array(fit(orm, side))
    px[..., 0] = 0
    return webp(Image.fromarray(px))


def shade(orm, side):
    return webp(fit(orm.split()[0], side).convert('RGB'), 88)


def pack(path, folder, side=2048, color=92, normal=None):
    """`folder` holds the pictures as they were baked, `side` is the largest size of a picture. `normal` is
    the quality of the relief, for strong ones that hide what compression does."""
    doc, parts = read(path)
    for number, image in enumerate(list(doc['images'])):
        raw = os.path.join(folder, image['name'] + '.png')
        what = image['name'].rsplit('_', 1)[-1]
        if what not in ('color', 'normal', 'orm') or not os.path.exists(raw):
            continue
        picture = Image.open(raw).convert('RGB')
        if what != 'orm':
            parts[image['bufferView']] = webp(fit(picture, side), color) if what == 'color' else webp(fit(picture, side if normal else side // 2), normal)
            continue
        parts[image['bufferView']] = surface(picture, side)
        shared = {n for n, t in enumerate(doc['textures']) if t.get('extensions', {}).get('EXT_texture_webp', t).get('source') == number}
        users = [m['occlusionTexture'] for m in doc['materials'] if m.get('occlusionTexture', {}).get('index') in shared]
        if not users:
            continue
        doc['bufferViews'].append({'buffer': 0})
        parts.append(shade(picture, side // 2))
        doc['images'].append({'bufferView': len(parts) - 1, 'mimeType': 'image/webp', 'name': image['name'].replace('_orm', '_ao')})
        texture = json.loads(json.dumps(doc['textures'][users[0]['index']]))
        texture['extensions']['EXT_texture_webp']['source'] = len(doc['images']) - 1
        doc['textures'].append(texture)
        for user in users:
            user['index'] = len(doc['textures']) - 1
    write(path, doc, parts)
    print('packed', path, os.path.getsize(path) // 1024, 'KB', flush=True)
