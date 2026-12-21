"""Run in Blender with --background --factory-startup --python sculpt.py -- OUTPUT_DIR.

The control sections are measured along the standard length. Each entry holds
distance from lips, back height, belly height and half-width in thousandths
of a world unit. The source .blend retains the editable subdivision cages.
"""
import bpy
import base64
import math
import json
import struct
import sys
from pathlib import Path

out = Path(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
# Nose, eye (distance, height, radius), operculum, texture range, contour.
profiles = {
    'rasbora': (136, (29, 10, 12), 62, 52, [
        (0,14,9,3),(2,16,6,6),(6,19,1,10),(12,21,-6,14),
        (20,23,-13,17),(30,25,-20,19),(43,28,-27,21),
        (55,32,-33,23),(63,34,-36,24),(69,36,-38,23),
        (85,40,-42,25),(105,42,-43,25),(123,41,-42,24),
        (140,38,-40,21),(156,33,-35,18),(175,27,-28,15),
        (196,20,-22,11),(218,14,-17,8),(237,11,-14,6),
        (248,12,-14,5),(256,14,-15,4),(260,11,-12,2)]),
    'danio': (154, (26, 15, 10), 57, 44, [
        (0,27,23,4),(2,29,19,6),(5,28,14,9),(10,27,7,12),
        (17,27,-1,15),(27,28,-9,18),(39,29,-15,20),
        (49,30,-20,22),(56,31,-23,23),(62,32,-25,22),
        (81,34,-31,24),(108,35,-34,25),(139,34,-34,23),
        (166,31,-30,21),(190,27,-26,18),(207,23,-22,15),
        (226,17,-18,11),(248,13,-15,9),(269,11,-13,7),
        (280,12,-14,6),(292,14,-15,5),(296,12,-12,2)]),
    'corydoras': (118, (30, -1, 10.5), 63, 46, [
        (0,-8,-13,4),(2,-5,-16,7),(5,-1,-18,10),(10,4,-22,15),
        (17,9,-25,19),(29,15,-27,23),(40,20,-29,26),
        (52,25,-30,29),(62,29,-30,30),(69,32,-30,29),
        (83,35,-30,30),(96,35,-29,29),(112,32,-28,25),
        (126,28,-26,22),(143,23,-23,18),(160,20,-19,15),
        (178,16,-15,11),(194,13,-13,8),(211,11,-12,6),
        (222,12,-12,5),(229,14,-14,4),(232,11,-11,2)]),
    'gourami': (148, (35, 12, 12.5), 76, 75, [
        (0,17,10,4),(2,19,6,7),(6,21,0,10),(14,24,-9,14),
        (23,27,-17,18),(35,33,-26,22),(49,41,-34,25),
        (64,48,-42,28),(74,52,-46,30),(81,54,-49,29),
        (96,58,-54,31),(117,61,-58,32),(142,62,-60,32),
        (167,59,-59,30),(190,55,-54,28),(214,49,-47,24),
        (233,42,-40,20),(252,34,-32,15),(269,27,-26,10),
        (278,25,-24,8),(285,26,-25,5),(288,23,-22,3)])
}

def gaussian(q):
    return math.exp(-q*q)

def make_body(name, data, row):
    nose, (ex, ey, er), gill, height, stations = data
    points, faces = [], []
    n = 16
    for i, (x, top, floor, width) in enumerate(stations):
        for j in range(n):
            a = math.tau*j/n
            t = math.cos(a)
            z = (top + floor + (top - floor)*t)/2
            # Sharply keeled dorsal line, flattened ventral shield on the catfish.
            y = math.sin(a)*width*(1 - (0.18 if name=='corydoras' else .31)*max(t,0)**2)
            if name == 'corydoras' and t < 0:
                z -= (top-floor)*0.36*(1+t)*-t
                y *= 1 - 0.27*t
            # A folded lip and the caudal insertion.
            xx = x + gaussian(x/5)*1.9*gaussian(t/0.32)
            xx -= gaussian((x-stations[-1][0])/5)*t*t*2
            points.append((xx,y,z))
            k = i*n+j
            l = i*n+(j+1)%n
            if i:
                faces.append((k-n,k,l,l-n))
    faces += [tuple(range(n)), tuple(reversed(range(len(points)-n,len(points))))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (-130,0, (1.5-row)*180)
    subd = obj.modifiers.new('Contour', 'SUBSURF')
    subd.levels = subd.render_levels = 1
    subd.subdivision_type = 'CATMULL_CLARK'
    sculpt = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for vert in sculpt.vertices:
        x,y,z = vert.co
        side = 1 if y>0 else -1
        orbit = math.hypot(x-ex,z-ey)/er
        socket = (1.4*gaussian((orbit-1.06)/.28) - 2.1*gaussian(orbit/.8))
        edge = (x-gill+0.008*(z-3)**2)
        cover = (1.9*gaussian((edge+4)/4)-1.25*gaussian((edge-2)/3))*gaussian(z/36)
        cheek = 1.5*gaussian((x-ex-10)/18)*gaussian((z-ey+17)/10)
        vert.co.y += side*(socket+cover+cheek)*min(1,abs(y)/11)
    for p in sculpt.polygons:
        p.use_smooth = True
    sculpt.update()
    obj.hide_set(True)
    obj.hide_render = True
    final = bpy.data.objects.new(name+' • relief',sculpt)
    final.location = obj.location
    bpy.context.collection.objects.link(final)
    assert all(len(p.vertices)==4 for p in sculpt.polygons)
    quads = [i for p in sculpt.polygons for i in p.vertices]
    # Keep one common quad topology, quantize coordinates to 10 microunits.
    xyz = [round(100*a) for v in sculpt.vertices for a in (-v.co.y,v.co.z,nose-v.co.x)]
    print(name,len(sculpt.vertices),'vertices',len(quads)//2,'triangles')
    return quads, dict(nose=nose, length=stations[-1][0], eye=[ex,ey,er],
                       gill=gill,height=height,xyz=encode(xyz))

def encode(data):
    return base64.b64encode(struct.pack('<%dh'%len(data), *data)).decode()

bodies, topo = {}, None
for row, (name, data) in enumerate(profiles.items()):
    quad, bodies[name] = make_body(name,data,row)
    assert topo is None or topo == quad
    topo = quad
ts = '// Generated in Blender by sculpt.py. Signed 16-bit little-endian coordinates.\n'
ts += 'export const bodyQuads = '+json.dumps(encode(topo))+';\n'
ts += 'export const bodies = '+json.dumps(bodies,indent=2)+';\n'
(out/'fishSculpts.ts').write_text(ts,encoding='utf8')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Stillwater.blend'),compress=True)
