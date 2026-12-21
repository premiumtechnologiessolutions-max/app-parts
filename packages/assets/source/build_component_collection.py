"""Rebuild original illustrative battery and coilover meshes and studio previews.
Run: blender -b --factory-startup -t 4 -P packages/assets/source/build_component_collection.py
Geometry is approximate, not fitment, electrical, or engineering specification.
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)

def mat(name, color, metallic=0, roughness=.45):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Metallic"].default_value=metallic;p.inputs["Roughness"].default_value=roughness
    return m

def finish(o,name,id,m,bevel=0):
    o.name=name;o["componentId"]=id;o["assetIntent"]="Educational illustration, not fitment evidence"
    o.data.materials.append(m)
    if bevel:
        b=o.modifiers.new("Rounded manufactured edges",'BEVEL');b.width=bevel;b.segments=2
        n=o.modifiers.new("Weighted normals",'WEIGHTED_NORMAL');n.keep_sharp=True
    return o

def box(name,id,loc,dims,m,bevel=.002):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,id,m,bevel)

def cyl(name,id,loc,r,h,m,bevel=.001,rot=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=r,depth=h,location=loc);o=bpy.context.object
    if rot:o.rotation_euler=rot
    return finish(o,name,id,m,bevel)

def ring(name,id,loc,outer,inner,h,m,rot=None):
    n=32;v=[(r*math.cos(i*2*math.pi/n),r*math.sin(i*2*math.pi/n),z) for r,z in [(inner,-h/2),(outer,-h/2),(outer,h/2),(inner,h/2)] for i in range(n)]
    f=[(a*n+i,a*n+(i+1)%n,((a+1)%4)*n+(i+1)%n,((a+1)%4)*n+i) for a in range(4) for i in range(n)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(v,[],f);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.location=loc
    if rot:o.rotation_euler=rot
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
    return finish(o,name,id,m,.0008)

def export_preview(stem,center,cam_pos,scale,floor_z):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'models'/f'{stem}-v1.glb'),export_format='GLB',use_selection=True,export_extras=True,export_apply=True)
    floor=mat("Warm neutral stage",(.83,.81,.77),0,.83)
    bpy.ops.mesh.primitive_plane_add(size=30,location=(0,0,floor_z));bpy.context.object.data.materials.append(floor)
    def aim(o,pt):o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
    for name,loc,energy,size in [('Key',(-.5,-.7,.9),25,.6),('Fill',(.6,.2,.7),15,.42),('Edge',(-.5,.5,.7),12,.3)]:
        d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.shape='DISK';d.size=size
        o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;aim(o,center)
    d=bpy.data.cameras.new('Camera');o=bpy.data.objects.new('Camera',d);bpy.context.collection.objects.link(o)
    o.location=cam_pos;aim(o,center);d.type='ORTHO';d.ortho_scale=scale
    scene=bpy.context.scene;scene.camera=o;scene.render.engine='CYCLES';scene.cycles.samples=128;scene.cycles.adaptive_threshold=.045
    scene.cycles.use_denoising=False;scene.world.color=(.22,.22,.22)
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=-.4
    scene.render.resolution_x=800;scene.render.resolution_y=600;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.filepath=str(ROOT/'images'/f'{stem}-v1.png')
    bpy.ops.render.render(write_still=True)

reset()
poly=mat("Graphite molded polypropylene",(.037,.046,.058),.03,.37)
lid=mat("Textured top cover",(.074,.083,.095),.02,.44)
metal=mat("Terminal alloy",(.55,.56,.58),.78,.31)
red=mat("Positive terminal ring",(.43,.025,.015),.06,.36)
blue=mat("Cobalt protective trim",(.025,.08,.28),.12,.42)
box('battery_case','battery_case',(0,0,.087),(.278,.172,.166),poly,.006)
box('case_mounting_lip','battery_case',(0,0,.008),(.292,.185,.016),poly,.003)
for y in [-.086,.086]:
    for i in range(11):
        box('reinforcement_rib','battery_case',(-.124+i*.024,y,.091),(.004,.005,.126),poly,.001)
box('top_cover','battery_lid',(0,0,.181),(.285,.179,.028),lid,.005)
box('top_inset','battery_lid',(0,.009,.197),(.198,.111,.008),poly,.003)
for i in range(6):
    cyl('vent_plug','vent_caps',(-.077+i*.031,.016,.203),.011,.009,lid,.0015)
for x,material,name in [(-.106,red,'positive_terminal'),(.106,poly,'negative_terminal')]:
    cyl(name+'_insulator',name,(x,-.049,.201),.021,.008,material,.0015)
    cyl(name+'_post',name,(x,-.049,.218),.011,.033,metal,.002)
    cyl(name+'_base',name,(x,-.049,.207),.015,.008,metal,.001)
for x in [-.117,.117]:
    box('handle_mount','carry_handle',(x,.061,.199),(.023,.016,.012),poly,.002)
box('carry_handle_spine','carry_handle',(0,.065,.211),(.252,.012,.017),poly,.003)
box('carry_handle_grip','carry_handle',(0,.065,.223),(.102,.021,.014),blue,.003)
export_preview('battery-assembly',(0,0,.11),(.40,-.53,.39),.52,-.001)

reset()
steel=mat("Brushed steel",(.48,.52,.56),.85,.3)
dark=mat("Graphite damper",(.06,.07,.09),.52,.34)
coil=mat("Cobalt powder coat",(.018,.07,.34),.39,.3)
rubber=mat("Elastomer",(.027,.029,.031),0,.8)
cyl('damper_body','damper_body',(0,0,.17),.029,.285,dark,.002)
cyl('piston_rod','piston_rod',(0,0,.38),.012,.205,steel,.0007)
ring('lower_spring_seat','spring_seats',(0,0,.115),.066,.030,.014,steel)
ring('upper_spring_seat','spring_seats',(0,0,.441),.064,.018,.016,steel)
for i in range(9):
    ring('adjuster_thread','damper_body',(0,0,.145+i*.006),.031,.029,.002,dark)
ring('lower_mount_eye','mounts',(0,0,.036),.029,.015,.024,steel,(math.pi/2,0,0))
ring('upper_mount_eye','mounts',(0,0,.486),.028,.014,.022,steel,(math.pi/2,0,0))
ring('upper_bushing','mounts',(0,0,.486),.014,.009,.025,rubber,(math.pi/2,0,0))
ring('lower_bushing','mounts',(0,0,.036),.015,.009,.025,rubber,(math.pi/2,0,0))
# Continuous helical mesh with circular wire cross-section.
steps=224; sides=10; turns=7; radius=.048; wire=.0065
verts=[];faces=[]
for i in range(steps+1):
    a=2*math.pi*turns*i/steps; z=.122+.31*i/steps
    c=Vector((radius*math.cos(a),radius*math.sin(a),z))
    tangent=Vector((-radius*math.sin(a),radius*math.cos(a),.31/(2*math.pi*turns))).normalized()
    radial=Vector((math.cos(a),math.sin(a),0));normal=tangent.cross(radial).normalized()
    for j in range(sides):
        t=2*math.pi*j/sides;p=c+wire*(math.cos(t)*radial+math.sin(t)*normal);verts.append(tuple(p))
for i in range(steps):
    for j in range(sides):faces.append((i*sides+j,i*sides+(j+1)%sides,(i+1)*sides+(j+1)%sides,(i+1)*sides+j))
faces += [tuple(reversed(range(sides))),tuple(steps*sides+j for j in range(sides))]
mesh=bpy.data.meshes.new('Helical spring geometry');mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new('coil_spring',mesh);bpy.context.collection.objects.link(o)
finish(o,'coil_spring','coil_spring',coil)
for polygon in mesh.polygons:polygon.use_smooth=True
export_preview('coilover-assembly',(0,0,.26),(.55,-.65,.48),.82,-.001)
