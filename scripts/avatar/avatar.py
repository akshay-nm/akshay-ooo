# Builds a stylized avatar from primitives + metaballs and exports a GLB with named pivot nodes.
# Run: Blender --background --factory-startup --python avatar.py -- <out_dir>
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

out_dir = sys.argv[sys.argv.index("--") + 1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
scene = bpy.context.scene
col = scene.collection

def mat(name, rgb, rough=0.55, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)

SKIN = mat("Skin", srgb("#A8704E"), 0.6)
HAIR = mat("Hair", srgb("#120D0B"), 0.92)
BEARD = mat("Beard", srgb("#1E1612"), 0.95)
SHIRT = mat("Shirt", srgb("#8E2C3A"), 0.8)
PANTS = mat("Pants", srgb("#1B2230"), 0.8)
SHOE = mat("Shoe", srgb("#E8ECF4"), 0.5)
DARK = mat("Line", srgb("#20140F"), 0.6)
LIP = mat("Lip", srgb("#5A2622"), 0.6)

def sphere(loc, scale, m, segs=24, rings=14):
    me = bpy.data.meshes.new("s")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("s", me); col.objects.link(o); o.data.materials.append(m)
    return o

def capsule(a, b, r, m):
    a, b = Vector(a), Vector(b)
    d = b - a
    me = bpy.data.meshes.new("c")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=r, radius2=r, depth=d.length)
    rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ rot, verts=bm.verts)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("c", me); col.objects.link(o); o.data.materials.append(m)
    return [o, sphere(a, (r, r, r), m), sphere(b, (r, r, r), m)]

def arc(center, radius, minor, upper, m, rot_x=90, tilt=0.0):
    # half torus: upper=True keeps the top half (happy closed eye), False keeps the bottom (smile)
    me = bpy.data.meshes.new("a")
    bm = bmesh.new()
    segs, rsegs = 40, 12
    verts = []
    a0, a1 = (0, math.pi) if upper else (math.pi, 2 * math.pi)
    for i in range(segs + 1):
        t = a0 + (a1 - a0) * i / segs
        ring = []
        cx, cy = math.cos(t) * radius, math.sin(t) * radius
        for j in range(rsegs):
            p = 2 * math.pi * j / rsegs
            rr = radius + math.cos(p) * minor
            ring.append(bm.verts.new((math.cos(t) * rr, math.sin(t) * rr, math.sin(p) * minor)))
        verts.append(ring)
    for i in range(segs):
        for j in range(rsegs):
            bm.faces.new((verts[i][j], verts[i][(j + 1) % rsegs], verts[i + 1][(j + 1) % rsegs], verts[i + 1][j]))
    for end in (verts[0], verts[-1]):
        bm.faces.new(end)
    m4 = Matrix.Translation(Vector(center)) @ Matrix.Rotation(math.radians(tilt), 4, "Y") @ Matrix.Rotation(math.radians(rot_x), 4, "X")
    bmesh.ops.transform(bm, matrix=m4, verts=bm.verts)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("a", me); col.objects.link(o); o.data.materials.append(m)
    return o

def blobs(name, balls, m, res=0.024, threshold=0.6):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = res; mb.render_resolution = res; mb.threshold = threshold
    for loc, rad, scale in balls:
        e = mb.elements.new(type="ELLIPSOID")
        e.co = loc; e.radius = rad
        e.size_x, e.size_y, e.size_z = scale
    o = bpy.data.objects.new(name, mb); col.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o, do_unlink=True)
    mo = bpy.data.objects.new(name, me); col.objects.link(mo); mo.data.materials.clear(); mo.data.materials.append(m)
    dec = mo.modifiers.new("dec", "DECIMATE"); dec.ratio = 0.3  # metaball meshes are dense; this keeps the GLB small
    dg = bpy.context.evaluated_depsgraph_get()
    low = bpy.data.meshes.new_from_object(mo.evaluated_get(dg))
    bpy.data.objects.remove(mo, do_unlink=True)
    mo = bpy.data.objects.new(name, low); col.objects.link(mo)
    return mo

def recenter(o, c):
    c = Vector(c); o.data.transform(Matrix.Translation(-c)); o.location = c
    return o

def join(name, parts, origin):
    parts = [p for p in parts if p]
    for o in bpy.context.selected_objects: o.select_set(False)
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    o = parts[0]; o.name = name; o.data.name = name
    # move origin to the joint so rotations pivot correctly
    off = Vector(origin)
    o.data.transform(Matrix.Translation(-off)); o.location = off
    for poly in o.data.polygons: poly.use_smooth = True
    # joint = empty pivot; mesh hangs under it so compression can't move the pivot
    o.name = name + "Mesh"
    joint = bpy.data.objects.new(name, None); col.objects.link(joint); joint.location = off
    o.parent = joint; o.location = (0, 0, 0)
    return joint

# ---------- legs + hips ----------
legs = []
for sx in (-1, 1):
    legs += capsule((sx * 0.12, 0, 0.12), (sx * 0.12, 0, 0.58), 0.095, PANTS)
    legs.append(sphere((sx * 0.12, -0.06, 0.06), (0.09, 0.15, 0.065), SHOE))
legs.append(sphere((0, 0, 0.62), (0.24, 0.17, 0.12), PANTS))
hips = join("Hips", legs, (0, 0, 0.62))

# ---------- torso ----------
torso_parts = [sphere((0, 0, 0.84), (0.28, 0.2, 0.3), SHIRT)]
torso_parts += capsule((0, 0, 1.02), (0, 0, 1.12), 0.075, SKIN)
torso = join("Torso", torso_parts, (0, 0, 0.62))

# ---------- head ----------
HZ = 1.42
head_parts = [sphere((0, 0, HZ), (0.32, 0.3, 0.345), SKIN)]
for sx in (-1, 1):
    head_parts.append(sphere((sx * 0.318, 0.01, HZ - 0.01), (0.04, 0.07, 0.08), SKIN))       # ears
    head_parts.append(arc((sx * 0.112, -0.272, HZ + 0.035), 0.052, 0.014, True, DARK, rot_x=78))  # happy closed eyes
    brow = recenter(sphere((sx * 0.12, -0.27, HZ + 0.13), (0.08, 0.032, 0.028), HAIR), (sx * 0.12, -0.27, HZ + 0.13)); brow.rotation_euler = (0, math.radians(sx * -10), 0); head_parts.append(brow)    # thick brows
head_parts.append(sphere((0, -0.315, HZ - 0.03), (0.05, 0.05, 0.055), SKIN))                  # nose
smile = recenter(arc((0, -0.303, HZ - 0.098), 0.06, 0.011, False, LIP, rot_x=74), (0, -0.303, HZ - 0.098)); smile.scale = (1, 1, 0.55); head_parts.append(smile)           # smile
# beard: jaw line + chin + moustache
beard_balls = []
for i in range(25):
    a = math.radians(-116 + i * (232 / 24))
    x, y = math.sin(a) * 0.288, -math.cos(a) * 0.272
    beard_balls.append(((x, y, HZ - 0.14), 0.085, (0.9, 0.8, 1.25)))
for x in (-0.12, -0.06, 0, 0.06, 0.12):
    beard_balls.append(((x, -0.235, HZ - 0.235), 0.095, (1.0, 0.8, 0.8)))
head_parts.append(blobs("Beard", beard_balls, BEARD))
head_parts.append(blobs("Moustache", [((-0.055, -0.29, HZ - 0.075), 0.055, (1.3, 0.6, 0.45)), ((0.055, -0.29, HZ - 0.075), 0.055, (1.3, 0.6, 0.45))], BEARD, res=0.01))
# hair: wavy volume on top, short at the sides
hair_balls = [((0, 0.03, HZ + 0.2), 0.3, (1.05, 1.0, 0.7))]
for i in range(9):
    a = math.radians(-160 + i * 40)
    hair_balls.append(((math.sin(a) * 0.2, -math.cos(a) * 0.17 + 0.02, HZ + 0.27 + (i % 2) * 0.03), 0.14, (1, 1, 0.9)))
for x in (-0.14, 0, 0.14):
    hair_balls.append(((x, -0.19, HZ + 0.25), 0.11, (1.1, 0.8, 0.7)))   # front wave over the hairline
for sx in (-1, 1):
    hair_balls.append(((sx * 0.27, 0.04, HZ + 0.1), 0.1, (0.6, 1.2, 1.0)))  # short sides
hair_balls.append(((0, 0.16, HZ + 0.05), 0.2, (1.1, 0.7, 1.0)))            # back
head_parts.append(blobs("Hair", hair_balls, HAIR))
head = join("Head", head_parts, (0, 0, 1.12))

# ---------- arms (rest pose hanging, pivots at shoulder and elbow) ----------
arms = {}
for side, sx in (("L", 1), ("R", -1)):
    sh, el, wr = (sx * 0.3, 0, 1.0), (sx * 0.34, 0, 0.74), (sx * 0.35, -0.02, 0.5)
    up = [sphere((sx * 0.3, 0, 0.96), (0.1, 0.1, 0.1), SHIRT)]
    up += capsule((sx * 0.31, 0, 0.95), (sx * 0.325, 0, 0.84), 0.092, SHIRT)  # sleeve
    up += capsule((sx * 0.325, 0, 0.86), el, 0.062, SKIN)
    upper = join(f"Arm{side}Upper", up, sh)
    fo = capsule(el, wr, 0.056, SKIN)
    fo.append(sphere((wr[0], wr[1] - 0.01, wr[2] - 0.05), (0.06, 0.05, 0.075), SKIN))
    fore = join(f"Arm{side}Fore", fo, el)
    arms[side] = (upper, fore)

# ---------- hierarchy ----------
root = bpy.data.objects.new("Avatar", None); col.objects.link(root)
def parent(child, par):
    bpy.context.view_layer.update()  # stale parent matrices gave the right forearm a wrong offset
    mw = child.matrix_world.copy(); child.parent = par; child.matrix_world = mw
    bpy.context.view_layer.update()
parent(hips, root); parent(torso, root); parent(head, torso)
for upper, fore in arms.values():
    parent(upper, torso); parent(fore, upper)
bpy.context.view_layer.update()

# ---------- export ----------
for o in bpy.context.selected_objects: o.select_set(False)
glb = os.path.join(out_dir, "avatar.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=True)

# ---------- preview render ----------
cam_data = bpy.data.cameras.new("Cam"); cam_data.lens = 70
cam = bpy.data.objects.new("Cam", cam_data); col.objects.link(cam)
cam.location = (1.5, -3.6, 1.45)
cam.rotation_euler = (Vector((0, 0, 1.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
for name, loc, energy, color in (("Key", (2, -3, 3), 900, (1, 0.95, 0.9)), ("Rim", (-2, 2, 2.5), 700, (0.3, 1, 0.6)), ("Fill", (-3, -2, 1), 250, (0.6, 0.7, 1))):
    ld = bpy.data.lights.new(name, "AREA"); ld.energy = energy; ld.color = color; ld.size = 2
    lo = bpy.data.objects.new(name, ld); col.objects.link(lo); lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.01, 0.012, 0.02, 1)
for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try: scene.render.engine = eng; break
    except TypeError: pass
scene.render.resolution_x = scene.render.resolution_y = 900
scene.render.filepath = os.path.join(out_dir, "preview.png")
bpy.ops.render.render(write_still=True)
print("DONE", glb, os.path.getsize(glb))
