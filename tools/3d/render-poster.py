"""Render the studio poster from a shipped preview GLB.

The still on /studio is a rendered image, so it has to come from the same GLB the
viewer loads - not from an unrelated picture. This renders that file with a floor
and three lights, at poster resolution.
"""
import bpy, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
glb, out, angle = argv[0], argv[1], (argv[2] if len(argv) > 2 else "front_quarter")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1200, 900
scene.render.film_transparent = False
scene.view_settings.view_transform = "Filmic"
scene.view_settings.look = "Medium High Contrast"

# backdrop: a dark room with a floor that catches the car's shadow
world = bpy.data.worlds.new("w")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.035, 0.042, 0.052, 1)
bg.inputs[1].default_value = 0.55
scene.world = world

bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
floor = bpy.context.object
floor.name = "floor"
m = bpy.data.materials.new("floor")
m.use_nodes = True
b = m.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.045, 0.05, 0.06, 1)
b.inputs["Roughness"].default_value = 0.32
b.inputs["Metallic"].default_value = 0.0
floor.data.materials.append(m)

for loc, energy, size in (((5.5, -6.5, 6.5), 1500, 8), ((-6.5, 4.0, 5.0), 700, 8), ((0.0, 6.0, 4.0), 400, 6)):
    bpy.ops.object.light_add(type="AREA", location=loc)
    light = bpy.context.object
    light.data.energy = energy
    light.data.size = size
    light.rotation_euler = (Vector((0, 0, 0.6)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 85
cam = bpy.data.objects.new("cam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam

target = Vector((0, 0, 0.62))
d = 19.0
views = {
    "front_quarter": Vector((d * 0.60, -d * 0.70, 2.9)),
    "side": Vector((d, 0.0, 1.7)),
    "rear_quarter": Vector((-d * 0.60, d * 0.70, 2.9)),
}
pos = views[angle]
cam.location = pos
cam.rotation_euler = (target - pos).to_track_quat("-Z", "Y").to_euler()

os.makedirs(out, exist_ok=True)
scene.render.filepath = os.path.join(out, f"poster-{angle}.png")
bpy.ops.render.render(write_still=True)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons)
           for o in scene.objects if o.type == "MESH" and o.name != "floor")
print("POSTER", scene.render.filepath, "tris", tris)
