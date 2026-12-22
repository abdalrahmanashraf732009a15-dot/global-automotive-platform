import bpy, math, os, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index("--")+1:]
glb, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
scene.render.engine = "CYCLES"; scene.cycles.device="CPU"; scene.cycles.samples=10
scene.cycles.use_denoising=False
scene.render.resolution_x, scene.render.resolution_y = 800, 560
w = bpy.data.worlds.new("w"); w.use_nodes=True
w.node_tree.nodes["Background"].inputs[0].default_value=(0.06,0.07,0.09,1)
w.node_tree.nodes["Background"].inputs[1].default_value=1.0
scene.world=w
for loc,e,s in (((4,-5,5),900,7),((-5,3,4),350,7)):
    bpy.ops.object.light_add(type="AREA", location=loc)
    bpy.context.object.data.energy=e; bpy.context.object.data.size=s
cd = bpy.data.cameras.new("cam"); cd.lens=62
cam = bpy.data.objects.new("cam", cd); bpy.context.collection.objects.link(cam); scene.camera=cam
target = Vector((0,0,0.62)); d=9.4
for name,pos in {"front_quarter":Vector((d*0.62,-d*0.66,2.7)),"side":Vector((d,0,1.5)),
                 "rear_quarter":Vector((-d*0.62,d*0.66,2.7)),"front":Vector((0.15,-d,1.5))}.items():
    cam.location=pos; cam.rotation_euler=(target-pos).to_track_quat("-Z","Y").to_euler()
    scene.render.filepath=os.path.join(out,f"low-{name}.png")
    bpy.ops.render.render(write_still=True)
tris=0
for o in bpy.context.scene.objects:
    if o.type=='MESH': tris += sum(len(p.vertices)-2 for p in o.data.polygons)
print("LOW_TRIS", tris)
