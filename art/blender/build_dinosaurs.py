"""Original Jurassic Whisperer assets. Run through npm run art:build with Blender MCP open.
Metres, +X forward, Z up. Named limb pivots survive the glTF export for runtime animation.
"""
import bpy
import math
import random
from mathutils import Vector
from pathlib import Path

ROOT = Path(JURASSIC_ROOT)
OUT = ROOT / 'dist/assets/models'
OUT.mkdir(parents=True, exist_ok=True)
destination=ROOT/'art/blender/jurassic-dinosaurs.blend'
if bpy.data.filepath and Path(bpy.data.filepath).resolve()!=destination.resolve():
    raise RuntimeError('Open the Jurassic Whisperer art scene or a fresh Blender session before rebuilding assets.')
if not bpy.data.filepath and any(o.name not in ['Cube','Camera','Light'] for o in bpy.context.scene.objects):
    raise RuntimeError('The unsaved scene contains custom objects. Save it and use a fresh Blender session.')
random.seed(27)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, rough=.7, metal=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    return m

skin=material('Raptor • pebbled slate skin',(.105,.14,.125),.78)
blue=material('Cobalt lateral stripe',(.025,.24,.43),.65)
cream=material('Warm ivory teeth',(.78,.7,.49),.42)
claw=material('Keratin claws',(.08,.065,.045),.4)
eye=material('Amber iris',(.95,.44,.035),.23)
pupil=material('Vertical black pupil',(.008,.012,.009),.15)
mouth=material('Mouth interior',(.19,.06,.065),.65)

def pivot(name,location,parent=None):
    o=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(o); o.location=location; o.parent=parent; return o

def smooth(o,mat,parent=None):
    o.data.materials.append(mat); o.parent=parent
    for p in o.data.polygons:p.use_smooth=True
    return o

def ellipsoid(name,location,scale,mat=skin,parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,location=location)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return smooth(o,mat,parent)

def tube(name,sections,mat=skin,parent=None,rings=24,sub=1):
    # Each cross-section is (x,y,z,width,height), with the longitudinal axis on X.
    verts=[]; faces=[]
    for x,y,z,w,h in sections:
        for j in range(rings):
            a=j*math.tau/rings; verts.append((x,y+math.cos(a)*w,z+math.sin(a)*h))
    for i in range(len(sections)-1):
        for j in range(rings):
            a=i*rings+j;b=i*rings+(j+1)%rings;faces.append((a,b,b+rings,a+rings))
    faces.append(tuple(reversed(range(rings))));faces.append(tuple((len(sections)-1)*rings+j for j in range(rings)))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);smooth(o,mat,parent)
    if sub:
        bpy.context.view_layer.objects.active=o
        mod=o.modifiers.new('Organic contour','SUBSURF');mod.levels=sub
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

def link(name,a,b,r1,r2,mat=skin,parent=None):
    a=Vector(a);b=Vector(b);direction=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=r1,radius2=r2,depth=direction.length,location=(a+b)*.5)
    o=bpy.context.object;o.name=name;o.rotation_euler=direction.to_track_quat('Z','Y').to_euler();return smooth(o,mat,parent)

def limb(name,points,parent):
    """Continuous muscular limb, avoiding visible sphere/cone joints."""
    vertices=[];faces=[];count=20
    for i,point in enumerate(points):
        center=Vector(point[:3]);r=point[3]
        tangent=Vector(points[min(i+1,len(points)-1)][:3])-Vector(points[max(0,i-1)][:3]);tangent.normalize()
        u=Vector((0,1,0));u=(u-tangent*u.dot(tangent)).normalized();v=tangent.cross(u).normalized()
        for j in range(count):
            a=j*math.tau/count;vertices.append(center+u*math.cos(a)*r*.8+v*math.sin(a)*r)
        if i:
            for j in range(count):
                k=(i-1)*count+j;kn=(i-1)*count+(j+1)%count;faces.append((k,kn,kn+count,k+count))
    faces.append(tuple(reversed(range(count))));faces.append(tuple((len(points)-1)*count+j for j in range(count)))
    data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.update()
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);smooth(o,skin,parent)
    bpy.context.view_layer.objects.active=o;mod=o.modifiers.new('Anatomical smoothing','SUBSURF');mod.levels=2;bpy.ops.object.modifier_apply(modifier=mod.name)
    uv=o.data.uv_layers.new(name='UVMap')
    for loop in o.data.loops:
        q=o.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(q.z*.6,q.x*.6+q.y*.6)
    return o

def color_skin(o,kind='raptor'):
    attr=o.data.color_attributes.new(name='Skin pigment',type='BYTE_COLOR',domain='POINT')
    for v in o.data.vertices:
        x,y,z=v.co
        # Small pigment variation, pale belly, and an irregular cobalt stripe along each flank.
        n=math.sin(x*65+y*89+z*121)*math.sin(x*24-z*58)*.022
        c=(.10+n,.14+n,.12+n)
        center=1.48 if x<.65 else 1.48+(min(x,1.8)-.65)*.48
        if z<center-.25:c=(.22+n,.24+n,.17+n)
        stripe=abs(z-(center+.09+.035*math.sin(x*12)))
        if kind=='raptor' and abs(y)>.12 and stripe<.10:c=(.015+n*.3,.10+n,.23+n)
        elif kind=='raptor' and abs(y)>.12 and .10<=stripe<.135:c=(.24+n,.30+n,.26+n)
        if kind=='rex':c=(.14+n,.17+n,.095+n)
        if kind=='trike':c=(.21+n,.16+n,.10+n)
        attr.data[v.index].color=(*[max(0,min(1,q)) for q in c],1)
    uv=o.data.uv_layers.get('UVMap') or o.data.uv_layers.new(name='UVMap')
    for loop in o.data.loops:
        v=o.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(v.x*.5, v.z*.5+v.y*.2)
    mat=o.data.materials[0].copy();o.data.materials[0]=mat
    col=mat.node_tree.nodes.new('ShaderNodeVertexColor');col.layer_name=attr.name
    mat.node_tree.links.new(col.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])

def biped(kind='raptor'):
    root=pivot(kind.upper(),(0,0,0)); heavy=kind=='rex'
    body=tube('Sculpted torso', [(-1,0,1.45,.09,.12),(-.65,0,1.43,.29,.31),(-.2,0,1.45,.43,.45),(.25,0,1.47,.40,.40),(.63,0,1.58,.28,.33),(.86,0,1.85,.20,.28),(1.08,0,2.04,.18,.24),(1.26,0,2.12,.17,.19)],parent=root,sub=2)
    color_skin(body,kind)
    tailpivot=pivot('tail',(0,0,0),root)
    tail=tube('Counterbalanced tail',[(-.7,0,1.48,.25,.27),(-1.1,0,1.47,.23,.23),(-1.6,0,1.44,.19,.18),(-2.15,0,1.41,.13,.12),(-2.75,.05,1.45,.075,.07),(-3.3,.12,1.53,.035,.035),(-3.7,.16,1.6,.004,.006)],parent=tailpivot,sub=2);color_skin(tail,kind)
    head=pivot('head',(0,0,0),root)
    skull=tube('Angular skull',[(1.03,0,2.1,.12,.16),(1.25,0,2.14,.25,.26),(1.57,0,2.15,.26,.25),(1.86,0,2.1,.20,.17),(2.18,0,2.06,.17,.12),(2.31,0,2.03,.13,.08),(2.35,0,2.01,.07,.04)],parent=head,sub=2);color_skin(skull,kind)
    jaw=pivot('jaw',(1.25,0,1.96),head)
    tube('Lower jaw',[(-.07,0,0,.15,.08),(.25,0,-.07,.20,.07),(.6,0,-.12,.17,.055),(.96,0,-.11,.13,.045),(1.06,0,-.08,.04,.03)],parent=jaw,sub=2)
    ellipsoid('Dark palate',(1.81,0,1.94),(.49,.15,.023),mouth,head)
    for side in [-1,1]:
        ellipsoid('Orbital ridge',(1.48,side*.23,2.24),(.24,.065,.095),skin,head)
        ellipsoid('Amber eye',(1.55,side*.267,2.205),(.052,.025,.048),eye,head)
        ellipsoid('Slit pupil',(1.565,side*.295,2.207),(.010,.007,.034),pupil,head)
        ellipsoid('Eye glint',(1.58,side*.303,2.231),(.008,.004,.008),cream,head)
        ellipsoid('Nostril',(2.17,side*.15,2.105),(.043,.012,.022),pupil,head)
        for i in range(12):
            x=1.42+i*.073;y=side*(.18-(x-1.42)*.045)
            link('Upper serrated tooth',(x,y,1.958),(x+.014,y,1.90+(.012 if i%2 else 0)),.016,.001,cream,head)
            link('Lower tooth',(x-1.25,y,-.075),(x-1.25+.01,y,-.025),.013,.001,cream,jaw)
        hip=pivot('hip_L' if side==1 else 'hip_R',(-.32,side*.3,1.40),root)
        limb('Contoured thigh',[(0,0,.04,.12),(.02,side*.06,-.08,.26),(.12,side*.09,-.28,.29),(.26,side*.12,-.48,.19),(.36,side*.12,-.63,.12),(.37,side*.12,-.69,.09)],hip)
        shin=pivot('shin_L' if side==1 else 'shin_R',(.36,side*.12,-.63),hip)
        limb('Tibia and ankle',[(0,0,.06,.09),(-.04,0,-.08,.105),(-.17,0,-.27,.085),(-.31,0,-.5,.052),(-.29,0,-.56,.05),(-.18,0,-.68,.043)],shin)
        for toe in [-1,0,1]:
            y=toe*.075
            link('Long toe',(-.18,0,-.68),(.13,y,-.70),.046,.025,skin,shin)
            link('Toe claw',(.13,y,-.70),(.24,y,-.68),.033,0,claw,shin)
        # Elevated, hooked killing claw on the inner toe.
        link('Sickle claw base',(-.09,-side*.12,-.57),(.03,-side*.14,-.41),.055,.038,claw,shin)
        link('Sickle claw hook',(.03,-side*.14,-.41),(.15,-side*.14,-.52),.038,0,claw,shin)
        arm=pivot('arm_L' if side==1 else 'arm_R',(.67,side*.23,1.70),root)
        limb('Bent forelimb',[(0,0,.03,.065),(.02,side*.06,-.10,.08),(.08,side*.13,-.26,.055),(.16,side*.14,-.30,.05),(.35,side*.16,-.33,.028)],arm)
        for finger in range(3):
            y=side*(.13+finger*.046)
            link('Finger',(.35,y,-.33),(.47,y,-.45-finger*.018),.025,.015,skin,arm)
            link('Hand claw',(.47,y,-.45-finger*.018),(.55,y,-.47-finger*.018),.022,0,claw,arm)
    if heavy:
        root.scale=(1.42,1.65,1.50)
        for o in root.children_recursive:
            if o.name.startswith('arm_'):o.scale=(.45,.45,.45)
        head.scale=(1.12,1.25,1.18)
    return root

def trike():
    root=pivot('TRIKE',(0,0,0))
    body=ellipsoid('Barrel ribcage',(-.1,0,1.2),(1.25,.64,.73),skin,root);color_skin(body,'trike')
    tube('Short tapering tail',[(-1,0,1.2,.3,.3),(-1.5,0,1.12,.24,.23),(-2.1,0,.96,.13,.12),(-2.8,.06,.8,.01,.01)],parent=root,sub=2)
    ellipsoid('Armoured skull',(1.1,0,1.30),(.70,.40,.39),skin,root)
    frill=ellipsoid('Broad neck frill',(.63,0,1.65),(.22,.86,.72),skin,root);color_skin(frill,'trike')
    for i in range(14):
        a=i*math.pi/13
        link('Frill rim horn',(.62,math.cos(a)*.78,1.6+math.sin(a)*.65),(.58,math.cos(a)*.91,1.6+math.sin(a)*.78),.085,0,cream,root)
    for side in [-1,1]:
        link('Long brow horn',(1.04,side*.34,1.70),(1.88,side*.4,2.05),.13,0,cream,root)
        ellipsoid('Eye',(1.22,side*.37,1.48),(.074,.034,.066),eye,root)
        ellipsoid('Pupil',(1.24,side*.399,1.48),(.023,.008,.043),pupil,root)
        for x in [-.72,.65]:
            leg=pivot(('hip_' if x<0 else 'arm_')+('L' if side==1 else 'R'),(x,side*.47,1.0),root)
            link('Pillar leg',(0,0,0),(.05,side*.08,-.83),.22,.15,skin,leg)
            ellipsoid('Foot',(.12,side*.08,-.85),(.26,.20,.13),skin,leg)
            for t in [-1,0,1]:ellipsoid('Hoof',(.32,side*.08+t*.10,-.88),(.055,.045,.06),cream,leg)
    link('Nasal horn',(1.58,0,1.5),(1.88,0,1.91),.115,0,cream,root)
    ellipsoid('Beak',(1.76,0,1.22),(.20,.22,.19),claw,root)
    return root

roots=[]
for species in ['raptor','rex','trike']:
    root=trike() if species=='trike' else biped(species)
    roots.append(root)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root]+list(root.children_recursive):o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(OUT/f'{species}.glb'),export_format='GLB',use_selection=True,export_animations=False,export_yup=True)
    print(f'EXPORTED {species}: {len(root.children_recursive)} objects')

# A useful editable studio scene for subsequent art work.
roots[1].location=(0,6,0);roots[2].location=(0,-5,0)
bpy.context.scene.world.color=(.18,.18,.18)
bpy.ops.wm.save_as_mainfile(filepath=str(destination))
print('Saved editable Blender source and three game-ready GLB assets.')
