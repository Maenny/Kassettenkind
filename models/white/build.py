"""Model 9, pearl white plastic with a lid over the whole front. Run: python models/white/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches(seed=59)
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in ('front', 'back', 'right')}

# Old white plastic: where it is rubbed or chipped it has turned yellow.
AGED = dict(under=(0.66, 0.53, 0.30), under_metal=0.0, under_rough=0.6)
white = Surface('white', (0.93, 0.905, 0.825), wear, art, rough=0.32, edge=0.42, scratch=0.42, **AGED)
keys = Surface('keys', (0.92, 0.89, 0.81), wear, {}, rough=0.38, edge=0.30, scratch=0.30, **AGED)
dirt = Surface('dirt', (0.10, 0.085, 0.062), wear, {}, rough=0.75, edge=0.2, scratch=0.2, under=(0.3, 0.26, 0.2), under_metal=0.0)
black = Surface('black', (0.024, 0.025, 0.027), wear, {}, rough=0.52, under=(0.12, 0.12, 0.13), under_metal=0.0, under_rough=0.5, edge=0.4, scratch=0.3)
gray = Surface('gray', (0.11, 0.135, 0.165), wear, {}, rough=0.42, under=(0.3, 0.32, 0.35), under_metal=0.0, under_rough=0.5, edge=0.6, scratch=0.4)
steel = Surface('steel', (0.70, 0.70, 0.69), wear, {}, metallic=1.0, rough=0.26, under=(0.40, 0.38, 0.34), under_rough=0.5, edge=0.4, scratch=0.5)
surfaces = [white, keys, dirt, black, gray, steel]
Y, K, D, B, G, S = (s.mat for s in surfaces)

W, H, DEPTH = 12.2, 9.5, 3.4
FRONT, BACK = 1.70, -1.70
SPLIT, SEAM = 0.42, 3.52  # the lid is everything in front of it, below the seam
CASSETTE = (0.0, -1.28, 0.62)
HUB_Y, HUBS = CASSETTE[1] + 0.2, (-2.125, 2.125)


def outline(side, bottom, top, r):
    """The rounded front, smaller by these margins."""
    dy = (bottom - top) / 2
    return [(x, y + dy) for x, y in rounded(W - 2 * side, H - bottom - top, r)]


def hull(name, material):
    """The front rises over broad slopes to a flat middle."""
    return loft(name, [
        (outline(0.34, 0.34, 0.34, 0.50), BACK), (outline(0.16, 0.16, 0.16, 0.64), -1.65), (outline(0.05, 0.05, 0.05, 0.72), -1.53), (outline(0, 0, 0, 0.76), -1.34),
        (outline(0, 0, 0, 0.76), 1.00), (outline(0.03, 0.03, 0.03, 0.74), 1.13), (outline(0.12, 0.12, 0.11, 0.68), 1.24),
        (outline(0.76, 0.96, 0.24, 0.52), 1.62), (outline(0.86, 1.08, 0.31, 0.46), 1.675), (outline(1.02, 1.26, 0.42, 0.40), FRONT)], material)


LAYOUT = {'play': (-2.17, 1.24), 'ff': (-0.82, 0.92), 'rew': (0.48, 1.09), 'stop': (1.82, 1.02), 'eject': (3.14, 1.00)}  # x, width
KEY_Y, KEY_Z, KEY_D = 4.72, 0.42, 0.95
PHONES, VOLUME, OFF, SLOT = (W / 2, 3.25, -0.16), (5.72, 1.30, -0.16), (W / 2, -0.05, -0.16), (W / 2, -1.98, -0.16)
FLIP = (-W / 2, -1.50, -0.16)
LAMP = (4.92, 3.86, FRONT)

body = cut(hull('body', Y), block('t', (30, 30, 10), (0, SEAM - 15, SPLIT + 5), D))
cut(body, block('t', (10.36, 6.62, 4), (0, CASSETTE[1] + 0.06, -0.08 + 2), B, corner=0.3),
    *[block('t', (w + 0.10, KEY_D + 0.10, 1.5), (x, 4.6, KEY_Z), D, corner=0.12, axis='y') for x, w in LAYOUT.values()],
    cylinder('t', 0.17, 0.3, LAMP, D),
    block('t', (1.6, 1.62, 0.62), VOLUME, D),
    block('t', (0.62, 0.86, 0.4), OFF, D, corner=0.1, axis='x'),
    block('t', (0.62, 1.95, 0.4), SLOT, D, corner=0.1, axis='x'),
    block('t', (0.66, 1.16, 0.4), FLIP, D, corner=0.1, axis='x'),
    cylinder('t', 0.24, 1, PHONES, B, 'x'))
soften(body, 0.022, 2, 38)

parts = [body]
parts.append(cut(cylinder('ring', 0.36, 0.10, PHONES, S, 'x', 0.03), cylinder('t', 0.23, 1, PHONES, B, 'x')))
parts.append(cut(cylinder('bezel', 0.24, 0.07, LAMP, Y, 'z', 0.025), cylinder('t', 0.165, 1, LAMP, D)))
parts.append(block('nub', (0.5, 1.2, 0.14), (-W / 2 - 0.03, 1.25, -0.16), Y, corner=0.08, edge=0.04, axis='x'))
parts += [block('foot', (0.26, 0.26, 0.10), (x, -H / 2 - 0.02, -0.2), Y, corner=0.08, edge=0.03, axis='y') for x in (-4.3, 4.3)]
parts.append(block('battery', (7.6, 2.3, 0.10), (0, -2.85, BACK - 0.02), Y, corner=0.2, edge=0.03))
parts += [block('rib', (1.7, 0.07, 0.1), (0, -2.75 + i * 0.17, BACK - 0.08), Y, edge=0.02) for i in range(3)]
parts.append(block('plate', (6.4, 2.6, 0.05), (0, 0.55, BACK - 0.01), S, corner=0.18, edge=0.015))
parts += [screw((x, y, BACK), '-z', S, B) for x in (-5.2, 5.2) for y in (-3.9, 3.9)]
drives = []  # they turn with the reels
for side, x in zip('lr', HUBS):
    turning = [cylinder('disc', 0.75, 0.12, (x, HUB_Y, -0.02), B, edge=0.03), cylinder('spindle', 0.26, 1.15, (x, HUB_Y, 0.46), B, edge=0.06, steps=24)]
    for i in range(3):
        a = math.radians(120 * i + 90)
        turning.append(block('fin', (0.12, 0.12, 1.0), (x + math.cos(a) * 0.29, HUB_Y + math.sin(a) * 0.29, 0.46), B))
    drives.append(join(f'drive_{side}', *turning))
    pivot(drives[-1], (x, HUB_Y, 0))
body = join('body', *parts)

# ---- Lid with the wide window, whose lower edge is slightly bent
WINDOW = (8.0, 2.72, 0.44, -0.36)  # width, height, corner, middle


def window(grow=0.0):
    w, h, r = WINDOW[0] + grow, WINDOW[1] + grow, WINDOW[2] + grow / 2
    pts = rounded(w, h, r)
    a, b = pts[26], pts[27]  # the straight lower edge
    pts[27:27] = [(a[0] + (b[0] - a[0]) * i / 16, a[1]) for i in range(1, 16)]
    return [(x, y + WINDOW[3] - (0.16 * (1 - (2 * x / w) ** 2) if y < 0 else 0)) for x, y in pts]


door = cut(hull('door', Y), block('t', (30, 30, 10), (0, SEAM - 0.045 - 15, SPLIT + 0.035 + 5), Y), keep=True)
cut(door, block('t', (W - 0.44, 7.72, 4), (0, -0.56, 1.24 - 2), Y, corner=0.55), block('t', (10.5, 6.9, 4), (0, -0.05, 1.50 - 2), Y, corner=0.4),
    prism('t', window(), 6, (0, 0, FRONT), Y))
soften(door, 0.03, 3, 38)
# A dark seal around the pane
seal = cut(prism('seal', window(0.24), 0.10, (0, 0, 1.45), B), prism('t', window(-0.05), 1, (0, 0, 1.45), B))
door = join('door', door, seal)
glass = prism('glass', window(-0.02), 0.05, (0, 0, 1.56), plain('clear_glass', (0.9, 0.95, 1), rough=0.05, alpha=0.12))

# ---- Controls
def symbols(name, x):
    """Outlines pressed into the front of a key."""
    z, y, d = KEY_Z + KEY_D / 2, 4.985, 0.06
    tri = lambda cx, s: prism('t', [(cx + s * 0.15, y), (cx - s * 0.13, y + 0.11), (cx - s * 0.13, y - 0.11)][::s], d, (0, 0, z), D)
    return {'ff': lambda: [tri(x - 0.15, 1), tri(x + 0.15, 1)], 'rew': lambda: [tri(x - 0.15, -1), tri(x + 0.15, -1)],
            'stop': lambda: [block('t', (0.22, 0.22, d), (x, y, z), D)],
            'eject': lambda: [prism('t', [(x, y + 0.13), (x - 0.16, y - 0.02), (x + 0.16, y - 0.02)], d, (0, 0, z), D), block('t', (0.32, 0.05, d), (x, y - 0.09, z), D)],
            'play': lambda: []}[name]()


controls = []
for name, (x, w) in LAYOUT.items():
    k = block(f'btn_{name}', (w, KEY_D, 1.0), (x, KEY_Y, KEY_Z), K, corner=0.10, edge=0.075, axis='y', segments=4)
    cut(k, *symbols(name, x))
    pivot(k, (x, KEY_Y, KEY_Z))
    controls.append(k)
off = block('btn_off', (0.52, 0.76, 0.40), OFF, K, corner=0.08, edge=0.06, axis='x')
flip = block('btn_flip', (0.56, 1.06, 0.36), FLIP, K, corner=0.08, edge=0.05, axis='x')
cut(flip, *[block('t', (0.40, 0.05, 0.08), (FLIP[0] - 0.18, FLIP[1] + d, FLIP[2]), D, axis='x') for d in (-0.2, 0, 0.2)])
SLIDER = (SLOT[0], SLOT[1] - 0.50, SLOT[2])
thumb = block('thumb', (0.50, 0.80, 0.48), SLIDER, K, corner=0.06, edge=0.05, axis='x')
cut(thumb, *[block('t', (0.4, 0.06, 0.1), (SLIDER[0] + 0.24, SLIDER[1] + d, SLIDER[2]), D, axis='x') for d in (-0.2, -0.07, 0.07, 0.2)])
slider = join('slider', thumb)
ridges = 40
rim = [(math.cos(math.pi * i / ridges) * (0.68 if i % 2 else 0.64), math.sin(math.pi * i / ridges) * (0.68 if i % 2 else 0.64)) for i in range(ridges * 2)]
volume = join('volume', prism('wheel', rim, 0.46, VOLUME, G, edge=0.015, segments=1), block('mark', (0.06, 0.07, 0.42), (VOLUME[0] + 0.665, VOLUME[1], VOLUME[2]), K, edge=0.01))
lamp = cylinder('lamp', 0.155, 0.16, LAMP, plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'z', 0.07)
for o, at in ((off, OFF), (flip, FLIP), (slider, SLIDER), (volume, VOLUME), (lamp, LAMP)):
    pivot(o, at)
controls += [off, flip]
HINGE = (0, -H / 2 + 0.15, SPLIT)
for o in (door, glass):
    pivot(o, HINGE)

baked = [body, *drives, door, *controls, volume, slider]
places = [anchor('at_cassette', CASSETTE), anchor('at_arrow', (4.30, -2.72, FRONT + 0.012)), anchor('at_plate', (0, 0.55, BACK - 0.042))]
rest = [glass, lamp]
finish([*baked, *rest, *places])
bake(baked, surfaces, SIZE, hidden=rest)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'white.glb'))
