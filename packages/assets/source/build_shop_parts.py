"""Rebuild the studio renders for parts without photography. Run: python3 build_shop_parts.py OUT_DIR [name ...]  (needs the bpy wheel)
Geometry is illustrative, not a fitment or engineering reference."""
import bpy,math,sys,os
from mathutils import Vector
OUT=os.path.abspath(sys.argv[1]);pick=sys.argv[2:]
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
    sc.render.engine='CYCLES';sc.cycles.samples=48;sc.cycles.use_denoising=True;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=1200;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.05;sc.render.filepath=f'{OUT}/{name}.png';sc.render.image_settings.color_mode='RGBA'
    bpy.ops.render.render(write_still=True)
steel=lambda:mat((.62,.63,.65),1,.24);black=lambda:mat((.018,.019,.021),0,.42,.12,90);cast=lambda:mat((.07,.072,.076),.7,.5,.5,55)
def arcpts(r0,r1,a0,a1,n=24):
    t=lambda i:math.radians(a0+(a1-a0)*i/n)
    return [(r1*math.sin(t(i)),r1*math.cos(t(i))) for i in range(n+1)]+[(r0*math.sin(t(i)),r0*math.cos(t(i))) for i in range(n,-1,-1)]
def pad(loc,rot,back=False):
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
    plate=[(-.98,.16),(-.98,.34),(-.84,.36),(-.78,.62),(-.4,.8),(-.12,.86),(-.1,.98),(.1,.98),(.12,.86),(.4,.8),(.78,.62),(.84,.36),(.98,.34),(.98,.16),(.82,.12),(.6,.02),(.3,.1),(0,.13),(-.3,.1),(-.6,.02),(-.82,.12)]
    o=[bevel(extrude(plate,0,.1,mat((.022,.024,.027),.3,.45,.2,80)),.018)]
    fr=mat((.11,.1,.095),.25,.75,1,170)
    for s in(-1,1):o.append(bevel(extrude([(s*.03,.17),(s*.28,.15),(s*.58,.08),(s*.76,.17),(s*.7,.56),(s*.38,.72),(s*.03,.78)],.1,.27,fr),.03))
    if back:o.append(bevel(extrude([(-.66,.16),(-.62,.52),(-.3,.68),(.3,.68),(.62,.52),(.66,.16),(.3,.18),(-.3,.18)],-.02,.001,mat((.5,.51,.53),1,.3)),.008));o.append(extrude(arcpts(.13,.16,0,360,48),-.03,-.02,cast(),loc=(0,.42,0)))
    for x in o:x.parent=e
    e.location=loc;e.rotation_euler=rot
def brake_pads():
    pad((-.1,-.28,0),(math.radians(78),0,math.radians(8)));pad((.42,.5,.12),(math.radians(82),0,math.radians(188)),True);shoot('brake_pads',-20,20)
def brake_disc():
    face=mat((.6,.61,.63),1,.22,.05,40);r=(math.radians(74),0,math.radians(-24))
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
    d=lathe([(.55,-.13),(1.3,-.13),(1.3,-.03),(.6,-.03)],face);d2=lathe([(.55,.12),(1.3,.12),(1.3,.03),(.6,.03)],face)
    hat=lathe([(.22,.4),(.58,.4),(.63,.37),(.64,.1),(.6,-.1),(.5,-.1),(.5,.3),(.22,.3),(.22,.4)],cast())
    o=[d,d2,hat]
    vm=cast()
    for i in range(40):
        a=2*math.pi*i/40;o.append(box((.55,.03,.07),vm,(math.cos(a)*.98,math.sin(a)*.98,0),(0,0,a),.005))
    holes=[]
    for i in range(12):
        for j,rr in enumerate((.8,.97,1.14)):
            a=2*math.pi*(i/12+j*.026);h=cyl(.035,1,vm,(math.cos(a)*rr,math.sin(a)*rr,0),b=0,n=20);holes.append(h)
    for i in range(5):
        a=2*math.pi*i/5;h=cyl(.055,1,vm,(math.cos(a)*.4,math.sin(a)*.4,.4),b=0,n=28);cut(hat,[h]);o.append(h)
    bpy.ops.object.select_all(action='DESELECT')
    for h in holes:h.select_set(True)
    bpy.context.view_layer.objects.active=holes[0];bpy.ops.object.join();H=holes[0]
    cut(d2,[H]) if False else None
    H.hide_render=False;H.data.materials.clear();H.data.materials.append(mat((.01,.01,.01),0,.9));H.scale=(1,1,.2465)
    H.location.z=0;o.append(H)
    for x in o:x.parent=e
    e.rotation_euler=r;shoot('brake_disc',-6,10)
def air_filter():
    paper=mat((.86,.8,.66),0,.85,.25,120);rub=mat((.02,.021,.023),0,.55,.1,70)
    n=46;W,H,D=2.5,1.7,.26;v=[];f=[]
    for i in range(2*n+1):
        x=-W/2+W*i/(2*n);z=D if i%2 else 0;v+=[(x,-H/2,z),(x,H/2,z)]
    f=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(2*n)]
    p=mesh(v,f,paper)
    for q in p.data.polygons:q.use_smooth=False
    for y in(-.42,.42):box((W,.02,.02),mat((.95,.93,.88),0,.6),(0,y,D+.005),b=.004)
    for s in(-1,1):box((W+.3,.17,.36),rub,(0,s*(H/2+.05),.12),b=.05);box((.17,H+.1,.36),rub,(s*(W/2+.05),0,.12),b=.05)
    for s in(-1,1):box((W+.46,.07,.07),rub,(0,s*(H/2+.12),.0),b=.03);box((.07,H+.3,.07),rub,(s*(W/2+.16),0,0),b=.03)
    for o in list(bpy.context.scene.objects):
        o.rotation_mode='XYZ'
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
    for o in list(bpy.context.scene.objects):
        if o is not e:o.parent=e
    e.rotation_euler=(math.radians(52),0,math.radians(-18));shoot('air_filter',-6,16)
def spark_plug():
    cer=mat((.9,.9,.88),0,.12,coat=1);st=mat((.6,.61,.62),1,.25);gold=mat((.72,.72,.7),1,.32)
    def one(loc,rot):
        e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e);o=[]
        o.append(lathe([(0,2.3),(.09,2.3),(.12,2.26),(.12,2.14),(.08,2.1),(.08,2.06),(.12,2.02),(.12,1.94),(0,1.94)],st,48))
        ribs=[(0,1.95),(.15,1.95)]
        for i in range(5):z=1.88-i*.1;ribs+=[(.17,z),(.17,z-.045),(.145,z-.065),(.145,z-.085)]
        o.append(lathe(ribs+[(.17,1.36),(.19,1.2),(.2,.95),(0,.95)],cer,64))
        o.append(lathe([(.2,1.02),(.27,1.0),(.3,.94),(.3,.9)],st,64))
        o.append(bevel(extrude([(.36*math.cos(math.pi*i/3),.36*math.sin(math.pi*i/3)) for i in range(6)],.62,.9,st),.02))
        o.append(lathe([(.3,.62),(.33,.6),(.33,.55),(.24,.53),(.24,.42),(.3,.4),(.3,.35),(.2,.34)],st,64))
        th=[(.2,.36)]
        for i in range(13):z=.33-i*.05;th+=[(.215,z),(.18,z-.025)]
        o.append(lathe(th+[(.18,-.33),(.13,-.33),(.13,-.2),(0,-.2)],gold,64))
        o.append(lathe([(.09,-.2),(.07,-.38),(0,-.38)],cer,32));o.append(cyl(.03,.12,st,(0,0,-.42),b=.004,n=24))
        o.append(box((.07,.09,.2),gold,(.15,0,-.42),b=.01));o.append(box((.22,.09,.05),gold,(.07,0,-.53),b=.015))
        for x in o:x.parent=e
        e.location=loc;e.rotation_euler=rot
    one((-.35,0,0),(0,math.radians(26),0));one((.75,.35,.05),(0,math.radians(26),math.radians(20)));shoot('spark_plug',-14,14)
def drive_belt():
    rub=mat((.016,.017,.018),0,.5,.15,140);n=360;path=[]
    # rounded triangle loop with a soft sag, sampled evenly
    ctr=[(-1.1,-.55,.42),(1.15,-.45,.5),(.15,.85,.33)]
    import itertools
    P=[]
    for k,(x,y,r) in enumerate(ctr):
        px,py,_=ctr[k-1];qx,qy,_=ctr[(k+1)%3]
        a0=math.atan2(y-py,x-px)-math.pi/2;a1=math.atan2(qy-y,qx-x)-math.pi/2
        while a1<a0:a1+=2*math.pi
        P+=[(x+r*math.cos(a0+(a1-a0)*i/40),y+r*math.sin(a0+(a1-a0)*i/40)) for i in range(41)]
    m=len(P);w=.42;prof=[(0,-w/2),(0,w/2)]
    ribs=6;inn=[]
    for i in range(ribs):
        z=w/2-w*i/ribs;s=w/ribs;inn+=[(.055,z-.06*s),(.12,z-.34*s),(.12,z-.6*s),(.055,z-.92*s)]
    prof+=inn;L=len(prof);v=[]
    for i,(x,y) in enumerate(P):
        ax,ay=P[i-1];bx,by=P[(i+1)%m];l=math.hypot(bx-ax,by-ay) or 1;nx,ny=-(by-ay)/l,(bx-ax)/l
        v+=[(x+nx*d,y+ny*d,z) for d,z in prof]
    f=[(i*L+j,i*L+(j+1)%L,((i+1)%m)*L+(j+1)%L,((i+1)%m)*L+j) for i in range(m) for j in range(L)]
    mesh(v,f,rub);shoot('drive_belt',-18,38)
def muffler():
    st=mat((.55,.55,.56),1,.3,.12,6,stretch=(.6,12,12));dk=mat((.36,.36,.37),1,.36)
    def ell(prof,m,sx=1,sy=.62):
        o=lathe(prof,m,128,rot=(0,math.radians(90),0));o.scale=(sy,sx,1);return o
    ell([(0,-1.25),(.5,-1.25),(.62,-1.2),(.66,-1.12),(.69,-1.12),(.69,-1.06),(.64,-1.05),(.64,1.05),(.69,1.06),(.69,1.12),(.66,1.12),(.62,1.2),(.5,1.25),(0,1.25)],st)
    for x in(-.45,.45):ell([(.64,x-.06),(.665,x-.045),(.665,x+.045),(.64,x+.06)],st)
    tube([(-1.2,.0,0),(-1.7,0,.02),(-2.15,.2,.12),(-2.6,.25,.14)],.15,dk);tube([(1.2,-.22,0),(1.65,-.22,0),(2.0,-.22,-.06)],.13,dk)
    for y in(-.22,):
        lathe([(.13,0),(.2,.03),(.2,.62),(.185,.64),(.17,.62),(.17,.05)],mat((.75,.75,.76),1,.08),96,loc=(1.95,y,-.05),rot=(0,math.radians(94),0))
    for x in(-.75,.75):tube([(x,0,.36),(x,.0,.52),(x+.22,0,.56)],.035,dk)
    shoot('muffler',24,20)
def headlamp():
    hou=mat((.015,.016,.018),0,.35);chrome=mat((.85,.86,.88),1,.06);glass=mat((1,1,1),0,.0,trans=1)
    pts=[(-1.35,-.1),(-1.25,.16),(-.8,.42),(-.1,.58),(.7,.62),(1.3,.55),(1.42,.42),(1.3,.02),(1.1,-.38),(.8,-.52),(-.3,-.5),(-1.0,-.36)]
    r=(math.radians(90),0,0)
    bevel(extrude(pts,-.75,-.1,hou,rot=r),.08)
    ins=[(x*.95,y*.92) for x,y in pts];extrude([(x,y) for x,y in ins],-.12,-.08,mat((.05,.052,.056),.4,.3),rot=r)
    n=len(pts);v=[(x,y,-.1) for x,y in pts]+[(x*1.0,y*1.0,.0) for x,y in pts];mesh(v,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],hou,rot=r)
    lens=mat((.95,.97,1),0,.0,trans=1)
    for x,y,R in[(.62,.04,.36),(-.24,.03,.3)]:
        lathe([(R*.55,-.12),(R*.75,-.06),(R*.98,.12),(R*1.06,.14),(R*1.1,.1),(R*1.1,-.1)],chrome,96,loc=(x,0,y),rot=r)
        o=lathe([(0,.16+R*.2)]+[(R*.74*math.sin(math.radians(a)),.02+(.14+R*.2)*math.cos(math.radians(a))) for a in range(8,91,8)]+[(R*.74,-.05),(0,-.05)],lens,96,loc=(x,0,y),rot=r)
        lathe([(0,-.07),(R*.76,-.07)],mat((.25,.3,.38),1,.12),64,loc=(x,0,y),rot=r)
    led=bpy.data.materials.new('led');led.use_nodes=True;p=led.node_tree.nodes['Principled BSDF'];p.inputs['Emission Color'].default_value=(.85,.93,1,1);p.inputs['Emission Strength'].default_value=5
    tube([(-1.12,-.06,.12),(-.75,-.06,.33),(-.1,-.06,.47),(.65,-.06,.5),(1.18,-.06,.45)],.028,led)
    am=mat((.95,.35,.02),.2,.2);tube([(-1.12,-.05,-.08),(-.98,-.05,-.24),(-.72,-.05,-.33)],.05,am)
    # clear outer cover, bowed forward
    N=len(pts);rings=5;v=[]
    for k in range(rings+1):
        s=1-k/rings*1;z=.02+.26*(1-s*s);v+=[(x*s,y*s,z) for x,y in pts]
    c=mesh(v,[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(rings) for i in range(N)],mat((1,1,1),0,.0,trans=1),rot=r)
    c.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value=1.05
    shoot('headlamp',-26,12)
for f in (brake_pads,brake_disc,air_filter,spark_plug,drive_belt,muffler,headlamp):
    if not pick or f.__name__ in pick:
        reset();f()
