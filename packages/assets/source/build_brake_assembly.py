"""Original educational disc-brake model. Illustrative only, not manufacture data.

Run: blender -b --factory-startup -t 4 -P packages/assets/source/build_brake_assembly.py
The resulting GLB uses meters, contains semantic object/component IDs, and
excludes the studio environment. The companion WebP is rendered separately.
"""
import bpy
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
IMAGES = ROOT / "images"
MODELS.mkdir(exist_ok=True)
IMAGES.mkdir(exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, base, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*base, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*base, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    return m

steel = material("Machined steel", (.48, .52, .55), .87, .29)
iron = material("Cast iron", (.16, .18, .20), .72, .48)
blue = material("Cobalt powder coating", (.025, .085, .37), .42, .34)
pad = material("Friction compound", (.10, .085, .070), .08, .82)
hardware = material("Bright fasteners", (.64, .65, .66), .92, .25)
parts = []

def register(obj, component, mat, bevel=0):
    obj.name = component
    obj["componentId"] = component.split(".")[0]
    obj["assetIntent"] = "Illustrative; not fitment or repair evidence"
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Machined edge radius", 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod = obj.modifiers.new("Weighted surface normals", 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
    parts.append(obj)
    return obj

def annulus(name, inner, outer, z0, z1, mat, steps=64):
    verts = [(r*math.cos(i*2*math.pi/steps), r*math.sin(i*2*math.pi/steps), z)
             for r,z in [(inner,z0),(outer,z0),(outer,z1),(inner,z1)]
             for i in range(steps)]
    faces = []
    for ring in range(4):
        for i in range(steps):
            j=(i+1)%steps
            faces.append((ring*steps+i,ring*steps+j,((ring+1)%4)*steps+j,((ring+1)%4)*steps+i))
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts, [], faces); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    # Recalculate outward normals for closed ring.
    bpy.context.view_layer.objects.active=obj; obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    return register(obj,name,mat,.0005)

def cube(name, loc, dims, mat, bevel=.002, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.z=angle
    return register(o,name,mat,bevel)

# Two separate friction plates with exposed ventilation channels.
annulus("brake_rotor.front", .066, .151, .006, .014, steel)
annulus("brake_rotor.rear", .066, .151, -.014, -.006, steel)
for i in range(24):
    a=2*math.pi*i/24
    cube(f"brake_rotor.vent_{i:02}",(.109*math.cos(a),.109*math.sin(a),0),
         (.075,.0048,.012),iron,0,a+.13)

hat=annulus("rotor_hat", .031, .079, .014, .031, iron)
# Drill through the hat with five illustrative bolt openings.
bpy.context.view_layer.objects.active=hat
for mod in list(hat.modifiers):
    bpy.ops.object.modifier_apply(modifier=mod.name)
for i in range(5):
    a=2*math.pi*i/5+math.pi/10
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.007, depth=.055,
        location=(.052*math.cos(a),.052*math.sin(a),.023))
    drill=bpy.context.object
    bpy.context.view_layer.objects.active=hat
    mod=hat.modifiers.new("Bolt opening",'BOOLEAN'); mod.operation='DIFFERENCE'; mod.object=drill
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(drill,do_unlink=True)

annulus("hub_collar", .031, .038, .031, .036, hardware)
# A stylized floating caliper occupying one sector. Pieces retain component IDs.
cube("brake_pad.front",(.126,0,.021),(.044,.087,.010),pad,.0025)
cube("brake_pad.rear",(.126,0,-.021),(.044,.087,.010),pad,.0025)
cube("caliper.front_body",(.132,0,.038),(.056,.109,.023),blue,.009)
cube("caliper.rear_body",(.132,0,-.038),(.056,.109,.023),blue,.009)
cube("caliper.outer_bridge",(.157,0,0),(.025,.109,.071),blue,.007)
for y in (-.039,.039):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.006,depth=.007,location=(.124,y,.052))
    register(bpy.context.object,"caliper.fastener", hardware,.0007)

# Export only the assembly at physical-scale meters; no presentation-only lights.
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.export_scene.gltf(filepath=str(MODELS/"brake-assembly-v1.glb"),
    export_format='GLB', use_selection=True, export_extras=True, export_apply=True,
    export_cameras=False, export_lights=False)

# Separate studio render.
floor=material("Warm studio floor",(.85,.85,.81),0,.76)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.053))
bpy.context.object.data.materials.append(floor)
def aim(obj, pt):
    obj.rotation_euler=(Vector(pt)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(name,position,power,size):
    data=bpy.data.lights.new(name,'AREA'); data.energy=power; data.shape='DISK'; data.size=size
    ob=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(ob)
    ob.location=position; aim(ob,(0,0,0))
light("Key",(-.3,-.25,.48),30,.42)
light("Fill",(.3,.17,.35),18,.32)
light("Rim",(-.3,.2,.22),14,.23)
cam=bpy.data.cameras.new("Studio camera")
ob=bpy.data.objects.new("Studio camera",cam); bpy.context.collection.objects.link(ob)
ob.location=(.37,-.46,.48); aim(ob,(.012,0,.002))
bpy.context.scene.camera=ob; cam.type='ORTHO'; cam.ortho_scale=.42
scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=192; scene.cycles.adaptive_threshold=.035
scene.cycles.use_denoising=False
scene.world.color=(.24,.24,.24)
scene.render.resolution_x=800; scene.render.resolution_y=600; scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'; scene.view_settings.exposure=-.7; scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(IMAGES/"brake-assembly-v1.png")
bpy.ops.render.render(write_still=True)
print("APP_PARTS_MODEL_COMPLETE")
