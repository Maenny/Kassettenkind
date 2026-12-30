"""Model 8, yellow with a black key strip. It stands upright, but is built lying on its side
(keys on top), so the cassette lies as in all other players. Run: python models/yellow/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches(seed=47)
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in ('front', 'back', 'right', 'top')}

yellow = Surface('yellow', (0.90, 0.355, 0.006), wear, {k: art[k] for k in ('front', 'back', 'right')}, rough=0.27, under=(0.80, 0.56, 0.20), under_metal=0.0, under_rough=0.5, edge=0.35, scratch=0.4)
black = Surface('black', (0.030, 0.031, 0.033), wear, {'front': art['front']}, rough=0.52, under=(0.14, 0.14, 0.14), under_metal=0.0, under_rough=0.5, edge=0.6, scratch=0.45, grain=0.40)
gloss = Surface('gloss', (0.010, 0.014, 0.017), wear, {}, rough=0.10, under=(0.05, 0.05, 0.05), under_metal=0.0, under_rough=0.4, edge=0.2, scratch=0.15)
silver = Surface('silver', (0.60, 0.60, 0.60), wear, {'top': art['top']}, metallic=1.0, rough=0.38, under=(0.40, 0.38, 0.34), under_rough=0.5, edge=0.6, scratch=0.5)
steel = Surface('steel', (0.72, 0.71, 0.69), wear, {}, metallic=1.0, rough=0.20, under=(0.40, 0.37, 0.32), under_rough=0.5, edge=0.4, scratch=0.6)
red = Surface('red', (0.55, 0.022, 0.018), wear, {}, rough=0.40, under=(0.70, 0.22, 0.16), under_metal=0.0, under_rough=0.6, edge=0.6, scratch=0.5)
inner = Surface('inner', (0.025, 0.026, 0.028), wear, {}, rough=0.6, edge=0.2, scratch=0.2, under=(0.1, 0.1, 0.1), under_metal=0.0)
mirror = Surface('mirror', (1.0, 1.0, 1.0), wear, {}, metallic=1.0, rough=0.24, under=(0.8, 0.79, 0.77), under_rough=0.4, edge=0.0, scratch=0.15)
surfaces = [yellow, black, gloss, silver, steel, red, inner, mirror]
Y, B, L, A, S, R, I, M = (s.mat for s in surfaces)

W, H, DEPTH = 12.8, 9.1, 3.5
FRONT = DEPTH / 2
SPLIT = 0.42  # the lid is everything in front of it, below the strip
CASSETTE = (0.90, -0.98, 0.76)
HUB_Y, HUBS = CASSETTE[1] + 0.2, (CASSETTE[0] - 2.125, CASSETTE[0] + 2.125)
# Lower edge of the black strip, with a step where the logo starts
EDGE = round_path([(-9, 3.72), (-3.70, 3.72), (-3.00, 3.06), (9, 3.06)], 0.35)


def hull(name, material):
    return block(name, (W, H, DEPTH), (0, 0, 0), material, corner=0.62, edge=0.42, segments=6)


def above(gap=0.0, material=None):
    return prism('t', [(x, y + gap) for x, y in EDGE] + [(9, 9), (-9, 9)], 20, (0, 0, 0), material or B)


LAYOUT = {'play': 2.62, 'ff': 1.37, 'rew': 0.12, 'stop': -1.13, 'eject': -2.38}  # x
KEY_Y, KEY_Z, KEY = 4.72, 0.0, (1.06, 1.36)
VOLUME = (4.62, 4.02, 0.30)
FLIP = (-4.35, 4.66, 0.0)

base = cut(hull('base', Y), block('t', (30, 30, 10), (0, 0, SPLIT - 5), Y), keep=True)
cut(base, above(), block('t', (10.36, 6.62, 4), (CASSETTE[0], -0.92, 0.06 + 2), I, corner=0.3))
groove = cut(block('t', (W + 0.4, H + 0.4, 0.06), (0, 0, -1.18), B), block('t', (W - 0.10, H - 0.10, 1), (0, 0, -1.18), B, corner=0.58))
cut(base, groove)
strip = cut(hull('strip', B), above(), keep=True)
cut(strip, *[block('t', (KEY[0] + 0.12, KEY[1] + 0.12, 1.5), (x, 4.6, KEY_Z), B, corner=0.1, axis='y') for x in LAYOUT.values()],
    cylinder('t', 0.33, 1.2, (FLIP[0], 4.4, FLIP[2]), B, 'y'),
    block('t', (2.35, 3, 0.66), (VOLUME[0], 4.6, VOLUME[2]), B),
    cylinder('t', 0.17, 0.3, (5.20, 3.92, FRONT), B))
OFF, SLIDER = (W / 2, 1.95, -0.42), (W / 2, -0.52, -0.42)
cut(base, cylinder('t', 0.42, 0.5, OFF, B, 'x'), block('t', (0.62, 1.95, 0.4), (W / 2, 0.0, -0.42), B, corner=0.1, axis='x'), cylinder('t', 0.24, 1, (W / 2, -2.1, -0.42), B, 'x'))
for p in (base, strip):
    soften(p, 0.022, 2, 38)

parts = [base, strip]
sleeve = cylinder('ring', 0.36, 0.10, (W / 2, -2.1, -0.42), S, 'x', 0.03)
parts.append(cut(sleeve, cylinder('t', 0.24, 1, (W / 2, -2.1, -0.42), B, 'x')))
parts.append(cut(cylinder('bezel', 0.23, 0.06, (5.20, 3.92, FRONT + 0.005), S, 'z', 0.02), cylinder('t', 0.16, 1, (5.20, 3.92, FRONT), B)))
# Back: battery lid, type plate, screws; belt clip of steel along the lower long side
parts.append(block('battery', (2.9, 5.9, 0.10), (-3.6, -0.55, -FRONT - 0.02), Y, corner=0.2, edge=0.03))
parts += [block('rib', (0.07, 1.7, 0.1), (-2.75 - i * 0.17, -0.55, -FRONT - 0.08), Y, edge=0.02) for i in range(3)]
parts.append(block('plate', (2.6, 6.4, 0.05), (3.6, -0.62, -FRONT - 0.01), A, corner=0.18, edge=0.015))
parts += [screw((x, y, -FRONT), '-z', S, B) for x in (-5.6, 5.6) for y in (-3.8, 3.8)]
parts += [block('holder', (0.9, 0.5, 0.7), (2.2, -H / 2 - 0.12, -0.95), S, corner=0.06, edge=0.05),
          block('clip', (6.6, 0.09, 0.62), (-0.7, -H / 2 - 0.42, -0.95), S, edge=0.03),
          cylinder('pin', 0.13, 0.86, (2.2, -H / 2 - 0.30, -0.95), S, 'z', 0.03, 20),
          cylinder('curl', 0.16, 0.62, (-3.98, -H / 2 - 0.36, -0.95), S, 'z', 0.03, 20)]
drives = []  # they turn with the reels
for side, x in zip('lr', HUBS):
    turning = [cylinder('disc', 0.75, 0.12, (x, HUB_Y, 0.12), B, edge=0.03), cylinder('spindle', 0.26, 1.15, (x, HUB_Y, 0.60), B, edge=0.06, steps=24)]
    for i in range(3):
        a = math.radians(120 * i + 90)
        turning.append(block('fin', (0.12, 0.12, 1.0), (x + math.cos(a) * 0.29, HUB_Y + math.sin(a) * 0.29, 0.60), B))
    drives.append(join(f'drive_{side}', *turning))
    pivot(drives[-1], (x, HUB_Y, 0))
body = join('body', *parts)

# ---- Lid with the dark window
door = cut(hull('door', Y), block('t', (30, 30, 10), (0, 0, SPLIT + 0.035 + 5), Y), keep=True)
cut(door, above(-0.035, Y), block('t', (W - 0.44, 7.3, 4), (0, -0.62, 1.42 - 2), Y, corner=0.45))
WINDOW = (9.0, 5.0, (0.90, -1.02))
PANE = (7.7, 2.98, (0.90, -0.36))
rim = block('rim', (WINDOW[0] + 0.42, WINDOW[1] + 0.42, 0.14), (*WINDOW[2], FRONT + 0.03), Y, corner=0.62, edge=0.06)
hole = lambda: block('t', (WINDOW[0], WINDOW[1], 6), (*WINDOW[2], FRONT), Y, corner=0.45)
cut(rim, hole())
cut(door, hole())
panel = block('panel', (WINDOW[0] - 0.02, WINDOW[1] - 0.02, 0.16), (*WINDOW[2], 1.62), L, corner=0.44, edge=0.02)
cut(panel, block('t', (PANE[0], PANE[1], 2), (*PANE[2], 1.5), L, corner=0.22))
soften(door, 0.022, 2, 38)
logo = lettering('logo', 'KASSETTENKIND', os.path.join(HERE, '..', '..', 'node_modules/@fontsource/righteous/files/righteous-latin-400-normal.woff2'),
                 7.5, 0.84, (-4.38, -0.42, FRONT + 0.02), M, turn=-90, depth=0.05, bevel=0.05)
door = join('door', door, rim, panel, logo)
glass = block('glass', (PANE[0] - 0.02, PANE[1] - 0.02, 0.05), (*PANE[2], 1.65), plain('clear_smoke', (0.1, 0.1, 0.1), rough=0.05, alpha=0.3), corner=0.21)

# ---- Controls
controls = []
for name, x in LAYOUT.items():
    k = block(f'btn_{name}', (*KEY, 0.98), (x, KEY_Y, KEY_Z), A, corner=0.08, edge=0.06, axis='y')
    pivot(k, (x, KEY_Y, KEY_Z))
    controls.append(k)
flip = cylinder('btn_flip', 0.27, 0.42, FLIP, A, 'y', 0.05)
off = cylinder('btn_off', 0.34, 0.36, OFF, R, 'x', 0.06)
thumb = block('thumb', (0.50, 0.80, 0.44), SLIDER, B, corner=0.05, edge=0.05, axis='x')
cut(thumb, *[block('t', (0.4, 0.06, 0.1), (SLIDER[0] + 0.22, SLIDER[1] + d, SLIDER[2]), B, axis='x') for d in (-0.2, -0.07, 0.07, 0.2)])
slider = join('slider', thumb)
ridges = 44
outline = [(math.cos(math.pi * i / ridges) * (1.0 if i % 2 else 0.945), math.sin(math.pi * i / ridges) * (1.0 if i % 2 else 0.945)) for i in range(ridges * 2)]
volume = join('volume', prism('wheel', outline, 0.50, VOLUME, B, edge=0.015, segments=1), block('mark', (0.09, 0.06, 0.44), (VOLUME[0], VOLUME[1] + 0.985, VOLUME[2]), S, edge=0.01))
LAMP = (5.20, 3.92, FRONT + 0.02)
lamp = cylinder('lamp', 0.15, 0.14, LAMP, plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'z', 0.06)
for o, at in ((flip, FLIP), (off, OFF), (slider, SLIDER), (volume, VOLUME), (lamp, LAMP)):
    pivot(o, at)
controls += [flip, off]
HINGE = (0, -H / 2 + 0.15, SPLIT)
for o in (door, glass):
    pivot(o, HINGE)

baked = [body, *drives, door, *controls, volume, slider]
places = [anchor('at_cassette', CASSETTE), anchor('at_arrow', (0.90, -2.72, 1.712)), anchor('at_plate', (3.6, -0.62, -FRONT - 0.042))]
rest = [glass, lamp]
finish([*baked, *rest, *places])
bake(baked, surfaces, SIZE, hidden=rest)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'yellow.glb'))
