"""Build Pinefall's 3D models with headless Blender.

    python3 tools/setup_blender.py
    /tmp/blender-env/bin/blender --background --python tools/blender/build_assets.py -- [names...]

Options: --raw DIR (keep the uncompressed exports there), --no-pack (skip gltfpack).

Geometry is authored in game space (x right, y up, +z forward). Every model gets
ambient occlusion baked into its vertex colours and keeps the material names that
src/openWorld.tsx looks for: coat, skin, hair, arm-left, leg-right, wheel-0-0,
horse-leg-2, and the hex-named bark materials that receive the bark texture.
"""
import argparse
import math
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/world"


def lin(h):
    """sRGB hex to the linear floats that glTF vertex colours and factors use."""
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    a, b = lin(a) if isinstance(a, str) else a, lin(b) if isinstance(b, str) else b
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def col(c):
    return lin(c) if isinstance(c, str) else c


def V(p):
    return Vector((p[0], p[1], p[2]))


# ---------------------------------------------------------------- primitives --
def loft(path, radii, n=10, cap=True):
    """Skin elliptical rings along a path. radii: float or (side, other) per point."""
    pts = [V(p) for p in path]
    verts, faces = [], []
    right = Vector((1, 0, 0))
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        r = right - t * right.dot(t)
        if r.length < 1e-4:
            r = Vector((0, 0, 1)) - t * t.z
        r.normalize()
        right = r
        u = t.cross(r).normalized()
        rad = radii[i] if isinstance(radii, list) else radii
        rx, ry = rad if isinstance(rad, (tuple, list)) else (rad, rad)
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(p + r * (rx * math.cos(a)) + u * (ry * math.sin(a)))
    for i in range(len(pts) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap:
        last = (len(pts) - 1) * n
        faces.append(tuple(range(n - 1, -1, -1)))
        faces.append(tuple(range(last, last + n)))
    return verts, faces


def from_bmesh(bm, matrix):
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    verts = [matrix @ v.co for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return verts, faces


def box(c, size, bevel=0.0, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=bevel, segments=1,
                        affect="EDGES", profile=0.5, clamp_overlap=True)
    m = Matrix.Translation(V(c)) @ (
        Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"))
    return from_bmesh(bm, m)


def ball(c, r, sub=2, lumps=0.0, seed=0, freq=2.3):
    """Icosphere scaled to radii r, optionally displaced for rock, wool and leaves."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    if lumps:
        offset = Vector((seed * 7.13, seed * 3.71, seed * 5.37))
        for v in bm.verts:
            v.co *= 1 + lumps * noise.noise(v.co * freq + offset) * 1.6
    r = (r, r, r) if isinstance(r, (int, float)) else r
    bmesh.ops.scale(bm, vec=Vector(r), verts=bm.verts)
    return from_bmesh(bm, Matrix.Translation(V(c)))


def egg(c, r, n=12, m=8):
    """Smooth UV ellipsoid."""
    cx, cy, cz = c
    rx, ry, rz = r
    verts = [Vector((cx, cy + ry, cz))]
    for j in range(1, m):
        t = math.pi * j / m
        for i in range(n):
            a = 2 * math.pi * i / n
            verts.append(Vector((cx + rx * math.sin(t) * math.cos(a), cy + ry * math.cos(t),
                                 cz + rz * math.sin(t) * math.sin(a))))
    verts.append(Vector((cx, cy - ry, cz)))
    faces = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for j in range(m - 2):
        for i in range(n):
            a, b = 1 + j * n + i, 1 + j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    base = 1 + (m - 2) * n
    faces += [(base + i, base + (i + 1) % n, len(verts) - 1) for i in range(n)]
    return verts, faces


def drum(c, radius, width, axis="x", n=14, taper=1.0):
    """Short cylinder along an axis, for wheels, lamps and hubs."""
    d = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}[axis]
    a, b = V(c) - V(d) * width / 2, V(c) + V(d) * width / 2
    return loft([a, b], [radius, radius * taper], n=n)


# ------------------------------------------------------------------- assets ---
class Asset:
    def __init__(self, name, ao=0.3, floor=0.5, seed=1, ground=True):
        self.name, self.ao, self.floor, self.ground = name, ao, floor, ground
        self.parts = {}
        self.tint = {}
        self.look = {}
        self.rng = random.Random(seed)

    def add(self, material, geo, color=None, smooth=True, jitter=0.0):
        """color: hex, linear tuple, function(point) or None (white, for tinted parts)."""
        verts, faces = geo
        part = self.parts.setdefault(material, {"v": [], "f": [], "c": [], "s": []})
        base = len(part["v"])
        part["v"] += verts
        for face in faces:
            gain = 1 + self.rng.uniform(-jitter, jitter)
            cols = []
            for i in face:
                c = color(verts[i]) if callable(color) else color
                c = (1, 1, 1) if c is None else lin(c) if isinstance(c, str) else c
                cols.append(tuple(min(1.0, x * gain) for x in c))
            part["f"].append(tuple(base + i for i in face))
            part["c"].append(cols)
            part["s"].append(smooth)

    def material(self, name):
        look = self.look.get(name, {})
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        tint = lin(self.tint[name]) if name in self.tint else (1, 1, 1)
        bsdf.inputs["Base Color"].default_value = (*tint, 1)
        bsdf.inputs["Roughness"].default_value = look.get("rough", 0.88)
        bsdf.inputs["Metallic"].default_value = look.get("metal", 0.0)
        if "glow" in look:
            bsdf.inputs["Emission Color"].default_value = (*lin(look["glow"]), 1)
            bsdf.inputs["Emission Strength"].default_value = look.get("strength", 1.0)
        m.use_backface_culling = not look.get("double", False)
        return m

    def build(self):
        objects = []
        for name, part in self.parts.items():
            mesh = bpy.data.meshes.new(name)
            # game (x, y, z) -> Blender (x, -z, y); the exporter turns it back.
            mesh.from_pydata([(v.x, -v.z, v.y) for v in part["v"]], [], part["f"])
            mesh.update()
            col = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
            for poly, cols, smooth in zip(mesh.polygons, part["c"], part["s"]):
                poly.use_smooth = smooth
                for loop, c in zip(poly.loop_indices, cols):
                    col.data[loop].color = (*c, 1)
            mesh.set_sharp_from_angle(angle=math.radians(48))
            mesh.materials.append(self.material(name))
            obj = bpy.data.objects.new(f"{self.name}-{name}", mesh)
            bpy.context.scene.collection.objects.link(obj)
            objects.append(obj)
        self.bake(objects)
        return objects

    def bake(self, objects):
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 48
        world = bpy.data.worlds.new("ao")
        scene.world = world
        world.light_settings.distance = self.ao
        scene.render.bake.target = "VERTEX_COLORS"
        floor = None
        if self.ground:
            mesh = bpy.data.meshes.new("floor")
            mesh.from_pydata([(-9, -9, -0.01), (9, -9, -0.01), (9, 9, -0.01), (-9, 9, -0.01)], [], [(0, 1, 2, 3)])
            floor = bpy.data.objects.new("floor", mesh)
            scene.collection.objects.link(floor)
        for obj in objects:
            for other in objects:
                extra = other.data.materials[0].name.startswith("acc-")
                other.hide_render = extra and other is not obj
            attr = obj.data.color_attributes.new("ao", "FLOAT_COLOR", "CORNER")
            obj.data.color_attributes.active_color = attr
            for o in bpy.context.selected_objects:
                o.select_set(False)
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.bake(type="AO")
            ao = [d.color[0] for d in obj.data.color_attributes["ao"].data]
            col = obj.data.color_attributes["Col"].data
            for i, value in enumerate(ao):
                k = self.floor + (1 - self.floor) * value
                c = col[i].color
                col[i].color = (c[0] * k, c[1] * k, c[2] * k, 1)
            obj.data.color_attributes.remove(obj.data.color_attributes["ao"])
            obj.data.color_attributes.active_color = obj.data.color_attributes["Col"]
        for obj in objects:
            obj.hide_render = False
        if floor:
            bpy.data.objects.remove(floor)


# -------------------------------------------------------------------- trees ---
def trunk(a, material, pts, radii, n=7):
    # The material is named after its colour. The game swaps in a bark texture,
    # so the vertices carry only occlusion and the colour lives in the factor.
    a.tint[material] = material
    a.add(material, loft(pts, radii, n=n))


def tier(a, material, y, radius, height, n, inner, mid, tip, under, turn, squash=1.0, droop=0.14):
    """One ragged ring of boughs: apex, shoulder ring, zigzag skirt, underside."""
    rng = a.rng
    apex = Vector((rng.uniform(-.04, .04), y + height, rng.uniform(-.04, .04)))
    shoulder = [Vector((math.cos(turn + 2 * math.pi * k / n) * radius * .52, y + height * .42,
                        math.sin(turn + 2 * math.pi * k / n) * radius * .52 * squash)) for k in range(n)]
    skirt = []
    for k in range(2 * n):
        ang = turn + math.pi * k / n
        if k % 2 == 0:
            r, h = radius * rng.uniform(.9, 1.12), y - droop * rng.uniform(.5, 1.3)
        else:
            r, h = radius * rng.uniform(.58, .72), y + .08
        skirt.append(Vector((math.cos(ang) * r, h, math.sin(ang) * r * squash)))
    core = Vector((0, y + height * .2, 0))
    verts = [apex, *shoulder, *skirt, core]
    s, o, c = 1, 1 + n, len(verts) - 1
    top, sides, bottom = [], [], []
    for k in range(n):
        nk = (k + 1) % n
        top.append((0, s + nk, s + k))
        a0, a1, a2 = o + 2 * k, o + 2 * k + 1, o + (2 * k + 2) % (2 * n)
        sides += [(s + k, a1, a0), (s + k, s + nk, a1), (s + nk, a2, a1)]
    for k in range(2 * n):
        bottom.append((c, o + k, o + (k + 1) % (2 * n)))
    tips = {tuple(round(q, 4) for q in skirt[k]) for k in range(0, 2 * n, 2)}
    heights = {round(apex.y, 4): inner, round(shoulder[0].y, 4): mid}

    def paint(p):
        if tuple(round(q, 4) for q in p) in tips:
            return col(tip)
        return col(heights.get(round(p.y, 4), mid))

    a.add(material, (verts, top + sides), paint, smooth=False, jitter=.07)
    a.add(material, (verts, bottom), under, smooth=False)


def pine():
    a = Asset("pine", ao=.9, floor=.55, seed=11)
    trunk(a, "563e34", [(0, 0, 0), (0, .28, 0), (.02, 2.4, 0), (0, 4.6, 0)], [.24, .155, .1, .035])
    specs = [(1.05, 1.16, 1.18), (1.72, 1.02, 1.12), (2.37, .88, 1.05), (3.0, .73, .98), (3.6, .57, .9), (4.16, .41, 1.08)]
    for i, (y, r, h) in enumerate(specs):
        k = i / 5
        tier(a, "needles", y, r, h, 8, mix("22402f", "33593f", k), mix("32584a", "4a7856", k),
             mix("4f7f55", "7ba566", k), "1d362c", turn=i * 1.37)
    return a


def cedar():
    a = Asset("cedar", ao=.9, floor=.55, seed=23)
    trunk(a, "594435", [(0, 0, 0), (0, .3, 0), (.04, 2.6, .02), (0, 4.75, 0)], [.29, .2, .12, .03])
    specs = [(1.2, 1.34, .72), (1.92, 1.24, .7), (2.64, 1.05, .68), (3.34, .86, .66), (4.0, .66, .62), (4.62, .42, .76)]
    for i, (y, r, h) in enumerate(specs):
        k = i / 5
        tier(a, "needles", y, r, h, 7, mix("284442", "3a605e", k), mix("395e5b", "54807a", k),
             mix("5a8780", "86aa9c", k), "213a38", turn=i * 2.1, squash=.93, droop=.07)
    return a


def crown(a, material, c, r, low, high, seed, lumps=.2):
    y0, y1 = c[1] - r[1], c[1] + r[1]
    a.add(material, ball(c, r, 2, lumps=lumps, seed=seed), lambda p: mix(low, high, (p.y - y0) / (y1 - y0)),
          smooth=False, jitter=.09)


def aspen():
    a = Asset("aspen", ao=.8, floor=.6, seed=31)
    pale = "e2d6ae"
    trunk(a, pale, [(0, 0, 0), (0, .25, 0), (.06, 1.7, 0), (-.02, 3.0, .02), (.03, 4.1, 0)], [.17, .12, .095, .07, .035])
    trunk(a, pale, [(.04, 2.1, 0), (.34, 2.65, .05), (.45, 3.15, .07)], [.05, .035, .02], n=5)
    trunk(a, pale, [(0, 2.45, 0), (-.3, 2.85, -.04), (-.42, 3.2, -.02)], [.045, .03, .018], n=5)
    for i, (y, turn) in enumerate([(.62, .3), (1.05, 2.4), (1.5, 4.3), (1.95, 1.2), (2.3, 3.3)]):
        r = .115 - i * .006
        a.add("leaves", box((.03 * i / 4 + math.sin(turn) * r, y, math.cos(turn) * r), (.11, .045, .035), rot=(0, turn, .15)), "5b473a", smooth=False)
    # A tall, broken oval of small leaf clumps rather than a few big balls.
    rng = a.rng
    centre, reach = Vector((0, 3.6, 0)), Vector((.82, 1.32, .8))
    crown(a, "leaves", (0, 3.55, 0), (.64, 1.08, .62), "8c6c2a", "d2a944", seed=39, lumps=.26)
    count = 22
    for i in range(count):
        v = 1 - 2 * (i + .5) / count  # even spread over the oval (golden spiral)
        ang = i * 2.39996 + rng.uniform(-.25, .25)
        ring = math.sqrt(1 - v * v)
        out = rng.uniform(.74, .92)
        at = centre + Vector((math.cos(ang) * ring * reach.x, v * reach.y, math.sin(ang) * ring * reach.z)) * out
        size = rng.uniform(.38, .5) * (1 - max(0, v) * .28)
        t = (at.y - 2.3) / 2.7
        low = mix(mix("97742c", "bd9838", t), "7f8a38" if i % 7 == 3 else "a8702c" if i % 11 == 5 else "97742c", .7 if i % 7 == 3 or i % 11 == 5 else 0)
        high = mix(mix("e6bd52", "fbe08a", t), "b9bd58" if i % 7 == 3 else "e29a45", .65 if i % 7 == 3 or i % 11 == 5 else 0)
        crown_clump(a, at, (size, size * .82, size), low, high, i)
    return a


def crown_clump(a, c, r, low, high, i):
    y0, y1 = c.y - r[1], c.y + r[1]
    a.add("leaves", ball(c, r, 1, lumps=.24, seed=80 + i, freq=1.7), lambda p: mix(low, high, (p.y - y0) / (y1 - y0)),
          smooth=False, jitter=.12)


def willow():
    a = Asset("willow", ao=.9, floor=.55, seed=47)
    a.look["leaves"] = {"double": True}
    bark = "634939"
    trunk(a, bark, [(0, 0, 0), (0, .3, 0), (.08, 1.4, .02), (0, 2.3, 0)], [.34, .24, .18, .15], n=8)
    for x, z in [(.7, .2), (-.6, .4), (-.1, -.7)]:
        trunk(a, bark, [(0, 2.0, 0), (x * .6, 2.65, z * .6), (x, 3.05, z)], [.12, .08, .04], n=5)
    for i, (c, r) in enumerate([((0, 3.25, 0), (1.15, .72, 1.12)), ((.72, 2.95, .35), (.78, .55, .76)),
                                ((-.74, 2.98, .28), (.76, .55, .78)), ((0, 2.96, -.74), (.8, .55, .72))]):
        crown(a, "leaves", c, r, "3e5a3f", "86a566", seed=60 + i, lumps=.16)
    rng = a.rng
    for k in range(30):
        ang = 2 * math.pi * k / 30 + rng.uniform(-.08, .08)
        r = rng.uniform(1.18, 1.62)
        top, end = rng.uniform(2.95, 3.3), rng.uniform(1.0, 1.9)
        side = Vector((-math.sin(ang), 0, math.cos(ang)))
        out = Vector((math.cos(ang), 0, math.sin(ang)))
        p0 = out * (r * .78) + Vector((0, top, 0))
        p1 = out * r + Vector((0, (top + end) / 2 + .3, 0))
        p2 = out * (r + rng.uniform(-.05, .08)) + Vector((0, end, 0))
        w = rng.uniform(.09, .14)
        verts = [p0 - side * w, p0 + side * w, p1 + side * w * .8, p1 - side * w * .8, p2]
        faces = [(0, 1, 2, 3), (3, 2, 4)]
        a.add("leaves", (verts, faces), lambda p, e=end, t=top: mix("93b06a", "4c6b47", (p.y - e) / (t - e)), smooth=False, jitter=.1)
    return a


# --------------------------------------------------------------- characters ---
def character(player):
    a = Asset("explorer" if player else "resident", ao=.22, floor=.5, seed=5)
    coat, skin, hair, pants = "b46740" if player else "6e9995", "cf9975", "302d2c", "39505c"
    a.tint = {"coat": coat, "skin": skin, "hair": hair, "arm-left": coat, "arm-right": coat, "hand-left": skin, "hand-right": skin}
    a.look["hair"] = {"double": True, "rough": .52}
    a.look["skin"] = {"rough": .62}
    a.look["coat"] = {"rough": .88}
    a.look["arm-left"] = {"rough": .88}
    a.look["arm-right"] = {"rough": .88}
    a.look["hand-left"] = {"rough": .62}
    a.look["hand-right"] = {"rough": .62}
    a.look["leg-left"] = {"rough": .84}
    a.look["leg-right"] = {"rough": .84}
    y = [.905, .95, 1.05, 1.2, 1.33, 1.41, 1.455]
    a.add("coat", loft([(0, v, z) for v, z in zip(y, [0, 0, .006, .012, .002, -.004, 0])],
                       [(.175, .122), (.19, .128), (.178, .118), (.228, .148), (.244, .138), (.17, .108), (.072, .062)], n=12))
    a.add("trim", loft([(0, .8, 0), (0, .9, 0)], [(.16, .105), (.175, .12)], n=12), pants)
    a.add("trim", loft([(0, .895, 0), (0, .945, 0)], [(.197, .136), (.196, .134)], n=12), "392e28")
    a.add("trim", box((0, .92, .138), (.075, .052, .022), .006), "d5ad68", smooth=False)
    a.add("trim", loft([(0, 1.425, 0), (0, 1.47, .004)], [(.095, .086), (.078, .07)], n=12), "dac7ab")
    for side in (-1, 1):
        a.add("coat", box((side * .1, 1.19, .139), (.085, .07, .026), .01, rot=(-.14, side * .22, 0)), (.78, .78, .78))
    a.add("skin", loft([(0, 1.44, 0), (0, 1.52, .004)], .056, n=10))
    a.add("skin", egg((0, 1.595, .008), (.134, .156, .13), 16, 11))
    a.add("skin", egg((0, 1.572, .136), (.021, .03, .022), 8, 6))
    for side in (-1, 1):
        a.add("skin", egg((side * .134, 1.585, -.004), (.02, .038, .028), 8, 6))
        a.add("trim", egg((side * .047, 1.606, .128), (.015, .02, .009), 8, 6), "241c1a")
        a.add("hair", box((side * .048, 1.643, .128), (.05, .012, .016), .004, rot=(0, side * .25, side * -.06)))
    a.add("trim", box((0, 1.527, .124), (.045, .009, .012), .003), "95594a")
    hv, hf = egg((0, 1.62, -.008), (.147, .152, .146), 18, 12)

    def keep(face):
        c = sum((hv[i] for i in face), Vector()) / len(face)
        return not (c.z > .075 and c.y < 1.69) and not (c.z > .02 and c.y < 1.6) and c.y > 1.525

    a.add("hair", (hv, [f for f in hf if keep(f)]))
    if player:
        a.add("trim", egg((0, 1.718, -.006), (.156, .082, .156), 14, 8), "c4743f")
        a.add("trim", loft([(0, 1.7, -.006), (0, 1.73, -.006)], [(.158, .158), (.155, .155)], n=14), "8e4f30")
        a.add("trim", box((0, 1.706, .165), (.17, .022, .1), .008, rot=(.1, 0, 0)), "a86739")
        a.add("trim", box((0, 1.14, -.21), (.32, .42, .17), .055), "785640")
        a.add("trim", box((0, 1.305, -.235), (.335, .12, .185), .04), "a07c55")
        a.add("trim", box((0, 1.04, -.305), (.2, .17, .07), .028), "8c6848")
        a.add("trim", drum((0, 1.415, -.195), .068, .37, "x", 10), "6e7a55")
        for side in (-1, 1):
            a.add("trim", box((side * .085, 1.19, -.314), (.028, .2, .016), .005), "4a342a")
            a.add("trim", loft([(side * .11, 1.34, -.14), (side * .125, 1.43, -.02), (side * .128, 1.36, .11),
                                (side * .13, 1.17, .15), (side * .15, 1.02, .11)], (.022, .012), n=6), "503a31")
            a.add("trim", drum((side * .1, 1.415, -.195), .074, .03, "x", 10), "503a31")
    for x, side in [(-.125, "left"), (.125, "right")]:
        leg = "leg-" + side
        a.add(leg, loft([(x * .86, .9, 0), (x * .96, .66, .008), (x, .49, .016), (x, .3, .004), (x, .16, 0)],
                        [.092, .082, .072, .069, .06], n=9), pants)
        a.add(leg, loft([(x, .15, 0), (x, .205, 0)], [.078, .08], n=9), "4a362b")
        a.add(leg, box((x, .1, .038), (.132, .12, .23), .045), "6a4a37")
        a.add(leg, box((x, .03, .042), (.146, .05, .25), .014), "2e221d", smooth=False)
        ax = x * 2.4
        arm, hand = "arm-" + side, "hand-" + side
        a.add(arm, loft([(ax * .42, 1.34, 0), (ax * .66, 1.365, 0), (ax * .9, 1.335, 0), (ax * 1.0, 1.24, -.002), (ax * 1.06, 1.12, -.004), (ax * 1.09, .97, .01), (ax * 1.1, .885, .016)],
                        [.022, .06, .074, .07, .065, .058, .056], n=10))
        a.add(arm, loft([(ax * 1.097, .9, .015), (ax * 1.102, .862, .018)], [.064, .064], n=9), (.62, .62, .62))
        a.add(hand, egg((ax * 1.105, .808, .02), (.043, .062, .05), 9, 7))
        a.add(hand, egg((ax * 1.105 - math.copysign(.028, ax), .822, .056), (.018, .034, .019), 6, 5))
    if not player:
        accessories(a)
    return a


def hoop(c, radius, tube, plane="xy", n=14, stretch=1.0):
    """Closed ring for glasses and goggle straps."""
    cx, cy, cz = c
    path = []
    for i in range(n + 2):
        ang = 2 * math.pi * i / n
        u, v = math.cos(ang) * radius, math.sin(ang) * radius * stretch
        path.append((cx + u, cy + v, cz) if plane == "xy" else (cx + u, cy, cz + v))
    return loft(path, tube, n=5, cap=False)


def accessories(a):
    """One signature item per named villager. openWorld keeps only that person's."""
    a.add("acc-mara", loft([(0, 1.702, -.01), (0, 1.722, -.01)], [.262, .25], n=18), "d9bd72", smooth=False)
    a.add("acc-mara", loft([(0, 1.71, -.008), (0, 1.79, -.008), (0, 1.832, -.008), (0, 1.846, -.008)], [.162, .14, .098, .03], n=14), "e3ca84")
    a.add("acc-mara", loft([(0, 1.721, -.008), (0, 1.758, -.008)], [.164, .153], n=14), "9a4a3a")
    # A side braid tied off in the hat-band colour.
    for i in range(7):
        a.add("acc-mara", egg((.118 + i * .006, 1.57 - i * .048, .035 + i * .014), (.038 - i * .003, .036, .036 - i * .003), 8, 6), "352b24")
    a.add("acc-mara", egg((.162, 1.232, .134), (.022, .03, .022), 8, 6), "9a4a3a")

    a.add("acc-ivo", box((0, 1.035, .146), (.27, .33, .022), .008), "e8dec4", smooth=False)
    a.add("acc-ivo", box((0, 1.245, .158), (.18, .15, .022), .008, rot=(-.1, 0, 0)), "e8dec4", smooth=False)
    a.add("acc-ivo", box((0, 1.03, .162), (.16, .085, .012), .004), "bfae8c", smooth=False)
    for side in (-1, 1):
        a.add("acc-ivo", loft([(side * .08, 1.31, .16), (side * .085, 1.41, .1), (side * .07, 1.455, .0)], .012, n=5), "bfae8c")
    a.add("acc-ivo", egg((0, 1.735, -.012), (.158, .062, .162), 14, 8), "6b5138")
    a.add("acc-ivo", box((0, 1.718, .14), (.15, .02, .09), .007, rot=(.12, 0, 0)), "59432e")

    for side in (-1, 1):
        a.add("acc-lin", hoop((side * .05, 1.604, .15), .033, .0055), "2c2a33")
        a.add("acc-lin", loft([(side * .083, 1.607, .148), (side * .132, 1.607, .07), (side * .14, 1.6, .0)], .005, n=5), "2c2a33")
    a.add("acc-lin", loft([(-.017, 1.612, .151), (.017, 1.612, .151)], .005, n=5), "2c2a33")
    a.add("acc-lin", ball((0, 1.74, -.11), .072, 2, lumps=.07, seed=71), "312c2b")
    a.add("acc-lin", hoop((0, 1.73, -.095), .056, .014, "xz"), "c2574e")

    a.add("acc-oren", egg((0, 1.497, .072), (.1, .082, .082), 12, 9), "8c7b72")
    for side in (-1, 1):
        a.add("acc-oren", loft([(0, 1.54, .137), (side * .04, 1.535, .134), (side * .072, 1.51, .12)], [.016, .017, .005], n=6), "7d6c63")
    a.add("acc-oren", box((.17, .875, .1), (.085, .11, .06), .016), "7a5232")
    a.add("acc-oren", loft([(.19, .9, .13), (.2, .74, .135)], .012, n=6), "c9a066")
    a.add("acc-oren", box((.19, .915, .13), (.085, .035, .035), .008), "6f7577", smooth=False)

    a.add("acc-ren", egg((0, 1.722, -.006), (.158, .084, .16), 14, 8), "34536f")
    a.add("acc-ren", box((0, 1.71, .165), (.17, .022, .1), .008, rot=(.12, 0, 0)), "2a4259")
    a.add("acc-ren", box((0, 1.752, .146), (.05, .04, .016), .006, rot=(-.4, 0, 0)), "e6b54e")
    a.add("acc-ren", loft([(.15, 1.415, .06), (.08, 1.3, .163), (-.06, 1.12, .148), (-.19, .99, .11)], (.026, .01), n=6), "6d4a30")
    a.add("acc-ren", box((-.235, .925, .05), (.085, .17, .21), .026), "8a5f3c")
    a.add("acc-ren", box((-.245, .975, .05), (.095, .07, .215), .018), "755033")

    a.add("acc-tessa", hoop((0, 1.69, -.006), .153, .013, "xz", 18), "4a3b30")
    for side in (-1, 1):
        a.add("acc-tessa", drum((side * .052, 1.695, .142), .04, .036, "z", 12), "b08a4e")
        a.add("acc-tessa", drum((side * .052, 1.695, .162), .029, .008, "z", 12), "8fd3dc")
    a.add("acc-tessa", loft([(0, 1.665, -.13), (0, 1.6, -.2), (0, 1.5, -.215), (0, 1.42, -.19)], [.05, .062, .045, .006], n=8), "4c3d32")
    for side in (-1, 1):
        a.add("acc-tessa", loft([(side * .112, 1.69, .07), (side * .142, 1.6, .045), (side * .132, 1.5, .05)], [.026, .022, .004], n=6), "4c3d32")

    a.add("acc-suri", loft([(0, 1.705, -.008), (0, 1.724, -.008)], [.248, .244], n=18), "776c45", smooth=False)
    a.add("acc-suri", loft([(0, 1.715, -.008), (0, 1.8, -.008), (0, 1.86, -.008)], [.16, .128, .085], n=8), "847850", smooth=False)
    a.add("acc-suri", loft([(0, 1.723, -.008), (0, 1.756, -.008)], [.163, .151], n=14), "3d3426")
    a.add("acc-suri", egg((0, 1.742, .15), (.022, .024, .01), 8, 6), "dfb65c")
    a.add("acc-suri", box((.105, 1.25, .15), (.048, .056, .014), .012), "dfb65c", smooth=False)
    for side in (-1, 1):
        a.add("acc-suri", loft([(side * .128, 1.7, .0), (side * .15, 1.6, -.02), (side * .152, 1.5, -.015), (side * .13, 1.43, .0)], [.035, .048, .044, .01], n=8), "342e2d")
    a.add("acc-suri", loft([(0, 1.68, -.11), (0, 1.57, -.14), (0, 1.46, -.13)], [(.12, .05), (.13, .055), (.07, .025)], n=10), "342e2d")


# ------------------------------------------------------------------ wildlife --
def leg(a, material, pts, radii, color, hoof=None, n=7):
    a.add(material, loft(pts, radii, n=n), color)
    if hoof:
        x, _, z = pts[-1]
        r = radii[-1]
        a.add(material, loft([(x, 0, z + r * .35), (x, r * 1.7, z)], [r * 1.35, r * 1.08], n=n), hoof, smooth=False)


def eyes(a, material, x, y, z, r, color="1c1412"):
    for side in (-1, 1):
        a.add(material, egg((side * x, y, z), (r * .75, r, r), 8, 6), color)


def deer():
    a = Asset("deer", ao=.28, floor=.52, seed=7)

    def hide(p):
        if p.z < -.44 and p.y > .84:
            return lin("ead6b0")
        return mix("cfa57a", "9b6c48", (p.y - .74) / .16)

    a.add("coat", loft([(0, .97, -.54), (0, .965, -.44), (0, .93, -.24), (0, .91, .06), (0, .95, .27), (0, .99, .4)],
                       [(.07, .09), (.165, .185), (.18, .195), (.19, .21), (.17, .23), (.09, .13)], n=12), hide)
    a.add("coat", loft([(0, .98, .28), (0, 1.2, .43), (0, 1.38, .5), (0, 1.48, .52)], [(.12, .15), (.085, .1), (.07, .08), (.072, .078)], n=10), "9b6c48")
    a.add("coat", loft([(0, 1.5, .45), (0, 1.505, .57), (0, 1.455, .69), (0, 1.43, .77)],
                       [(.082, .09), (.09, .09), (.052, .055), (.038, .038)], n=10),
          lambda p: lin("e1c39a") if p.z > .68 else lin("a2734f"))
    a.add("coat", egg((0, 1.442, .786), (.028, .024, .022), 8, 6), "2b1d18")
    eyes(a, "coat", .082, 1.525, .57, .017)
    for s in (-1, 1):
        a.add("coat", loft([(s * .055, 1.555, .47), (s * .12, 1.64, .45), (s * .17, 1.7, .43)], [(.02, .02), (.045, .018), (.004, .004)], n=7), "8a5d3f")
        horn = "d8c3a0"
        beam = [(s * .045, 1.56, .52), (s * .1, 1.72, .49), (s * .2, 1.85, .45), (s * .24, 1.96, .5)]
        a.add("horns", loft(beam, [.026, .021, .016, .006], n=6), horn)
        a.add("horns", loft([beam[1], (s * .11, 1.84, .58), (s * .12, 1.91, .61)], [.017, .012, .004], n=5), horn)
        a.add("horns", loft([beam[2], (s * .29, 1.9, .39), (s * .33, 1.97, .37)], [.014, .01, .004], n=5), horn)
        x = s * .12
        leg(a, "coat", [(x, .9, .25), (x, .66, .29), (x, .48, .31), (x, .24, .28), (x, .08, .29)], [.075, .042, .033, .024, .027],
            lambda p: mix("5c3d2e", "9b6c48", (p.y - .4) / .35), hoof="2e211c")
        leg(a, "coat", [(x, .96, -.36), (x, .7, -.33), (x, .52, -.47), (x, .28, -.42), (x, .08, -.4)], [.1, .055, .034, .025, .027],
            lambda p: mix("5c3d2e", "9b6c48", (p.y - .4) / .35), hoof="2e211c")
    a.add("coat", loft([(0, 1.03, -.5), (0, 1.02, -.6), (0, .94, -.66)], [(.04, .03), (.055, .035), (.012, .012)], n=8), "efe0bf")
    return a


def sheep():
    a = Asset("sheep", ao=.3, floor=.55, seed=13)
    wool = lambda p: mix("c6bb9e", "f1ead6", (p.y - .38) / .48)
    a.add("wool", ball((0, .62, -.03), (.29, .25, .41), 3, lumps=.12, seed=3, freq=3.6), wool, smooth=False, jitter=.05)
    for i in range(22):
        ang, lift = i * 2.39996, 1 - (i + .5) / 22 * 1.45
        ring = math.sqrt(max(0, 1 - lift * lift))
        c = (math.cos(ang) * ring * .24, .62 + lift * .2, -.03 + math.sin(ang) * ring * .35)
        a.add("wool", ball(c, .1 + a.rng.uniform(-.012, .022), 2, lumps=.1, seed=20 + i), wool, smooth=False, jitter=.05)
    a.add("wool", ball((0, .72, -.46), (.09, .1, .08), 2, lumps=.14, seed=4), wool, smooth=False)
    face = "554a46"
    a.add("face", loft([(0, .7, .34), (0, .775, .48), (0, .735, .59), (0, .68, .69)], [(.1, .12), (.115, .112), (.085, .08), (.055, .045)], n=10), face)
    a.add("wool", ball((0, .865, .46), (.11, .07, .1), 2, lumps=.16, seed=5), wool, smooth=False)
    eyes(a, "face", .092, .765, .59, .019, "17110f")
    a.add("face", box((0, .69, .712), (.05, .018, .012), .005), "2c2321")
    for s in (-1, 1):
        a.add("face", loft([(s * .09, .81, .47), (s * .18, .785, .49), (s * .235, .745, .5)], [(.02, .02), (.045, .02), (.008, .006)], n=7), "6c5f58")
        for z in (-.27, .22):
            leg(a, "face", [(s * .17, .5, z), (s * .175, .27, z + .01), (s * .175, .07, z)], [.07, .042, .036], "4b413e", hoof="221b19")
    return a


def duck():
    a = Asset("duck", ao=.2, floor=.55, seed=17, ground=False)

    def body(p):
        if p.z > .13 and p.y > .2:
            return lin("8d6248")
        return mix("cfc6a8", "efe9d6", (p.y - .13) / .18)

    a.add("body", loft([(0, .3, -.36), (0, .235, -.27), (0, .215, -.08), (0, .22, .09), (0, .25, .2), (0, .27, .25)],
                       [(.02, .012), (.085, .065), (.155, .118), (.15, .125), (.105, .095), (.045, .045)], n=12), body)
    a.add("body", loft([(0, .27, .17), (0, .37, .215), (0, .44, .225)], [(.072, .07), (.05, .05), (.052, .052)], n=10),
          lambda p: lin("e9e2cc") if p.y < .315 else lin("3d7356"))
    a.add("body", egg((0, .47, .235), (.082, .08, .092), 12, 9), lambda p: mix("356a4e", "5b9a6c", (p.y - .44) / .1))
    a.add("body", loft([(0, .455, .31), (0, .442, .37), (0, .438, .425)], [(.05, .03), (.046, .017), (.03, .008)], n=8), "e0a043")
    eyes(a, "body", .072, .492, .275, .013)
    for s in (-1, 1):
        a.add("body", loft([(s * .11, .265, .12), (s * .157, .245, -.03), (s * .12, .255, -.18), (s * .05, .29, -.31)],
                           [(.012, .03), (.028, .08), (.02, .055), (.004, .008)], n=8), lambda p: mix("5b6b73", "a9a58f", (p.y - .2) / .1))
        a.add("body", loft([(s * .07, .13, .02), (s * .075, .095, .04)], .018, n=6), "d98f38")
        a.add("body", box((s * .075, .09, .075), (.07, .014, .09), .004), "e0a043", smooth=False)
    return a


def chicken():
    a = Asset("chicken", ao=.2, floor=.55, seed=19)
    feathers = lambda p: mix("b7854a", "e8c187", (p.y - .15) / .22)
    a.add("body", loft([(0, .31, -.2), (0, .255, -.13), (0, .225, .0), (0, .25, .1), (0, .29, .15)],
                       [(.05, .06), (.13, .12), (.15, .135), (.12, .12), (.06, .07)], n=12), feathers)
    a.add("body", loft([(0, .28, .11), (0, .37, .17), (0, .43, .19)], [(.085, .085), (.062, .062), (.06, .06)], n=10), "e6bd80")
    a.add("body", egg((0, .45, .2), (.072, .07, .074), 10, 8), "eac48a")
    a.add("body", loft([(0, .446, .265), (0, .43, .345)], [(.028, .024), (.003, .003)], n=6), "e8a63c", smooth=False)
    for i, (y, z) in enumerate([(.52, .235), (.54, .2), (.525, .162)]):
        a.add("body", egg((0, y, z), (.016, .033, .026), 8, 6), "c8483a")
    a.add("body", egg((0, .39, .255), (.018, .036, .016), 8, 6), "b83d33")
    eyes(a, "body", .062, .465, .235, .012)
    for i, (h, z, color) in enumerate([(.5, -.3, "7d4a2a"), (.46, -.34, "a5622f"), (.4, -.36, "8c5530")]):
        a.add("body", loft([(0, .28, -.14), (0, .37 + i * .005, -.22 - i * .02), (0, h, z)], [(.06 - i * .012, .045), (.05, .035), (.008, .008)], n=7), color, smooth=False)
    for s in (-1, 1):
        a.add("body", loft([(s * .12, .29, .06), (s * .163, .26, -.02), (s * .13, .25, -.14)], [(.015, .045), (.022, .07), (.006, .015)], n=8), "c99255")
        a.add("body", loft([(s * .065, .13, .0), (s * .07, .012, .01)], .014, n=6), "d9973a")
        for spread in (-.5, 0, .5):
            a.add("body", loft([(s * .07, .012, .01), (s * .07 + spread * .06, .01, .085 - abs(spread) * .03)], [.012, .005], n=5), "d9973a")
    return a


def fox():
    a = Asset("fox", ao=.24, floor=.52, seed=29)
    orange, cream, dark = "c4702f", "f0dcb6", "33241f"

    def pelt(p):
        if p.y < .44 and p.z > .08:
            return lin(cream)
        return mix("a95a2a", "d17c36", (p.y - .38) / .22)

    a.add("coat", loft([(0, .47, -.33), (0, .49, -.22), (0, .465, -.02), (0, .48, .17), (0, .52, .28)],
                       [(.06, .07), (.13, .148), (.118, .128), (.135, .158), (.09, .11)], n=12), pelt)
    a.add("coat", loft([(0, .52, .22), (0, .62, .32), (0, .69, .37)], [(.095, .11), (.085, .09), (.085, .085)], n=10),
          lambda p: lin(cream) if p.z > .34 and p.y < .62 else lin(orange))
    a.add("coat", egg((0, .71, .39), (.118, .1, .112), 14, 10), lambda p: lin(cream) if p.y < .69 and p.z > .42 else lin(orange))
    a.add("coat", loft([(0, .695, .46), (0, .672, .56), (0, .668, .63)], [(.066, .05), (.034, .03), (.018, .016)], n=10),
          lambda p: lin(cream) if p.y < .68 else lin(orange))
    a.add("coat", egg((0, .677, .642), (.022, .019, .017), 8, 6), dark)
    eyes(a, "coat", .062, .736, .482, .015)
    for s in (-1, 1):
        a.add("coat", loft([(s * .068, .775, .37), (s * .09, .86, .36), (s * .108, .96, .355)], [(.052, .028), (.032, .016), (.003, .003)], n=8),
              lambda p: lin(dark) if p.y > .88 else lin("b4602c"), smooth=False)
        for z in (-.21, .19):
            back = -.045 if z < 0 else 0
            leg(a, "coat", [(s * .09, .46, z), (s * .098, .27, z + back), (s * .1, .14, z + back * .4), (s * .1, .03, z + .015)],
                [.062, .033, .026, .026], lambda p: lin(dark) if p.y < .2 else lin("a95a2a"))
            a.add("coat", box((s * .1, .022, z + .035), (.052, .04, .08), .014), dark)
    a.add("coat", loft([(0, .5, -.29), (0, .49, -.41), (0, .46, -.56), (0, .47, -.7), (0, .52, -.82), (0, .56, -.88)],
                       [(.045, .045), (.095, .095), (.125, .12), (.105, .1), (.055, .052), (.006, .006)], n=10),
          lambda p: lin(cream) if p.z < -.72 else mix("b9662c", "d6823a", (p.y - .4) / .15), smooth=False, jitter=.06)
    return a


def hare():
    a = Asset("hare", ao=.2, floor=.55, seed=37)
    fur = lambda p: lin("d9c7b2") if p.y < .08 and p.z > .1 else mix("7d6658", "ab917c", (p.y - .15) / .25)
    a.add("coat", loft([(0, .22, -.21), (0, .25, -.12), (0, .24, .02), (0, .29, .11), (0, .36, .16)],
                       [(.05, .06), (.125, .15), (.108, .128), (.085, .1), (.06, .065)], n=12), fur)
    a.add("coat", egg((0, .435, .19), (.088, .092, .108), 12, 10), fur)
    a.add("coat", egg((0, .41, .285), (.042, .034, .03), 8, 6), "d9c3b0")
    a.add("coat", egg((0, .428, .312), (.014, .012, .01), 6, 5), "7a4b46")
    eyes(a, "coat", .074, .465, .23, .019)
    for s in (-1, 1):
        ear = [(s * .035, .5, .17), (s * .06, .62, .13), (s * .075, .72, .09), (s * .082, .775, .065)]
        a.add("coat", loft(ear, [(.024, .016), (.038, .017), (.028, .013), (.004, .004)], n=8),
              lambda p: lin("3f302b") if p.y > .73 else lin("9a8070"))
        a.add("coat", loft([(q[0], q[1], q[2] + .016) for q in ear[:3]], [(.008, .004), (.02, .004), (.004, .003)], n=6), "d8a99c")
        a.add("coat", egg((s * .092, .205, -.1), (.062, .125, .13), 10, 8), "8f7666")
        a.add("coat", box((s * .098, .058, -.045), (.052, .04, .19), .018), "a48b78")
        leg(a, "coat", [(s * .058, .27, .09), (s * .062, .15, .13), (s * .064, .05, .145)], [.042, .027, .024], fur)
        a.add("coat", box((s * .064, .056, .17), (.045, .032, .075), .014), "d9c7b2")
    a.add("coat", ball((0, .27, -.235), .062, 2, lumps=.16, seed=9), "f4ecdd", smooth=False)
    return a


def horse():
    a = Asset("horse", ao=.45, floor=.5, seed=41)
    hide, dark = "8a5540", "3a2924"
    body = lambda p: mix("a66f52", hide, (p.y - .82) / .22) if p.y < 1.1 else mix(hide, "6f4230", (p.y - 1.35) / .25)
    a.add("coat", loft([(0, 1.2, -.84), (0, 1.21, -.73), (0, 1.17, -.48), (0, 1.12, -.1), (0, 1.15, .24), (0, 1.21, .5), (0, 1.26, .63)],
                       [(.09, .13), (.24, .29), (.305, .345), (.29, .33), (.295, .36), (.25, .34), (.13, .19)], n=14), body)
    a.add("coat", loft([(0, 1.22, .38), (0, 1.5, .61), (0, 1.72, .73), (0, 1.86, .77)], [(.15, .22), (.125, .185), (.092, .135), (.09, .115)], n=12), body)
    a.add("coat", loft([(0, 1.9, .71), (0, 1.875, .85), (0, 1.765, .98), (0, 1.685, 1.075), (0, 1.66, 1.12)],
                       [(.088, .1), (.108, .12), (.072, .088), (.064, .07), (.038, .04)], n=12),
          lambda p: lin("5b3b30") if p.z > 1.03 else lin("8f5a43"))
    a.add("coat", loft([(0, 1.985, .83), (0, 1.9, .965), (0, 1.79, 1.055)], [(.022, .012), (.033, .014), (.012, .01)], n=7), "e8d3b4")
    eyes(a, "coat", .1, 1.885, .87, .024)
    for s in (-1, 1):
        a.add("coat", egg((s * .038, 1.69, 1.128), (.015, .02, .012), 6, 5), "241816")
        a.add("coat", loft([(s * .062, 1.93, .73), (s * .085, 2.04, .72), (s * .095, 2.13, .72)], [(.038, .026), (.025, .016), (.003, .003)], n=8), "70442f")
    a.add("mane", loft([(0, 2.0, .8), (0, 1.99, .69), (0, 1.86, .6), (0, 1.69, .5), (0, 1.53, .36), (0, 1.47, .24)],
                       [(.022, .02), (.04, .07), (.045, .1), (.045, .11), (.04, .09), (.012, .02)], n=8), dark, smooth=False, jitter=.14)
    a.add("mane", loft([(0, 1.99, .78), (0, 1.97, .9), (0, 1.9, .95)], [(.034, .028), (.038, .02), (.006, .006)], n=7), dark, smooth=False)
    a.add("mane", loft([(0, 1.36, -.8), (0, 1.27, -.97), (0, 1.03, -1.05), (0, .78, -1.06), (0, .55, -1.02)],
                       [(.05, .05), (.095, .085), (.12, .095), (.095, .075), (.012, .012)], n=10), dark, smooth=False, jitter=.14)
    shade = lambda p: mix("33231e", hide, (p.y - .34) / .42)
    for i, (x, z) in enumerate([(x, z) for x in [-.2, .2] for z in [-.59, .42]]):
        name = f"horse-leg-{i}"
        if z > 0:
            leg(a, name, [(x * .9, 1.14, z), (x, .84, z + .005), (x, .56, z + .02), (x, .3, z), (x, .13, z + .01)],
                [.13, .08, .062, .045, .056], shade, hoof="241b19", n=9)
        else:
            leg(a, name, [(x * .9, 1.18, z + .02), (x, .86, z + .08), (x, .57, z - .09), (x, .32, z - .05), (x, .13, z - .02)],
                [.155, .098, .062, .047, .056], shade, hoof="241b19", n=9)
    a.add("blanket", loft([(0, 1.455, -.43), (0, 1.447, -.25), (0, 1.443, .02), (0, 1.462, .19)],
                          [(.265, .07), (.318, .07), (.318, .07), (.27, .065)], n=14),
          lambda p: lin("c9a46a") if p.z < -.36 or p.z > .12 else lin("7a3f35"))
    a.add("saddle", loft([(0, 1.565, -.36), (0, 1.55, -.27), (0, 1.52, -.1), (0, 1.535, .06), (0, 1.6, .14)],
                         [(.09, .03), (.215, .075), (.235, .055), (.17, .055), (.04, .04)], n=12), "5a3827")
    a.add("saddle", box((0, 1.63, .15), (.07, .09, .06), .022), "4a2e20")
    for s in (-1, 1):
        a.add("saddle", box((s * .315, 1.3, -.08), (.035, .34, .16), .012), "4f3122")
        a.add("saddle", box((s * .335, 1.03, -.06), (.022, .22, .045), .007), "3b2418")
        a.add("saddle", box((s * .34, .9, -.06), (.05, .04, .12), .008), "a39c8e", smooth=False)
    return a


# --------------------------------------------------------------------- rover ---
def wheel(a, name, c, outer, tyre=.37, width=.32):
    x, y, z = c
    n = 20
    stations = [(-width / 2, .82), (-width * .36, .97), (-width * .1, 1.0), (width * .1, 1.0), (width * .36, .97), (width / 2, .82)]
    verts, faces = [], []
    for off, scale in stations:
        for k in range(n):
            ang = 2 * math.pi * k / n
            tread = 1.0 if (k % 2 or abs(off) > width * .4) else .925
            r = tyre * scale * tread
            verts.append(Vector((x + off, y + math.sin(ang) * r, z + math.cos(ang) * r)))
    for i in range(len(stations) - 1):
        for k in range(n):
            p, q = i * n + k, i * n + (k + 1) % n
            faces.append((p, q, q + n, p + n))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple(range((len(stations) - 1) * n, len(stations) * n)))
    a.add(name, (verts, faces), "20282b", smooth=False)
    face = x + outer * (width / 2 + .006)
    a.add(name, drum((face, y, z), tyre * .6, .024, "x", 18), "b9b3a2")
    a.add(name, drum((face + outer * .006, y, z), tyre * .45, .024, "x", 18), "4b514f")
    for k in range(5):
        ang = 2 * math.pi * k / 5
        a.add(name, box((face + outer * .022, y + math.sin(ang) * tyre * .28, z + math.cos(ang) * tyre * .28),
                        (.016, .05, tyre * .5), .006, rot=(-ang, 0, 0)), "cfc9b6", smooth=False)
    a.add(name, drum((face + outer * .034, y, z), tyre * .15, .03, "x", 10), "8f897a")


def frustum(y0, y1, x0, x1, back0, front0, back1, front1):
    v = [(-x0, y0, back0), (x0, y0, back0), (x0, y0, front0), (-x0, y0, front0),
         (-x1, y1, back1), (x1, y1, back1), (x1, y1, front1), (-x1, y1, front1)]
    f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return [V(p) for p in v], f


def rover():
    a = Asset("rover", ao=.45, floor=.45, seed=43)
    sand, sand2, dark, metal = "c2a06a", "a8875a", "2b3a41", "8d9290"
    a.look = {"glass": {"rough": .16, "metal": .35}, "headlamps": {"glow": "fff0bd", "strength": .7, "rough": .3},
              "tail-lights": {"glow": "8a2018", "strength": .8}, "body": {"rough": .62, "metal": .08}}
    B = lambda c, s, col, bv=.03, rot=(0, 0, 0): a.add("body", box(c, s, bv, rot), col, smooth=False)
    B((0, .52, .0), (1.22, .24, 2.34), dark, .05)
    B((0, .84, -.16), (1.5, .42, 1.86), sand, .08)
    B((0, .87, .86), (1.34, .34, .66), sand, .08)
    B((0, 1.06, .83), (1.06, .07, .58), sand2, .03)
    B((0, .75, -.16), (1.53, .07, 1.7), dark, .012)
    for s in (-1, 1):
        B((s * .755, .91, -.02), (.02, .2, .62), sand2, .006)
        B((s * .77, .985, .13), (.025, .035, .13), dark, .008)
    B((0, .86, 1.19), (.82, .28, .05), "1d2528", .012)
    for i in range(6):
        B((-.3 + i * .12, .86, 1.222), (.035, .22, .02), metal, .006)
    for s in (-1, 1):
        a.add("body", drum((s * .54, .92, 1.185), .125, .06, "z", 14), dark)
        a.add("headlamps", drum((s * .54, .92, 1.222), .095, .03, "z", 14), "fff3c8")
        B((s * .62, .73, 1.19), (.13, .06, .045), "e39a3c", .012)
        a.add("tail-lights", box((s * .6, .92, -1.1), (.14, .2, .05), .016), "c4453a", smooth=False)
    B((0, .57, 1.33), (1.82, .17, .17), dark, .045)
    a.add("body", drum((0, .67, 1.37), .07, .34, "x", 12), metal)
    for s in (-1, 1):
        a.add("body", drum((s * .2, .67, 1.37), .09, .035, "x", 12), dark)
        a.add("body", loft([(s * .7, .6, 1.38), (s * .7, .98, 1.4), (s * .26, 1.02, 1.4)], .03, n=6), dark)
    a.add("body", loft([(-.3, 1.02, 1.4), (.3, 1.02, 1.4)], .03, n=6), dark)
    B((0, .6, -1.19), (1.8, .15, .15), dark, .04)
    for xi, x in enumerate((-.91, .91)):
        s = -1 if x < 0 else 1
        for z in (-.79, .79):
            B((x * .995, .815, z), (.36, .075, .5), dark, .025)
            B((x * .995, .715, z + .34), (.36, .07, .27), dark, .022, rot=(.85, 0, 0))
            B((x * .995, .715, z - .34), (.36, .07, .27), dark, .022, rot=(-.85, 0, 0))
        B((s * .83, .45, 0), (.24, .05, .72), metal, .014)
    a.add("glass", frustum(1.03, 1.52, .69, .615, -.9, .5, -.84, .32), "587f86", smooth=False)
    for s in (-1, 1):
        for low, high in [((s * .7, 1.03, .505), (s * .625, 1.53, .325)), ((s * .7, 1.03, -.91), (s * .625, 1.53, -.85)),
                          ((s * .7, 1.03, -.2), (s * .625, 1.53, -.24))]:
            a.add("body", loft([low, high], .038, n=6), sand, smooth=False)
        a.add("body", loft([(s * .7, 1.04, -.9), (s * .7, 1.04, .5)], .032, n=6), sand, smooth=False)
        a.add("body", loft([(s * .7, 1.14, .46), (s * .86, 1.17, .48)], .018, n=5), dark)
        B((s * .89, 1.2, .48), (.06, .14, .09), dark, .018)
    B((0, 1.575, -.27), (1.34, .1, 1.24), dark, .04)
    for s in (-1, 1):
        a.add("body", loft([(s * .55, 1.71, -.82), (s * .55, 1.71, .28)], .028, n=6), metal)
        for z in (-.8, -.27, .26):
            a.add("body", loft([(s * .55, 1.62, z), (s * .55, 1.71, z)], .022, n=5), metal)
    for z in (-.82, .28):
        a.add("body", loft([(-.56, 1.71, z), (.56, 1.71, z)], .028, n=6), metal)
    B((.17, 1.745, -.5), (.58, .2, .44), "6e5a3c", .025)
    B((.17, 1.85, -.5), (.6, .03, .12), "4c3d28", .006)
    a.add("body", drum((-.03, 1.74, -.06), .095, .9, "x", 12), "8f5a44")
    for s in (-.26, .2):
        a.add("body", drum((s, 1.74, -.06), .102, .04, "x", 12), "4c3d28")
    B((-.33, 1.75, -.52), (.2, .24, .32), "a4453a", .04)
    a.add("body", drum((0, .98, -1.19), .3, .17, "z", 18), "20282b", smooth=False)
    a.add("body", drum((0, .98, -1.285), .16, .03, "z", 16), "b9b3a2")
    a.add("body", drum((0, .98, -1.3), .06, .03, "z", 10), "4b514f")
    a.add("body", loft([(-.66, 1.55, -.84), (-.69, 2.12, -.93)], [.012, .006], n=5), dark)
    a.add("body", egg((-.69, 2.13, -.932), (.022, .022, .022), 6, 5), "e0843c")
    for xi, x in enumerate((-.91, .91)):
        for zi, z in enumerate((-.79, .79)):
            wheel(a, f"wheel-{xi}-{zi}", (x, .38, z), -1 if x < 0 else 1)
    return a


# -------------------------------------------------------------------- shrine ---
def shrine():
    a = Asset("shrine", ao=.7, floor=.45, seed=53)
    a.look = {"75ffdd": {"glow": "5cf2cf", "strength": 1.1, "rough": .25}}
    stone = lambda base: (lambda p: mix(base, "8f9a96", max(0, p.y - .05) * .12))
    rng = a.rng
    for (size, y, h, color) in [(3.8, .1, .22, "626a72"), (3.12, .3, .2, "6b737a"), (2.42, .49, .19, "747c82")]:
        per = 4
        w = size / per
        for i in range(per):
            for j in range(per):
                if 0 < i < per - 1 and 0 < j < per - 1 and y < .45:
                    continue
                x, z = -size / 2 + w * (i + .5), -size / 2 + w * (j + .5)
                a.add("stone", box((x, y + rng.uniform(-.008, .012), z), (w - .018, h, w - .018), .035),
                      color, smooth=False, jitter=.1)
    for x in (-1.35, 1.35):
        for z in (-1.35, 1.35):
            a.add("stone", box((x, .48, z), (.5, .2, .5), .04), "49545c", smooth=False)
            a.add("stone", loft([(x, .55, z), (x, 1.78, z)], [.235, .165], n=6), "4d5a62", smooth=False, jitter=.08)
            a.add("stone", box((x, 1.86, z), (.44, .13, .44), .035), "5d6a70", smooth=False)
            a.add("75ffdd", box((x, 2.02, z), (.11, .2, .11), .045, rot=(0, .785, 0)), "8affe4", smooth=False)
            ix, iz = -math.copysign(.196, x), -math.copysign(.196, z)
            for i, y in enumerate((.95, 1.18, 1.41)):
                a.add("75ffdd", box((x + ix * .72, y, z + iz * .72), (.04, .13, .04), .008, rot=(0, .785, 0)), "66e8c8", smooth=False)
    for i in range(14):
        ang = 2 * math.pi * i / 14 + rng.uniform(-.15, .15)
        r = rng.uniform(1.9, 2.12)
        s = rng.uniform(.09, .2)
        a.add("stone", ball((math.cos(ang) * r, s * .45, math.sin(ang) * r), (s, s * .7, s), 1, lumps=.22, seed=i + 1), "6a706c", smooth=False, jitter=.12)
    a.add("stone", loft([(0, .57, 0), (0, .68, 0), (0, .92, 0), (0, 1.0, 0)], [.52, .34, .24, .36], n=8), "454f57", smooth=False)
    mid, n, r = 1.62, 6, .34
    ring = [Vector((math.cos(2 * math.pi * i / n) * r, mid, math.sin(2 * math.pi * i / n) * r)) for i in range(n)]
    verts = [Vector((0, mid + .66, 0)), *ring, Vector((0, mid - .52, 0))]
    faces = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [(1 + i, 1 + (i + 1) % n, n + 1) for i in range(n)]
    a.add("75ffdd", (verts, faces), lambda p: mix("2fb795", "d6fff2", (p.y - 1.1) / 1.2), smooth=False, jitter=.14)
    for i in range(5):
        ang = 2 * math.pi * i / 5 + .4
        x, z, y = math.cos(ang) * .68, math.sin(ang) * .68, 1.45 + (i % 3) * .2
        a.add("75ffdd", ball((x, y, z), (.055, .12, .055), 1), "9dfbe4", smooth=False)
    return a


# ------------------------------------------------------------------- props ----
def menhir():
    """Weathered standing stone, about one unit tall so the game can scale its height."""
    a = Asset("menhir", ao=.5, floor=.45, seed=61)
    a.look = {"rune": {"glow": "2f9c82", "strength": .6, "rough": .45}}
    rng = a.rng

    def tone(p):
        grain = noise.noise(Vector((p.x * 3.3, p.y * 2.4, p.z * 3.3)))
        fleck = max(0, noise.noise(Vector((p.x * 9 + 4, p.y * 9, p.z * 9))) - .18)
        base = mix(mix("535e5b", "868e85", .5 + grain * 1.5), "aeb094", fleck * 1.4)
        moss = max(0, .3 - p.y) / .3 + max(0, noise.noise(Vector((p.x * 5 + 9, p.y * 4, p.z * 5)))) * (p.y < .7)
        return mix(base, "55703a", min(.9, moss * .9))

    levels = [(0, .39, .26), (.14, .37, .25), (.3, .34, .23), (.47, .36, .22), (.64, .33, .21), (.8, .31, .19),
              (.92, .25, .15), (1.02, .11, .07)]
    spine = [(rng.uniform(-.03, .03), y, rng.uniform(-.015, .015)) for y, _, _ in levels]
    verts, faces = loft(spine, [(x, z) for _, x, z in levels], n=11)

    def rough(v):
        front = 1 if v.z < .1 else .4  # keep the carved face flat enough to read
        big = Vector((noise.noise(v * 3.4 + Vector((3, 1, 2))), noise.noise(v * 3.4 + Vector((8, 4, 1))) * .6,
                      noise.noise(v * 3.4 + Vector((2, 9, 5)))))
        fine = Vector((noise.noise(v * 9 + Vector((1, 7, 3))), 0, noise.noise(v * 9 + Vector((6, 2, 8)))))
        return v + (big * .11 + fine * .05) * front

    a.add("stone", ([rough(v) for v in verts], faces), tone, smooth=False, jitter=.12)
    # An antenna-like rune: a stem with two rising arms.
    for x, y, w, h, turn in [(0, .55, .022, .34, 0), (.052, .65, .022, .15, -.72), (-.052, .65, .022, .15, .72),
                             (0, .34, .09, .02, 0)]:
        a.add("rune", box((x, y, .235 - (y - .5) * .075), (w, h, .06), .004, rot=(-.07, 0, turn)), "3fb296", smooth=False)
    for i in range(7):
        ang = 2 * math.pi * i / 7 + rng.uniform(-.3, .3)
        s = rng.uniform(.07, .15)
        x, z = math.cos(ang) * .42, math.sin(ang) * .31
        if i % 2:
            a.add("stone", ball((x, s * .3, z), (s, s * .65, s), 1, lumps=.24, seed=i + 3), "68706a", smooth=False, jitter=.14)
        else:
            a.add("stone", ball((x, s * .1, z), (s * 1.2, s * .45, s), 1, lumps=.3, seed=i + 11), "475f30", smooth=False, jitter=.16)
    return a


def mountain():
    """Ridged peak: radius 1, height 1, centred like the cone it replaces."""
    a = Asset("mountain", ao=.4, floor=.75, seed=71, ground=False)
    rng = a.rng
    n, rings = 22, 8
    verts = [Vector((0, .5, 0))]
    for j in range(1, rings + 1):
        r = j / rings
        for i in range(n):
            ang = 2 * math.pi * (i + (j % 2) * .5) / n
            around = Vector((math.cos(ang), math.sin(ang), 0))
            ridge = 1 - abs(noise.noise(around * 1.7 + Vector((0, 0, r * 1.6)))) * 2.2
            shoulder = .2 * math.exp(-((r - .46) / .16) ** 2 - (math.sin((ang - 2.2) / 2) / .28) ** 2)
            h = (1 - r) ** 1.22 + math.sin(math.pi * r) * (ridge - .55) * .2 + shoulder
            h += rng.uniform(-.022, .022) * (j < rings)
            reach = r * (1 + .2 * noise.noise(around * 1.9 + Vector((4, 2, 0))))  # angle only, so rings never fold
            verts.append(Vector((math.cos(ang) * reach, -.5 + max(0, min(1, h)) * (j < rings), math.sin(ang) * reach)))
    faces = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for j in range(rings - 1):
        for i in range(n):
            a0, a1 = 1 + j * n + i, 1 + j * n + (i + 1) % n
            b0, b1 = a0 + n, a1 + n
            if j % 2:
                faces += [(a0, a1, b1), (a0, b1, b0)]
            else:
                faces += [(a0, a1, b0), (a1, b1, b0)]

    def tone(p):
        h = p.y + .5
        wobble = noise.noise(Vector((p.x * 5, p.y * 3, p.z * 5)))
        rock = mix("566a74", "8393a0", (h - .25) * 1.8 + wobble * .8)
        base = mix("3f5f4c", "5b7462", h * 3 + wobble)
        c = mix(base, rock, (h - .2 - wobble * .16) * 7)
        return mix(c, "eef3f7", (h - .6 - wobble * .22) * 12)

    a.add("rock", (verts, faces), tone, smooth=False, jitter=.07)
    return a


def crate():
    """0.84 m shipping crate with planks, edge frame, braces and nails; base at y=0."""
    a = Asset("crate", ao=.22, floor=.5, seed=67)
    size, half, t = .84, .42, .075
    inner = size - 2 * t

    def wood(base):
        return lambda p: mix(base, "c49a64", max(0, noise.noise(Vector((p.x * 11, p.y * 2, p.z * 11)))) * .8)

    a.add("wood", box((0, half, 0), (size - .08, size - .08, size - .08)), "3d2a1b", smooth=False)
    w = inner / 3
    for i in range(3):
        o = -inner / 2 + w * (i + .5)
        for side in (-1, 1):
            a.add("wood", box((o, half, side * (half - .032)), (w - .014, inner, .03), .006), wood("93693f"), smooth=False, jitter=.16)
            a.add("wood", box((side * (half - .032), half, o), (.03, inner, w - .014), .006), wood("93693f"), smooth=False, jitter=.16)
        a.add("wood", box((o, size - .032, 0), (w - .014, .03, inner), .006), wood("a2764a"), smooth=False, jitter=.16)
    e = half - t / 2
    for x in (-e, e):
        for z in (-e, e):
            a.add("wood", box((x, half, z), (t, size, t), .012), wood("684629"), smooth=False, jitter=.1)
    for y in (t / 2, size - t / 2):
        for q in (-e, e):
            a.add("wood", box((0, y, q), (inner, t, t), .012), wood("70502f"), smooth=False, jitter=.1)
            a.add("wood", box((q, y, 0), (t, t, inner), .012), wood("70502f"), smooth=False, jitter=.1)
    brace = math.hypot(inner, inner) - .07
    for side in (-1, 1):
        a.add("wood", box((0, half, side * (half - .012)), (brace, .075, .022), .008, rot=(0, 0, side * math.pi / 4)), wood("7c5833"), smooth=False)
        a.add("wood", box((side * (half - .012), half, 0), (.022, .075, brace), .008, rot=(side * math.pi / 4, 0, 0)), wood("7c5833"), smooth=False)
        for u in (-e, e):
            for y in (t / 2, size - t / 2):
                a.add("wood", drum((u, y, side * (half + .003)), .015, .012, axis="z", n=6), "33302e", smooth=False)
                a.add("wood", drum((side * (half + .003), y, u), .015, .012, axis="x", n=6), "33302e", smooth=False)
    return a


BUILDERS = {
    "pine": pine, "aspen": aspen, "cedar": cedar, "willow": willow,
    "explorer": lambda: character(True), "resident": lambda: character(False),
    "deer": deer, "sheep": sheep, "duck": duck, "chicken": chicken, "fox": fox, "hare": hare, "horse": horse,
    "rover": rover, "shrine": shrine, "menhir": menhir, "crate": crate, "mountain": mountain,
}


def export(path):
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_normals=True,
                              export_texcoords=False, export_materials="EXPORT", export_vertex_color="ACTIVE",
                              export_animations=False, export_skins=False, export_morph=False)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*", choices=[[], *BUILDERS], default=[])
    ap.add_argument("--raw", type=Path)
    ap.add_argument("--no-pack", action="store_true")
    args = ap.parse_args(argv)
    raw = args.raw or Path(tempfile.mkdtemp(prefix="pinefall-"))
    raw.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    gltfpack = ROOT / "node_modules/.bin/gltfpack"
    if not args.no_pack and not gltfpack.exists():
        sys.exit("gltfpack is missing; run npm ci first or pass --no-pack.")
    for name in args.names or BUILDERS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        asset = BUILDERS[name]()
        objects = asset.build()
        tris = sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)
        source = raw / f"{name}.glb"
        export(source)
        target = OUT / f"{name}.glb"
        if args.no_pack:
            shutil.copy(source, target)
        else:
            # -vpf keeps float positions so barkUV can still measure the trunks.
            subprocess.run([str(gltfpack), "-i", str(source), "-o", str(target), "-cc", "-kn", "-km", "-vpf", "-vc", "12"],
                           check=True, stdout=subprocess.DEVNULL)
        print(f"ASSET {name:9} tris={tris:5} parts={len(objects):2} {target.stat().st_size / 1024:6.1f} KB")


main()
