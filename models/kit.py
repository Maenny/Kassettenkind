"""Building blocks for all Kassettenkind models.

Everything is described in the coordinates of the program (three.js): 1 unit is
1 cm, x points right, y up, z towards the viewer. Blender uses z as up, so the
shapes are turned once when they are finished.
"""
import math
import os
import tempfile

import bpy  # first: it brings bmesh and mathutils along
import bmesh
import numpy as np
from mathutils import Matrix, Vector

from pack import pack

TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    return scene


# ---- Shapes -------------------------------------------------------------------

def _object(name, bm, material):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material:
        mesh.materials.append(material)
    return obj


def apply(obj):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def soften(obj, width, segments=3, angle=35):
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = width, segments, 'ANGLE', math.radians(angle)
    m.use_clamp_overlap = True
    m.harden_normals = False
    apply(obj)
    return obj


AXES = {
    'z': Matrix.Identity(3),
    'y': Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))),  # outline lies in x/z, height is y
    'x': Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0))),  # outline lies in z/y, height is x
}


def prism(name, points, depth, at, material, axis='z', edge=0.0, segments=3):
    """Pulls an outline to a solid. `at` is the centre."""
    bm = bmesh.new()
    turn = AXES[axis]
    rings = [[bm.verts.new(turn @ Vector((x, y, s * depth / 2)) + Vector(at)) for x, y in points] for s in (-1, 1)]
    bm.faces.new(rings[0])
    bm.faces.new(rings[1])
    n = len(points)
    for i in range(n):
        bm.faces.new((rings[0][i], rings[0][(i + 1) % n], rings[1][(i + 1) % n], rings[1][i]))
    obj = _object(name, bm, material)
    return soften(obj, edge, segments, 40) if edge else obj


def loft(name, rings, material):
    """A solid from outlines on top of each other. Each ring is (points, z), all with the same number of points."""
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for x, y in points] for points, z in rings]
    n = len(rows[0])
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return _object(name, bm, material)


def rounded(w, h, r, steps=8):
    out = []
    for cx, cy, start in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(steps + 1):
            a = math.radians(start + 90 * i / steps)
            out.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return out


def circle(r, steps=48):
    return [(math.cos(2 * math.pi * i / steps) * r, math.sin(2 * math.pi * i / steps) * r) for i in range(steps)]


def block(name, size, at, material, corner=0.0, edge=0.0, axis='z', segments=3, steps=8):
    """A box. `size` is width, height and depth seen along `axis`. `steps` round a corner, `segments` an edge."""
    w, h, d = size
    points = rounded(w, h, corner, steps) if corner else [(w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2), (w / 2, -h / 2)]
    return prism(name, points, d, at, material, axis, edge, segments)


def cylinder(name, r, depth, at, material, axis='z', edge=0.0, steps=48, segments=3):
    return prism(name, circle(r, steps), depth, at, material, axis, edge, segments)


def cut(obj, *tools, keep=False):
    """Cuts the tools out of the object, or keeps only what they share. New faces take the tool's material."""
    for tool in tools:
        m = obj.modifiers.new('cut', 'BOOLEAN')
        m.operation = 'INTERSECT' if keep else 'DIFFERENCE'
        m.object, m.solver, m.material_mode = tool, 'EXACT', 'TRANSFER'
        apply(obj)
        bpy.data.objects.remove(tool)
    return obj


def join(name, *objs):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


def copy(obj, move):
    new = obj.copy()
    new.data = obj.data.copy()
    new.data.transform(Matrix.Translation(Vector(move)))
    bpy.context.collection.objects.link(new)
    return new


def screw(at, axis, material, dark, r=0.2, steps=24, segments=3):
    """Cross-head screw. `axis` may start with '-' if it looks the other way."""
    sign, ax = (-1, axis[1]) if axis[0] == '-' else (1, axis)
    head = cylinder('screw', r, 0.08, at, material, ax, 0.02, steps, segments)
    out = [c + (0.04 * sign if a == ax else 0) for a, c in zip('xyz', at)]
    for size in ((r * 1.3, r * 0.26, 0.08), (r * 0.26, r * 1.3, 0.08)):
        cut(head, block('t', size, out, dark, axis=ax))
    return head


def pivot(obj, at):
    """Moves the origin, around which the program turns or pushes the part."""
    obj.data.transform(Matrix.Translation(-Vector(at)))
    obj.location = Vector(at)


def finish(objs, smooth=32):
    """Turns everything to Blender's axes and smooths curved faces. From 45 degrees on, an edge with a
    single segment is shaded round as well."""
    for o in objs:
        o.location = TO_BLENDER @ o.location
        if o.type != 'MESH':
            continue
        o.data.transform(TO_BLENDER)
        o.data.shade_smooth()
        o.data.set_sharp_from_angle(angle=math.radians(smooth))
        # Large flat faces keep their own direction and only the bevels bend the light.
        # Otherwise every cut-out tilts the shading of the surface around it.
        m = o.modifiers.new('normals', 'WEIGHTED_NORMAL')
        m.mode, m.weight, m.keep_sharp, m.thresh = 'FACE_AREA', 100, True, 0.01
        apply(o)
    bpy.context.view_layer.update()


def anchor(name, at, turn=0):
    """A marked place that the program looks up, for example where the cassette lies."""
    e = bpy.data.objects.new(name, None)
    e.location = Vector(at)
    e.rotation_euler = (0, -math.radians(turn), 0)  # around the program's z axis
    bpy.context.collection.objects.link(e)
    return e


def tube(name, points, r, material, steps=8):
    """Wire or belt along smooth points."""
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = '3D', r, 2, steps
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for bp, p in zip(spline.bezier_points, points):
        bp.co = Vector(p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    tmp = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(tmp)
    mesh = bpy.data.meshes.new_from_object(tmp)
    bpy.data.objects.remove(tmp)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.clear()
    mesh.materials.append(material)
    while mesh.uv_layers:  # curves bring their own, which would shift all pictures
        mesh.uv_layers.remove(mesh.uv_layers[0])
    return obj


def lettering(name, text, font, width, height, at, material, turn=0, depth=0.06, bevel=0.018):
    """Raised letters. `font` is a web font from node_modules, `width` and `height` the size of the whole word."""
    from fontTools.ttLib import TTFont
    ttf = os.path.join(tempfile.gettempdir(), f'kk_{name}.ttf')
    f = TTFont(font)
    f.flavor = None
    f.save(ttf)
    curve = bpy.data.curves.new(name, 'FONT')
    curve.font = bpy.data.fonts.load(ttf)
    curve.body, curve.extrude, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = text, depth / 2, bevel, 3, 5
    curve.offset = -bevel * 0.8  # otherwise the rounding makes the letters fatter
    o = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    lo = Vector([min(v.co[i] for v in mesh.vertices) for i in range(3)])
    hi = Vector([max(v.co[i] for v in mesh.vertices) for i in range(3)])
    mesh.transform(Matrix.Translation(-(lo + hi) / 2))
    mesh.transform(Matrix.Diagonal((width / (hi.x - lo.x), height / (hi.y - lo.y), 1, 1)))
    mesh.transform(Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
    while mesh.uv_layers:  # its own ones would get in the way when baking
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.materials.clear()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def gear(name, r, teeth, depth, at, material, tooth=0.09):
    points = []
    for i in range(teeth):
        for k, rr in ((0.0, r - tooth), (0.28, r - tooth), (0.42, r), (0.78, r)):
            a = 2 * math.pi * (i + k) / teeth
            points.append((math.cos(a) * rr, math.sin(a) * rr))
    return prism(name, points, depth, at, material)


def band(name, points, width, depth, z, material):
    """A flat strip that follows a line with mitred corners, for example a light guide."""
    out = []
    pts = [Vector(p) for p in points]
    for i, p in enumerate(pts):
        a = (p - pts[i - 1]).normalized() if i else (pts[1] - p).normalized()
        b = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else a
        n = Vector((-(a + b).y, (a + b).x)).normalized()
        k = width / 2 / max(0.3, n.dot(Vector((-a.y, a.x))))
        out.append((p + n * k, p - n * k))
    bm = bmesh.new()
    verts = [[bm.verts.new((q.x, q.y, z + s * depth / 2)) for q in pair for s in (-1, 1)] for pair in out]
    for v, w in zip(verts, verts[1:]):  # left back, left front, right back, right front
        for f in ((v[1], v[3], w[3], w[1]), (v[0], w[0], w[2], v[2]), (v[0], v[1], w[1], w[0]), (v[2], w[2], w[3], v[3])):
            bm.faces.new(f)
    for v in (verts[0], verts[-1]):
        bm.faces.new((v[0], v[2], v[3], v[1]))
    return _object(name, bm, material)


def round_path(points, r, steps=7):
    """Rounds the inner corners of a line."""
    pts = [Vector(p) for p in points]
    out = [pts[0]]
    for a, p, b in zip(pts, pts[1:], pts[2:]):
        u, v = (a - p).normalized(), (b - p).normalized()
        cut_ = min(r, (a - p).length / 2.01, (b - p).length / 2.01)
        s, e = p + u * cut_, p + v * cut_
        out += [(1 - t) ** 2 * s + 2 * (1 - t) * t * p + t ** 2 * e for t in (i / steps for i in range(steps + 1))]
    return [tuple(q) for q in (*out, pts[-1])]


def sheet(name, path, height, material):
    """Folded paper: a line in x/z pulled up along y. The picture runs once along the line."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('uv')
    lengths = [0.0]
    for a, b in zip(path, path[1:]):
        lengths.append(lengths[-1] + math.dist(a, b))
    rows = [[bm.verts.new((x, y, z)) for x, z in path] for y in (-height / 2, height / 2)]
    for i in range(len(path) - 1):
        f = bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
        for loop, (u, v) in zip(f.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
            loop[uv].uv = (lengths[u] / lengths[-1], v)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def decal(name, image, width, height, at, wear=None):
    """Lettering on a transparent part: a thin sheet with a see-through picture."""
    w, h = image.size
    px = np.empty(w * h * 4, 'f4')
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    if wear:
        ws = wear.size[0]
        worn = np.empty(ws * ws * 4, 'f4')
        wear.pixels.foreach_get(worn)
        worn = worn.reshape(ws, ws, 4)
        yy, xx = np.mgrid[0:h, 0:w]
        s = worn[(yy * ws // (h + 1)) % ws, (xx * ws // (w + 1)) % ws]
        px[..., 3] *= 1 - np.clip((s[..., 0] * (0.3 + s[..., 1]) - 0.35) * 3, 0, 0.8)
        px[..., 3] *= 1 - np.clip((s[..., 2] * (s[..., 1] + 0.1) - 0.66) * 14, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = os.path.join(tempfile.gettempdir(), f'kk_{name}.png'), 'PNG'
    img.save()
    m = plain(name, (1, 1, 1), rough=0.45)
    t = m.node_tree
    tex = t.nodes.new('ShaderNodeTexImage')
    tex.image = img
    t.links.new(tex.outputs['Color'], t.nodes['Principled BSDF'].inputs['Base Color'])
    t.links.new(tex.outputs['Alpha'], t.nodes['Principled BSDF'].inputs['Alpha'])
    obj = sheet(name, [(-width / 2, 0), (width / 2, 0)], height, m)
    obj.data.transform(Matrix.Translation(Vector(at)))
    return obj


# ---- Worn surfaces --------------------------------------------------------------

def scratches(size=2048, seed=4):
    """Tileable picture: red are fine scratches, green soft stains, blue rough patches."""
    rng = np.random.default_rng(seed)
    from PIL import Image, ImageDraw, ImageFilter
    lines = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(lines)
    for _ in range(520):
        x, y = rng.random(2) * size
        a = rng.normal(0.5, 0.9) + (math.pi / 2 if rng.random() < 0.3 else 0)
        length = rng.exponential(0.035) * size + 14
        bend = rng.normal(0, 0.25)
        shade, width = int(60 + rng.random() ** 2 * 195), 1 if rng.random() < 0.86 else 2
        pts = [(x + math.cos(a + bend * t) * length * t, y + math.sin(a + bend * t) * length * t) for t in np.linspace(0, 1, 9)]
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                d.line([(px + ox, py + oy) for px, py in pts], fill=shade, width=width)

    def cloud(octaves, start):
        total = np.zeros((size, size))
        for o in range(octaves):
            n = start * 2 ** o
            g = Image.fromarray((np.pad(rng.random((n, n)), 2, mode='wrap') * 255).astype('uint8'))
            k = size / n
            g = g.resize((int((n + 4) * k), int((n + 4) * k)), Image.BICUBIC)
            total += np.asarray(g, float)[int(2 * k):int(2 * k) + size, int(2 * k):int(2 * k) + size] / 255 * 0.55 ** o
        total -= total.min()
        return total / total.max()

    rgb = np.zeros((size, size, 4), 'f4')
    rgb[..., 0] = np.asarray(lines.filter(ImageFilter.GaussianBlur(0.5)), float) / 255
    rgb[..., 1] = cloud(5, 4)
    rgb[..., 2] = cloud(5, 24)
    rgb[..., 3] = 1
    img = bpy.data.images.new('wear', size, size, float_buffer=True, is_data=True)
    img.pixels.foreach_set(rgb.ravel())
    return img


class Surface:
    """A painted or plastic surface with worn edges, scratches and lettering."""

    def __init__(self, name, color, wear, prints, metallic=0.0, rough=0.45, under=(0.62, 0.62, 0.60), under_metal=1.0, under_rough=0.35,
                 edge=1.0, scratch=1.0, grain=0.0, grid=0.0,
                 grain_scale=16, raised_only=0.0, brush=0.0):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = t = self.mat.node_tree
        t.nodes.clear()
        geo = t.nodes.new('ShaderNodeNewGeometry')
        pos, normal = geo.outputs['Position'], geo.outputs['True Normal']

        scaled = self.vector('SCALE', pos, scale=1 / 9)
        tex = t.nodes.new('ShaderNodeTexImage')
        tex.image, tex.projection, tex.projection_blend = wear, 'BOX', 0.15
        t.links.new(scaled, tex.inputs['Vector'])
        sep = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(tex.outputs['Color'], sep.inputs['Color'])
        lines, stains, patches = sep.outputs

        # Edges are where a rounded normal differs from the real one.
        bevel = t.nodes.new('ShaderNodeBevel')
        bevel.samples = 8
        bevel.inputs['Radius'].default_value = 0.13
        bend = self.math('SUBTRACT', 1.0, self.vector('DOT_PRODUCT', bevel.outputs[0], normal, out='Value'))
        rough_edge = self.math('MULTIPLY', bend, self.math('MULTIPLY_ADD', patches, 2.6, -0.55))
        worn_edge = self.ramp(rough_edge, 0.035, 0.085, edge)
        deep = self.ramp(self.math('MULTIPLY', lines, self.math('MULTIPLY_ADD', stains, 1.3, 0.1)), 0.42, 0.62, 0.8 * scratch)
        chips = self.ramp(self.math('MULTIPLY', patches, self.math('ADD', stains, 0.12)), 0.70, 0.74, 0.8 * scratch)
        bare = self.math('MAXIMUM', worn_edge, self.math('MAXIMUM', deep, chips))

        # Lettering is printed on the paint, so it wears off with it.
        base = self.rgb(color)
        shade = self.math('MULTIPLY_ADD', stains, 0.22, 0.87)
        base = self.mix(1.0, base, self.gray(shade), 'MULTIPLY')
        for side, img in prints.items():
            col, alpha = self.lettering(side, img, pos, normal)
            base = self.mix(self.math('MULTIPLY', alpha, 0.94), base, col)
        light = self.ramp(lines, 0.15, 0.6, 0.22 * scratch)
        base = self.mix(light, base, self.rgb((0.75, 0.76, 0.76)))
        self.color = self.mix(bare, base, self.rgb(under))

        r = self.math('ADD', self.math('MULTIPLY_ADD', stains, 0.22, rough - 0.11), self.math('MULTIPLY', lines, 0.14))
        r = self.lerp(bare, r, under_rough)
        m = self.lerp(bare, metallic, under_metal)
        orm = t.nodes.new('ShaderNodeCombineColor')
        orm.inputs[0].default_value = 1
        t.links.new(r, orm.inputs[1])
        t.links.new(m, orm.inputs[2])
        self.orm = orm.outputs[0]

        height = self.math('SUBTRACT', 0.0, self.math('ADD', self.math('MULTIPLY', bare, 0.6), self.math('MULTIPLY', lines, 0.35)))
        if grain:
            noise = t.nodes.new('ShaderNodeTexVoronoi')
            noise.inputs['Scale'].default_value = grain_scale
            t.links.new(pos, noise.inputs['Vector'])
            height = self.math('MULTIPLY_ADD', noise.outputs['Distance'], grain, height)
        if grid:  # fine waffle pattern, as moulded into cassette shells
            axes = t.nodes.new('ShaderNodeSeparateXYZ')
            t.links.new(pos, axes.inputs[0])
            lines_ = [self.ramp(self.math('ABSOLUTE', self.math('SUBTRACT', self.math('FRACT', self.math('MULTIPLY', a, 1 / 0.17)), 0.5)), 0.28, 0.42) for a in (axes.outputs[0], axes.outputs[2])]
            mesh = self.math('MAXIMUM', *lines_)
            if raised_only:  # only where the part is thicker than this
                mesh = self.math('MULTIPLY', mesh, self.math('GREATER_THAN', self.math('ABSOLUTE', axes.outputs[1]), raised_only))
            height = self.math('MULTIPLY_ADD', mesh, -grid, height)
        if brush:  # brushed metal: long fine lines from left to right
            streaks = t.nodes.new('ShaderNodeTexNoise')
            streaks.inputs['Scale'].default_value, streaks.inputs['Detail'].default_value = 1, 3
            stretch = t.nodes.new('ShaderNodeMapping')
            stretch.inputs['Scale'].default_value = (0.35, 45, 45)
            t.links.new(pos, stretch.inputs['Vector'])
            t.links.new(stretch.outputs[0], streaks.inputs['Vector'])
            line = self.math('SUBTRACT', streaks.outputs[0], 0.5)
            height = self.math('MULTIPLY_ADD', line, brush * 1.6, height)
            self.color = self.mix(1.0, self.color, self.gray(self.math('MULTIPLY_ADD', line, brush * 0.9, 0.95)), 'MULTIPLY')
            r = self.math('MULTIPLY_ADD', line, brush * 0.35, r)
            t.links.new(r, orm.inputs[1])
        bump = t.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.55
        bump.inputs['Distance'].default_value = 0.012
        t.links.new(height, bump.inputs['Height'])
        pbr = t.nodes.new('ShaderNodeBsdfPrincipled')
        t.links.new(self.color, pbr.inputs['Base Color'])
        t.links.new(r, pbr.inputs['Roughness'])
        t.links.new(m, pbr.inputs['Metallic'])
        t.links.new(bump.outputs[0], pbr.inputs['Normal'])
        self.surface = pbr.outputs[0]
        self.emit = t.nodes.new('ShaderNodeEmission')
        self.out = t.nodes.new('ShaderNodeOutputMaterial')
        self.target = t.nodes.new('ShaderNodeTexImage')
        self.show('surface')

    # Small helpers for shader nodes
    def _set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.t.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, op, *values):
        n = self.t.nodes.new('ShaderNodeMath')
        n.operation = op
        for s, v in zip(n.inputs, values):
            self._set(s, v)
        return n.outputs[0]

    def vector(self, op, *values, scale=None, out='Vector'):
        n = self.t.nodes.new('ShaderNodeVectorMath')
        n.operation = op
        for s, v in zip(n.inputs, values):
            self._set(s, v)
        if scale is not None:
            n.inputs['Scale'].default_value = scale
        return n.outputs[out]

    def ramp(self, value, lo, hi, top=1.0):
        n = self.t.nodes.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        for key, v in (('Value', value), ('From Min', lo), ('From Max', hi), ('To Min', 0.0), ('To Max', top)):
            self._set(n.inputs[key], v)
        return n.outputs[0]

    def lerp(self, f, a, b):
        n = self.t.nodes.new('ShaderNodeMapRange')
        for key, v in (('Value', f), ('From Min', 0.0), ('From Max', 1.0), ('To Min', a), ('To Max', b)):
            self._set(n.inputs[key], v)
        return n.outputs[0]

    def rgb(self, c):
        n = self.t.nodes.new('ShaderNodeRGB')
        n.outputs[0].default_value = (*c, 1)
        return n.outputs[0]

    def gray(self, v):
        n = self.t.nodes.new('ShaderNodeCombineColor')
        for s in n.inputs:
            self._set(s, v)
        return n.outputs[0]

    def mix(self, f, a, b, mode='MIX'):
        n = self.t.nodes.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', mode
        self._set(n.inputs['Factor'], f)
        colors = [s for s in n.inputs if s.type == 'RGBA']
        self._set(colors[0], a)
        self._set(colors[1], b)
        return next(s for s in n.outputs if s.type == 'RGBA')

    # Which way each picture looks (Blender axes): right, up, normal, height in cm
    VIEWS = {
        'front': ((1, 0, 0), (0, 0, 1), (0, -1, 0), 10), 'back': ((-1, 0, 0), (0, 0, 1), (0, 1, 0), 10),
        'right': ((0, 1, 0), (0, 0, 1), (1, 0, 0), 10), 'left': ((0, -1, 0), (0, 0, 1), (-1, 0, 0), 10),
        'top': ((1, 0, 0), (0, 1, 0), (0, 0, 1), 4),
    }

    def lettering(self, side, img, pos, normal):
        right, up, out, height = self.VIEWS[side]
        width = height * img.size[0] / img.size[1]
        u = self.math('MULTIPLY_ADD', self.vector('DOT_PRODUCT', pos, right, out='Value'), 1 / width, 0.5)
        v = self.math('MULTIPLY_ADD', self.vector('DOT_PRODUCT', pos, up, out='Value'), 1 / height, 0.5)
        uv = self.t.nodes.new('ShaderNodeCombineXYZ')
        self.t.links.new(u, uv.inputs[0])
        self.t.links.new(v, uv.inputs[1])
        tex = self.t.nodes.new('ShaderNodeTexImage')
        tex.image, tex.extension = img, 'CLIP'
        self.t.links.new(uv.outputs[0], tex.inputs['Vector'])
        facing = self.math('GREATER_THAN', self.vector('DOT_PRODUCT', normal, out, out='Value'), 0.8)
        return tex.outputs['Color'], self.math('MULTIPLY', tex.outputs['Alpha'], facing)

    def show(self, what):
        if what == 'surface':
            self.t.links.new(self.surface, self.out.inputs['Surface'])
        else:
            self.t.links.new(self.color if what == 'color' else self.orm, self.emit.inputs['Color'])
            self.t.links.new(self.emit.outputs[0], self.out.inputs['Surface'])


def plain(name, color, metallic=0.0, rough=0.5, alpha=1.0):
    """Simple material without pictures, for parts the program changes."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = rough
    p.inputs['Alpha'].default_value = alpha
    return m


# ---- Baking and export ------------------------------------------------------------

def bake(objs, surfaces, size, hidden=(), name='body', unwrap=True):
    """Bakes all surfaces into one set of pictures and gives every part the finished material."""
    scene = bpy.context.scene
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
        if unwrap:
            o.data.uv_layers.new(name='uv')
    bpy.context.view_layer.objects.active = objs[0]
    if unwrap:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0045, area_weight=0.2, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    for o in hidden:
        o.hide_render = True
    scene.render.bake.margin = max(1, round(size * 0.0018))  # less than the gap between two parts
    result = {}
    for what, kind, samples in (('color', 'EMIT', 5), ('orm', 'EMIT', 4), ('normal', 'NORMAL', 4), ('ao', 'AO', 14)):
        img = bpy.data.images.new(what, size, size, float_buffer=what != 'color', is_data=what != 'color')
        for s in surfaces:
            s.show(what if kind == 'EMIT' else 'surface')
            s.target.image = img
            s.t.nodes.active = s.target
        scene.cycles.samples = samples
        bpy.ops.object.bake(type=kind)
        px = np.empty(size * size * 4, 'f4')
        img.pixels.foreach_get(px)
        result[what] = px.reshape(size, size, 4)
        print('baked', what, flush=True)

    ao = np.clip(result['ao'][..., :1], 0, 1)
    result['color'][..., :3] *= 0.55 + 0.45 * ao  # dirt in the corners
    result['orm'][..., :1] = ao
    images = {}
    for what in ('color', 'orm', 'normal'):
        img = bpy.data.images.new(f'final_{what}', size, size, is_data=what != 'color')
        result[what][..., 3] = 1
        img.pixels.foreach_set(np.clip(result[what], 0, 1).ravel())
        path = os.path.join(tempfile.gettempdir(), f'kk_{name}_{what}.png')
        img.filepath_raw, img.file_format = path, 'PNG'
        img.save()
        images[what] = img

    final = bpy.data.materials.new(name)
    final.use_nodes = True
    t = final.node_tree
    pbr = t.nodes['Principled BSDF']
    nodes = {}
    for what, img in images.items():
        nodes[what] = t.nodes.new('ShaderNodeTexImage')
        nodes[what].image = img
    sep = t.nodes.new('ShaderNodeSeparateColor')
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(nodes['color'].outputs[0], pbr.inputs['Base Color'])
    t.links.new(nodes['orm'].outputs[0], sep.inputs[0])
    t.links.new(sep.outputs[1], pbr.inputs['Roughness'])
    t.links.new(sep.outputs[2], pbr.inputs['Metallic'])
    t.links.new(nodes['normal'].outputs[0], nm.inputs['Color'])
    t.links.new(nm.outputs[0], pbr.inputs['Normal'])
    # The exporter looks for this group to find the occlusion picture.
    group = bpy.data.node_groups.get('glTF Material Output')
    if not group:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = t.nodes.new('ShaderNodeGroup')
    g.node_tree = group
    t.links.new(sep.outputs[0], g.inputs[0])
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(final)
    for o in hidden:
        o.hide_render = False


def export(path, normal=None):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=86, export_apply=True)
    pack(path, tempfile.gettempdir(), normal=normal)
    print('exported', path, os.path.getsize(path) // 1024, 'KB', flush=True)
