"""Cassette, case and paper inlay, shared by the table and all players.
Run: python models/cassette/build.py [picture size]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *  # noqa: E402,F403

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
reset()
wear = scratches()

# ---- Cassette, lying in front of you, centre in the origin
# Almost white: the program tints it in the colour of each cassette.
def plastic(name, **relief):
    return Surface(name, (0.80, 0.80, 0.80), wear, {}, rough=0.50, under=(0.98, 0.98, 0.98), under_metal=0, under_rough=0.42, edge=0.5, scratch=0.5, **relief)


surface = plastic('tape_shell', grid=2.4)  # waffle pattern
grained = plastic('tape_grain', grain=1.6)  # rough like leather
frosted = plastic('tape_frost', grain=1.6, grain_scale=42, grid=4.5, raised_only=0.5)  # like ground glass, waffle only around the holes
P = surface.mat
W, H, T = 10.04, 6.38, 0.87
HUB_Y, HUBS = 0.2, (-2.125, 2.125)

shell = block('tape_shell', (W, H, T), (0, 0, 0), P, corner=0.28, edge=0.05, segments=2, steps=6)
nose = prism('nose', [(-3.55, -3.19), (3.55, -3.19), (3.15, -1.72), (-3.15, -1.72)], 1.2, (0, 0, 0), P, edge=0.05, segments=2)


def through(*more):
    """Openings that go through both parts."""
    return [
        *[cylinder('t', r, 3, (x, -3.19 + y, 0), P, steps=16) for x, y, r in ((-2.42, 0.98, 0.21), (2.42, 0.98, 0.21), (-1.32, 0.52, 0.26), (1.32, 0.52, 0.26))],
        # Openings for the tape heads along the lower edge
        *[block('t', (w, 0.62, 0.52), (x, -3.19, 0), P) for x, w in ((0, 1.75), (-2.15, 1.05), (2.15, 1.05), (-3.95, 0.75), (3.95, 0.75))],
        *more,
    ]


cut(nose, block('t', (6.0, 0.9, 0.72), (0, -2.55, 0), P), *through())
frame = cut(block('t', (W + 0.4, H + 0.4, 0.028), (0, 0, 0), P), block('t', (W - 0.07, H - 0.07, 1), (0, 0, 0), P, corner=0.25, steps=6))
cut(shell,
    *[block('t', (9.14, 4.42, 0.06), (0, 0.79, s * T / 2), P, corner=0.22, steps=6) for s in (-1, 1)],  # recess for the label
    *[cylinder('t', 0.52, 3, (x, HUB_Y, 0), P, steps=36) for x in HUBS],
    block('t', (2.35, 1.12, 3), (0, HUB_Y, 0), P, corner=0.16, steps=5),  # window
    *[block('t', (0.62, 0.24, 0.46), (x, 3.19, 0.0), P) for x in (-4.1, 4.1)],  # record tabs
    *through())
for part in (shell, nose):
    soften(part, 0.018, 1, 38)
# Too small or too deep inside for anyone to see their edges, so these stay sharp
cut(shell,
    block('t', (9.56, 5.1, 0.62), (0, 0.22, 0), P, corner=0.2, steps=3),  # hollow inside
    block('t', (9.16, 0.75, 0.62), (0, -2.6, 0), P),
    *[block('t', (0.06, 0.9, 0.05), (s * (4.9 - i * 0.11), -1.75, T / 2), P) for s in (-1, 1) for i in range(5)],  # grip
    frame)
shell = join('tape_shell', shell, nose)

# Smooth dark panel around reels and window, with a scale below the window
smooth = plain('tape_pill', (0.012, 0.012, 0.014), rough=0.32)
pills = []
for s in (-1, 1):
    pill = block('pill', (6.35, 1.66, 0.075), (0, HUB_Y, s * 0.40), smooth, corner=0.80, edge=0.02, segments=1)
    cut(pill, *[cylinder('t', 0.52, 3, (x, HUB_Y, 0), smooth, steps=36) for x in HUBS], block('t', (2.35, 0.92, 3), (0, HUB_Y + 0.1, 0), smooth, corner=0.06, steps=3),
        *[block('t', (0.03, 0.16 if i % 4 else 0.24, 0.05), (-0.96 + i * 0.16, HUB_Y - 0.50, s * 0.4375), smooth) for i in range(13)])
    pills.append(pill)
pill = join('tape_pill', *pills)

metal, hub_mat, pack_mat = plain('tape_metal', (0.62, 0.60, 0.56), 1.0, 0.35), plain('tape_hub', (0.80, 0.78, 0.72), rough=0.42), plain('tape_pack', (0.055, 0.028, 0.018), rough=0.30)
dark = plain('tape_dark', (0.03, 0.03, 0.03), rough=0.7)
screws = [screw((x, y, T / 2 - 0.02), 'z', metal, dark, 0.15, 18, 1) for x, y in ((-4.72, 2.88), (4.72, 2.88), (-4.72, -2.88), (4.72, -2.88))]
screws.append(screw((0, -2.05, 0.6 - 0.02), 'z', metal, dark, 0.15, 18, 1))
screws = join('tape_screws', *screws)
panes = join('tape_window', *[block('pane', (2.33, 1.10, 0.04), (0, HUB_Y, s * 0.36), plain('clear_window', (0.9, 0.95, 1), rough=0.05, alpha=0.2), corner=0.15, steps=5) for s in (-1, 1)])

# Inside: rollers and pressure pad, seen through clear shells and openings. The rollers are
# narrower than the tape. The tape itself is made in the program, because it follows the reels.
rollers = join('tape_rollers', *[cylinder('roller', 0.30, 0.36, (x, -2.5, 0), hub_mat, edge=0.03, steps=24, segments=1) for x in (-4.15, 4.15)])
pad = join('tape_pad', block('spring', (1.5, 0.03, 0.34), (0, -2.62, 0), plain('tape_copper', (0.72, 0.38, 0.16), 1.0, 0.3)), block('felt', (0.42, 0.13, 0.30), (0, -2.72, 0), plain('tape_felt', (0.60, 0.50, 0.34), rough=1.0)))

packs, hubs = [], []
for side, x in zip('lr', HUBS):
    pack = cylinder(f'pack_{side}', 1.0, 0.38, (x, HUB_Y, 0), pack_mat, edge=0.015, steps=72, segments=1)
    cut(pack, cylinder('t', 0.55, 1, (x, HUB_Y, 0), pack_mat, steps=40))
    ring = cylinder('ring', 0.74, 0.58, (x, HUB_Y, 0), hub_mat, edge=0.025, steps=40, segments=1)
    cut(ring, cylinder('t', 0.45, 1, (x, HUB_Y, 0), hub_mat, steps=40))
    teeth = []
    for i in range(6):
        tooth = block('tooth', (0.14, 0.11, 0.52), (0, 0, 0), hub_mat, edge=0.015, segments=1)
        tooth.data.transform(Matrix.Translation(Vector((x, HUB_Y, 0))) @ Matrix.Rotation(math.radians(60 * i), 4, 'Z') @ Matrix.Translation(Vector((0.41, 0, 0))))
        teeth.append(tooth)
    hub = join(f'hub_{side}', ring, *teeth)
    for o in (pack, hub):
        pivot(o, (x, HUB_Y, 0))
    packs.append(pack)
    hubs.append(hub)

# ---- Case, standing upright, hinge on the left
CW, CH, CD, WALL = 7.0, 10.9, 1.7, 0.11
clear = plain('clear_case', (0.9, 0.95, 1), rough=0.08, alpha=0.2)
back = block('case_base', (CW, CH, WALL), (0, 0, -CD / 2 + WALL / 2), clear, corner=0.12, edge=0.045, segments=2, steps=5)
walls = [
    block('w', (WALL, CH - 0.05, CD - 0.26), (CW / 2 - WALL / 2, 0, -0.06), clear, edge=0.045, segments=2),
    *[block('w', (CW - 0.5, WALL, CD - 0.26), (0.2, s * (CH / 2 - WALL / 2), -0.06), clear, edge=0.045, segments=2) for s in (-1, 1)],
    # Two posts that keep the reels from turning
    # (the cassette stands with its open edge at the hinge)
    *[block('p', (0.62, 0.16, 0.95), (HUB_Y, y, -0.33), clear, edge=0.045, segments=2) for y in HUBS], *[block('p', (0.16, 0.62, 0.95), (HUB_Y, y, -0.33), clear, edge=0.045, segments=2) for y in HUBS],
    *[cylinder('h', 0.16, 0.1, (-CW / 2 + 0.3, s * (CH / 2 - 0.03), -0.5), clear, 'y', 0.02, 16, 1) for s in (-1, 1)],  # hinge pins
]
base = join('case_base', back, *walls)
front = block('case_lid', (CW, CH, WALL), (0, 0, CD / 2 - WALL / 2), clear, corner=0.12, edge=0.055, segments=2, steps=5)
cut(front, cylinder('t', 0.55, 1, (CW / 2 + 0.33, 0, CD / 2), clear, steps=36))  # notch for the thumb
soften(front, 0.02, 1, 50)
# The lid is a pocket: spine, slanted side walls and a lip behind the open edge
# of the cassette. Inlay and cassette sit in it and swing along.
side = [(-0.68, -3.40), (0.74, -3.40), (0.74, 1.4), (0.55, 1.4), (-0.20, -1.55), (-0.68, -1.55)]
lid = join('case_lid', front,
           block('w', (WALL, CH - 0.05, CD - 0.1), (-CW / 2 + WALL / 2, 0, 0), clear, edge=0.045, segments=2),
           *[prism('s', [(x, -z) for z, x in side], 0.07, (0, s * (CH / 2 - 0.17), 0), clear, 'y', edge=0.022, segments=2) for s in (-1, 1)],
           block('lip', (1.75, CH - 0.4, 0.035), (-2.50, 0, -0.722), clear, corner=0.1, steps=4),
           *[block('tab', (0.5, 0.5, 0.05), (CW / 2 - 0.5, s * (CH / 2 - 0.55), CD / 2 - 0.32), clear, corner=0.1, steps=4) for s in (-1, 1)])

# ---- Inlay: flap at the back, spine, front. Outside printed, inside plain paper
# The front is centred in the case.
# It lies close to the clear walls, like paper that fits.
CARD_H, FRONT, SPINE, FLAP = 10.44, 6.74, 1.27, 1.64


def fold(offset):
    x0, zb, zf = -FRONT / 2 + offset, -0.695 + offset, 0.728 - offset
    r = 0.07
    def bend(cx, cz, a0, a1):
        return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / 5)) * r, cz + math.sin(math.radians(a0 + (a1 - a0) * i / 5)) * r) for i in range(6)]
    return [(x0 + FLAP, zb), *bend(x0 + r, zb + r, 270, 180), *bend(x0 + r, zf - r, 180, 90), (x0 + FRONT, zf)]


card = sheet('case_card', fold(0), CARD_H, plain('card_print', (0.8, 0.8, 0.8), rough=0.6))
paper = sheet('case_paper', fold(0.02)[::-1], CARD_H, plain('card_paper', (0.78, 0.75, 0.68), rough=0.9))
HINGE = (-CW / 2, 0, -0.1)
for o in (lid, card, paper):
    pivot(o, HINGE)

rest = [screws, pill, panes, rollers, pad, *packs, *hubs, base, lid, card, paper]
finish([shell, *rest], smooth=46)  # tiny edges need no more than one segment then
bake([shell], [surface], SIZE, hidden=rest, name='tape_shell')
# The same shape again with the other surfaces, only the materials are used
for other, size in ((grained, SIZE), (frosted, SIZE)):
    twin = shell.copy()
    twin.data = shell.data.copy()
    twin.name = twin.data.name = other.mat.name
    bpy.context.collection.objects.link(twin)
    twin.data.materials.clear()
    twin.data.materials.append(other.mat)
    bake([twin], [other], size, hidden=[*rest, shell], name=twin.name, unwrap=False)
    if other is frosted:  # see-through shells only use the relief
        nodes = twin.data.materials[0].node_tree
        for link in [l for l in nodes.links if l.from_node.type == 'TEX_IMAGE' and 'normal' not in l.from_node.image.name]:
            nodes.links.remove(link)
    rest.append(twin)
export(os.path.join(HERE, '..', '..', 'src', 'scene', 'models', 'cassette.glb'), normal=95)  # waffle and grain hide the compression
