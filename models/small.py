"""Writes a small version of the cassette: about half the texture size, everything else unchanged.

The website uses it, because it has to load it first. The players stay as they are.
Run it after building the cassette:  python models/small.py
"""
import io
import os
from pathlib import Path

from PIL import Image

from pack import fit, read, surface, webp, write

MODELS = Path(__file__).parent.parent / 'src/scene/models'

if __name__ == '__main__':
    doc, parts = read(MODELS / 'cassette.glb')
    for image in doc['images']:
        picture = Image.open(io.BytesIO(parts[image['bufferView']])).convert('RGB')
        what, side = image['name'].rsplit('_', 1)[-1], picture.width // 2
        if 'shell_normal' in image['name']:
            side = picture.width * 3 // 4  # or the fine waffle fades
        parts[image['bufferView']] = surface(picture, side) if what == 'orm' else webp(fit(picture, side), {'color': 90, 'normal': 95, 'ao': 88}[what])
    (MODELS / 'small').mkdir(exist_ok=True)
    write(MODELS / 'small/cassette.glb', doc, parts)
    print(*[f'{os.path.getsize(MODELS / f) / 1e6:.2f} MB' for f in ('cassette.glb', 'small/cassette.glb')], sep=' -> ')
