"""Build an original, non-branded car body in Blender and export it as GLB.

Everything is parametric geometry written here: no mesh, texture or profile is taken from a
real car, and nothing carries a marque. The body is a loft of closed cross-sections with a
beltline, a shoulder and tumblehome, smoothed by a subdivision surface and then cut for the
wheel arches, so it reads as a car from any angle instead of a slab with a box on top.

Usage:
  blender --background --factory-startup --python build_car.py -- --out /tmp/car --views
"""

import argparse
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector


# ---------------------------------------------------------------- geometry helpers


def ring(station, steps=24):
    """One closed cross-section, as a list of (x, y, z) points.

    The section runs: floor edge -> side -> shoulder -> roof edge -> across the roof -> and
    back down the other side. `w` is the half width at the floor, `wb` at the shoulder,
    `wr` at the roof, so the sides can taper (tumblehome) instead of bulging.
    """
    z = station["z"]
    w, wb, wr = station["w"], station["wb"], station["wr"]
    y0, y1, y2 = station["y0"], station["y1"], station["y2"]
    pts = []
    # right side, floor to shoulder: a slight outward curve
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = w + (wb - w) * (t ** 0.6)
        y = y0 + (y1 - y0) * t
        pts.append((x, y, z))
    # shoulder to roof edge, tapering in
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = wb + (wr - wb) * t
        y = y1 + (y2 - y1) * t
        pts.append((x, y, z))
    # across the roof, right to left
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = wr - 2 * wr * t
        y = y2 - 0.015 * math.sin(math.pi * t)
        pts.append((x, y, z))
    # left side, roof edge back down to the floor
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = -wr + (wr - wb) * t
        y = y2 + (y1 - y2) * t
        pts.append((x, y, z))
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = wb - (wb - w) * t
        y = y1 + (y0 - y1) * t
        pts.append((x, y, z))
    # close the floor
    for i in range(steps // 4):
        t = i / (steps / 4)
        x = -w + 2 * w * t
        y = y0
        pts.append((x, y, z))
    return pts


def loft(name, stations, steps=24, smooth=True):
    """A closed shell through the stations, capped at both ends."""
    rings = [ring(s, steps) for s in stations]
    n = len(rings[0])
    bm = bmesh.new()
    grid = [[bm.verts.new(p) for p in r] for r in rings]
    bm.verts.ensure_lookup_table()
    for i in range(len(grid) - 1):
        a, b = grid[i], grid[i + 1]
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((a[j], a[k], b[k], b[j]))
    # caps: an n-gon at each end
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob


def add_subsurf(ob, levels=2):
    m = ob.modifiers.new("subsurf", "SUBSURF")
    m.levels = levels
    m.render_levels = levels
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)


def cut_arch(body, x, y, z, radius, depth=0.45, segs=32):
    """A wheel arch: a cylinder cut sideways into the shell."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=segs, radius=radius, depth=depth, location=(x, y, z),
        rotation=(0, math.pi / 2, 0),
    )
    cutter = bpy.context.object
    m = body.modifiers.new("arch", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.object = cutter
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def add_wheel(name, x, y, z, radius, width, spokes=6):
    """Tyre plus a rim with spokes, as one object."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=40, radius=radius, depth=width, location=(x, y, z),
        rotation=(0, math.pi / 2, 0),
    )
    tyre = bpy.context.object
    tyre.name = name
    bpy.ops.object.shade_smooth()
    for i in range(spokes):
        a = (i / spokes) * math.tau
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x + width * 0.55, y + math.cos(a) * radius * 0.32, z + math.sin(a) * radius * 0.32),
        )
        s = bpy.context.object
        s.scale = (width * 0.12, radius * 0.55, 0.03)
        s.rotation_euler = (a, 0, 0)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
    return tyre


def decimate(ob, target_triangles):
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris <= target_triangles:
        return
    ratio = max(0.02, target_triangles / tris)
    m = ob.modifiers.new("dec", "DECIMATE")
    m.ratio = ratio
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = name
    return ob


# ---------------------------------------------------------------- the car


def stations_for(kind):
    """The car's own profile: nose, bonnet, cabin, boot. Not any real car's."""
    if kind == "coupe":
        return [
            dict(z=2.05, w=0.62, wb=0.74, wr=0.60, y0=0.30, y1=0.60, y2=0.66),
            dict(z=1.80, w=0.78, wb=0.88, wr=0.72, y0=0.22, y1=0.68, y2=0.74),
            dict(z=1.35, w=0.86, wb=0.94, wr=0.80, y0=0.18, y1=0.76, y2=0.82),
            dict(z=0.75, w=0.88, wb=0.95, wr=0.84, y0=0.16, y1=0.82, y2=0.90),
            dict(z=0.05, w=0.88, wb=0.95, wr=0.86, y0=0.16, y1=0.86, y2=1.02),
            dict(z=-0.55, w=0.88, wb=0.95, wr=0.86, y0=0.16, y1=0.88, y2=1.14),
            dict(z=-1.15, w=0.86, wb=0.94, wr=0.82, y0=0.18, y1=0.88, y2=1.20),
            dict(z=-1.70, w=0.80, wb=0.90, wr=0.74, y0=0.22, y1=0.86, y2=1.12),
            dict(z=-2.05, w=0.66, wb=0.78, wr=0.62, y0=0.30, y1=0.78, y2=0.92),
        ]
    return [
        dict(z=2.25, w=0.70, wb=0.82, wr=0.68, y0=0.42, y1=0.86, y2=0.94),
        dict(z=1.95, w=0.86, wb=0.96, wr=0.82, y0=0.34, y1=0.94, y2=1.02),
        dict(z=1.45, w=0.94, wb=1.02, wr=0.90, y0=0.30, y1=1.00, y2=1.10),
        dict(z=0.80, w=0.96, wb=1.03, wr=0.92, y0=0.28, y1=1.04, y2=1.20),
        dict(z=0.00, w=0.96, wb=1.03, wr=0.92, y0=0.28, y1=1.08, y2=1.34),
        dict(z=-0.80, w=0.96, wb=1.03, wr=0.92, y0=0.28, y1=1.10, y2=1.44),
        dict(z=-1.55, w=0.94, wb=1.01, wr=0.90, y0=0.30, y1=1.10, y2=1.46),
        dict(z=-2.10, w=0.88, wb=0.96, wr=0.84, y0=0.34, y1=1.06, y2=1.36),
        dict(z=-2.35, w=0.74, wb=0.84, wr=0.70, y0=0.42, y1=1.00, y2=1.16),
    ]


def build(kind="coupe"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stations = stations_for(kind)
    body = loft("body", stations, steps=32)
    add_subsurf(body, 2)
    # wheel arches
    front_z, rear_z = (1.35, -1.35) if kind == "coupe" else (1.45, -1.45)
    radius = 0.40 if kind == "coupe" else 0.47
    for x in (0.95, -0.95):
        cut_arch(body, x, 0.55, front_z, radius)
        cut_arch(body, x, 0.55, rear_z, radius)
    wheels = []
    for name, x, z in (
        ("wheel_fl", -0.88, front_z), ("wheel_fr", 0.88, front_z),
        ("wheel_rl", -0.88, rear_z), ("wheel_rr", 0.88, rear_z),
    ):
        wheels.append(add_wheel(name, x, 0.36 if kind == "coupe" else 0.44, z,
                                0.34 if kind == "coupe" else 0.40, 0.20))
    car = join([body] + wheels, f"{kind}_preview")
    # the model is authored in glTF's frame (Y up, Z forward); Blender's world is Z up
    car.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.objects.active = car
    bpy.ops.object.transform_apply(rotation=True)
    return car


def export(car, out_dir, kind, target):
    decimate(car, target)
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f"{kind}.{target}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    car.select_set(True)
    bpy.context.view_layer.objects.active = car
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True,
    )
    tris = sum(len(p.vertices) - 2 for p in car.data.polygons)
    return path, tris, os.path.getsize(path)


def render_views(car, out_dir, kind):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 800, 560
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.06, 0.08, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world
    bpy.ops.object.light_add(type="AREA", location=(3, -4, 4))
    bpy.context.object.data.energy = 800
    bpy.context.object.data.size = 6
    bpy.ops.object.light_add(type="AREA", location=(-4, 2, 3))
    bpy.context.object.data.energy = 300
    bpy.context.object.data.size = 6
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 60
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    target = Vector((0, 0, 0.72))
    views = {
        "front_quarter": Vector((4.4, -4.4, 2.6)),
        "side": Vector((7.4, 0.0, 1.5)),
        "rear_quarter": Vector((-4.4, 4.4, 2.6)),
        "front": Vector((0.2, -6.8, 1.5)),
    }
    for name, pos in views.items():
        cam.location = pos
        d = target - pos
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{kind}-{name}.png")
        bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/car")
    ap.add_argument("--kind", default="coupe")
    ap.add_argument("--views", action="store_true")
    ap.add_argument("--target", type=int, default=0)
    a = ap.parse_args(argv)
    car = build(a.kind)
    for target in ([a.target] if a.target else [120000, 40000, 7000]):
        path, tris, size = export(car, a.out, a.kind, target)
        print(f"EXPORT {path} tris={tris} bytes={size}")
    if a.views:
        render_views(car, a.out, a.kind)


main()
