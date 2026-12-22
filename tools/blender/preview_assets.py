"""Re-import exported GLBs and render one contact sheet to check them by eye.

    /tmp/blender-env/bin/blender --background --python tools/blender/preview_assets.py -- \
        GLB_DIR sheet.png [--azimuth 35] [names...]

Point GLB_DIR at build_assets.py --raw output: Blender cannot read meshopt files.
"""
import argparse
import math
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from PIL import Image, ImageDraw

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("folder", type=Path)
ap.add_argument("sheet", type=Path)
ap.add_argument("names", nargs="*")
ap.add_argument("--azimuth", type=float, default=35)
ap.add_argument("--elevation", type=float, default=18)
ap.add_argument("--cell", type=int, default=400)
ap.add_argument("--columns", type=int, default=5)
args = ap.parse_args(argv)
names = args.names or sorted(p.stem for p in args.folder.glob("*.glb"))
tiles = Path(tempfile.mkdtemp())

for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.folder / f"{name}.glb"))
    scene = bpy.context.scene
    corners = [o.matrix_world @ Vector(c) for o in scene.objects if o.type == "MESH" for c in o.bound_box]
    low = Vector([min(c[i] for c in corners) for i in range(3)])
    high = Vector([max(c[i] for c in corners) for i in range(3)])
    centre, span = (low + high) / 2, (high - low).length
    mesh = bpy.data.meshes.new("floor")
    mesh.from_pydata([(-60, -60, min(0, low.z)), (60, -60, min(0, low.z)), (60, 60, min(0, low.z)), (-60, 60, min(0, low.z))], [], [(0, 1, 2, 3)])
    ground = bpy.data.materials.new("ground")
    ground.use_nodes = True
    ground.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.16, .2, .11, 1)
    ground.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
    mesh.materials.append(ground)
    scene.collection.objects.link(bpy.data.objects.new("floor", mesh))
    # Game +Z (the front of every model) arrives as Blender -Y.
    az, el = math.radians(args.azimuth), math.radians(args.elevation)
    direction = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    cam = bpy.data.cameras.new("cam")
    cam.type, cam.ortho_scale = "ORTHO", span * 1.0
    camera = bpy.data.objects.new("cam", cam)
    camera.location = centre + direction * 30
    camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.color, sun.angle = 3.2, (1, .93, .82), .2
    lamp = bpy.data.objects.new("sun", sun)
    lamp.rotation_euler = (math.radians(48), math.radians(12), math.radians(args.azimuth - 40))
    scene.collection.objects.link(lamp)
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (.55, .66, .75, 1)
    background.inputs["Strength"].default_value = .75
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = args.cell
    scene.render.filepath = str(tiles / f"{name}.png")
    bpy.ops.render.render(write_still=True)

rows = math.ceil(len(names) / args.columns)
sheet = Image.new("RGB", (args.cell * min(args.columns, len(names)), args.cell * rows), (30, 34, 38))
draw = ImageDraw.Draw(sheet)
for i, name in enumerate(names):
    x, y = (i % args.columns) * args.cell, (i // args.columns) * args.cell
    sheet.paste(Image.open(tiles / f"{name}.png").convert("RGB"), (x, y))
    draw.text((x + 10, y + 8), name, fill=(20, 24, 28))
sheet.save(args.sheet)
print("sheet", args.sheet)
