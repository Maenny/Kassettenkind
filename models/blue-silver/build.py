"""Model 1, blue and silver. Run: python models/blue-silver/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
scene = reset()
wear = scratches()
views = ('front', 'back', 'left', 'right', 'top')
art = {v: bpy.data.images.load(os.path.join(HERE, 'print', f'{v}.png')) for v in views}

blue = Surface('blue', (0.066, 0.165, 0.300), wear, art, metallic=0.55, rough=0.40, under=(0.60, 0.61, 0.60))
silver = Surface('silver', (0.56, 0.55, 0.52), wear, art, metallic=0.85, rough=0.36, under=(0.27, 0.26, 0.24), under_metal=0.6, under_rough=0.6, edge=0.85, scratch=0.45)
keys = Surface('keys', (0.62, 0.61, 0.58), wear, {'top': art['top']}, metallic=0.9, rough=0.30, under=(0.42, 0.36, 0.25), under_rough=0.42, edge=0.8, scratch=0.9)
dark = Surface('dark', (0.018, 0.019, 0.022), wear, {}, rough=0.58, under=(0.10, 0.10, 0.10), under_metal=0.0, under_rough=0.5, edge=0.7, scratch=0.7)
orange = Surface('orange', (0.80, 0.20, 0.022), wear, {'top': art['top']}, rough=0.42, under=(0.86, 0.46, 0.20), under_metal=0.0, under_rough=0.6, edge=0.8, scratch=0.6)
red = Surface('red', (0.50, 0.022, 0.016), wear, {'top': art['top']}, rough=0.42, under=(0.70, 0.22, 0.16), under_metal=0.0, under_rough=0.6, edge=0.8, scratch=0.6)
surfaces = [blue, silver, keys, dark, orange, red]
B, S, K, D, O, R = (s.mat for s in surfaces)

W, H, DEPTH = 13.4, 9.0, 3.2
DOOR = dict(x=1.11, y=-0.80, w=10.54, h=6.76)
CASSETTE = (1.11, -0.80, 0.48)
HUB_Y, HUBS = -0.60, (1.11 - 2.125, 1.11 + 2.125)


def shell(name, material):
    return block(name, (W, H, DEPTH), (0, 0, 0), material, corner=0.42, edge=0.2, segments=5)


# ---- Housing: blue below, silver cap above, a dark gap between them
lower = cut(shell('lower', B), block('t', (20, 10, 10), (0, 2.64 - 5, 0), D), keep=True)
cap = cut(shell('cap', S), block('t', (20, 10, 10), (0, 2.70 + 5, 0), D), keep=True)
core = block('core', (W - 0.3, 0.4, DEPTH - 0.3), (0, 2.67, 0), D, corner=0.1)

cut(lower,
    block('t', (DOOR['w'] + 0.1, DOOR['h'] + 0.12 + 1, 1.4), (DOOR['x'], DOOR['y'] + 0.5, 1.06 + 0.7), B, corner=0.2),  # place of the door
    block('t', (10.3, 6.64, 1.5), (CASSETTE[0], CASSETTE[1], 0.5), D, corner=0.15),  # room for the cassette
    cylinder('t', 0.62, 0.24, (-5.45, 0.60, 1.6), D),  # side button
    block('t', (0.95, 2.1, 0.3), (6.7, -1.75, 0), D, corner=0.12, axis='x'),  # tape switch
    cylinder('t', 0.56, 0.3, (6.7, 1.75, 0), D, 'x'),  # battery light
    cylinder('t', 0.30, 1.0, (-6.7, 1.05, 0), D, 'x'),  # headphones
    cylinder('t', 0.22, 1.0, (-6.7, -1.25, 0), D, 'x'))  # power supply
cut(cap,
    block('t', (8.5, 1.62, 0.5), (-2.05, 4.5, 0), D, corner=0.2, axis='y'),
    block('t', (2.1, 1.3, 1.2), (3.35, 4.5, 0), D, corner=0.12, axis='y'),
    block('t', (1.5, 1.62, 0.5), (5.4, 4.5, 0), D, corner=0.2, axis='y'))
for part in (lower, cap):
    soften(part, 0.025, 2, 38)

rings = [cylinder('ring', r + 0.13, 0.10, (-6.7, y, 0), K, 'x', 0.03) for r, y in ((0.30, 1.05), (0.22, -1.25))]
for ring, (r, y) in zip(rings, ((0.30, 1.05), (0.22, -1.25))):
    cut(ring, cylinder('t', r, 1, (-6.7, y, 0), D, 'x'))
battery = block('battery', (7.6, 2.3, 0.10), (0, -2.85, -1.62), B, corner=0.2, edge=0.03)
ribs = [block('rib', (1.7, 0.07, 0.1), (0, -2.75 + i * 0.17, -1.68), B, edge=0.02) for i in range(3)]
plate = block('plate', (6.4, 2.6, 0.05), (0, 0.55, -1.61), K, corner=0.18, edge=0.015)
screws = [screw((x, y, -1.60), '-z', K, D) for x in (-6.0, 6.0) for y in (-3.8, 1.9)]
screws += [screw((sx * 6.7, y, 0.95), axis, K, D, 0.15) for sx, axis in ((1, 'x'), (-1, '-x')) for y in (-3.9,)]
screws.append(screw((6.27, 3.42, 1.6), 'z', K, D, 0.17))
spindles = []
for x in HUBS:
    spindles.append(cylinder('spindle', 0.27, 1.2, (x, HUB_Y, 0.42), D, edge=0.06, steps=24))
    for i in range(3):
        a = math.radians(120 * i + 90)
        fin = block('fin', (0.13, 0.13, 1.0), (x + math.cos(a) * 0.3, HUB_Y + math.sin(a) * 0.3, 0.42), D)
        spindles.append(fin)
bezel = cylinder('bezel', 0.60, 0.14, (6.74, 1.75, 0), K, 'x', 0.04)
cut(bezel, cylinder('t', 0.44, 1, (6.74, 1.75, 0), D, 'x'))
body = join('body', lower, cap, core, *rings, battery, *ribs, plate, *screws, *spindles, bezel)

# ---- Door with window
door = block('door', (DOOR['w'], DOOR['h'], 0.50), (DOOR['x'], DOOR['y'], 1.34), B, corner=0.2, edge=0.05)
WINDOW = dict(x=1.11, y=-0.24, w=7.5, h=3.5)
cut(door,
    block('t', (WINDOW['w'], WINDOW['h'], 2), (WINDOW['x'], WINDOW['y'], 1.3), D, corner=0.28),
    block('t', (WINDOW['w'] + 0.3, WINDOW['h'] + 0.3, 0.1), (WINDOW['x'], WINDOW['y'], 1.6), D, corner=0.38))
soften(door, 0.025, 2, 38)
glass = block('glass', (WINDOW['w'] + 0.26, WINDOW['h'] + 0.26, 0.05), (WINDOW['x'], WINDOW['y'], 1.565), plain('glass', (0.9, 0.95, 1), rough=0.05, alpha=0.12), corner=0.36)

# ---- Controls
KEY_Y = 4.58


def key(name, x, width, material):
    k = block(name, (width, 1.3, 0.9), (x, KEY_Y, 0), material, corner=0.10, edge=0.07, axis='y')
    # A shallow hollow for the finger
    cut(k, cylinder('t', 6.0, 3, (x, KEY_Y + 0.45 + 5.955, 0), material, 'x', steps=256))
    return k


KEYS = (-5.35, -3.60, -1.85, -0.35, 1.25, 5.40)
controls = [key(f'btn_{name}', x, width, material) for name, x, width, material in zip(
    ('rew', 'play', 'ff', 'stop', 'eject', 'off'), KEYS, (1.44, 1.88, 1.44, 1.38, 1.62, 1.24), (K, O, K, K, K, R))]
ridges = 44
outline = [(math.cos(math.pi * i / ridges) * (0.86 if i % 2 else 0.80), math.sin(math.pi * i / ridges) * (0.86 if i % 2 else 0.80)) for i in range(ridges * 2)]
wheel = prism('wheel', outline, 0.95, (3.35, 3.98, 0), D, edge=0.02, segments=1)
mark = block('mark', (0.11, 0.12, 0.97), (3.35, 3.98 + 0.83, 0), O, edge=0.01)
volume = join('volume', wheel, mark)
flip = cylinder('btn_flip', 0.50, 0.5, (-5.45, 0.60, 1.62), K, edge=0.07)
cut(flip, cylinder('t', 0.36, 0.04, (-5.45, 0.60, 1.87), K))
soften(flip, 0.015, 1, 40)
thumb = block('thumb', (0.74, 0.86, 0.5), (6.72, -2.25, 0), K, corner=0.05, edge=0.05, axis='x')
cut(thumb, *[block('t', (0.6, 0.07, 0.12), (6.97, -2.25 + dy, 0), D, axis='x') for dy in (-0.24, -0.08, 0.08, 0.24)])
slider = join('slider', thumb)
baked = [body, door, *controls, volume, flip, slider]

# ---- Cassette, light: simple materials, the program changes them
lamp = cylinder('lamp', 0.40, 0.16, (6.76, 1.75, 0), plain('lamp', (0.6, 0.02, 0.015), rough=0.2), 'x', 0.07)
shell_mat, hub_mat, pack_mat = plain('tape_shell', (0.10, 0.105, 0.115), rough=0.38), plain('tape_hub', (0.80, 0.78, 0.72), rough=0.45), plain('tape_pack', (0.055, 0.028, 0.018), rough=0.32)
cx, cy, cz = CASSETTE
tape = block('cassette', (10.04, 6.35, 0.9), CASSETTE, shell_mat, corner=0.3, edge=0.06)
cut(tape, block('t', (9.3, 4.6, 0.5), (cx, cy + 0.45, cz + 0.45), shell_mat, corner=0.25))
nose = block('nose', (6.7, 1.35, 1.1), (cx, cy - 2.42, cz), shell_mat, corner=0.12, edge=0.05)
holes = lambda: [cylinder('t', r, 3, (cx + x, cy - 3.175 + y, cz), shell_mat, steps=24) for x, y, r in ((-2.4, 0.95, 0.2), (2.4, 0.95, 0.2), (-1.3, 0.5, 0.25), (1.3, 0.5, 0.25))]
cut(nose, *holes())
cut(tape, *holes(), *[cylinder('t', 0.46, 3, (x, HUB_Y, cz), shell_mat, steps=32) for x in HUBS])
tape = join('cassette', tape, nose)
packs, hubs = [], []
for side, x in zip('lr', HUBS):
    pack = cylinder(f'pack_{side}', 1.0, 0.14, (x, HUB_Y, cz + 0.29), pack_mat, edge=0.02, steps=96)
    cut(pack, cylinder('t', 0.45, 1, (x, HUB_Y, cz + 0.29), pack_mat, steps=48))
    ring = cylinder('ring', 0.70, 0.22, (x, HUB_Y, cz + 0.33), hub_mat, edge=0.03)
    cut(ring, cylinder('t', 0.46, 1, (x, HUB_Y, cz + 0.33), hub_mat))
    teeth = []
    for i in range(6):
        a = math.radians(60 * i)
        tooth = block('tooth', (0.13, 0.11, 0.2), (0, 0, 0), hub_mat, edge=0.015)
        tooth.data.transform(Matrix.Translation(Vector((x, HUB_Y, cz + 0.33))) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation(Vector((0.42, 0, 0))))
        teeth.append(tooth)
    hub = join(f'hub_{side}', ring, *teeth)
    pivot(pack, (x, HUB_Y, cz + 0.29))
    pivot(hub, (x, HUB_Y, cz + 0.33))
    packs.append(pack)
    hubs.append(hub)

# ---- Origins, so that the program can move the parts
for k, x in zip(controls, KEYS):
    pivot(k, (x, KEY_Y, 0))
pivot(volume, (3.35, 3.98, 0))
pivot(flip, (-5.45, 0.60, 1.62))
pivot(slider, (6.72, -2.25, 0))
pivot(lamp, (6.76, 1.75, 0))
HINGE = (DOOR['x'], DOOR['y'] - DOOR['h'] / 2 + 0.1, 1.15)
pivot(door, HINGE)
pivot(glass, HINGE)
pivot(tape, CASSETTE)
everything = [*baked, glass, lamp, tape, *packs, *hubs]
finish(everything)

inside = [glass, lamp, tape, *packs, *hubs]
bake(baked, surfaces, SIZE, hidden=inside)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'blue-silver.glb'))
if os.environ.get('BLEND'):
    bpy.ops.wm.save_as_mainfile(filepath=os.environ['BLEND'])
