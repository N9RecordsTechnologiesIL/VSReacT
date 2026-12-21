# Rebuild with Blender 4.5 from the repository root:
# blender --factory-startup -b -t 3 --python tools/render-controls.py -- [asset names...]
# The moving index is painted separately so studio reflections stay still.
import bpy as b
import sys
from math import cos, sin, pi, radians, sqrt
from mathutils import Vector
from pathlib import Path

dest = Path(__file__).resolve().parents[1] / "site" / "public" / "controls"
dest.mkdir(parents=True, exist_ok=True)
only = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
b.ops.wm.read_factory_settings(use_empty=True)
sc = b.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 32
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 5
sc.render.film_transparent = True
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.quality = 95
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world = b.data.worlds.new('Studio')
sc.world.use_nodes = True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value = (.21,.21,.22,1)
b.ops.object.camera_add()
cam = sc.camera = b.context.object
cam.data.type = 'ORTHO'

def point(obj, center=(0,0,.3)):
    obj.rotation_euler = (Vector(center)-obj.location).to_track_quat('-Z','Y').to_euler()

def light(loc, width, height, watts, color):
    b.ops.object.light_add(type='AREA', location=loc)
    lamp = b.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size, lamp.data.size_y = width, height
    lamp.data.color, lamp.data.energy = color, watts
    point(lamp)

light((-3,3,5),4,3.5,500,(1,.94,.85))
light((4,1.8,2),.8,4,270,(.82,.89,1))
light((.8,3.5,1.1),3,.45,170,(1,.92,.85))
light((-2.5,-2,2.2),.28,2.8,70,(.86,.91,1))
light((0,-.9,6),2.5,.75,55,(1,1,1))

def material(name, rgb, metallic=0, rough=.3, grain=0, turned=False):
    m = b.data.materials.new(name)
    m.use_nodes = True
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    p = nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = (*rgb,1)
    p['Metallic'].default_value = metallic
    p['Roughness'].default_value = rough
    if turned:
        tangent = nodes.new('ShaderNodeTangent')
        tangent.direction_type = 'RADIAL'
        tangent.axis = 'Z'
        link(tangent.outputs[0], p['Tangent'])
        p['Anisotropic'].default_value = .88
    if grain:
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 155
        noise.inputs['Detail'].default_value = 2
        if turned:
            coord = nodes.new('ShaderNodeTexCoord')
            length = nodes.new('ShaderNodeVectorMath')
            length.operation = 'LENGTH'
            link(coord.outputs['Object'], length.inputs[0])
            link(length.outputs['Value'], noise.inputs['Vector'])
            noise.inputs['Scale'].default_value = 115
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = .005
        bump.inputs['Strength'].default_value = grain
        link(noise.outputs['Fac'],bump.inputs['Height'])
        link(bump.outputs[0],p['Normal'])
    return m

rubber = material('Soft touch',(.009,.011,.014),0,.48,.28)
black = material('Bakelite',(.008,.006,.005),0,.24,.06)
graphite = material('Graphite',(.043,.049,.059),.86,.31,.15,True)
steel = material('Turned aluminium',(.55,.59,.63),1,.35,.26,True)
nickel = material('Chrome',(.55,.58,.61),.98,.17,.04)
zinc = material('Cast zinc',(.24,.247,.26),.94,.29,.36)
gold = material('Champagne',(.78,.6,.36),1,.335,.22,True)
copper = material('Copper',(.68,.266,.095),.98,.32,.2,True)
ivory = material('Ivory',(.77,.665,.485),.07,.32,.12)
red = material('Enamel',(.62,.029,.006),.08,.27,.08)
orange = material('Amber',(.70,.088,.005),.04,.24,.1)
white = material('Inlay',(.97,.94,.88),.12,.3,.1)

def mesh(name,verts,faces,mat,bevel=0):
    data = b.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(mat)
    data.update()
    ob = b.data.objects.new(name,data)
    sc.collection.objects.link(ob)
    if bevel:
        edge = ob.modifiers.new('Machined edge','BEVEL')
        edge.width, edge.segments = bevel, 5
        ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    else:
        for f in data.polygons:
            f.use_smooth=True
    return ob

# Profiles run counterclockwise from the outer edge of a solid base.
def lathe(mat, profile, ribs=0, depth=0, segments=192, bevel=0):
    N = max(segments,ribs*12)
    verts, faces = [],[]
    for j,(r,z) in enumerate(profile):
        for i in range(N):
            a = 2*pi*i/N
            radius = r - depth*(.5+.5*cos(ribs*a)) if ribs else r
            verts.append((radius*cos(a),radius*sin(a),z))
            if j:
                k,l=j*N+i,j*N+(i+1)%N
                faces.append((k-N,l-N,l,k))
    return mesh(mat.name,verts,faces,mat,bevel)

def washer(mat,ri,ro,z,h):
    d = min(.014,(ro-ri)/4,h/4)
    return lathe(mat, [(ro,z),(ro,z+h-d),(ro-d,z+h),(ro-2*d,z+h),
                        (ri+2*d,z+h),(ri+d,z+h),(ri,z+h-d),(ri,z)])

def box(mat, pos, size, edge):
    b.ops.mesh.primitive_cube_add(location=pos)
    ob = b.context.object
    ob.dimensions=size
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    mod = ob.modifiers.new('Bevel','BEVEL')
    mod.width, mod.segments = edge, 6
    mod.harden_normals = True
    return ob

def knob(t):
    base,cap,ribs,depth,r,h = {
        'inst': (black,gold,16,.057,.698,.54),
        'metal': (rubber,graphite,72,.019,.807,.49),
        'steel': (zinc,steel,108,.012,.89,.405),
        'carbon': (black,copper,32,.042,.75,.54)
    }[t]
    washer(black,.31,.994,0,.1)
    lathe(base,[(.90,.06),(.95,.09),(.958,.13),(.949,.155),(.927,.18),
                (.915,h-.075),(.902,h-.04),(.88,h-.018),(.85,h-.006),(.8,h),(.38,h)],ribs,depth)
    if t=='metal':
        washer(nickel,.817,.832,h-.004,.01)
    washer(black,r-.03,r+.012,h,.026)
    lathe(cap,[(r-.02,h),(r,h+.03),(r-.006,h+.044),(r-.027,h+.063),
               (r-.037,h+.066),(r-.04,h+.066),(r-.05,h+.066),(.0001,h+.066)])
    if t=='steel':
        washer(nickel,.793,.799,h+.066,.004)
    if t=='carbon':
        washer(black,.50,.686,h+.066,.015)
        lathe(black,[(.677,h+.07),(.675,h+.084),(.65,h+.112),(.599,h+.122),(.50,h+.13),(.0001,h+.135)])

def lever(t, on):
    washer(black,.245,.682,0,.044)
    washer(steel,.27,.665,.044,.078)
    washer(nickel,.51,.60,.122,.015)
    lathe(zinc,[(.57,.137),(.57,.33),(.303,.33),(.303,.137)],segments=6,bevel=.032)
    for j in range(6):
        washer(nickel,.21,.329,.33+j*.02,.021)
    washer(black,.09,.26,.445,.026)
    axis = radians(29 if on else -29)
    def tilt(obj):
        obj.rotation_euler[1]=axis
        obj.location.z=.434
    tilt(lathe(nickel,[(.137,-.17),(.136,0),(.109,.13),(.125,.32),(.168,1.38),
                       (.186,1.50),(.18,1.56),(.15,1.61),(.095,1.64),(0,1.65)]))
    if t=='inst':
        tilt(lathe(black,[(.16,.7),(.19,.7),(.216,.76),(.25,1.49),(.25,1.63),
                          (.235,1.73),(.192,1.795),(.13,1.84),(0,1.86)]))
        tilt(washer(nickel,.15,.224,.74,.054))
    else:
        tilt(washer(red,.143,.192,1.31,.16))

def rocker(t,on):
    box(rubber,(0,0,.09),(1.94,1.18,.28),.13)
    box(black,(0,0,.235),(1.788,1.03,.14),.068)
    part = rubber if t=='metal' else orange
    angle = radians(14 if on else -14)
    def tilt(ob):
        ob.rotation_euler[1]+=angle
        x,y,z = ob.location
        ob.location = (x*cos(angle)+z*sin(angle),y,.377+z*cos(angle)-x*sin(angle))
    verts,faces=[],[]
    for i in range(41):
        x=(i-20)*.039
        for y,z in ((-.445,-.34),(.445,-.34),(.445,.095+.195*x*x),(-.445,.095+.195*x*x)):
            verts.append((x,y,z))
        if i:
            for k in range(4):
                a=4*i+k
                c=4*i+(k+1)%4
                faces.append((a-4,c-4,c,a))
    faces += [(3,2,1,0),(160,161,162,163)]
    tilt(mesh('Rocker',verts,faces,part,.045))
    for sign in [-1,1]:
        if sign==-1:
            mark=washer(white,.10,.134,0,.009)
        else:
            mark=box(white,(0,0,0),(.041,.278,.009),.004)
        mark.rotation_euler[1]=-.154*sign
        mark.location=(.422*sign,0,.132)
        tilt(mark)

def fader(t):
    mat, stripe = {'inst':(ivory,black),'metal':(rubber,white),'carbon':(red,ivory),'steel':(graphite,white)}[t]
    box(black,(0,0,.04),(1.04,1.85,.16),.064)
    for sign in (-1,1):
        y=sign*.453
        body=box(mat,(0,y,.22),(1.04,.878,.37),.063)
        body.rotation_euler[0]=sign*.265
        for j in range(4):
            cap=box(mat,(0,sign*(.49+.095*j),.429+.026*j),(.928,.041,.052),.02)
            cap.rotation_euler[0]=sign*.265
    box(stripe,(0,0,.21),(1.02,.108,.23),.012)

def render(name, fn, size=320, span=2.09, tilt=.102):
    if only and name not in only:
        return
    for ob in list(sc.objects):
        if ob.type=='MESH':
            b.data.objects.remove(ob,do_unlink=True)
    fn()
    cam.location=(0,-tilt*9,9)
    point(cam,(0,0,.32))
    cam.data.ortho_scale=span
    sc.render.resolution_x=sc.render.resolution_y=size
    sc.render.filepath=str(dest/(name+'.webp'))
    b.ops.render.render(write_still=True)

for theme in ('inst','steel','metal','carbon'):
    render('dial-'+theme,lambda:knob(theme))
    for state in (0,1):
        toggle = lever if theme in ('inst','steel') else rocker
        render('switch-%s-%s'%(theme,state),lambda:toggle(theme,state),288,2.46 if toggle==lever else 2.12,.077)
    render('fader-'+theme,lambda:fader(theme),192,2.14,.12)
