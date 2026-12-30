"""Model 7, brushed aluminium with chrome trim and a black back. Run: python models/silver/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches(seed=31)
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in ('front', 'back', 'left', 'right', 'top')}

BARE = dict(under=(0.42, 0.41, 0.39), under_rough=0.45)
satin = Surface('satin', (0.74, 0.75, 0.76), wear, {k: art[k] for k in ('top', 'left', 'right')}, metallic=1.0, rough=0.36, edge=0.35, scratch=0.35, **BARE)
brushed = Surface('brushed', (0.84, 0.86, 0.89), wear, {'front': art['front']}, metallic=1.0, rough=0.30, edge=0.35, scratch=0.35, brush=1.7, **BARE)
chrome = Surface('chrome', (0.88, 0.89, 0.90), wear, {}, metallic=1.0, rough=0.13, edge=0.25, scratch=0.45, **BARE)
black = Surface('black', (0.020, 0.021, 0.023), wear, {k: art[k] for k in ('back', 'left', 'right')}, rough=0.50, under=(0.12, 0.12, 0.13), under_metal=0.0, under_rough=0.5, edge=0.6, scratch=0.4, grain=0.35)
gloss = Surface('gloss', (0.006, 0.007, 0.008), wear, {'front': art['front']}, rough=0.12, under=(0.05, 0.05, 0.05), under_metal=0.0, under_rough=0.4, edge=0.2, scratch=0.15)
red = Surface('red', (0.55, 0.022, 0.018), wear, {}, rough=0.40, under=(0.70, 0.22, 0.16), under_metal=0.0, under_rough=0.6, edge=0.6, scratch=0.5)
gold = Surface('gold', (0.78, 0.55, 0.22), wear, {}, metallic=1.0, rough=0.25, edge=0.3, scratch=0.3, under=(0.4, 0.27, 0.1))
surfaces = [satin, brushed, chrome, black, gloss, red, gold]
A, U, C, B, L, R, Y = (s.mat for s in surfaces)

W, H, DEPTH = 12.0, 9.0, 3.4
FRONT = DEPTH / 2
MID = -0.72  # black shell behind it, metal in front
CASSETTE = (0.0, -1.05, 0.78)
HUB_Y, HUBS = CASSETTE[1] + 0.2, (-2.125, 2.125)
DOOR = (10.9, 7.55, (0, -0.42))  # width, height, middle
KEY_Y = 4.66


def hull(name, material):
    return block(name, (W, H, DEPTH), (0, 0, 0), material, corner=0.42, edge=0.36, segments=6)


WELL = block('t', (10.36, 6.62, 4), (0, -0.98, 0.06 + 2), B, corner=0.3)
WELL2 = copy(WELL, (0, 0, 0))
back = cut(hull('back', B), block('t', (20, 20, 10), (0, 0, MID - 5), B), keep=True)
cut(back, WELL)
shell = cut(hull('shell', A), block('t', (20, 20, 10), (0, 0, MID + 0.02 + 5), A), keep=True)
cut(shell, block('t', (20, 3, 20), (0, 3.66 + 1.5, 0), A))
cap = cut(hull('cap', C), block('t', (20, 20, 10), (0, 0, MID + 0.02 + 5), C), keep=True)
cut(cap, block('t', (20, 20, 20), (0, 3.70 - 10, 0), C))
cut(shell, WELL2, block('t', (DOOR[0] + 0.10, DOOR[1] + 0.10, 3), (*DOOR[2], 1.32 + 1.5), A, corner=0.44))
cut(cap, block('t', (DOOR[0] + 0.10, DOOR[1] + 0.10, 3), (*DOOR[2], 1.32 + 1.5), C, corner=0.44))

LAYOUT = {  # x, z, width, depth
    'play': (-0.80, 0.47, 2.90, 0.70), 'stop': (1.55, 0.47, 1.22, 0.70),
    'rew': (-1.02, -0.74, 1.22, 0.66), 'ff': (0.72, -0.74, 1.22, 0.66), 'eject': (2.20, -0.74, 1.12, 0.66),
}
VOLUME = (4.62, 4.72, -0.12)
LAMP = (-4.98, 4.58, 0.78)
PHONES = (W / 2, 2.1, 0.34)
SLOT = (-W / 2, -0.55, 0.34)  # tape switch on the left side
plate = block('deck', (11.1, 2.82, 0.10), (0, 4.50, -0.08), A, corner=0.30, edge=0.03, axis='y')


def openings():
    return [*[block('t', (w + 0.13, d + 0.13, 1.6), (x, 4.6, z), B, corner=0.30, axis='y') for x, z, w, d in LAYOUT.values()],
            cylinder('t', 0.86, 0.5, (VOLUME[0], 4.72, VOLUME[2]), B, 'y'),
            cylinder('t', 0.17, 0.4, (LAMP[0], 4.6, LAMP[2]), B, 'y')]


cut(plate, *openings())
cut(cap, *openings())
cut(back, *[block('t', (w + 0.13, d + 0.13, 1.6), (x, 4.6, z), B, corner=0.30, axis='y') for x, z, w, d in LAYOUT.values()])
OFF, FLIP = (-W / 2, 1.75, -1.12), (-W / 2, -0.75, -1.12)
cut(back, cylinder('t', 0.36, 0.5, OFF, B, 'x'), block('t', (0.62, 1.06, 0.4), FLIP, B, corner=0.1, axis='x'),
    cylinder('t', 0.20, 1, (W / 2, 2.1, -1.12), B, 'x'))
cut(shell, block('t', (0.56, 1.95, 0.4), SLOT, B, corner=0.1, axis='x'), cylinder('t', 0.23, 1, PHONES, B, 'x'))
for p in (back, shell, cap):
    soften(p, 0.02, 2, 38)

parts = [back, shell, cap, plate]
sleeve = cylinder('ring', 0.35, 0.10, PHONES, Y, 'x', 0.03)
parts.append(cut(sleeve, cylinder('t', 0.22, 1, PHONES, B, 'x')))
parts.append(cut(cylinder('bezel', 0.23, 0.07, (LAMP[0], 4.56, LAMP[2]), C, 'y', 0.02), cylinder('t', 0.165, 1, (LAMP[0], 4.56, LAMP[2]), B, 'y')))
parts += [screw((s * (W / 2 - 0.01), y, 0.95), 'x' if s > 0 else '-x', C, B, 0.12) for s in (-1, 1) for y in (-3.6, 2.6)]
parts.append(block('battery', (7.6, 2.3, 0.10), (0, -2.85, -FRONT - 0.02), B, corner=0.2, edge=0.03))
parts += [block('rib', (1.7, 0.07, 0.1), (0, -2.75 + i * 0.17, -FRONT - 0.08), B, edge=0.02) for i in range(3)]
parts.append(block('plate', (6.4, 2.6, 0.05), (0, 0.55, -FRONT - 0.01), A, corner=0.18, edge=0.015))
parts += [screw((x, y, -FRONT), '-z', C, B) for x in (-5.2, 5.2) for y in (-3.7, 3.7)]
drives = []  # they turn with the reels
for side, x in zip('lr', HUBS):
    turning = [cylinder('disc', 0.75, 0.12, (x, HUB_Y, 0.12), B, edge=0.03), cylinder('spindle', 0.26, 1.15, (x, HUB_Y, 0.62), B, edge=0.06, steps=24)]
    for i in range(3):
        a = math.radians(120 * i + 90)
        turning.append(block('fin', (0.12, 0.12, 1.0), (x + math.cos(a) * 0.29, HUB_Y + math.sin(a) * 0.29, 0.62), B))
    drives.append(join(f'drive_{side}', *turning))
    pivot(drives[-1], (x, HUB_Y, 0))
body = join('body', *parts)

# ---- Door: brushed plate with a black window
door = block('door', (DOOR[0], DOOR[1], 0.42), (*DOOR[2], 1.545), U, corner=0.40, edge=0.045)
PANEL = (8.1, 4.55, (0, -0.63))
PANE = (7.45, 3.08, (0, -0.36))
cut(door, block('t', (PANEL[0] + 0.05, PANEL[1] + 0.05, 0.3), (*PANEL[2], 1.755), B, corner=0.20),
    block('t', (PANE[0], PANE[1], 2), (*PANE[2], 1.5), B, corner=0.12),
    block('t', (10.2, 6.5, 0.2), (0, -0.9, 1.33), B, corner=0.3))
panel = block('panel', (PANEL[0], PANEL[1], 0.10), (*PANEL[2], 1.69), L, corner=0.19, edge=0.02)
cut(panel, block('t', (PANE[0] - 0.1, PANE[1] - 0.1, 2), (*PANE[2], 1.5), L, corner=0.10))
door = join('door', door, panel)
glass = block('glass', (PANE[0] - 0.02, PANE[1] - 0.02, 0.05), (*PANE[2], 1.64), plain('clear_smoke', (0.1, 0.1, 0.1), rough=0.05, alpha=0.3), corner=0.11)

# ---- Controls
controls = []
for name, (x, z, w, d) in LAYOUT.items():
    k = block(f'btn_{name}', (w, d, 0.95), (x, KEY_Y, z), A, corner=0.27, edge=0.07, axis='y', segments=4)
    if name in ('play', 'stop'):  # knurled front edge
        n = round((w - 0.5) / 0.09)
        cut(k, *[block('t', (0.035, 0.42, 0.07), (x - (w - 0.5) / 2 + i * (w - 0.5) / n, KEY_Y + 0.22, z + d / 2), A) for i in range(n + 1)],
            *[block('t', (w - 0.5, 0.035, 0.07), (x, KEY_Y + 0.06 + i * 0.09, z + d / 2), A) for i in range(5)])
    pivot(k, (x, KEY_Y, z))
    controls.append(k)
off = cylinder('btn_off', 0.29, 0.34, OFF, R, 'x', 0.05)
flip = block('btn_flip', (0.50, 0.94, 0.30), FLIP, B, corner=0.08, edge=0.05, axis='x')
cut(flip, *[block('t', (0.36, 0.05, 0.08), (-W / 2 - 0.15, FLIP[1] + d, FLIP[2]), B, axis='x') for d in (-0.2, 0, 0.2)])
for o, at in ((off, OFF), (flip, FLIP)):
    pivot(o, at)
controls += [off, flip]
ridges = 60
outline = [(math.cos(math.pi * i / ridges) * (0.80 if i % 2 else 0.765), math.sin(math.pi * i / ridges) * (0.80 if i % 2 else 0.765)) for i in range(ridges * 2)]
volume = join('volume', prism('wheel', outline, 0.42, VOLUME, A, 'y'), cylinder('lid', 0.74, 0.50, VOLUME, U, 'y', 0.045),
              block('mark', (0.045, 0.30, 0.02), (VOLUME[0], VOLUME[1] + 0.25, VOLUME[2] - 0.52), B, axis='y'))
SLIDER = (SLOT[0] - 0.02, SLOT[1] - 0.50, SLOT[2])
thumb = block('thumb', (0.46, 0.80, 0.40), SLIDER, B, corner=0.06, edge=0.04, axis='x')
cut(thumb, *[block('t', (0.36, 0.05, 0.08), (SLIDER[0] - 0.20, SLIDER[1] + d, SLIDER[2]), B, axis='x') for d in (-0.2, -0.07, 0.07, 0.2)])
slider = join('slider', thumb)
lamp = cylinder('lamp', 0.155, 0.18, LAMP, plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'y', 0.08)
for o, at in ((volume, VOLUME), (slider, SLIDER), (lamp, LAMP)):
    pivot(o, at)
HINGE = (0, -4.10, 1.34)
for o in (door, glass):
    pivot(o, HINGE)

baked = [body, *drives, door, *controls, volume, slider]
places = [anchor('at_cassette', CASSETTE), anchor('at_arrow', (0.50, 1.40, 1.752)), anchor('at_plate', (0, 0.55, -FRONT - 0.042))]
rest = [glass, lamp]
finish([*baked, *rest, *places])
bake(baked, surfaces, SIZE, hidden=rest)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'silver.glb'))
