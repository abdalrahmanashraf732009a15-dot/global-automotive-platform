"""Build an original, non-branded preview car in Blender and export it as GLB.

Everything is parametric geometry written here: no mesh, texture or profile is taken from a
real car, and nothing carries a marque.

Second pass, after the first one was rejected on sight. What changed:
  - one wheel object, built at the origin around a single X axis (torus tyre, rim, spokes in
    the rim's plane), then four linked duplicates at the arch centres, so a wheel cannot drift
    off its own hub;
  - the arch cutter is a cylinder on the same X axis, centred on the wheel, radius +7 cm,
    depth across the whole body, exact solver, applied before anything else touches the mesh;
  - no subdivision surface: the loft is dense enough on its own, so the cage cannot shrink
    away from the proportions the stations describe;
  - cameras fixed on the car's real dimensions (4.5 m x 1.9 m x 1.35 m).

Usage:
  blender --background --factory-startup --python build_car.py -- --out DIR [--views]
"""

import argparse
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

LENGTH, WIDTH, HEIGHT = 4.5, 1.9, 1.35
WHEEL_R, WHEEL_W = 0.34, 0.22
ARCH_R = WHEEL_R + 0.07


# ---------------------------------------------------------------- the shell


def ring_points(st, steps=40):
    """One closed cross-section: floor -> side -> shoulder -> roof -> and back."""
    z = st["z"]
    w, wb, wr = st["w"], st["wb"], st["wr"]
    y0, y1, y2 = st["y0"], st["y1"], st["y2"]
    q = steps // 5
    pts = []
    for i in range(q):  # right flank, floor to shoulder
        t = i / q
        pts.append((w + (wb - w) * t**0.65, y0 + (y1 - y0) * t, z))
    # a tight pair at the beltline: the surface turns there instead of blending through,
    # which is what reads as a shoulder crease without a subdivision surface
    for d in (0.0, 0.045):
        pts.append((wb + (wr - wb) * (d / max(1e-6, y2 - y1)), y1 + d, z))
    for i in range(1, q):  # shoulder to roof edge
        t = i / q
        pts.append((wb + (wr - wb) * t, y1 + (y2 - y1) * t, z))
    for i in range(q):  # roof, right to left
        t = i / q
        pts.append((wr - 2 * wr * t, y2 - 0.012 * math.sin(math.pi * t), z))
    for i in range(q):  # left roof edge down to the left shoulder
        t = i / q
        pts.append((-wr + (wr - wb) * t, y2 + (y1 - y2) * t, z))
    for i in range(q):  # left flank down to the floor
        t = i / q
        pts.append((-wb + (wb - w) * t, y1 + (y0 - y1) * t, z))
    for i in range(steps - 5 * q):  # close the floor
        t = i / max(1, (steps - 5 * q))
        pts.append((-w + 2 * w * t, y0, z))
    return pts


def resample(stations, count):
    """More stations along the length, linearly between the authored ones."""
    out = []
    last = len(stations) - 1
    for i in range(count):
        t = (i / (count - 1)) * last
        i0 = min(int(t), last)
        i1 = min(i0 + 1, last)
        f = t - i0
        a, b = stations[i0], stations[i1]
        out.append({k: a[k] + (b[k] - a[k]) * f for k in ("z", "w", "wb", "wr", "y0", "y1", "y2")})
    return out


def loft(name, stations, steps=40, mat_fn=None):
    rings = [ring_points(s, steps) for s in stations]
    n = len(rings[0])
    bm = bmesh.new()
    grid = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(grid) - 1):
        a, b = grid[i], grid[i + 1]
        for j in range(n):
            k = (j + 1) % n
            f = bm.faces.new((a[j], a[k], b[k], b[j]))
            if mat_fn is not None:
                f.material_index = mat_fn(j)
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def mark_creases(ob, angle_deg=30.0):
    """Edges the surface turns sharply at become sharp edges, so the export keeps a hard
    line there instead of smoothing it away. No subdivision surface is used, so there is
    nothing for support loops to hold: the marked edges are the crease."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    sharp = 0
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(angle_deg):
            e.smooth = False
            sharp += 1
    bm.to_mesh(ob.data)
    bm.free()
    return sharp


def paint_glass(body, stations, steps, kind):
    """The band between the shoulder line and the roof edge is the greenhouse: one material
    change on the same loft, not extra geometry.

    Assigned by ring index right after the loft is built, before the arch boolean runs:
    the boolean rewrites the face order, so the same index range applied afterwards landed
    on the nose and scattered glass there. By index the band's edges follow ring lines and
    come out straight instead of stepped."""
    body.data.materials.append(get_mat("glass", (0.012, 0.016, 0.022), 0.0, 0.06))
    q = steps // 5
    n = len(ring_points(stations[0], steps))
    zmin, zmax = (-1.28, 0.92) if kind == "coupe" else (-1.42, 1.02)
    cabin = [i for i, st in enumerate(stations) if zmin <= st["z"] <= zmax]
    if not cabin:
        return 0
    lo, hi = min(cabin), max(cabin)
    bands = [(q, 2 * q - 1), (3 * q, 4 * q - 1)]
    painted = 0
    for i in range(lo, hi):
        for j0, j1 in bands:
            for j in range(j0, j1 + 1):
                idx = i * n + j
                if idx < len(body.data.polygons):
                    body.data.polygons[idx].material_index = 1
                    painted += 1
    return painted


CABIN = [
    # y0 sits just above the body's deck line: the tub's deck runs at about 0.93, and a
    # cabin that starts below it lets the deck poke up through the side glass as red
    # spikes along the window's lower edge.
    dict(z=1.02, w=0.56, wb=0.52, wr=0.40, y0=0.95, y1=0.97, y2=1.02),
    dict(z=0.72, w=0.66, wb=0.62, wr=0.50, y0=0.96, y1=1.00, y2=1.20),
    dict(z=0.30, w=0.73, wb=0.69, wr=0.58, y0=0.96, y1=1.02, y2=1.34),
    dict(z=-0.30, w=0.74, wb=0.70, wr=0.60, y0=0.96, y1=1.02, y2=1.36),
    dict(z=-0.85, w=0.73, wb=0.69, wr=0.58, y0=0.96, y1=1.01, y2=1.32),
    dict(z=-1.30, w=0.70, wb=0.65, wr=0.52, y0=0.95, y1=1.00, y2=1.24),
    dict(z=-1.58, w=0.62, wb=0.57, wr=0.44, y0=0.94, y1=0.97, y2=1.06),
]


def cabin_for(kind):
    if kind == "hatch":
        return HATCH_CABIN
    """The cabin follows the variant: a sedan's is longer, an SUV's taller and more
    upright, a hatchback's runs back to the tail with no separate boot."""
    if kind == "sedan":
        return scaled(CABIN, zs=1.18, ys=1.05)
    if kind == "suv":
        return scaled(CABIN, zs=1.02, ys=1.16)
    if kind == "hatch":
        return scaled(CABIN, zs=0.82, ys=1.08, zshift=-0.18)
    return CABIN


def build_cabin(kind="coupe"):
    """The greenhouse as its own volume: a raked windshield, a roof, and a rear glass at a
    different rake. The dark band it replaces was a material on the flank, which is why it
    read as a stripe painted on the body rather than a cabin standing on it."""
    stations = resample(cabin_for(kind), 40)
    CABIN_STATIONS[0] = stations
    cab = loft("cabin", stations, steps=RING // 2)
    glass = get_mat("glass", (0.012, 0.016, 0.022), 0.0, 0.06)
    body = get_mat("body", (0.62, 0.06, 0.08), 0.2, 0.35)
    cab.data.materials.append(body)
    zs = [st["z"] for st in stations]

    def roof_at(z):
        for i in range(len(zs) - 1):
            if zs[i] >= z >= zs[i + 1]:
                t = (zs[i] - z) / max(1e-9, zs[i] - zs[i + 1])
                return stations[i]["y2"] + (stations[i + 1]["y2"] - stations[i]["y2"]) * t
        return stations[-1]["y2"]

    glass_parts = cut_windows(cab)
    return cab, glass_parts





KIND = [(1.0, 1.0, 0.0)]
CABIN_STATIONS = [[]]


def cut_windows(cab):
    """Real openings, not a material split: each window is a recess cut into the cabin
    (5-6 cm deep), with a thin glass panel set inside it. A colour change on the surface
    was what read as a painted stripe."""
    # Every cutter comes from this kind's own cabin stations: its side band, its rake at
    # the front, its rake at the back. Fixed numbers were what threw the other variants'
    # glass into the air.
    st = CABIN_STATIONS[0]
    z0, z1 = st[0]["z"], st[-1]["z"]
    mid = st[len(st) // 2]
    band_y = (mid["y1"] + mid["y2"]) * 0.5
    band_h = (mid["y2"] - mid["y1"]) * 1.05
    side_z = (z0 + z1) * 0.5
    side_len = abs(z0 - z1) * 0.92
    width = mid["w"]

    def rake(a, b):
        dz = a["z"] - b["z"]
        dy = b["y2"] - a["y2"]
        return math.atan2(dy, dz) if abs(dz) > 1e-6 else 0.0

    front_rake = rake(st[0], st[1])
    rear_rake = rake(st[-1], st[-2])
    front_y = (st[0]["y2"] + st[1]["y2"]) * 0.5
    rear_y = (st[-1]["y2"] + st[-2]["y2"]) * 0.5
    front_z = (st[0]["z"] + st[1]["z"]) * 0.5
    rear_z = (st[-1]["z"] + st[-2]["z"]) * 0.5

    specs = [
        ((width * 0.97, band_y, side_z), (0.26, band_h, side_len), 0.0),
        ((-width * 0.97, band_y, side_z), (0.26, band_h, side_len), 0.0),
        ((0.0, front_y, front_z), (0.95, 0.30, 0.46), front_rake),
        ((0.0, rear_y, rear_z), (0.95, 0.30, 0.44), rear_rake),
    ]
    for loc, dims, rot in specs:
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        c = bpy.context.object
        c.scale = dims
        c.rotation_euler = (rot, 0, 0)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        m = cab.modifiers.new("win", "BOOLEAN")
        m.operation = "DIFFERENCE"
        m.solver = "EXACT"
        m.object = c
        bpy.context.view_layer.objects.active = cab
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(c, do_unlink=True)

    # glass, set a little inside each opening so the window has depth
    glass = get_mat("glass", (0.012, 0.016, 0.022), 0.0, 0.06)
    panels = [
        ((width * 0.91, band_y, side_z), (0.02, band_h * 0.88, side_len * 0.97), 0.0),
        ((-width * 0.91, band_y, side_z), (0.02, band_h * 0.88, side_len * 0.97), 0.0),
        ((0.0, front_y - 0.03, front_z), (0.90, 0.02, 0.42), front_rake),
        ((0.0, rear_y - 0.03, rear_z), (0.90, 0.02, 0.40), rear_rake),
    ]
    parts = []
    for loc, dims, rot in panels:
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        g = bpy.context.object
        g.scale = dims
        g.rotation_euler = (rot, 0, 0)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        g.data.materials.append(glass)
        parts.append(g)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    win = bpy.context.object
    win.name = "cabin_glass"
    return win


def build_lamps():
    """A recessed grille and two headlamps: the flat nose had no features at all."""
    lamp = get_mat("lamp", (0.86, 0.88, 0.92), 0.35, 0.18)
    grille = get_mat("grille", (0.03, 0.035, 0.04), 0.2, 0.55)
    parts = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.52, 2.10))
    g = bpy.context.object
    g.scale = (0.86, 0.17, 0.10)
    bpy.ops.object.transform_apply(scale=True)
    g.data.materials.append(grille)
    parts.append(g)
    for x in (-0.60, 0.60):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0.72, 2.06))
        l = bpy.context.object
        l.scale = (0.26, 0.10, 0.07)
        bpy.ops.object.transform_apply(scale=True)
        l.data.materials.append(lamp)
        parts.append(l)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    nose = bpy.context.object
    nose.name = "front_details"

    tail = get_mat("tail", (0.55, 0.05, 0.06), 0.3, 0.25)
    rear = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.76, -2.10))
    bar = bpy.context.object
    bar.scale = (1.02, 0.055, 0.06)
    bpy.ops.object.transform_apply(scale=True)
    bar.data.materials.append(tail)
    rear.append(bar)
    for x in (-0.58, 0.58):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0.80, -2.02))
        t = bpy.context.object
        t.scale = (0.24, 0.09, 0.11)
        bpy.ops.object.transform_apply(scale=True)
        t.data.materials.append(tail)
        rear.append(t)
    bpy.ops.object.select_all(action="DESELECT")
    for o in rear:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rear[0]
    bpy.ops.object.join()
    back = bpy.context.object
    back.name = "rear_details"
    bpy.ops.object.select_all(action="DESELECT")
    for o in (nose, back):
        o.select_set(True)
    bpy.context.view_layer.objects.active = nose
    bpy.ops.object.join()
    details = bpy.context.object
    details.name = "details"
    return details


def with_arches(stations, arch_zs, wheel_y=None, radius=None):
    """The wheel arches are part of the profile, not a boolean cut.

    A cylinder cut through the shell destroyed the hatchback's body outright and left the
    coupe with 388 open boundary edges. Lifting the floor of the stations that sit over a
    wheel gives the same opening and keeps the mesh closed."""
    wy = WHEEL_R if wheel_y is None else wheel_y
    r = ARCH_R if radius is None else radius
    out = []
    for st in stations:
        q = dict(st)
        lift = q["y0"]
        for az in arch_zs:
            dz = abs(q["z"] - az)
            if dz < r:
                lift = max(lift, wy + math.sqrt(max(0.0, r * r - dz * dz)))
        q["y0"] = min(lift, q["y1"] - 0.05)
        out.append(q)
    return out


def cut_arch(body, centre_y, centre_z, depth):
    """A cylinder on the X axis, centred on the wheel, cut with the exact solver."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=ARCH_R, depth=depth, location=(0, centre_y, centre_z),
        rotation=(0, math.pi / 2, 0),
    )
    cutter = bpy.context.object
    m = body.modifiers.new("arch", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.solver = "EXACT"
    m.object = cutter
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def mat(name, colour, metallic, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    return m


def get_mat(name, colour, metallic, rough):
    """Materials live in the scene: wipe() removes them between LOD builds, so look them
    up every time instead of holding a reference."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = mat(name, colour, metallic, rough)
    return m


STATIONS = 140   # stations along the length
RING = 96        # segments around each station


def make_wheel(name):
    TIRE = get_mat("tire", (0.03, 0.03, 0.035), 0.0, 0.85)
    RIM = get_mat("rim", (0.72, 0.73, 0.75), 0.9, 0.3)
    """One wheel, built at the origin around a single X axis."""
    parts = []
    bpy.ops.mesh.primitive_torus_add(
        major_radius=WHEEL_R - WHEEL_W / 2, minor_radius=WHEEL_W / 2,
        major_segments=44, minor_segments=16, location=(0, 0, 0),
        rotation=(0, math.pi / 2, 0),
    )
    tyre = bpy.context.object
    tyre.data.materials.append(TIRE)
    parts.append(tyre)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=44, radius=WHEEL_R * 0.66, depth=WHEEL_W * 0.7,
        location=(0, 0, 0), rotation=(0, math.pi / 2, 0),
    )
    rim = bpy.context.object
    rim.data.materials.append(RIM)
    parts.append(rim)
    for i in range(5):
        a = (i / 5) * math.tau
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
        spoke = bpy.context.object
        spoke.scale = (WHEEL_W * 0.28, WHEEL_R * 0.52, 0.035)
        spoke.rotation_euler = (a, 0, 0)
        spoke.location = (0, math.cos(a) * WHEEL_R * 0.34, math.sin(a) * WHEEL_R * 0.34)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        spoke.data.materials.append(RIM)
        parts.append(spoke)
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    wheel = bpy.context.object
    wheel.name = name
    bpy.ops.object.shade_smooth()
    mark_creases(wheel, 45.0)
    return wheel


FAMILY = ("coupe", "sedan", "suv", "hatch")


def scaled(profile, zs=1.0, ys=1.0, zshift=0.0):
    """The family is one parametric body: each variant is the coupe's profile with its
    length, height and station positions scaled, not a new shape written by hand."""
    out = []
    for st in profile:
        q = dict(st)
        q["z"] = st["z"] * zs + zshift
        for k in ("y0", "y1", "y2"):
            q[k] = st[k] * ys
        q["w"] = st["w"] * (1.0 + (ys - 1.0) * 0.15)
        q["wb"] = st["wb"] * (1.0 + (ys - 1.0) * 0.15)
        q["wr"] = st["wr"] * (1.0 + (ys - 1.0) * 0.15)
        out.append(q)
    return out


HATCH_BODY = [
    # A hatchback is its own numbers, not a shrunken coupe: 3.9 m long, a high beltline
    # and an upright tail where the rear door is the back of the car.
    dict(z=1.95, w=0.50, wb=0.62, wr=0.48, y0=0.30, y1=0.54, y2=0.60),
    dict(z=1.78, w=0.72, wb=0.84, wr=0.68, y0=0.24, y1=0.66, y2=0.72),
    dict(z=1.40, w=0.86, wb=0.93, wr=0.80, y0=0.20, y1=0.80, y2=0.88),
    dict(z=0.98, w=0.90, wb=0.95, wr=0.84, y0=0.18, y1=0.86, y2=0.92),
    dict(z=0.55, w=0.91, wb=0.95, wr=0.85, y0=0.18, y1=0.88, y2=0.93),
    dict(z=-0.20, w=0.91, wb=0.95, wr=0.85, y0=0.18, y1=0.88, y2=0.94),
    dict(z=-0.90, w=0.90, wb=0.94, wr=0.84, y0=0.18, y1=0.88, y2=0.95),
    dict(z=-1.45, w=0.88, wb=0.92, wr=0.82, y0=0.20, y1=0.87, y2=0.96),
    dict(z=-1.80, w=0.80, wb=0.86, wr=0.74, y0=0.24, y1=0.84, y2=0.94),
    dict(z=-1.95, w=0.64, wb=0.74, wr=0.58, y0=0.30, y1=0.78, y2=0.90),
]

HATCH_CABIN = [
    # the cabin takes the whole back of the car: the rear screen stands nearly upright
    # at the tail instead of falling onto a boot.
    dict(z=0.92, w=0.56, wb=0.52, wr=0.42, y0=0.95, y1=0.97, y2=1.02),
    dict(z=0.62, w=0.66, wb=0.62, wr=0.52, y0=0.96, y1=1.01, y2=1.22),
    dict(z=0.20, w=0.73, wb=0.69, wr=0.60, y0=0.96, y1=1.03, y2=1.36),
    dict(z=-0.40, w=0.74, wb=0.70, wr=0.61, y0=0.96, y1=1.03, y2=1.37),
    dict(z=-1.00, w=0.73, wb=0.69, wr=0.60, y0=0.96, y1=1.02, y2=1.35),
    dict(z=-1.50, w=0.70, wb=0.66, wr=0.56, y0=0.95, y1=1.00, y2=1.28),
    dict(z=-1.76, w=0.64, wb=0.60, wr=0.50, y0=0.94, y1=0.98, y2=1.06),
]


def stations_for(kind):
    if kind == "hatch":
        return HATCH_BODY
    if kind == "sedan":
        return scaled(stations_for("coupe"), zs=1.12, ys=1.04)
    if kind == "suv":
        return scaled(stations_for("coupe"), zs=1.06, ys=1.22)
    if kind == "hatch":
        return scaled(stations_for("coupe"), zs=0.90, ys=1.06)
    if kind == "coupe":
        # y1 is the beltline (the shoulder), y2 the deck or hood line. Through the cabin
        # the body is a tub whose deck sits at the beltline: the cabin is its own volume
        # on top, which is what makes it read as a cabin instead of a painted band.
        return [
            dict(z=2.15, w=0.52, wb=0.66, wr=0.50, y0=0.30, y1=0.56, y2=0.62),
            dict(z=1.95, w=0.74, wb=0.86, wr=0.70, y0=0.24, y1=0.68, y2=0.74),
            dict(z=1.55, w=0.88, wb=0.94, wr=0.82, y0=0.20, y1=0.80, y2=0.88),
            dict(z=1.10, w=0.92, wb=0.96, wr=0.86, y0=0.18, y1=0.86, y2=0.92),
            dict(z=0.85, w=0.93, wb=0.96, wr=0.87, y0=0.18, y1=0.88, y2=0.91),
            dict(z=0.10, w=0.93, wb=0.96, wr=0.88, y0=0.18, y1=0.90, y2=0.93),
            dict(z=-0.60, w=0.93, wb=0.96, wr=0.88, y0=0.18, y1=0.90, y2=0.93),
            dict(z=-1.20, w=0.92, wb=0.95, wr=0.86, y0=0.19, y1=0.88, y2=0.93),
            dict(z=-1.60, w=0.89, wb=0.92, wr=0.80, y0=0.22, y1=0.86, y2=0.94),
            dict(z=-2.00, w=0.74, wb=0.84, wr=0.66, y0=0.28, y1=0.78, y2=0.90),
            dict(z=-2.15, w=0.60, wb=0.72, wr=0.54, y0=0.34, y1=0.70, y2=0.82),
        ]
    return [
            dict(z=2.15, w=0.60, wb=0.74, wr=0.58, y0=0.34, y1=0.62, y2=0.66),
            dict(z=1.90, w=0.80, wb=0.90, wr=0.74, y0=0.24, y1=0.70, y2=0.76),
            dict(z=1.45, w=0.90, wb=0.95, wr=0.82, y0=0.20, y1=0.78, y2=0.84),
            dict(z=0.85, w=0.93, wb=0.95, wr=0.86, y0=0.18, y1=0.84, y2=0.94),
            dict(z=0.10, w=0.93, wb=0.95, wr=0.88, y0=0.18, y1=0.88, y2=1.08),
            dict(z=-0.60, w=0.93, wb=0.95, wr=0.88, y0=0.18, y1=0.90, y2=1.22),
            dict(z=-1.25, w=0.91, wb=0.94, wr=0.84, y0=0.20, y1=0.90, y2=1.26),
            dict(z=-1.80, w=0.85, wb=0.90, wr=0.76, y0=0.24, y1=0.88, y2=1.16),
            dict(z=-2.15, w=0.68, wb=0.80, wr=0.62, y0=0.32, y1=0.80, y2=0.94),
        ]
    return [
        dict(z=2.35, w=0.68, wb=0.82, wr=0.66, y0=0.44, y1=0.88, y2=0.96),
        dict(z=2.05, w=0.86, wb=0.96, wr=0.82, y0=0.36, y1=0.96, y2=1.04),
        dict(z=1.55, w=0.93, wb=1.00, wr=0.90, y0=0.32, y1=1.02, y2=1.12),
        dict(z=0.90, w=0.95, wb=1.01, wr=0.92, y0=0.30, y1=1.06, y2=1.24),
        dict(z=0.10, w=0.95, wb=1.01, wr=0.92, y0=0.30, y1=1.10, y2=1.40),
        dict(z=-0.75, w=0.95, wb=1.01, wr=0.92, y0=0.30, y1=1.12, y2=1.48),
        dict(z=-1.55, w=0.93, wb=0.99, wr=0.90, y0=0.32, y1=1.12, y2=1.50),
        dict(z=-2.10, w=0.87, wb=0.94, wr=0.84, y0=0.36, y1=1.08, y2=1.40),
        dict(z=-2.40, w=0.72, wb=0.82, wr=0.68, y0=0.44, y1=1.02, y2=1.18),
    ]


def build(kind="coupe"):
    front_z, rear_z = {"coupe": (1.42, -1.42), "hatch": (1.34, -1.30),
                       "sedan": (1.58, -1.58), "suv": (1.58, -1.58)}.get(kind, (1.42, -1.42))
    KIND[0] = (1.0, 1.0, 0.0)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stations = resample(stations_for(kind), STATIONS)
    stations = with_arches(stations, (front_z, rear_z))
    body = loft("body", stations, steps=RING)
    body.data.materials.append(get_mat("body", (0.62, 0.06, 0.08), 0.2, 0.35))
    glass_faces = paint_glass(body, stations, RING, kind)

    front_z, rear_z = {"coupe": (1.42, -1.42), "hatch": (1.34, -1.30),
                       "sedan": (1.58, -1.58), "suv": (1.58, -1.58)}.get(kind, (1.42, -1.42))
    wheel_y = WHEEL_R

    creases = mark_creases(body, 45.0)
    print(f"GLASS faces={glass_faces} creases={creases}")

    cabin, win = build_cabin(kind)
    nose = build_lamps()

    wheel = make_wheel("wheel")
    wheels = []
    for name, x, z in (
        ("wheel_fl", -0.87, front_z), ("wheel_fr", 0.87, front_z),
        ("wheel_rl", -0.87, rear_z), ("wheel_rr", 0.87, rear_z),
    ):
        copy = wheel.copy()
        copy.data = wheel.data.copy()
        copy.name = name
        copy.location = (x, wheel_y, z)
        bpy.context.collection.objects.link(copy)
        wheels.append(copy)
    bpy.data.objects.remove(wheel, do_unlink=True)

    # The wheels stay separate nodes: the studio finds wheels by node name and spins
    # them, and a single joined mesh makes that impossible.
    body.name = f"{kind}_preview"
    parts = [body, cabin, win, nose]
    # authored with Y up and Z along the length; glTF wants Y up, Z forward, so every
    # part turns together. A wheel's origin sits at its own hub, so its LOCATION has to
    # turn about the same axis or it stays where the un-rotated body used to be.
    rot = Matrix.Rotation(math.radians(90), 4, "X")
    for o in parts + wheels:
        o.location = rot @ o.location
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        o.rotation_euler = (math.radians(90), 0, 0)
        bpy.ops.object.transform_apply(rotation=True)
    return parts + wheels


def decimate(ob, target):
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris <= target:
        return tris
    m = ob.modifiers.new("dec", "DECIMATE")
    m.ratio = max(0.02, target / tris)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def export(parts, out_dir, kind, target):
    os.makedirs(out_dir, exist_ok=True)
    # The body takes the budget minus a fixed share per wheel, so the wheels survive
    # decimation at a round enough shape to still read as wheels.
    wheel_target = min(2500, target // 22)
    tris = 0
    for i, o in enumerate(parts):
        tris += decimate(o, wheel_target if i else target - wheel_target * (len(parts) - 1))
    path = os.path.join(out_dir, f"{kind}.{target}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True,
    )
    return path, tris, os.path.getsize(path)


def render_views(car, out_dir, kind):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 10
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 800, 560
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.06, 0.07, 0.09, 1)
    bg.inputs[1].default_value = 1.0
    scene.world = world
    for loc, energy, size in (((4, -5, 5), 900, 7), ((-5, 3, 4), 350, 7)):
        bpy.ops.object.light_add(type="AREA", location=loc)
        bpy.context.object.data.energy = energy
        bpy.context.object.data.size = size
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 62
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    target = Vector((0, 0, HEIGHT * 0.5))
    d = 9.4
    views = {
        "front_quarter": Vector((d * 0.62, -d * 0.66, 2.7)),
        "side": Vector((d, 0.0, 1.5)),
        "rear_quarter": Vector((-d * 0.62, d * 0.66, 2.7)),
        "front": Vector((0.15, -d, 1.5)),
    }
    for name, pos in views.items():
        cam.location = pos
        cam.rotation_euler = (target - pos).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{kind}-{name}.png")
        bpy.ops.render.render(write_still=True)


def render_one(car, out_dir, kind):
    """One 3/4 view of the low model, for the family sheet."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"; scene.cycles.device = "CPU"; scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 760, 520
    world = bpy.data.worlds.new("w"); world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.06, 0.07, 0.09, 1); bg.inputs[1].default_value = 0.7
    scene.world = world
    for loc, e, sz in (((5, -6, 6), 1200, 7), ((-6, 4, 4), 500, 7)):
        bpy.ops.object.light_add(type="AREA", location=loc)
        bpy.context.object.data.energy = e; bpy.context.object.data.size = sz
    cd = bpy.data.cameras.new("cam"); cd.lens = 70
    cam = bpy.data.objects.new("cam", cd); bpy.context.collection.objects.link(cam)
    scene.camera = cam
    tgt = Vector((0, 0, 0.62))
    pos = Vector((6.4, -7.2, 3.0))
    cam.location = pos
    cam.rotation_euler = (tgt - pos).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(out_dir, f"{kind}-family.png")
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/car")
    ap.add_argument("--kind", default="coupe")
    ap.add_argument("--views", action="store_true")
    ap.add_argument("--family", action="store_true")
    a = ap.parse_args(argv)

    if a.family:
        for kind in FAMILY:
            car = build(kind)
            for target in (30000, 14000, 7000):
                path, tris, size = export(car, a.out, kind, target)
                print(f"EXPORT {path} tris={tris} bytes={size}")
                if target != 7000:
                    car = build(kind)
            render_one(car, a.out, kind)
        return

    car = build(a.kind)
    targets = (30000, 14000, 7000)
    for i, target in enumerate(targets):
        path, tris, size = export(car, a.out, a.kind, target)
        print(f"EXPORT {path} tris={tris} bytes={size}")
        if i < len(targets) - 1:
            car = build(a.kind)
    # after the last export the scene holds the LOW model: render what the studio loads
    if a.views:
        render_views(car, a.out, a.kind)


main()
