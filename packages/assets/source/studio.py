"""The studio every rendered part is shot in: materials, shapes, lights and camera. Needs the bpy wheel."""
import bpy,math,sys,os
from mathutils import Vector
OUT=os.path.abspath(sys.argv[1]);pick=sys.argv[2:]
SIZE=int(os.environ.get('RENDER_SIZE',1200))
def run(parts):
    for f in parts:
        if not pick or f.__name__ in pick:
            reset();f()
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w=bpy.data.worlds.new('W');bpy.context.scene.world=w;w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.86,1);w.node_tree.nodes['Background'].inputs[1].default_value=.35
def mat(c,metal=0,rough=.4,bump=0,scale=60,trans=0,coat=0,stretch=None):
    m=bpy.data.materials.new('m');m.use_nodes=True;n=m.node_tree;p=n.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=(*c,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    p.inputs['Transmission Weight'].default_value=trans;p.inputs['Coat Weight'].default_value=coat
    if bump:
        t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=6
        b=n.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump;b.inputs['Distance'].default_value=.02
        co=n.nodes.new('ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping')
        if stretch:mp.inputs['Scale'].default_value=stretch
        n.links.new(co.outputs['Object'],mp.inputs[0]);n.links.new(mp.outputs[0],t.inputs[0]);n.links.new(t.outputs[0],b.inputs['Height']);n.links.new(b.outputs[0],p.inputs['Normal'])
    return m
def smooth(o,angle=40):
    for f in o.data.polygons:f.use_smooth=True
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
def bevel(o,w,s=3):
    b=o.modifiers.new('b','BEVEL');b.width=w;b.segments=s;b.limit_method='ANGLE';b.angle_limit=math.radians(35);return o
def mesh(v,f,m,loc=(0,0,0),rot=(0,0,0)):
    d=bpy.data.meshes.new('x');d.from_pydata(v,[],f);d.validate();o=bpy.data.objects.new('x',d);bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5);bpy.ops.mesh.normals_make_consistent();bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(m);o.location=loc;o.rotation_euler=rot;smooth(o);return o
def lathe(prof,m,n=96,**k): # profile [(r,z)]
    v=[(r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z) for r,z in prof for i in range(n)]
    f=[(a*n+i,a*n+(i+1)%n,(a+1)*n+(i+1)%n,(a+1)*n+i) for a in range(len(prof)-1) for i in range(n)]
    return mesh(v,f,m,**k)
def extrude(pts,z0,z1,m,**k):
    n=len(pts);v=[(x,y,z0) for x,y in pts]+[(x,y,z1) for x,y in pts]
    return mesh(v,[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m,**k)
def cyl(r,h,m,loc=(0,0,0),rot=(0,0,0),b=.01,n=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=loc,rotation=rot);o=bpy.context.object;o.data.materials.append(m);smooth(o)
    if b:bevel(o,b)
    return o
def box(d,m,loc=(0,0,0),rot=(0,0,0),b=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot);o=bpy.context.object;o.scale=d;bpy.ops.object.transform_apply(location=False,rotation=False);o.data.materials.append(m);return bevel(o,b)
def tube(pts,r,m,cyclic=False):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=10;c.resolution_u=24;s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
    for p,q in zip(s.bezier_points,pts):p.co=q;p.handle_left_type=p.handle_right_type='AUTO'
    s.use_cyclic_u=cyclic;o=bpy.data.objects.new('t',c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def cut(o,cs):
    for c in cs:
        b=o.modifiers.new('c','BOOLEAN');b.object=c;b.operation='DIFFERENCE';b.solver='EXACT';c.hide_render=True
    # cut before bevel
    for _ in cs:
        for i,mod in enumerate(o.modifiers):
            if mod.type=='BEVEL' and i<len(o.modifiers)-1:
                bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=len(o.modifiers)-1);break
def shoot(name,az=-32,el=26):
    sc=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get();pts=[]
    for o in sc.objects:
        if o.type in('MESH','CURVE') and not o.hide_render:
            e=o.evaluated_get(dg);pts+=[o.matrix_world@Vector(c) for c in e.bound_box]
    lo=Vector([min(p[i] for p in pts) for i in range(3)]);hi=Vector([max(p[i] for p in pts) for i in range(3)]);c=(lo+hi)/2;R=max((p-c).length for p in pts)
    a,e=math.radians(az),math.radians(el);d=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
    cam=bpy.data.cameras.new('c');cam.lens=85;co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);co.location=c+d*R*6;co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();sc.camera=co
    bpy.context.view_layer.update();co_loc,_=co.camera_fit_coords(dg,[x for p in pts for x in p]);co.location=co_loc+d*R*.55
    side=Vector((math.cos(a),math.sin(a),0))
    for off,en,sz,szy in [(-side*2.6+d*1.2+Vector((0,0,2.6)),330,2.6,1.6),(side*3+d*.6+Vector((0,0,1.2)),130,.8,3.2),(-d*2.2+Vector((0,0,3)),260,3,1),(d*3.4+Vector((0,0,.3)),45,3,3)]:
        l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.energy=en*R*R;l.size=sz*R;l.size_y=szy*R;o=bpy.data.objects.new('l',l);sc.collection.objects.link(o);o.location=c+off*R;o.rotation_euler=(-off).to_track_quat('-Z','Y').to_euler()
    sc.render.engine='CYCLES';sc.cycles.samples=48;sc.cycles.use_denoising=True;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=SIZE;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.05;sc.render.filepath=f'{OUT}/{name}.png';sc.render.image_settings.color_mode='RGBA'
    bpy.ops.render.render(write_still=True)
steel=lambda:mat((.62,.63,.65),1,.24);black=lambda:mat((.018,.019,.021),0,.42,.12,90);cast=lambda:mat((.07,.072,.076),.7,.5,.5,55)
def arcpts(r0,r1,a0,a1,n=24):
    t=lambda i:math.radians(a0+(a1-a0)*i/n)
    return [(r1*math.sin(t(i)),r1*math.cos(t(i))) for i in range(n+1)]+[(r0*math.sin(t(i)),r0*math.cos(t(i))) for i in range(n,-1,-1)]
