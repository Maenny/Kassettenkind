"""Model 3, gunmetal with coloured light lines. Run: python models/neon/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches(seed=23)
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in ('front', 'back', 'left', 'right', 'top', 'door')}
prints = {k: v for k, v in art.items() if k != 'door'}

gun = Surface('gun', (0.165, 0.172, 0.185), wear, prints, metallic=0.75, rough=0.40, under=(0.42, 0.42, 0.43), edge=0.55, scratch=0.45, grain=0.12)
dark = Surface('dark', (0.026, 0.028, 0.032), wear, {'front': art['front']}, rough=0.52, under=(0.13, 0.13, 0.14), under_metal=0.0, under_rough=0.5, edge=0.5, scratch=0.35, grain=0.45)
gloss = Surface('gloss', (0.006, 0.007, 0.009), wear, {'front': art['front']}, rough=0.14, under=(0.05, 0.05, 0.05), under_metal=0.0, under_rough=0.4, edge=0.2, scratch=0.15)
keys = Surface('keys', (0.075, 0.082, 0.092), wear, {'front': art['front'], 'top': art['top']}, metallic=0.2, rough=0.46, under=(0.30, 0.30, 0.31), under_metal=0.4, under_rough=0.45, edge=0.7, scratch=0.4, grain=0.25)
orange = Surface('orange', (0.86, 0.185, 0.030), wear, {'front': art['front'], 'top': art['top']}, rough=0.44, under=(0.88, 0.46, 0.22), under_metal=0.0, under_rough=0.6, edge=0.6, scratch=0.4, grain=0.15)
steel = Surface('steel', (0.60, 0.59, 0.57), wear, {}, metallic=1.0, rough=0.32, under=(0.38, 0.33, 0.25), under_rough=0.5, edge=0.4, scratch=0.5)
surfaces = [gun, dark, gloss, keys, orange, steel]
G, D, L, K, O, S = (s.mat for s in surfaces)

W, H, DEPTH = 12.4, 9.0, 3.0
FRONT = DEPTH / 2
CASSETTE = (0.0, -0.42, 0.60)
HUB_Y, HUBS = CASSETTE[1] + 0.2, (-2.125, 2.125)
DOOR = (10.72, 6.34, (0, -0.52))  # width, height, middle
KEY_Y, KEY_Z = 4.72, 0.30
LAYOUT = {'eject': (-3.90, 1.06), 'rew': (-1.96, 1.02), 'play': (-0.34, 1.66), 'stop': (1.28, 1.02), 'ff': (2.56, 0.96)}  # x, width
VOLUME = (4.45, 4.24, 0.66)

# ---- Housing
body = block('body', (W, H, DEPTH), (0, 0, 0), G, corner=0.42, edge=0.30, segments=3)
panel = [(-3.06, 5), (3.28, 5), (3.28, 4.40), (2.80, 3.68), (-2.40, 3.68), (-2.88, 4.40), (-3.06, 4.47)]
cut(body,
    block('t', (DOOR[0] + 0.10, DOOR[1] + 0.10, 3), (*DOOR[2], 1.12 + 1.5), D, corner=0.36),  # frame of the door
    block('t', (10.3, 6.0, 3), (DOOR[2][0], -0.42, -0.10 + 1.5), D, corner=0.3),  # room for the cassette
    prism('t', panel, 0.09, (0, 0, FRONT), D),  # sunk field below the keys
    *[block('t', (w + 0.12, 1.42, 1.4), (x, 4.5, KEY_Z), D, corner=0.12, axis='y') for x, w in LAYOUT.values()],
    prism('t', [(-1.09, 0.6), (1.09, 0.6), (1.09, -0.24), (0.98, -0.34), (-0.98, -0.34), (-1.09, -0.24)], 2.3, (VOLUME[0], 4.24, 0.75), D),
    block('t', (1.72, 0.40, 0.5), (4.46, 3.36, FRONT), D, corner=0.10),  # slot of the slider
    block('t', (1.02, 0.98, 0.3), (-W / 2, 2.72, 0), D, corner=0.1, axis='x'),
    cylinder('t', 0.44, 0.4, (-W / 2, 0.15, 0), D, 'x'),
    *[block('t', (1.7, 0.09, 0.12), (-W / 2, -1.6 - i * 0.2, 0), D, axis='x') for i in range(8)],  # grip
    cylinder('t', 0.24, 1.0, (W / 2, 2.1, 0), D, 'x'), cylinder('t', 0.20, 1.0, (W / 2, 0.3, 0), D, 'x'))
soften(body, 0.022, 2, 38)

parts = [body]
for r, y in ((0.24, 2.1), (0.20, 0.3)):
    ring = cylinder('ring', r + 0.11, 0.10, (W / 2, y, 0), S, 'x', 0.03)
    parts.append(cut(ring, cylinder('t', r, 1, (W / 2, y, 0), D, 'x')))
parts.append(block('battery', (7.6, 2.3, 0.10), (0, -2.85, -1.52), G, corner=0.2, edge=0.03))
parts += [block('rib', (1.7, 0.07, 0.1), (0, -2.75 + i * 0.17, -1.58), G, edge=0.02) for i in range(3)]
parts.append(block('plate', (6.4, 2.6, 0.05), (0, 0.55, -1.51), S, corner=0.18, edge=0.015))
parts += [screw((x, y, -1.50), '-z', S, D) for x in (-5.5, 5.5) for y in (-3.8, 3.8)]
bezel = cylinder('bezel', 0.23, 0.07, (-5.40, 3.88, FRONT + 0.01), S, 'z', 0.02)
parts.append(cut(bezel, cylinder('t', 0.16, 1, (-5.40, 3.88, FRONT), D)))
# Drive behind the cassette
drives = []  # they turn with the reels
for side, x in zip('lr', HUBS):
    turning = [cylinder('disc', 0.75, 0.12, (x, HUB_Y, -0.04), K, edge=0.03), cylinder('spindle', 0.26, 1.15, (x, HUB_Y, 0.46), D, edge=0.06, steps=24)]
    for i in range(3):
        a = math.radians(120 * i + 90)
        turning.append(block('fin', (0.12, 0.12, 1.0), (x + math.cos(a) * 0.29, HUB_Y + math.sin(a) * 0.29, 0.46), D))
    drives.append(join(f'drive_{side}', *turning))
    pivot(drives[-1], (x, HUB_Y, 0))
parts += [block('head', (1.3, 0.3, 0.6), (0, -3.36, 0.0), S, corner=0.06, edge=0.04)]
body = join('body', *parts)

# ---- Light guides, flush with the housing
Z, BAND = FRONT + 0.008, 0.095


def tone(name, color):
    return plain(name, color, rough=0.35)


BLUE, VIOLET, ORANGE = (0.02, 0.42, 0.90), (0.30, 0.17, 0.80), (1.0, 0.19, 0.07)
blue, violet, coral = tone('light_blue', BLUE), tone('light_violet', VIOLET), tone('light_orange', ORANGE)
fades = [tone(f'light_fade{i}', tuple(a + (b - a) * (i + 1) / 9 for a, b in zip(BLUE, VIOLET))) for i in range(8)]
T, B, X = 2.80, -3.84, 5.50  # the ring around the door
OUT = 0.165
ring = [(0.9, T), (-X, T), (-X, B), (X, B), (X, -2.0)]
turn = [(2.5, T), (X, T), (X, -0.4)]
lines = [band('l', round_path(ring, 0.42), BAND, 0.03, Z, blue), band('l', round_path(turn, 0.42), BAND, 0.03, Z, violet)]
for i, m in enumerate(fades):
    lines.append(band('l', [(0.9 + 0.2 * i, T), (1.1 + 0.2 * i, T)], BAND, 0.03, Z, m))
    lines.append(band('l', [(X, -2.0 + 0.2 * i), (X, -1.8 + 0.2 * i)], BAND, 0.03, Z, m))
# orange outside on the left, violet outside on the right
lines += [
    band('l', round_path([(3.26, 3.86), (2.66, T + 0.36), (-5.22, T + 0.36), (-X - OUT, T - 0.10), (-X - OUT, B - OUT), (-2.2, B - OUT)], 0.22), BAND * 0.9, 0.03, Z, coral),
    band('l', round_path([(X + OUT, T - 0.1), (X + OUT, B - OUT), (1.7, B - OUT)], 0.42), BAND * 0.9, 0.03, Z, violet),
    band('l', round_path([(-2.92, 3.98), (-2.44, 3.44), (2.62, 3.44), (2.70, 3.53)], 0.12), BAND * 0.8, 0.03, Z, blue),
    *[band('l', [(2.90 + i * 0.12, 3.02 + i * 0.17), (3.22 + i * 0.12, 3.02 + i * 0.17)], 0.09, 0.03, Z, violet) for i in range(3)],
]
light = join('light', *lines)

# ---- Door with the dark window
door = block('door', (DOOR[0], DOOR[1], 0.34), (*DOOR[2], 1.31), D, corner=0.32, edge=0.05)
PANE = (9.5, 2.96, 0.42)  # width, height, middle of the clear part
cut(door, block('t', (9.66, 5.62, 0.3), (0, -0.84, FRONT + 0.05), D, corner=0.16),  # bed of the glass
    block('t', (PANE[0], PANE[1], 2), (0, PANE[2], 1.3), D, corner=0.12))
sheet_ = block('panel', (9.62, 5.58, 0.05), (0, -0.84, 1.425), L, corner=0.15, edge=0.015)
cut(sheet_, block('t', (PANE[0] - 0.1, PANE[1] - 0.1, 2), (0, PANE[2], 1.3), L, corner=0.10))
door = join('door', door, sheet_)
glass = block('glass', (PANE[0] - 0.02, PANE[1] - 0.02, 0.05), (0, PANE[2], 1.40), plain('clear_smoke', (0.1, 0.1, 0.1), rough=0.05, alpha=0.3), corner=0.11)
lettering = decal('door_print', art['door'], 9.2, 9.2 * 1.76 / 9.6, (0, -1.92, 1.458), wear)

# ---- Controls
controls = []
for name, (x, w) in LAYOUT.items():
    m = O if name in ('rew', 'stop') else K
    k = block(f'btn_{name}', (w, 1.30, 1.06), (x, KEY_Y, KEY_Z), m, corner=0.12, edge=0.09, axis='y')
    if name == 'stop':  # studs to feel it without looking
        n, z1, top = 7, KEY_Z + 0.65, KEY_Y + 0.53
        cut(k, *[block('t', (w - 0.2, 0.05, 0.08), (x, top, KEY_Z - 0.45 + i * 0.15), m, axis='y') for i in range(n)],
            *[block('t', (0.05, 1.0, 0.08), (x - 0.38 + i * 0.127, top, KEY_Z), m, axis='y') for i in range(n)],
            *[block('t', (w - 0.2, 0.045, 0.08), (x, top - 0.12 - i * 0.12, z1), m) for i in range(4)],
            *[block('t', (0.045, 0.42, 0.08), (x - 0.38 + i * 0.127, top - 0.3, z1), m) for i in range(n)])
    pivot(k, (x, KEY_Y, KEY_Z))
    controls.append(k)
FLIP, OFF = (-W / 2, 2.72, 0), (-W / 2, 0.15, 0)
flip = block('btn_flip', (0.90, 0.86, 0.40), FLIP, O, corner=0.09, edge=0.06, axis='x')
cut(flip, *[block('t', (0.6, 0.05, 0.08), (-W / 2 - 0.2, 2.72 + d, 0), O, axis='x') for d in (-0.2, 0, 0.2)])
off = cylinder('btn_off', 0.36, 0.40, OFF, O, 'x', 0.06)
cut(off, cylinder('t', 0.24, 0.05, (OFF[0] - 0.20, OFF[1], 0), O, 'x'))
for o, at in ((flip, FLIP), (off, OFF)):
    pivot(o, at)
controls += [flip, off]

ridges = 72
outline = [(math.cos(math.pi * i / ridges) * (0.93 if i % 2 else 0.89), math.sin(math.pi * i / ridges) * (0.93 if i % 2 else 0.89)) for i in range(ridges * 2)]
wheel = prism('wheel', outline, 0.50, VOLUME, K, 'y')
cut(wheel, *[cut(cylinder('t', 1.2, 0.03, (VOLUME[0], VOLUME[1] + d, VOLUME[2]), K, 'y'), cylinder('t', 0.88, 1, VOLUME, K, 'y')) for d in (-0.12, 0, 0.12)])
volume = join('volume', wheel, cylinder('lid', 0.84, 0.56, VOLUME, K, 'y', 0.05), block('mark', (0.08, 0.06, 0.03), (VOLUME[0], VOLUME[1] + 0.275, VOLUME[2] + 0.62), O, axis='z'),
              block('mark', (0.07, 0.46, 0.06), (VOLUME[0], VOLUME[1], VOLUME[2] + 0.915), O, edge=0.01))
SLIDER = (4.06, 3.36, FRONT + 0.02)
thumb = block('thumb', (0.86, 0.34, 0.24), SLIDER, K, corner=0.05, edge=0.03)
cut(thumb, *[block('t', (0.035, 0.30, 0.08), (SLIDER[0] + d, SLIDER[1], SLIDER[2] + 0.12), K) for d in (-0.34, -0.26, -0.18, -0.1, 0.1, 0.18, 0.26, 0.34)])
slider = join('slider', thumb, block('mark', (0.05, 0.24, 0.03), (SLIDER[0], SLIDER[1], SLIDER[2] + 0.12), O))
LAMP = (-5.40, 3.88, FRONT + 0.03)
lamp = cylinder('lamp', 0.155, 0.16, LAMP, plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'z', 0.07)
for o, at in ((volume, VOLUME), (slider, SLIDER), (lamp, LAMP)):
    pivot(o, at)
HINGE = (0, -3.60, 1.20)
for o in (door, glass, lettering):
    pivot(o, HINGE)

baked = [body, *drives, door, *controls, volume, slider]
places = [anchor('at_cassette', CASSETTE), anchor('at_arrow', (0, 2.275, FRONT + 0.012)), anchor('at_plate', (0, 0.55, -1.542))]
rest = [light, glass, lettering, lamp]
finish([*baked, *rest, *places])
bake(baked, surfaces, SIZE, hidden=rest)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'neon.glb'))
