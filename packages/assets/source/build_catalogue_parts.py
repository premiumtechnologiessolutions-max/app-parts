"""Studio renders for the wider catalogue. Run: python3 build_catalogue_parts.py OUT_DIR [name ...]  (needs the bpy wheel)
Each shape is modelled so the part can be recognised. It is illustrative, not a fitment or engineering reference."""
from studio import *
sin=lambda d:math.sin(math.radians(d));cos=lambda d:math.cos(math.radians(d));rad=math.radians
X90=(rad(90),0,0);Y90=(0,rad(90),0)
alu=lambda:mat((.66,.67,.68),1,.38,.18,45);iron=lambda:mat((.2,.2,.21),.85,.5,.4,40);rubber=lambda:mat((.018,.019,.021),0,.55,.12,110)
plastic=lambda c=(.02,.021,.024),r=.42:mat(c,0,r,.05,140);brass=lambda:mat((.75,.55,.22),1,.28);copper=lambda:mat((.72,.32,.14),1,.35)
paint=lambda c=(.035,.045,.06):mat(c,.55,.2,coat=1);clear=lambda c=(1,1,1),r=.02:mat(c,0,r,trans=1)
def turn(rot,name,az=-24,el=20):
    """Turn everything on the table together, then take the picture."""
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
    for o in list(bpy.context.scene.objects):
        if o is not e and not o.parent:o.parent=e
    e.rotation_euler=[rad(a) for a in rot];bpy.context.view_layer.update();shoot(name,az,el)
def wire(pts,r,m,cyclic=False):
    c=bpy.data.curves.new('w','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=8;c.use_fill_caps=True;s=c.splines.new('POLY');s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts):p.co=(*q,1)
    s.use_cyclic_u=cyclic;s.use_smooth=True;o=bpy.data.objects.new('w',c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def gear(r0,r1,n,h,m,bore=0,loc=(0,0,0),rot=(0,0,0),duty=.5):
    p=[]
    for i in range(n):
        for f,r in((0,r0),(.5-duty/2,r0),(.5-duty/4,r1),(.5+duty/4,r1),(.5+duty/2,r0)):a=360*(i+f)/n;p.append((r*cos(a),r*sin(a)))
    q=[];[q.append(x) for x in p if not q or math.dist(x,q[-1])>1e-4]
    o=extrude(q,-h/2,h/2,m,loc=loc,rot=rot)
    if bore:cut(o,[cyl(bore,h*3,m,loc,rot,b=0)])
    return o
def ring(R,r,m,loc=(0,0,0),rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=96,minor_segments=24,location=loc,rotation=rot);o=bpy.context.object;o.data.materials.append(m);smooth(o,80);return o
def ball(r,m,loc=(0,0,0),s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=64,ring_count=32,location=loc);o=bpy.context.object;o.scale=s;o.data.materials.append(m);smooth(o,80);return o
def sheet(fn,m,nu=60,nv=40,thick=.03,keep=lambda u,v:True):
    """A curved panel: fn(u,v) gives the point for u,v in 0..1; keep() leaves openings."""
    v=[fn(i/nu,j/nv) for i in range(nu+1) for j in range(nv+1)];w=nv+1
    f=[(i*w+j,(i+1)*w+j,(i+1)*w+j+1,i*w+j+1) for i in range(nu) for j in range(nv) if keep((i+.5)/nu,(j+.5)/nv)]
    o=mesh(v,f,m);s=o.modifiers.new('s','SOLIDIFY');s.thickness=thick;smooth(o,50);return o
def bolt(loc,m,r=.09,h=.07,rot=(0,0,0)):
    return bevel(extrude([(r*cos(60*i),r*sin(60*i)) for i in range(6)],0,h,m,loc=loc,rot=rot),.01)
def loop(w,h,r,n=10): # rounded rectangle outline
    p=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):p+=[(cx+r*cos(a+90*i/n),cy+r*sin(a+90*i/n)) for i in range(n+1)]
    return p
def bottle(name,body,cap,label,band,size=(1.5,.78,2.1),handle=True):
    w,d,h=size;m=plastic(body,.3);o=bevel(extrude(loop(w,d,.22),0,h*.8,m),.09,5)
    v=[];S=[(1,.8),(.97,.86),(.8,.93),(.5,.985),(.34,1)]
    for s,z in S:v+=[((x*s)-(w*.16*(1-s)*1.6),y*(s if s>.6 else s*1.25),h*z-.05) for x,y in loop(w,d,.22)]
    n=len(loop(w,d,.22));mesh(v,[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(len(S)-1) for i in range(n)],m)
    x=-w*.17;cyl(.2,.2,m,(x,0,h),b=.01);gear(.235,.25,36,.24,plastic(cap,.35),loc=(x,0,h+.16));cyl(.22,.05,plastic(cap,.35),(x,0,h+.29),b=.02)
    if handle:tube([(w*.36,0,h*.72),(w*.5,0,h*.86),(w*.3,0,h*.99),(-w*.02,0,h*.97)],.085,m)
    for s in(-1,1):
        box((w*.74,.012,h*.46),mat(label,0,.5),(0,s*(d/2+.003),h*.37),b=.004);box((w*.74,.014,h*.1),mat(band,0,.45),(0,s*(d/2+.004),h*.5),b=.004)
    turn((0,0,0),name,-26,14)
def plug(loc,rot=(0,0,0),s=1,m=None):
    """The electrical connector most sensors share."""
    m=m or plastic();o=box((.42*s,.3*s,.5*s),m,loc,rot,b=.05*s);return o

# Brakes
def brake_caliper():
    c=alu();o=bevel(extrude([(-1.15,-.5),(-1.15,.3),(-.8,.62),(.8,.62),(1.15,.3),(1.15,-.5),(.72,-.5),(.6,-.1),(-.6,-.1),(-.72,-.5)],-.55,.75,c,rot=X90),.09)
    cyl(.47,.35,c,(0,.72,.24),X90,b=.05);cyl(.4,.06,steel(),(0,-.79,.2),X90,b=.02)
    for s in(-1,1):
        box((.42,.3,.34),c,(s*1.32,.45,-.12),b=.08);cyl(.09,1.1,steel(),(s*1.36,.3,-.12),X90,b=.01);bolt((s*1.36,.98,-.12),steel(),.13,.1,X90);cyl(.14,.35,rubber(),(s*1.36,-.05,-.12),X90,b=.04)
    for z in(-.42,):
        for y in(-.45,.32):bevel(extrude([(-.7,-.5),(-.62,.12),(.62,.12),(.7,-.5)],0,.13,iron(),loc=(0,y,0),rot=X90),.03)
    cyl(.05,.24,steel(),(.62,.74,.72),(0,0,0));cyl(.075,.1,rubber(),(.62,.74,.86));cyl(.1,.12,brass(),(-.5,.86,.5),X90);turn((8,0,-26),'brake_caliper',-8,24)
def brake_shoes():
    fr=mat((.12,.1,.09),.2,.8,1,150);web=paint((.02,.03,.03))
    for s,z in((1,0),(-1,0)):
        a,b=(20,160) if s>0 else (200,340)
        o=[extrude(arcpts(1.16,1.2,a,b,40),-.24,.24,web),extrude(arcpts(1.2,1.33,a+8,b-10,40),-.24,.24,fr),bevel(extrude(arcpts(.86,1.17,a+2,b-2,30),-.035,.035,web),.01)]
        for x in o:x.location.x+=s*.14
    for y,r in((.93,.05),(-.86,.05)):
        wire([(-.62+1.24*i/160,y+.07*cos(360*i/8),.07*sin(360*i/8)+.08) for i in range(161)],.018,steel())
    turn((58,0,-14),'brake_shoes',-12,18)
def brake_master_cylinder():
    a=alu();lathe([(0,-1.3),(.3,-1.3),(.34,-1.24),(.34,.7),(.42,.72),(.42,.9),(.3,.92),(.3,1.15),(0,1.15)],a,rot=Y90)
    bevel(extrude([(-.25,-.72),(.25,-.72),(.36,0),(.25,.72),(-.25,.72),(-.36,0)],.78,.92,a,rot=(rad(90),0,rad(90))),.04)
    cyl(.1,.5,steel(),(1.3,0,0),Y90)
    t=mat((.88,.87,.8),0,.3,trans=.35);bevel(extrude(loop(1.7,.8,.2),.55,1.2,t,loc=(-.35,0,0)),.06,4)
    for x in(-.85,.15):cyl(.14,.4,rubber(),(x,0,.42));cyl(.09,.2,a,(x-.1,-.38,-.02),X90);bolt((x-.1,-.42,-.02),brass(),.1,.12,X90)
    gear(.36,.39,30,.2,plastic(),loc=(-.7,0,1.32));cyl(.3,.06,mat((.85,.65,.05),0,.5),(-.7,0,1.44));plug((.45,0,1.25),s=.6);turn((0,0,24),'brake_master_cylinder',-22,20)
def cable(pts,r=.05):return tube(pts,r,rubber())
def abs_sensor():
    p=plastic();cyl(.2,1.1,p,(-1,0,0),Y90,b=.03);cyl(.15,.2,steel(),(-1.62,0,0),Y90,b=.02);bevel(extrude([(-.2,-.2),(.2,-.2),(.2,.62),(0,.75),(-.2,.62)],-.06,.06,p,loc=(-.55,0,0),rot=(rad(90),0,rad(90))),.03);cyl(.12,.16,steel(),(-.55,0,.5),Y90)
    cable([(-.5,0,0),(.2,0,.05),(.7,.5,.1),(.3,1.1,.1),(-.4,.9,.05),(-.2,.3,.1),(.7,-.1,.15),(1.35,.2,.1)],.065);lathe([(.07,0),(.11,.02),(.11,.4),(.07,.42)],rubber(),loc=(-.45,0,0),rot=Y90);plug((1.6,.27,.1),(0,0,rad(12)),.95);box((.3,.18,.3),p,(1.86,.33,.1),(0,0,rad(12)),b=.03);turn((22,0,-10),'abs_sensor',-10,30)
def brake_fluid():bottle('brake_fluid',(.75,.6,.12),(.02,.02,.02),(.92,.92,.9),(.7,.06,.04),(1.2,.7,1.8),False)

# Service
def fuel_filter():
    m=steel();lathe([(0,-1),(.1,-1),(.4,-.98),(.52,-.9),(.55,-.8),(.55,.8),(.52,.9),(.4,.98),(.1,1),(0,1)],m,rot=Y90)
    for x in(-.72,.72):lathe([(.55,-.04),(.575,-.02),(.575,.02),(.55,.04)],m,loc=(x,0,0),rot=Y90)
    for s,z in((-1,.12),(1,.0)):lathe([(.12,0),(.12,.5),(.17,.52),(.17,.6),(.12,.64),(.1,.85),(0,.85)],m,loc=(s*.95,0,z),rot=(0,s*rad(90),0))
    cyl(.09,.5,m,(1.15,0,-.3),Y90);box((.75,.005,.36),mat((.9,.9,.88),0,.5),(0,-.555,0),b=.001);bevel(extrude([(-.22,-.05),(.22,-.05),(.0,.06)],0,.01,mat((.7,.06,.04),0,.5),loc=(0,-.56,0),rot=X90),.001);turn((0,-10,-22),'fuel_filter',-12,20)
def cabin_filter():
    pap=mat((.9,.91,.92),0,.9,.2,120);fr=mat((.82,.84,.86),0,.8,.2,90);n=34;W,H,D=2.6,1.9,.34;v=[]
    for i in range(2*n+1):x=-W/2+W*i/(2*n);z=D if i%2 else 0;v+=[(x,-H/2,z),(x,H/2,z)]
    p=mesh(v,[(2*i,2*i+2,2*i+3,2*i+1) for i in range(2*n)],pap)
    for q in p.data.polygons:q.use_smooth=False
    for s in(-1,1):box((W+.08,.05,D+.1),fr,(0,s*H/2,D/2),b=.008);box((.05,H+.08,D+.1),fr,(s*W/2,0,D/2),b=.008)
    turn((56,0,-20),'cabin_filter',-6,16)
def engine_oil():bottle('engine_oil',(.03,.035,.045),(.62,.05,.03),(.88,.88,.86),(.75,.42,.05),(1.55,.8,2.2))

# Engine
def ignition_coil():
    p=plastic();r=rubber();box((.95,.62,.42),p,(0,0,1.25),b=.09);plug((.62,0,1.28),s=.85);box((.24,.2,.24),plastic((.3,.3,.3)),(.86,0,1.28),b=.02)
    bevel(extrude([(-.5,-.16),(-.85,-.13),(-.95,0),(-.85,.13),(-.5,.16)],1.1,1.24,p),.03);cyl(.08,.2,steel(),(-.78,0,1.18))
    lathe([(0,-1.7),(.17,-1.7),(.2,-1.64),(.2,-1.0),(.17,-.96),(.17,-.1),(.23,-.06),(.23,.3),(.26,.34),(.26,1.05),(0,1.05)],r)
    for i in range(5):ring(.21,.022,r,(0,0,-1.55+i*.11))
    turn((14,30,0),'ignition_coil',-20,14)
def belt(name,teeth,w,ctr):
    rub=mat((.02,.021,.023),0,.6,.15,130);P=[]
    for k,(x,y,rr) in enumerate(ctr):
        px,py,_=ctr[k-1];qx,qy,_=ctr[(k+1)%len(ctr)];a0=math.atan2(y-py,x-px)-math.pi/2;a1=math.atan2(qy-y,qx-x)-math.pi/2
        while a1<a0:a1+=2*math.pi
        P+=[(x+rr*math.cos(a0+(a1-a0)*i/30),y+rr*math.sin(a0+(a1-a0)*i/30)) for i in range(31)]
    L=[0]
    for i in range(len(P)):L.append(L[-1]+math.dist(P[i],P[(i+1)%len(P)]))
    N=teeth*6;Q=[];j=0
    for i in range(N):
        s=L[-1]*i/N
        while L[j+1]<s:j+=1
        f=(s-L[j])/((L[j+1]-L[j]) or 1);a,b=P[j],P[(j+1)%len(P)];Q.append((a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f))
    v=[]
    for i,(x,y) in enumerate(Q):
        a,b=Q[i-1],Q[(i+1)%N];l=math.dist(a,b);nx,ny=-(b[1]-a[1])/l,(b[0]-a[0])/l;d=(.05,.05,.13,.15,.15,.13)[i%6];v+=[(x,y,-w/2),(x,y,w/2),(x+nx*d,y+ny*d,w/2),(x+nx*d,y+ny*d,-w/2)]
    mesh(v,[(i*4+k,i*4+(k+1)%4,((i+1)%N)*4+(k+1)%4,((i+1)%N)*4+k) for i in range(N) for k in range(4)],rub);turn((0,0,0),name,-18,36)
def timing_belt():belt('timing_belt',62,.52,[(-.75,-.75,.42),(1.0,-.7,.36),(.8,.95,.55),(-.85,.9,.55)])
def timing_chain():
    st=mat((.42,.43,.45),1,.3);dk=mat((.16,.17,.19),1,.35);gear(.42,.52,18,.12,st,.2,loc=(-1.15,0,0));gear(.88,.98,36,.12,st,.3,loc=(1.0,0,0))
    P=[];R0,R1,D=.52,.98,2.15;b=math.degrees(math.asin((R1-R0)/D))
    P+=[(-1.15+R0*cos(a),R0*sin(a)) for a in [90+b+(180-2*b)*i/40 for i in range(41)]];P+=[(1.0+R1*cos(a),R1*sin(a)) for a in [-90-b+(180+2*b)*i/60 for i in range(61)]]
    L=[0]
    for i in range(len(P)):L.append(L[-1]+math.dist(P[i],P[(i+1)%len(P)]))
    N=58;Q=[];j=0
    for i in range(N):
        s=L[-1]*i/N
        while L[j+1]<s:j+=1
        f=(s-L[j])/((L[j+1]-L[j]) or 1);a,c=P[j],P[(j+1)%len(P)];Q.append((a[0]+(c[0]-a[0])*f,a[1]+(c[1]-a[1])*f))
    pl=(L[-1]/N)
    for i,(x,y) in enumerate(Q):
        nx,ny=Q[(i+1)%N];a=math.atan2(ny-y,nx-x);cyl(.045,.34,st,(x,y,0),b=.005,n=16);z=.13 if i%2 else .1
        for s in(-1,1):
            o=bevel(extrude([(-.055,-.07),(pl+.055,-.07),(pl+.085,0),(pl+.055,.07),(-.055,.07),(-.085,0)],-.014,.014,dk if i%2 else st,loc=(x,y,s*z),rot=(0,0,a)),.008,2)
    turn((0,0,0),'timing_chain',-16,40)
def belt_tensioner():
    a=alu();cyl(.62,.5,a,(0,0,0),b=.06);cyl(.3,.12,a,(0,0,.3),b=.03);bolt((0,0,.36),steel(),.16,.14);bevel(extrude([(-.3,-.3),(.2,-.42),(1.5,-.2),(1.68,0),(1.5,.2),(.2,.42),(-.3,.3)],.16,.36,a),.05)
    lathe([(.2,-.26),(.56,-.26),(.6,-.22),(.6,.22),(.56,.26),(.2,.26)],plastic(),loc=(1.42,0,.66));lathe([(0,-.2),(.24,-.2),(.24,.27),(.18,.29),(0,.29)],steel(),loc=(1.42,0,.66));bolt((1.42,0,.95),steel(),.15,.1)
    bevel(extrude([(-.75,-.2),(-1.05,-.12),(-1.12,0),(-1.05,.12),(-.75,.2),(-.4,.2),(-.4,-.2)],-.24,-.08,a),.03);cyl(.08,.3,steel(),(-.92,0,-.12));turn((38,0,-18),'belt_tensioner',-10,24)
def gasket(name,m,pts,holes,t=.05,rot=(58,0,-16)):
    o=extrude(pts,0,t,m);cut(o,[cyl(r,1,m,(x,y,0),b=0,n=48) for x,y,r in holes]);bevel(o,.008,2);turn(rot,name,-6,18)
def valve_cover_gasket():
    r=mat((.02,.022,.026),0,.45,.08,90);pts=[(x+.07*math.sin(x*6)*(1 if y>0 else -1)*(abs(y)>.5),y,0) for x,y in loop(3.2,1.3,.3,8)]
    big=[]
    for i in range(len(pts)):
        a,b=pts[i],pts[(i+1)%len(pts)];n=max(1,int(math.dist(a,b)/.08));big+=[(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,0) for k in range(n)]
    big=[(x,y+(.07*math.sin(x*9) if abs(y)>.5 else 0),0) for x,y,_ in big];wire(big,.055,r,True)
    for x in(-1.35,-.45,.45,1.35):
        for y in(-.86,.86):ring(.1,.04,r,(x,y,0))
    for x in(-1.05,-.35,.35,1.05):ring(.24,.045,r,(x,0,0))
    turn((54,0,-14),'valve_cover_gasket',-6,18)
def head_gasket():
    m=mat((.45,.46,.48),.9,.36,.08,120);h=[(x,0,.36) for x in(-1.32,-.44,.44,1.32)]+[(x,y,.075) for x in(-1.76,-.88,0,.88,1.76) for y in(-.58,.58)]+[(x+dx,y,.045) for x in(-1.32,-.44,.44,1.32) for dx in(-.2,.2) for y in(-.5,.5)]
    o=extrude(loop(3.9,1.42,.14),0,.04,m);cut(o,[cyl(r,1,m,(x,y,0),b=0,n=40) for x,y,r in h])
    for x in(-1.32,-.44,.44,1.32):ring(.385,.024,copper(),(x,0,.04))
    turn((56,0,-15),'head_gasket',-6,18)
def engine_mount():
    a=alu();r=rubber();lathe([(0,-.6),(.75,-.6),(.8,-.55),(.8,-.38),(.7,-.34),(.62,-.05),(.66,.15),(.5,.3),(0,.32)],r);lathe([(.55,-.7),(.86,-.7),(.86,-.42),(.8,-.4),(.55,-.4)],a);cyl(.44,.16,a,(0,0,.38),b=.03);cyl(.1,.5,steel(),(0,0,.66));bolt((0,0,.5),steel(),.17,.14)
    for s in(-1,1):
        o=bevel(extrude([(s*.6,-.4),(s*1.35,-.26),(s*1.5,0),(s*1.35,.26),(s*.6,.4)][::s],-.72,-.56,a),.04);cut(o,[cyl(.11,1,a,(s*1.24,0,-.6),b=0)])
    turn((0,0,22),'engine_mount',-20,30)
def oxygen_sensor():
    st=steel();lathe([(0,-1.05),(.13,-1.05),(.16,-1.0),(.16,-.45),(.24,-.42),(.24,-.1),(.2,-.08)],st)
    for i in range(6):ring(.235,.018,st,(0,0,-.39+i*.05))
    for z in(-.6,-.78,-.95):
        for k in range(8):cyl(.02,.06,mat((.01,.01,.01),0,.9),(.155*cos(45*k),.155*sin(45*k),z),(0,rad(90),rad(45*k)),b=0,n=16)
    bolt((0,0,-.1),st,.37,.24);lathe([(.26,.14),(.26,.22),(.2,.26),(.2,.95),(.17,1),(0,1)],st);cyl(.14,.22,rubber(),(0,0,1.08))
    for k in range(4):cable([(.05*cos(90*k),.05*sin(90*k),1.1),(.05*cos(90*k),.05*sin(90*k),1.6),(.55+.05*k,.3,2.1),(1.3,.35+.06*k,1.7),(1.6,.3+.06*k,.95)],.035)
    plug((1.66,.38,.62),s=1.0);box((.3,.24,.3),plastic(),(1.66,.38,.25),b=.03);turn((8,0,0),'oxygen_sensor',-14,10)
def crankshaft_sensor():
    p=plastic();cyl(.27,.9,p,(0,0,-.35),b=.03);cyl(.2,.12,steel(),(0,0,-.84),b=.02);ring(.275,.035,mat((.55,.12,.05),0,.5),(0,0,-.1));bevel(extrude([(-.35,-.3),(.3,-.3),(1.0,-.2),(1.12,0),(1.0,.2),(.3,.3),(-.35,.3)],.08,.24,p),.04);lathe([(.1,0),(.16,0),(.16,.24),(.1,.24)],steel(),loc=(.88,0,.04))
    box((.62,.5,.5),p,(-.1,0,.45),b=.08);plug((-.62,0,.5),(0,rad(90),0),1.05);box((.3,.36,.24),mat((.25,.25,.26),0,.5),(-.86,0,.5),b=.02);turn((0,-18,-24),'crankshaft_sensor',-16,18)
def air_flow_sensor():
    p=plastic();o=lathe([(.62,-.95),(.74,-.95),(.78,-.9),(.78,-.78),(.72,-.74),(.72,.74),(.78,.78),(.78,.9),(.74,.95),(.62,.95),(.62,-.95)],p,rot=Y90);sc=mat((.6,.6,.6),1,.4)
    for i in range(-5,6):
        w=math.sqrt(max(0,.6**2-(i*.11)**2));cyl(.008,2*w,sc,(-.6,i*.11,0),b=0,n=8);cyl(.008,2*w,sc,(-.6,0,i*.11),X90,b=0,n=8)
    box((.72,.5,.14),p,(0,0,.78),b=.04);box((.62,.4,.3),p,(0,0,.95),b=.06);plug((.48,0,1.0),Y90,.9)
    for s in(-1,1):bolt((-.05,s*.2,1.1),steel(),.05,.04)
    turn((0,0,40),'air_flow_sensor',-20,22)
def fuel_pump():
    p=plastic();w=mat((.82,.82,.78),0,.45);cyl(.88,.12,p,(0,0,1.1),b=.03);cyl(.72,.14,p,(0,0,.98),b=.02);lathe([(.1,0),(.1,.42),(.14,.45),(.1,.55),(.07,.62),(0,.62)],p,loc=(-.3,-.2,1.15),rot=(0,rad(-20),0));plug((.35,.1,1.32),s=.8)
    for x in(-.52,.52):cyl(.045,1.5,steel(),(x,.3,.2));wire([(x+.09*cos(360*i/14),.3+.09*sin(360*i/14),.9-i*.0042) for i in range(200)],.014,steel())
    bevel(extrude(loop(1.35,1.15,.3),-1.3,.1,w),.05);cyl(.33,1.1,steel(),(0,-.36,-.15),b=.03);cyl(.35,.2,p,(0,-.36,.4),b=.03);cyl(.36,.2,p,(0,-.36,-.6),b=.03)
    wire([(.7,-.1,-.6),(1.35,-.2,-.9),(1.5,-.2,-.95)],.02,steel());box((.42,.18,.24),p,(1.6,-.2,-.98),b=.05);turn((0,0,8),'fuel_pump',-18,18)
def fuel_injector():
    p=plastic();st=steel();lathe([(0,-1.2),(.1,-1.2),(.13,-1.15),(.13,-.8),(.2,-.76),(.2,-.45),(.27,-.4),(.27,.1),(.2,.14),(.2,.7),(.15,.74),(.15,1.05),(0,1.05)],st);lathe([(.28,-.35),(.33,-.32),(.33,.3),(.24,.4),(.2,.62)],p)
    for z,c in((-.98,(.02,.02,.02)),(.9,(.35,.12,.03))):ring(.15,.05,mat(c,0,.4),(0,0,z))
    box((.5,.3,.3),p,(.42,0,.34),(0,rad(-35),0),b=.05);plug((.72,0,.56),(0,rad(55),0),.85);cyl(.03,.02,mat((.01,.01,.01),0,.9),(0,0,-1.21));turn((10,-24,0),'fuel_injector',-18,12)

# Cooling
def core(w,h,d,fin,tubes=24):
    m=mat(fin,.9,.42);dark=mat((.05,.052,.055),.6,.6);box((w,d*.5,h),dark,b=.004)
    for i in range(tubes+1):box((w,d,.018),m,(0,0,-h/2+h*i/tubes),b=0)
    v=[];f=[];n=150
    for j in range(tubes):
        z0=-h/2+h*j/tubes;z1=z0+h/tubes;k=len(v)
        for i in range(n+1):x=-w/2+w*i/n;z=z0 if i%2 else z1;v+=[(x,-d*.46,z),(x,d*.46,z)]
        f+=[(k+2*i,k+2*i+2,k+2*i+3,k+2*i+1) for i in range(n)]
    o=mesh(v,f,m)
    for q in o.data.polygons:q.use_smooth=False
def radiator():
    core(2.7,1.75,.16,(.5,.51,.52));p=plastic()
    for s in(-1,1):
        box((.3,.34,2.0),p,(s*1.48,0,0),b=.08)
        for i in range(9):box((.32,.36,.03),p,(s*1.48,0,-.85+i*.21),b=.01)
        box((3.1,.2,.08),alu(),(0,0,s*.92),b=.01)
    lathe([(.17,0),(.17,.5),(.2,.53),(.2,.6),(.15,.62)],p,loc=(-1.5,-.1,.7),rot=X90);lathe([(.17,0),(.17,.5),(.2,.53),(.2,.6),(.15,.62)],p,loc=(1.5,-.1,-.7),rot=X90);cyl(.16,.2,p,(1.48,0,1.05));gear(.2,.23,12,.12,mat((.75,.6,.05),0,.45),loc=(1.48,0,1.2));turn((0,0,-26),'radiator',-6,12)
def water_pump():
    a=alu();bevel(extrude([(1.0*cos(a_)+(.18 if k%2 else 0)*cos(a_),.95*sin(a_)+(.18 if k%2 else 0)*sin(a_)) for k,a_ in enumerate(range(0,360,15))],-.1,.12,a),.05);cyl(.62,.4,a,(0,0,.28),b=.08);cyl(.3,.5,a,(0,0,.6),b=.03);cyl(.12,.3,steel(),(0,0,.95))
    lathe([(.15,.78),(.72,.78),(.78,.8),(.78,1.2),(.72,1.2),(.7,.9),(.15,.9)],steel())
    for i in range(5):ring(.775,.02,steel(),(0,0,.86+i*.07))
    for k in range(4):bolt((.42*cos(90*k+45),.42*sin(90*k+45),.9),steel(),.07,.06)
    lathe([(.24,0),(.3,.02),(.3,.6),(.33,.64),(.33,.72),(.24,.74)],a,loc=(.75,.35,.2),rot=(0,rad(80),rad(25)))
    for k in range(6):
        o=box((.42,.03,.28),steel(),(.3*cos(60*k),.3*sin(60*k),-.28),(0,0,rad(60*k+30)),b=.005)
    turn((62,0,-24),'water_pump',-10,18)
def thermostat():
    b=mat((.7,.6,.35),1,.3);st=steel();cyl(.85,.05,st,(0,0,0),b=.01);ring(.84,.05,rubber(),(0,0,0));cyl(.5,.05,b,(0,0,.06),b=.015);lathe([(.5,.05),(.42,.2),(.2,.26),(0,.27)],b)
    for s in(-1,1):tube([(s*.62,0,0),(s*.56,0,.4),(s*.3,0,.62),(0,0,.68)],.045,st);tube([(0,s*.6,0),(0,s*.55,-.45),(0,s*.3,-.72)],.045,st)
    cyl(.1,.18,st,(0,0,.62));cyl(.2,.8,b,(0,0,-.5),b=.03);cyl(.3,.05,st,(0,0,-.74));wire([(.42*cos(a_)*(1-.0002*a_),.42*sin(a_)*(1-.0002*a_),-.06-a_*.00046) for a_ in range(0,1441,10)],.032,st);turn((0,16,0),'thermostat',-24,24)
def radiator_fan():
    p=plastic();o=lathe([(1.18,-.2),(1.26,-.2),(1.26,.16),(1.18,.16),(1.18,-.2)],p);fr=extrude(loop(2.9,2.8,.2),-.2,-.12,p);cut(fr,[cyl(1.19,2,p,b=0,n=96)]);cyl(.36,.3,p,(0,0,.02),b=.04);cyl(.26,.24,steel(),(0,0,.24),b=.03)
    for k in range(7):
        a=360*k/7;v=[]
        for i in range(9):
            r=.34+.8*i/8;w=.2+.12*i/8;tw=rad(34-14*i/8);sk=rad(a+14*(i/8)**2)
            for s in(-1,1):
                t=s*w;v.append((r*math.cos(sk)-t*math.cos(tw)*math.sin(sk),r*math.sin(sk)+t*math.cos(tw)*math.cos(sk),t*math.sin(tw)*.8-.02))
        q=mesh(v,[(2*i,2*i+2,2*i+3,2*i+1) for i in range(8)],p);m=q.modifiers.new('s','SOLIDIFY');m.thickness=.03
    for k in range(3):
        a=120*k+20;box((.95,.06,.05),p,(.76*cos(a),.76*sin(a),-.17),(0,0,rad(a)),b=.01)
    for x,y in((-1.3,1.25),(1.3,1.25),(-1.3,-1.25),(1.3,-1.25)):cyl(.12,.14,p,(x,y,-.12))
    turn((72,0,-26),'radiator_fan',-6,12)
def hose(pts,r,m):
    o=tube(pts,r,m);o.data.use_fill_caps=False;s=o.modifiers.new('s','SOLIDIFY');s.thickness=.07;return o
def clamp(loc,rot,r):
    st=steel();lathe([(r,-.07),(r+.03,-.07),(r+.03,.07),(r,.07),(r,-.07)],st,loc=loc,rot=rot)
def coolant_hose():
    r=rubber();hose([(-1.5,0,-.9),(-1.45,0,.1),(-.7,0,.75),(.3,.1,.55),(.8,.1,-.1),(1.7,0,-.3)],.3,r);clamp((-1.51,0,-.55),(rad(0),rad(3),0),.31);clamp((1.38,.035,-.3),(0,rad(82),0),.31);bolt((-1.51,-.36,-.55),steel(),.07,.12,X90);bolt((1.38,-.34,-.28),steel(),.07,.12,X90);turn((0,0,-14),'coolant_hose',-14,20)
def coolant():bottle('coolant',(.02,.35,.42),(.92,.92,.9),(.93,.94,.94),(.02,.32,.5),(1.6,.85,2.1))

# Electrics
def alternator():
    a=alu();lathe([(.2,-.75),(.72,-.72),(.95,-.55),(1.0,-.35),(1.0,-.1),(.96,-.1)],a,rot=Y90);lathe([(.96,.1),(1.0,.1),(1.0,.4),(.92,.6),(.7,.72),(.2,.74)],a,rot=Y90);cyl(.94,.24,mat((.35,.35,.36),1,.45,.5,8,stretch=(1,14,1)),(0,0,0),Y90,b=0)
    dk=mat((.012,.012,.013),0,.9)
    for k in range(14):
        an=360*k/14
        for x in(-.42,.4):o=box((.26,.12,.2),dk,(x,.965*cos(an),.965*sin(an)),(rad(an),0,0),b=.03)
        o=box((.04,.34,.09),dk,(-.72,.5*cos(an),.5*sin(an)),(rad(an),0,0),b=.01);o=box((.04,.34,.09),dk,(.71,.5*cos(an),.5*sin(an)),(rad(an),0,0),b=.01)
    lathe([(.1,.76),(.44,.76),(.48,.78),(.48,1.2),(.44,1.22),(.2,1.22),(.18,1.1),(.1,1.1)],steel(),rot=(0,rad(-90),0))
    for i in range(6):ring(.475,.022,steel(),(-(.82+i*.07),0,0),Y90)
    bolt((-1.1,0,0),steel(),.15,.18,(0,rad(-90),0))
    for s,z in((1,-1.12),(-1,1.12)):o=lathe([(.09,-.32),(.2,-.32),(.2,.32),(.09,.32),(.09,-.32)],a,loc=(0,s*.12,z),rot=Y90);box((.5,.3,.3),a,(0,s*.08,z*.9),b=.05)
    cyl(.09,.24,copper(),(.8,-.35,.55),Y90);plug((.8,.3,.5),s=.6);turn((0,0,28),'alternator',-20,16)
def starter():
    a=alu();cyl(.52,1.6,paint((.02,.022,.025)),(.35,0,0),Y90,b=.05);cyl(.54,.12,a,(1.15,0,0),Y90,b=.03);cyl(.3,.1,a,(1.24,0,0),Y90);lathe([(.5,0),(.62,.06),(.66,.3),(.5,.6),(.36,.75),(.36,1.05),(.2,1.1),(0,1.1)],a,loc=(-.45,0,0),rot=(0,rad(-90),0))
    o=bevel(extrude([(-.4,-.85),(.4,-.85),(.62,-.2),(.62,.5),(.35,1.12),(-.35,1.12),(-.62,.5),(-.62,-.2)],-.08,.08,a,loc=(-.7,0,0),rot=(rad(90),0,rad(90))),.04);cut(o,[cyl(.1,1,a,(-.7,0,.95),Y90,b=0),cyl(.1,1,a,(-.7,0,-.7),Y90,b=0)])
    cyl(.3,1.05,steel(),(.25,0,.82),Y90,b=.03);cyl(.28,.14,plastic(),(.84,0,.82),Y90,b=.02)
    for y in(-.12,.12):cyl(.05,.2,copper(),(.98,y,.82),Y90);bolt((.94,y,.82),copper(),.085,.06,Y90)
    tube([(1.0,.12,.82),(1.12,.2,.5),(1.0,.2,.42)],.05,copper());gear(.19,.27,11,.3,steel(),loc=(-1.42,0,0),rot=Y90);turn((0,0,-32),'starter',-10,18)
def fuse():
    for i,(c,x,y,r) in enumerate((((.75,.03,.02),-.75,0,-14),((.02,.2,.7),.35,-.2,10),((.9,.6,.02),.1,.95,4))):
        m=mat(c,0,.12,trans=.65);st=steel();e=bpy.data.objects.new('f',None);bpy.context.collection.objects.link(e)
        o=[bevel(extrude([(-.42,.18),(-.42,.55),(-.36,.62),(.36,.62),(.42,.55),(.42,.18),(.3,.1),(-.3,.1)],-.13,.13,m,rot=X90),.03),box((.62,.3,.05),m,(0,0,.6),b=.01)]
        for s in(-1,1):o.append(bevel(extrude([(s*.08,.5),(s*.34,.5),(s*.34,-.6),(s*.27,-.7),(s*.15,-.7),(s*.08,-.6)][::s],-.025,.025,st,rot=X90),.008))
        o.append(tube([(-.2,0,.42),(-.08,0,.5),(.08,0,.3),(.2,0,.4)],.018,st))
        for q in o:q.parent=e
        e.location=(x,y,0);e.rotation_euler=(rad(-14),0,rad(r))
    turn((0,0,0),'fuse',-10,20)
def window_motor():
    p=plastic();lathe([(0,-.35),(.72,-.35),(.76,-.3),(.76,-.05),(.7,.02),(0,.02)],p);lathe([(.14,0),(.34,0),(.34,.14),(.14,.14)],p);gear(.2,.27,9,.3,mat((.85,.85,.8),0,.4),loc=(0,0,.24));cyl(.36,1.25,steel(),(1.25,.42,-.18),Y90,b=.05);cyl(.3,.1,steel(),(1.92,.42,-.18),Y90,b=.03);box((.5,.72,.36),p,(.55,.42,-.18),b=.06)
    for k in range(3):
        a=120*k+70;o=lathe([(.08,-.2),(.17,-.2),(.17,.1),(.08,.1),(.08,-.2)],p,loc=(.88*cos(a),.88*sin(a),0))
    plug((.5,-.45,-.15),(rad(90),0,rad(40)),.95);turn((34,0,-20),'window_motor',-10,24)

# Lights
def tail_lamp():
    pts=[(-1.2,-.55),(-1.3,.1),(-1.05,.6),(.4,.72),(1.3,.6),(1.35,.2),(.9,-.4),(.2,-.62)];bevel(extrude(pts,-.6,0,plastic(),rot=X90),.06);red=mat((.75,.015,.012),0,.03,trans=.55,coat=1);N=len(pts)
    extrude([(x*.96,y*.94) for x,y in pts],-.02,.02,mat((.25,.01,.01),.6,.25),rot=X90)
    for x,y,r,c in((-.7,.05,.36,(1,.02,.01)),(.05,.08,.36,(1,.02,.01)),(.75,.2,.27,(.95,.35,.02))):
        lathe([(0,.02),(r*.5,.03),(r*.95,.12),(r,.12)],mat((.85,.86,.88),1,.08),loc=(x,0,y),rot=X90)
        l=bpy.data.materials.new('l');l.use_nodes=True;q=l.node_tree.nodes['Principled BSDF'];q.inputs['Emission Color'].default_value=(*c,1);q.inputs['Emission Strength'].default_value=3;ring(r*.72,.03,l,(x,-.14,y),X90)
    v=[]
    for k in range(6):s=1-k/5;z=.05+.32*(1-s*s);v+=[(x*(.985*s+0),y*s*.985,z) for x,y in pts]
    mesh(v,[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(5) for i in range(N)],red,rot=X90);turn((0,0,22),'tail_lamp',-6,12)
def fog_lamp():
    ch=mat((.85,.86,.88),1,.06);cyl(.95,.55,plastic(),(0,.2,0),X90,b=.12);lathe([(.12,-.25),(.45,-.12),(.75,.1),(.88,.28),(.95,.28),(.95,.1)],ch,rot=X90);ball(.16,mat((1,.95,.8),0,.1,trans=.4),(0,-.0,0));lathe([(0,.5),(.35,.47),(.65,.4),(.88,.28)],clear(),rot=X90)
    for s in(-1,1):o=bevel(extrude([(s*.7,-.3),(s*1.25,-.18),(s*1.35,0),(s*1.25,.18),(s*.7,.3)][::s],-.06,.04,plastic(),rot=X90),.03);cut(o,[cyl(.09,1,ch,(s*1.18,0,0),X90,b=0)])
    ring(.93,.05,plastic(),(0,-.27,0),X90);turn((0,0,26),'fog_lamp',-6,12)
def bulb():
    g=clear();st=steel()
    for x,y,r in((-.5,0,-12),(.75,.5,14)):
        e=bpy.data.objects.new('b',None);bpy.context.collection.objects.link(e)
        o=[lathe([(0,1.15),(.14,1.13),(.2,1.03),(.22,.9),(.22,-.05)],g,64),lathe([(0,1.17),(.1,1.165),(.2,1.06),(.23,.92),(.228,.86)],mat((.1,.1,.11),.9,.35),64),lathe([(.2,-.05),(.3,-.05),(.3,-.35),(.2,-.38)],st,64),cyl(.62,.05,st,(0,0,-.2),b=.01),cyl(.27,.5,plastic(),(0,0,-.6),b=.03)]
        for k in(-1,0,1):o.append(box((.13,.03,.42),brass(),(k*.17,0,-1.0),b=.005))
        o+= [wire([(-.06,0,-.05),(-.06,0,.3),(-.045,0,.35)],.012,st),wire([(.1,0,-.05),(.1,0,.75),(0,0,.78)],.012,st)]
        o.append(wire([(.03*cos(40*i),.03*sin(40*i),.36+.0045*i) for i in range(90)],.007,mat((.9,.6,.3),1,.3)))
        for q in o:q.parent=e
        e.location=(x,y,0);e.rotation_euler=(0,rad(r),rad(r))
    turn((0,0,0),'bulb',-14,14)

# Suspension
def coil_spring():
    m=mat((.03,.032,.036),.4,.28,coat=.6);n=900;T=6.2;wire([((.8-.12*(abs(2*i/n-1)**6))*cos(360*T*i/n),(.8-.12*(abs(2*i/n-1)**6))*sin(360*T*i/n),-1.45+2.9*(lambda f:f+.045*math.sin(2*math.pi*f)*-1)(i/n)) for i in range(n+1)],.105,m);turn((0,14,0),'coil_spring',-20,12)
def bushing(loc,rot,r=.32,h=.5):
    lathe([(r*.86,-h/2),(r*1.05,-h/2),(r*1.05,h/2),(r*.86,h/2),(r*.86,-h/2)],iron(),loc=loc,rot=rot);lathe([(r*.4,-h/2-.03),(r*.86,-h/2+.02),(r*.86,h/2-.02),(r*.4,h/2+.03)],rubber(),loc=loc,rot=rot);lathe([(r*.24,-h/2-.1),(r*.42,-h/2-.1),(r*.42,h/2+.1),(r*.24,h/2+.1),(r*.24,-h/2-.1)],steel(),loc=loc,rot=rot)
def ballstud(loc,s=1):
    x,y,z=loc;cyl(.3*s,.28*s,iron(),(x,y,z),b=.04);lathe([(.29*s,.12*s),(.33*s,.2*s),(.24*s,.36*s),(.13*s,.46*s),(.1*s,.46*s)],rubber(),loc=loc);cyl(.1*s,.5*s,steel(),(x,y,z+.62*s));gear(.095*s,.115*s,24,.24*s,steel(),loc=(x,y,z+.8*s))
def control_arm():
    m=paint((.02,.022,.026));o=bevel(extrude([(-1.55,-.62),(-1.2,-.78),(-.3,-.42),(1.2,-.24),(1.62,-.12),(1.62,.2),(1.2,.3),(.2,.5),(-.6,1.05),(-1.0,1.28),(-1.32,1.05),(-1.0,.62),(-.75,.1),(-1.15,-.3),(-1.5,-.32)],-.14,.14,m),.06);cut(o,[cyl(.2,1,m,(-.15,.12,0),b=0),cyl(.13,1,m,(.55,.06,0),b=0)])
    bushing((-1.5,-.5,0),X90,.34,.52);bushing((-1.18,1.2,0),(0,0,0),.36,.44);ballstud((1.5,.04,.08),1);turn((26,0,-16),'control_arm',-8,30)
def ball_joint():
    m=paint((.02,.022,.026));o=bevel(extrude([(-.62,-1.0),(.62,-1.0),(.85,-.2),(.5,.55),(-.5,.55),(-.85,-.2)],-.1,.1,m),.05);cut(o,[cyl(.1,1,m,(s*.52,y,0),b=0) for s in(-1,1) for y in(-.75,)]+[cyl(.1,1,m,(0,-.8,0),b=0)]);cyl(.5,.42,iron(),(0,0,.1),b=.06);cyl(.36,.1,steel(),(0,0,-.2),b=.03);ballstud((0,0,.3),1.45);turn((16,0,-22),'ball_joint',-16,22)
def control_arm_bushing():
    lathe([(.82,-.75),(.95,-.75),(.95,.62),(1.12,.62),(1.12,.72),(.82,.72),(.82,-.75)],iron());r=rubber();o=lathe([(.38,-.8),(.6,-.78),(.8,-.68),(.82,-.6),(.82,.66),(.62,.74),(.38,.82)],r);lathe([(.2,-.95),(.38,-.95),(.38,.98),(.2,.98),(.2,-.95)],steel())
    for k in(0,180):extrude([(x+.6*cos(k),y) for x,y in loop(.12,.62,.06)],.55,.775,mat((.004,.004,.004),0,1),loc=(0,0,0))
    turn((0,28,0),'control_arm_bushing',-28,30)
def stabilizer_link():
    cyl(.09,2.1,paint((.02,.022,.026)),(0,0,0),b=.01)
    for s in(-1,1):
        o=bpy.data.objects.new('g',None);bpy.context.collection.objects.link(o);before=set(bpy.context.scene.objects);ballstud((0,0,0),.95);new=[x for x in bpy.context.scene.objects if x not in before]
        for x in new:x.parent=o
        o.location=(0,0,s*1.2);o.rotation_euler=(rad(90),0,0) if s>0 else (rad(90),0,rad(180));bolt((0,-s*.52,s*1.2),steel(),.2,.1,(rad(90*s),0,0))
    turn((0,62,18),'stabilizer_link',-16,18)
def wheel_bearing():
    st=steel();lathe([(.78,-.42),(1.1,-.42),(1.12,-.4),(1.12,.4),(1.1,.42),(.92,.42),(.86,.2),(.86,-.2),(.92,-.42)],st);lathe([(.48,-.46),(.68,-.46),(.68,-.44),(.62,-.2),(.62,.2),(.68,.46),(.48,.46),(.48,-.46)],st);lathe([(.69,.36),(.9,.36),(.9,.4),(.69,.4)],mat((.02,.02,.022),0,.5))
    for k in range(16):ball(.115,mat((.8,.81,.83),1,.08),(.78*cos(22.5*k),.78*sin(22.5*k),.37))
    turn((52,0,-20),'wheel_bearing',-14,20)

# Steering
def tie_rod_end():
    m=iron();ballstud((1.0,0,0),1.25);bevel(extrude([(-.4,-.14),(.75,-.24),(.75,.24),(-.4,.14)],-.13,.13,m),.06);cyl(.17,.7,m,(-.6,0,0),Y90,b=.03);st=steel();cyl(.13,1.2,st,(-1.45,0,0),Y90,b=.02)
    for i in range(26):ring(.13,.02,st,(-.9-i*.044,0,0),Y90)
    bolt((-1.1,0,0),st,.25,.18,Y90);turn((8,0,-18),'tie_rod_end',-12,24)
def boot(x0,x1,r0,r1,m,n=7,loc=(0,0,0),rot=Y90):
    p=[(r0,x0)]
    for i in range(n):
        for f,k in((.25,1.0),(.5,1.0),(.75,.74),(1,.74)):t=(i+f)/n;p.append(((r0+(r1-r0)*t)*k,x0+(x1-x0)*t))
    return lathe(p+[(r1*.7,x1)],m,loc=loc,rot=rot)
def steering_rack():
    a=alu();cyl(.2,3.0,a,(0,0,0),Y90,b=.03);cyl(.32,.55,a,(.75,0,.05),(rad(-20),0,0),b=.05);cyl(.24,.9,a,(.75,-.12,.38),(rad(-20),0,0),b=.04);gear(.1,.125,24,.4,steel(),loc=(.75,.12,.95),rot=(rad(-20),0,0))
    for s in(-1,1):
        boot(s*1.45,s*2.25,.3,.2,rubber());cyl(.075,.9,steel(),(s*2.6,0,0),Y90)
        o=bpy.data.objects.new('g',None);bpy.context.collection.objects.link(o);before=set(bpy.context.scene.objects);ballstud((0,0,0),.6);[setattr(x,'parent',o) for x in bpy.context.scene.objects if x not in before];o.location=(s*3.1,0,0)
    for x in(-1.0,1.25):lathe([(.12,-.28),(.24,-.28),(.24,.28),(.12,.28),(.12,-.28)],a,loc=(x,0,-.3),rot=X90);box((.3,.3,.3),a,(x,0,-.12),b=.05)
    tube([(.55,-.3,.3),(0,-.34,.3),(-.6,-.3,.1),(-.7,-.18,0)],.04,steel());turn((0,-14,-30),'steering_rack',-4,20)
def steering_pump():
    a=alu();cyl(.62,.8,a,(0,0,0),Y90,b=.08);cyl(.5,.25,a,(.5,0,0),Y90,b=.05);cyl(.12,.5,steel(),(-.6,0,0),Y90);lathe([(.16,-.18),(.76,-.18),(.8,-.16),(.8,.18),(.76,.18),(.72,-.06),(.16,-.06)],steel(),loc=(-.82,0,0),rot=Y90)
    for i in range(5):ring(.795,.022,steel(),(-.94+i*.065,0,0),Y90)
    for k in range(5):
        o=cyl(.12,.03,mat((.01,.01,.01),0,.9),(-.885,.46*cos(72*k),.46*sin(72*k)),Y90,b=0)
    t=plastic();bevel(extrude(loop(1.0,.95,.25),.62,1.3,t,loc=(.12,0,0)),.08);gear(.3,.33,24,.18,t,loc=(.12,0,1.4));lathe([(.13,0),(.13,.45),(.17,.48),(.13,.6)],a,loc=(.25,-.5,.05),rot=X90)
    for z in(-.66,):o=box((.5,.7,.3),a,(0,0,z),b=.06);cyl(.1,.52,mat((.01,.01,.01),0,.9),(0,.22,z),Y90);cyl(.1,.52,mat((.01,.01,.01),0,.9),(0,-.22,z),Y90)
    turn((0,0,30),'steering_pump',-14,20)

# Gearbox
def clutch_kit():
    fr=mat((.2,.17,.14),.2,.75,.8,130);st=steel();dk=iron()
    def disc():
        o=[lathe([(.8,-.05),(1.3,-.05),(1.3,.05),(.8,.05),(.8,-.05)],fr),lathe([(.3,-.02),(.84,-.02),(.84,.02),(.3,.02)],st),lathe([(.16,-.16),(.3,-.16),(.3,.16),(.16,.16),(.16,-.16)],st),cyl(.52,.1,dk,b=.02)]
        for k in range(4):o.append(wire([(.52*cos(90*k+45)+.085*cos(360*i/9)*cos(90*k+45)+(-.2+.4*i/72)*-sin(90*k+45),.52*sin(90*k+45)+.085*cos(360*i/9)*sin(90*k+45)+(-.2+.4*i/72)*cos(90*k+45),.085*sin(360*i/9)+.03) for i in range(73)],.024,brass()))
        for k in range(12):o.append(cyl(.03,.12,brass(),(1.05*cos(30*k),1.05*sin(30*k),0),b=0,n=16));o.append(box((.5,.018,.012),mat((.01,.01,.01),0,1),(1.05*cos(30*k+15),1.05*sin(30*k+15),.05),(0,0,rad(30*k+15)),b=0))
        return o
    def cover():
        o=[lathe([(1.0,.0),(1.42,.0),(1.42,.06),(1.3,.08),(1.22,.36),(.9,.4),(.88,.36),(1.0,.3)],st),lathe([(.78,-.05),(1.2,-.05),(1.2,.06),(.78,.06)],dk)]
        for k in range(18):
            a=20*k;q=bevel(extrude([(.28,-.028),(.95,-.13),(.95,.13),(.28,.028)],.36,.39,mat((.3,.31,.33),1,.3),rot=(0,0,rad(a))),.006);o.append(q)
        return o
    for part,loc,rot in((cover,(-.75,.35,.1),(rad(76),0,rad(-22))),(disc,(.85,-.35,-.1),(rad(74),0,rad(-26)))):
        e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
        for q in part():q.parent=e
        e.location=loc;e.rotation_euler=rot
    shoot('clutch_kit',-6,12)
def gearbox_oil():bottle('gearbox_oil',(.5,.03,.025),(.02,.02,.02),(.9,.9,.88),(.03,.035,.045),(1.35,.78,2.15))
def cv_axle():
    st=steel();m=paint((.02,.022,.026));cyl(.13,2.2,m,(0,0,0),Y90,b=.01);boot(1.05,1.65,.17,.42,rubber(),5);lathe([(.44,1.62),(.5,1.68),(.52,1.8),(.5,2.1),(.36,2.25),(.2,2.3)],st,rot=Y90);gear(.17,.2,28,.75,st,loc=(2.62,0,0),rot=Y90);cyl(.12,.3,st,(3.1,0,0),Y90)
    boot(-1.05,-1.6,.17,.38,rubber(),4);lathe([(.4,-1.57),(.44,-1.62),(.44,-2.2),(.36,-2.28),(.2,-2.3)],st,rot=Y90);gear(.15,.18,24,.4,st,loc=(-2.48,0,0),rot=Y90)
    for x,r in((1.62,.445),(-1.57,.405),(1.06,.17),(-1.06,.17)):lathe([(r,-.04),(r+.02,-.04),(r+.02,.04),(r,.04)],st,loc=(x,0,0),rot=Y90)
    turn((0,-20,-26),'cv_axle',-4,18)
def cv_boot():
    p=[(.3,-1.1),(.3,-.85)];n=6
    for i in range(n):
        for f,k in((.3,1.0),(.45,1.04),(.6,1.0),(.95,.76),(1.0,.75)):t=(i+f)/n;p.append(((.36+.72*t)*k,-.85+1.55*t))
    p+=[(1.0,.78),(1.0,1.1)];o=lathe(p,rubber());s=o.modifiers.new('s','SOLIDIFY');s.thickness=.06;st=steel()
    for r,z in((.31,-.98),(1.01,.95)):lathe([(r,-.06),(r+.025,-.06),(r+.025,.06),(r,.06),(r,-.06)],st,loc=(0,0,z));box((.12,.08,.12),st,(0,-r-.04,z),b=.01)
    turn((0,58,0),'cv_boot',-34,22)

# Exhaust
def catalytic_converter():
    st=mat((.55,.52,.48),1,.34,.15,5,stretch=(.6,10,10));dk=mat((.33,.32,.31),1,.42)
    def ell(prof,m):o=lathe(prof,m,128,rot=Y90);o.scale=(.68,1,1);return o
    ell([(.2,-1.45),(.24,-1.4),(.5,-1.0),(.64,-.85),(.66,-.8),(.66,.8),(.64,.85),(.5,1.0),(.24,1.4),(.2,1.45)],st)
    for x in(-.8,.8):ell([(.66,x-.05),(.685,x-.03),(.685,x+.03),(.66,x+.05)],st)
    for x in(-.4,0,.4):ell([(.66,x-.04),(.672,x-.02),(.672,x+.02),(.66,x+.04)],st)
    for s in(-1,1):
        lathe([(.15,1.3),(.2,1.3),(.2,1.95),(.15,1.95),(.15,1.3)],dk,rot=(0,s*rad(90),0));o=bevel(extrude([(-.55,0),(-.3,-.26),(.3,-.26),(.55,0),(.3,.26),(-.3,.26)],-.05,.05,dk,loc=(s*1.98,0,0),rot=(rad(90),0,rad(90))),.02);cut(o,[cyl(.15,1,dk,(s*1.98,0,0),Y90,b=0),cyl(.06,1,dk,(s*1.98,.42,0),Y90,b=0),cyl(.06,1,dk,(s*1.98,-.42,0),Y90,b=0)])
    turn((0,-8,-26),'catalytic_converter',-8,20)

# Air conditioning
def ac_compressor():
    a=alu();cyl(.72,1.3,a,(.2,0,0),Y90,b=.05);cyl(.78,.3,a,(-.35,0,0),Y90,b=.05);cyl(.74,.3,a,(.95,0,0),Y90,b=.1)
    for k in range(6):cyl(.09,1.75,a,(.3,.74*cos(60*k+30),.74*sin(60*k+30)),Y90,b=.02);bolt((1.16,.74*cos(60*k+30),.74*sin(60*k+30)),steel(),.08,.06,Y90)
    lathe([(.1,-.2),(.78,-.2),(.82,-.17),(.82,.2),(.78,.2),(.74,.0),(.1,.0)],iron(),loc=(-.75,0,0),rot=Y90)
    for i in range(5):ring(.815,.022,iron(),(-.9+i*.07,0,0),Y90)
    cyl(.5,.08,steel(),(-1.0,0,0),Y90,b=.02);[cyl(.06,.06,brass(),(-1.05,.32*cos(120*k),.32*sin(120*k)),Y90) for k in range(3)];bolt((-1.03,0,0),steel(),.12,.1,(0,rad(-90),0))
    box((.7,.6,.35),a,(.35,0,.78),b=.06);[cyl(.13,.2,mat((.02,.02,.02),0,.6),(x,0,1.0),b=.02) for x in(.15,.55)]
    for y in(-.85,.85):lathe([(.1,-.7),(.2,-.7),(.2,.7),(.1,.7),(.1,-.7)],a,loc=(.25,y,-.35),rot=Y90)
    plug((-.1,-.62,.62),(rad(40),0,0),.6);turn((0,0,28),'ac_compressor',-16,18)
def ac_condenser():
    core(3.1,1.7,.09,(.62,.63,.64),30);a=alu()
    for s in(-1,1):cyl(.08,1.8,a,(s*1.58,0,0),b=.02);box((3.2,.1,.05),a,(0,0,s*.88),b=.01)
    cyl(.13,1.5,a,(1.76,0,-.05),b=.04);tube([(-1.58,-.02,.6),(-1.8,-.02,.62),(-1.9,-.02,.9),(-1.6,-.02,1.05)],.055,a);tube([(-1.58,-.02,-.5),(-1.85,-.02,-.5),(-1.95,-.02,-.2),(-1.95,-.02,.2)],.045,a)
    box((.2,.12,.16),a,(-1.54,-.02,1.06),b=.02);box((.14,.12,.18),a,(-1.95,-.02,.25),b=.02)
    for x in(-1.1,1.1):
        for z in(-1,1):box((.16,.03,.22),a,(x,0,z*.98),b=.01)
    turn((0,0,-26),'ac_condenser',-6,12)
def blower_motor():
    p=plastic()
    for z in(-.05,.72):ring(.92,.035,p,(0,0,z))
    for k in range(40):
        a=9*k;box((.17,.016,.8),p,(.86*cos(a),.86*sin(a),.33),(0,0,rad(a+38)),b=.003)
    lathe([(.0,.32),(.3,.3),(.6,.1),(.9,-.06),(.9,-.02),(.6,.15),(.3,.36),(0,.38)],p);cyl(.12,.16,p,(0,0,.42));cyl(1.12,.07,p,(0,0,-.2),b=.02);cyl(.42,.6,steel(),(0,0,-.55),b=.05);plug((.72,-.3,-.36),s=.6)
    for k in range(3):
        a=120*k+30;o=cyl(.13,.07,p,(1.16*cos(a),1.16*sin(a),-.2));cyl(.05,.09,mat((.01,.01,.01),0,.9),(1.18*cos(a),1.18*sin(a),-.2),b=0)
    turn((14,0,0),'blower_motor',-20,30)

# Tyres
def wheel_rim():
    m=mat((.62,.63,.65),1,.26,coat=.5);lathe([(1.2,-.6),(1.32,-.62),(1.34,-.58),(1.2,-.5),(1.12,-.42),(1.06,.2),(1.18,.42),(1.32,.5),(1.35,.56),(1.3,.6),(1.2,.52),(1.1,.4)],m)
    for k in range(5):
        for d in(-9,9):
            a=72*k+d
            v=[(.2,-.1),(1.16,-.075+(.05 if d>0 else -.05)),(1.16,.075+(.05 if d>0 else -.05)),(.2,.1)];bevel(extrude(v,.3,.46,m,rot=(0,0,rad(a))),.03)
    lathe([(0,.28),(.42,.28),(.42,.46),(.34,.5),(.17,.5),(.15,.46),(0,.46)],m);cyl(.15,.05,plastic(),(0,0,.5),b=.015)
    for k in range(5):cyl(.055,.03,mat((.01,.01,.01),0,.8),(.29*cos(72*k+36),.29*sin(72*k+36),.495),b=0,n=24)
    turn((78,0,-32),'wheel_rim',-4,8)

# Body
def side_mirror():
    p=paint((.035,.045,.06));k=plastic();v=[];N=48
    def sec(t):
        return [((1.05*math.copysign(abs(cos(a))**.62,cos(a)))*t,(.62*math.copysign(abs(sin(a))**.62,sin(a)))*t) for a in [360*i/N for i in range(N)]]
    S=[(1,-.42),(1.02,-.2),(1.0,.05),(.93,.3),(.78,.5),(.5,.66),(.2,.72),(.01,.725)]
    for t,z in S:v+=[(x,z,y) for x,y in sec(t)]
    mesh(v,[(a*N+i,a*N+(i+1)%N,(a+1)*N+(i+1)%N,(a+1)*N+i) for a in range(len(S)-1) for i in range(N)],p)
    v=[];S=[(1,-.42),(.93,-.44),(.9,-.36)]
    for t,z in S:v+=[(x,z,y) for x,y in sec(t)]
    mesh(v,[(a*N+i,a*N+(i+1)%N,(a+1)*N+(i+1)%N,(a+1)*N+i) for a in range(2) for i in range(N)],k)
    extrude([(x,y) for x,y in sec(.9)],.34,.36,mat((.75,.8,.85),1,.02),rot=X90)
    tube([(.75,.15,-.45),(1.0,.2,-.72),(1.35,.25,-.8)],.17,k);bevel(extrude([(-.1,-.5),(.45,-.5),(.55,.3),(.2,.75),(0,.6)],-.06,.06,k,loc=(1.45,.25,-.75),rot=(rad(90),0,rad(80))),.03)
    turn((0,0,24),'side_mirror',-6,10)
def bumper():
    p=paint();k=plastic()
    def f(u,v):
        a=(u-.5)*2;x=2.1*math.sin(a*1.25)/math.sin(1.25);y=-(.95*(math.cos(a*1.25)-math.cos(1.25))/(1-math.cos(1.25)));z=-.55+1.1*v;return(x,y*(1+.06*math.sin(math.pi*v))-.05*math.sin(math.pi*v),z)
    mid=lambda u,v:.33<u<.67 and .16<v<.44;fog=lambda u,v:(.14<u<.24 or .76<u<.86) and .2<v<.42;top=lambda u,v:.36<u<.64 and .72<v<.92
    sheet(f,p,120,48,.04,lambda u,v:not(mid(u,v) or fog(u,v) or top(u,v)))
    back=lambda u,v:(f(u,v)[0]*.985,f(u,v)[1]+.07,f(u,v)[2]);sheet(back,k,120,48,.02,lambda u,v:.12<u<.88 and .12<v<.94)
    for z in(.24,.31,.38):
        wire([(q[0],q[1]-.005,q[2]) for q in [f(.335+.33*i/40,z) for i in range(41)]],.014,k)
    for u in(.3,.42,.58,.7):q=f(u,.55);ball(.03,k,q)
    turn((0,0,-24),'bumper',-2,14)
def fender():
    p=paint()
    def f(u,v):
        x=-1.5+3.0*u;top=.62-.18*(1-u)**2-.05*u;arch=0;c=(x+.05)
        if abs(c)<.92:arch=-1.15+math.sqrt(max(0,.92**2-c*c))*1.03
        low=max(-1.15 if x>.8 else -.75 if x<-.86 else -1.15,arch if abs(c)<.92 else -9);z=low+(top-low)*v
        bulge=.18*math.exp(-((math.hypot(c,(z+1.15))-1.02)/.22)**2);return(x,-.12*math.sin(math.pi*min(1,(z+1.15)/1.8))-bulge+.55*max(0,v-.82)**1.2*2.2,z)
    sheet(f,p,140,50,.035);turn((0,0,-20),'fender',-8,16)
def bonnet():
    p=paint()
    def f(u,v):
        a=(u-.5)*2;w=1.35+.22*v;crease=.05*math.exp(-((abs(a)-.55)/.07)**2);return(a*w,-1.05+2.1*v-.22*(a*a)*(1-v),.32*(1-a*a*.55)*(1-.75*(1-v)**2.6)+crease)
    sheet(f,p,90,60,.05);turn((24,0,-24),'bonnet',-4,20)
def windscreen():
    g=mat((.62,.8,.76),0,.02,trans=.92);k=mat((.008,.008,.009),0,.25)
    def f(u,v):
        a=(u-.5)*2;w=1.75-.38*v;return(a*w,.45*a*a+.55*v,-.75+1.5*v-.06*a*a)
    sheet(f,g,80,50,.03);e=lambda u,v:min(u,1-u)<.035 or v<.09 or v>.95 or (abs(u-.5)<.07 and v>.8);sheet(lambda u,v:(f(u,v)[0],f(u,v)[1]+.035,f(u,v)[2]),k,160,100,.006,lambda u,v:e(u,v))
    turn((0,0,-22),'windscreen',-4,12)
def wiper_blades():
    k=plastic();r=rubber()
    for y,L,s in((-.3,1.55,0),(.35,1.3,.1)):
        P=[(-L+2*L*i/60,y,.16*(1-((i/30)-1)**2)+s) for i in range(61)]
        v=[]
        for x,yy,z in P:
            q=1-.45*abs(x/L)**3;v+=[(x,yy-.1*q,z),(x,yy-.02,z+.13*q),(x,yy+.07*q,z+.02),(x,yy+.05*q,z-.02)]
        mesh(v,[(i*4+j,i*4+(j+1)%4,(i+1)*4+(j+1)%4,(i+1)*4+j) for i in range(60) for j in range(4)]+[(0,1,2,3),(240,241,242,243)],k)
        w=[]
        for x,yy,z in P:w+=[(x,yy-.02,z-.02),(x,yy+.02,z-.02),(x,yy+.006,z-.14),(x,yy-.006,z-.14)]
        mesh(w,[(i*4+j,i*4+(j+1)%4,(i+1)*4+(j+1)%4,(i+1)*4+j) for i in range(60) for j in range(4)],r)
        box((.42,.24,.2),k,(0,y,.2+s),b=.05);box((.2,.12,.12),mat((.3,.3,.31),0,.4),(0,y,.33+s),b=.03)
        for e in(0,60):x,yy,z=P[e];box((.09,.15,.13),k,(x,yy,z+.01),b=.03)
    turn((18,0,-24),'wiper_blades',-4,34)

run([brake_caliper,brake_shoes,brake_master_cylinder,abs_sensor,brake_fluid,fuel_filter,cabin_filter,engine_oil,ignition_coil,timing_belt,timing_chain,belt_tensioner,valve_cover_gasket,head_gasket,engine_mount,oxygen_sensor,crankshaft_sensor,air_flow_sensor,fuel_pump,fuel_injector,radiator,water_pump,thermostat,radiator_fan,coolant_hose,coolant,alternator,starter,fuse,window_motor,tail_lamp,fog_lamp,bulb,coil_spring,control_arm,ball_joint,control_arm_bushing,stabilizer_link,wheel_bearing,tie_rod_end,steering_rack,steering_pump,clutch_kit,gearbox_oil,cv_axle,cv_boot,catalytic_converter,ac_compressor,ac_condenser,blower_motor,wheel_rim,side_mirror,bumper,fender,bonnet,windscreen,wiper_blades])
