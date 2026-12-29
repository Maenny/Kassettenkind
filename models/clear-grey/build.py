"""Model 4, grey with a transparent front. Run: python models/clear-grey/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches(seed=11)
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in ('front', 'back', 'left', 'right', 'top', 'door')}
prints = {k: v for k, v in art.items() if k != 'door'}

grey = Surface('grey', (0.215, 0.240, 0.252), wear, prints, metallic=0.35, rough=0.40, under=(0.52, 0.53, 0.52), under_metal=0.3, edge=0.9, scratch=0.8)
deck = Surface('deck', (0.048, 0.056, 0.062), wear, {'top': art['top']}, rough=0.60, under=(0.20, 0.21, 0.21), under_metal=0.0, under_rough=0.55, edge=0.8, scratch=0.6, grain=0.25)
keys = Surface('keys', (0.085, 0.088, 0.092), wear, {'top': art['top']}, rough=0.55, under=(0.30, 0.30, 0.29), under_metal=0.0, under_rough=0.5, edge=0.9, scratch=0.5, grain=0.35)
red = Surface('red', (0.50, 0.022, 0.016), wear, {}, rough=0.42, under=(0.70, 0.22, 0.16), under_metal=0.0, under_rough=0.6, edge=0.8, scratch=0.6)
orange = Surface('orange', (0.80, 0.20, 0.022), wear, {}, rough=0.42, under=(0.86, 0.46, 0.20), under_metal=0.0, under_rough=0.6, edge=0.8, scratch=0.6)
steel = Surface('steel', (0.60, 0.59, 0.56), wear, {}, metallic=1.0, rough=0.32, under=(0.38, 0.33, 0.25), under_rough=0.5, edge=0.4, scratch=0.5)
brass = Surface('brass', (0.62, 0.42, 0.16), wear, {}, metallic=1.0, rough=0.34, under=(0.40, 0.26, 0.10), under_rough=0.5, edge=0.4, scratch=0.4)
white = Surface('white', (0.74, 0.72, 0.66), wear, {}, rough=0.5, under=(0.55, 0.52, 0.46), under_metal=0.0, under_rough=0.6, edge=0.4, scratch=0.3)
board = Surface('board', (0.020, 0.115, 0.050), wear, {}, rough=0.45, under=(0.5, 0.35, 0.12), edge=0.3, scratch=0.2)
wires = [Surface(f'wire{i}', c, wear, {}, rough=0.45, edge=0, scratch=0) for i, c in enumerate(((0.80, 0.58, 0.03), (0.03, 0.30, 0.09), (0.55, 0.03, 0.03), (0.02, 0.02, 0.025)))]
surfaces = [grey, deck, keys, red, orange, steel, brass, white, board, *wires]
G, D, K, R, O, S, B, W_, P = (s.mat for s in surfaces[:9])
YELLOW, GREEN, RED_, BLACK = (w.mat for w in wires)

W, H, DEPTH = 13.4, 9.0, 3.2
MID = -0.12  # behind it grey plastic, in front of it the clear shell
CASSETTE = (0.0, -0.72, 0.62)
HUB_Y, HUBS = CASSETTE[1] + 0.2, (-2.125, 2.125)


def hull(name, material):
    return block(name, (W, H, DEPTH), (0, 0, 0), material, corner=0.55, edge=0.26, segments=5)


# ---- Housing: grey back, grey cap, all in one tone
back = cut(hull('back', G), block('t', (20, 20, 10), (0, 0, MID - 5), D), keep=True)
cut(back, block('t', (20, 4, 10), (0, 2.83 + 2, 0), D), block('t', (12.7, 6.9, 1.2), (0, -0.8, MID), D, corner=0.4))
cap = cut(hull('cap', G), block('t', (20, 10, 10), (0, 2.88 + 5, 0), D), keep=True)
core = block('core', (W - 0.35, 0.4, DEPTH - 0.35), (0, 2.85, 0), D, corner=0.1)
cut(back,
    block('t', (0.85, 2.1, 0.3), (6.7, -1.75, -0.85), D, corner=0.12, axis='x'),
    cylinder('t', 0.47, 0.4, (6.7, 1.75, -0.85), D, 'x'),
    cylinder('t', 0.30, 1.0, (-6.7, 1.05, -0.85), D, 'x'),
    cylinder('t', 0.22, 1.0, (-6.7, -1.25, -0.85), D, 'x'))
# Controls as on the reference: two staggered rows, a long bar behind, a large knurled key at the end
KEY_Y = 4.62
LAYOUT = {  # x, z, width, depth
    'play': (0.50, -0.66, 3.00, 0.80), 'flip': (2.85, -0.66, 1.24, 0.80),
    'stop': (-0.25, 0.34, 1.50, 0.84), 'rew': (1.32, 0.34, 1.22, 0.84), 'ff': (2.72, 0.34, 1.22, 0.84),
    'eject': (4.75, -0.16, 1.50, 1.64),
}
VOLUME = (-4.35, 3.92, 1.17)
cut(cap,
    block('t', (12.5, 2.50, 0.07), (0.02, 4.5, 0), D, corner=0.34, axis='y'),  # sunk deck
    *[block('t', (w + 0.13, d + 0.13, 1.2), (x, 4.4, z), D, corner=0.1, axis='y') for x, z, w, d in LAYOUT.values()],
    cylinder('t', 0.24, 0.3, (-1.52, 4.42, 0.40), D, 'y'),
    block('t', (1.24, 1.25, 1.0), (VOLUME[0], 4.0, 1.25), D, corner=0.06))  # the wheel sits in the front edge
cover = block('cover', (4.0, 1.72, 0.12), (-4.18, 4.50, -0.33), D, corner=0.3, edge=0.04, axis='y')  # battery cover
seam = block('seam', (0.045, 2.48, 0.03), (-2.05, 4.47, 0), K, axis='y')
for p in (back, cap):
    soften(p, 0.025, 2, 38)

parts = [back, cap, core, cover, seam]
for r, y in ((0.30, 1.05), (0.22, -1.25)):
    ring = cylinder('ring', r + 0.12, 0.10, (-6.7, y, -0.85), S, 'x', 0.03)
    parts.append(cut(ring, cylinder('t', r, 1, (-6.7, y, -0.85), D, 'x')))
parts.append(block('battery', (7.6, 2.3, 0.10), (0, -2.85, -1.62), G, corner=0.2, edge=0.03))
parts += [block('rib', (1.7, 0.07, 0.1), (0, -2.75 + i * 0.17, -1.68), G, edge=0.02) for i in range(3)]
parts.append(block('plate', (6.4, 2.6, 0.05), (0, 0.55, -1.61), S, corner=0.18, edge=0.015))
parts += [screw((x, y, -1.60), '-z', S, D) for x in (-6.0, 6.0) for y in (-3.8, 1.9)]
bezel = cylinder('bezel', 0.25, 0.08, (-1.52, 4.48, 0.40), S, 'y', 0.02)
parts.append(cut(bezel, cylinder('t', 0.175, 1, (-1.52, 4.48, 0.40), D, 'y')))

# ---- Mechanics on a chassis behind the cassette
Z = -0.22
chassis = block('chassis', (12.5, 6.7, 0.12), (0, -0.8, Z - 0.06), D, corner=0.3, edge=0.03)
cut(chassis, block('t', (2.2, 1.3, 1), (0, -0.52, Z), D, corner=0.2), cylinder('t', 0.8, 1, (-5.3, -0.6, Z), D))
parts.append(chassis)
for x in HUBS:
    parts += [gear('gear', 1.35, 46, 0.12, (x, HUB_Y, Z + 0.10), W_), cylinder('disc', 0.75, 0.14, (x, HUB_Y, Z + 0.18), D, edge=0.03),
              cylinder('spindle', 0.26, 1.3, (x, HUB_Y, 0.45), D, edge=0.06, steps=24)]
    for i in range(3):
        a = math.radians(120 * i + 90)
        parts.append(block('fin', (0.12, 0.12, 1.1), (x + math.cos(a) * 0.29, HUB_Y + math.sin(a) * 0.29, 0.45), D))
parts += [
    gear('gear', 0.62, 22, 0.16, (0.0, HUB_Y + 0.35, Z + 0.12), B), cylinder('hub', 0.2, 0.3, (0.0, HUB_Y + 0.35, Z + 0.15), S, edge=0.03),
    # flywheel, motor and belt on the left and right of the cassette
    cylinder('flywheel', 1.05, 0.22, (5.0, -3.0, Z + 0.12), B, edge=0.05), cylinder('axle', 0.14, 0.6, (5.0, -3.0, Z + 0.3), S, edge=0.03),
    cylinder('motor', 0.72, 0.8, (-5.55, -3.05, Z + 0.4), S, edge=0.08), cylinder('pulley', 0.24, 0.3, (-5.55, -3.05, Z + 0.95), B, edge=0.04),
    gear('gear', 0.55, 20, 0.14, (5.72, -0.7, Z + 0.15), W_), gear('gear', 0.36, 14, 0.22, (5.72, 0.22, Z + 0.18), B),
    # heads below the cassette's openings
    block('head', (1.3, 0.5, 0.75), (0, -4.02, 0.62), S, corner=0.06, edge=0.04), *[cylinder('roll', 0.3, 0.7, (x, -4.0, 0.62), D, edge=0.04) for x in (-2.15, 2.15)],
    # circuit board above
    block('board', (8.6, 0.62, 0.08), (1.3, 2.46, 0.15), P, corner=0.04),
]
rng = np.random.default_rng(3)
for i in range(15):
    x = -2.7 + i * 0.56
    kind = i % 4
    if kind == 0:
        parts.append(cylinder('cap', 0.13, 0.42, (x, 2.46, 0.4), (BLACK, S)[i % 8 == 0], edge=0.02, steps=20))
    elif kind == 1:
        parts += [cylinder('res', 0.055, 0.32, (x, 2.46, 0.26), W_, 'x', 0.02, 14)] + [cylinder('band', 0.06, 0.03, (x + d, 2.46, 0.26), m, 'x', steps=14) for d, m in ((-0.08, RED_), (0, YELLOW), (0.08, BLACK))]
    elif kind == 2:
        parts.append(block('chip', (0.42, 0.3, 0.12), (x, 2.46, 0.25), BLACK, edge=0.015))
    else:
        parts.append(cylinder('dot', 0.1, 0.12, (x, 2.46, 0.24), O, edge=0.03, steps=16))
# round posts that hold the clear shell
for x in (-5.95, 5.95):
    for y in (2.35, -4.0):
        parts += [cylinder('post', 0.34, 1.5, (x, y, 0.5), W_, edge=0.05), screw((x, y, 1.26), 'z', S, D, 0.2)]
belt = [(-5.55, -2.78, Z + 0.95), (-2, -3.55, Z + 0.32), (2, -3.6, Z + 0.3), (5.0, -4.08, Z + 0.26), (6.08, -3.0, Z + 0.26), (5.0, -1.93, Z + 0.26)]
parts += [
    tube('wire', [(-5.6, -2.3, 0.1), (-5.9, -0.6, 0.35), (-5.45, 1.0, 0.2), (-4.6, 2.3, 0.35), (-3.0, 2.46, 0.25)], 0.05, YELLOW),
    tube('wire', [(-5.4, -2.3, 0.1), (-5.55, -0.8, 0.2), (-5.75, 0.9, 0.35), (-4.4, 2.55, 0.25), (-2.9, 2.55, 0.22)], 0.05, GREEN),
    tube('wire', [(-6.1, 1.05, 0.0), (-5.2, 1.5, 0.3), (-4.2, 2.4, 0.15), (-2.9, 2.36, 0.22)], 0.05, RED_),
    tube('wire', [(5.6, 2.46, 0.2), (6.05, 1.3, 0.3), (5.6, 0.9, 0.1), (6.1, -1.2, 0.3), (6.0, -1.9, 0.0)], 0.05, RED_),
    tube('wire', [(5.6, 2.40, 0.2), (5.75, 1.6, 0.4), (6.2, 0.4, 0.3), (6.15, -1.6, 0.0)], 0.05, BLACK),
    tube('belt', belt, 0.045, BLACK),
]
body = join('body', *parts)

# ---- Clear shell: fixed frame and door
clear = plain('clear_shell', (0.86, 0.90, 0.92), rough=0.07, alpha=0.2)
solid = cut(hull('frame', clear), block('t', (20, 20, 10), (0, 0, MID + 0.02 + 5), clear), keep=True)
cut(solid, block('t', (20, 4, 10), (0, 2.83 + 2, 0), clear),
    block('t', (W - 0.36, H - 0.30, 6), (0, 0, 0), clear, corner=0.45),
    block('t', (20, 20, 2), (0, 0, 1.36 + 1), clear))
frame = join('shell', solid)
DOOR_Y0, DOOR_Y1 = -4.5, 2.82
door = cut(hull('door', clear), block('t', (20, 20, 10), (0, 0, 1.38 + 5), clear), keep=True)
cut(door, block('t', (20, 4, 10), (0, DOOR_Y1 + 2, 0), clear))
rim = cut(block('rim', (11.6, 6.75, 0.05), (0, -0.78, 1.36), clear, corner=0.3), block('t', (11.4, 6.55, 1), (0, -0.78, 1.36), clear, corner=0.25))
door = join('door', door, rim)
lettering = decal('door_print', art['door'], 12, 2.2, (0, -3.12, 1.612), wear)

# ---- Keys
TOP = KEY_Y + 0.475


def knurl(k, x0, x1, z0, z1, step=0.155):
    """Crossed grooves that leave small studs."""
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step)
    cut(k, *[block('t', (0.055, z1 - z0, 0.09), (x0 + (x1 - x0) * i / nx, TOP, (z0 + z1) / 2), K, axis='y') for i in range(nx + 1)],
        *[block('t', (x1 - x0, 0.055, 0.09), ((x0 + x1) / 2, TOP, z0 + (z1 - z0) * i / nz), K, axis='y') for i in range(nz + 1)])


controls = []
for name, (x, z, w, d) in LAYOUT.items():
    k = block(f'btn_{name}', (w, d, 0.95), (x, KEY_Y, z), K, corner=0.09, edge=0.07, axis='y')
    if name in ('rew', 'ff'):
        knurl(k, x - w / 2 + 0.12, x + w / 2 - 0.12, z - d / 2 + 0.1, z - d / 2 + 0.26)
    if name == 'eject':
        knurl(k, x - w / 2 + 0.12, x + w / 2 - 0.12, z - d / 2 + 0.12, z + d / 2 - 0.12)
        k = join('btn_eject', k, cylinder('dot', 0.17, 0.06, (x - 0.36, TOP, z - 0.42), R, 'y', 0.02, 24))
    pivot(k, (x, KEY_Y, z))
    controls.append(k)
OFF = (6.76, 1.75, -0.85)
off = cylinder('btn_off', 0.38, 0.42, OFF, R, 'x', 0.06)
cut(off, cylinder('t', 0.26, 0.04, (OFF[0] + 0.21, OFF[1], OFF[2]), R, 'x'))
controls.append(off)

ridges = 34
outline = [(math.cos(math.pi * i / ridges) * (0.46 if i % 2 else 0.42), math.sin(math.pi * i / ridges) * (0.46 if i % 2 else 0.42)) for i in range(ridges * 2)]
volume = join('volume', prism('wheel', outline, 1.08, VOLUME, K, 'x', edge=0.015, segments=1),
              block('mark', (1.10, 0.09, 0.07), (VOLUME[0], VOLUME[1] + 0.29, VOLUME[2] + 0.34), W_, edge=0.01))
SLIDER = (6.72, -2.25, -0.85)
thumb = block('thumb', (0.64, 0.86, 0.5), SLIDER, S, corner=0.05, edge=0.05, axis='x')
cut(thumb, *[block('t', (0.5, 0.07, 0.12), (6.97, -2.25 + dy, -0.85), D, axis='x') for dy in (-0.24, -0.08, 0.08, 0.24)])
slider = join('slider', thumb)
LAMP = (-1.52, 4.52, 0.40)
lamp = cylinder('lamp', 0.165, 0.20, LAMP, plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'y', 0.09)
baked = [body, *controls, volume, slider]
for o, at in ((off, OFF), (volume, VOLUME), (slider, SLIDER), (lamp, LAMP)):
    pivot(o, at)
HINGE = (0, -4.35, 1.38)
for o in (door, lettering):
    pivot(o, HINGE)
places = [anchor('at_cassette', CASSETTE), anchor('at_arrow', (0, 2.45, 1.64)), anchor('at_plate', (0, 0.55, -1.642))]
rest = [frame, door, lettering, lamp]
finish([*baked, *rest, *places])
bake(baked, surfaces, SIZE, hidden=rest)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'clear-grey.glb'))
