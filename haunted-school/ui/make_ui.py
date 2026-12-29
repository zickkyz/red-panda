"""สร้างชุดภาพ UI ของเกมโรงเรียนร้างด้วย Blender 5.3

    blender -b --factory-startup -P ui/make_ui.py            เรนเดอร์จริง
    blender -b --factory-startup -P ui/make_ui.py -- 12      เรนเดอร์เร็วไว้ดูร่าง (จำนวน sample)

ได้ ui/ui.png (แผ่นรวมทุกชิ้น 1024x768) และ ui/ui.blend (เปิดแก้โมเดลได้)
ตำแหน่งใน SPRITES ต้องตรงกับ src/client/UiArt.luau
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = int(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else 96
W, H, PX = 1024, 768, 64  # 64 พิกเซล = 1 หน่วยใน Blender

SPRITES = {  # x, y, กว้าง, สูง
    "logo": (0, 0, 640, 256),
    "panel": (640, 0, 256, 256),
    "round": (896, 0, 128, 128),
    "button": (0, 256, 384, 128),
    "plaque": (384, 256, 384, 128),
    "bar": (768, 256, 256, 64),
    "heart": (0, 384, 192, 192),
    "heartEmpty": (192, 384, 192, 192),
    "stamina": (384, 384, 192, 192),
    "flashlight": (576, 384, 192, 192),
    "talisman": (768, 384, 192, 192),
    "clock": (0, 576, 192, 192),
    "ghost": (192, 576, 192, 192),
    "locker": (384, 576, 192, 192),
    "battery": (576, 576, 192, 192),
}
FONTS = [
    "/usr/share/fonts/opentype/tlwg/Loma-Bold.otf",
    "C:/Windows/Fonts/LeelawUI.ttf",
    "C:/Windows/Fonts/tahomabd.ttf",
    "/System/Library/Fonts/Supplemental/Tahoma Bold.ttf",
]

random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# วัสดุ ---------------------------------------------------------------------
def rgb(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def material(name, color, rough=0.5, metal=0.0, dark=None, scale=(1, 1, 1), bump=0.0, glow=0.0, noise=4.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgb(color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if glow:
        bsdf.inputs["Emission Color"].default_value = rgb(color)
        bsdf.inputs["Emission Strength"].default_value = glow
    if dark:
        coord = nodes.new("ShaderNodeNewGeometry")
        mapping = nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = scale
        tex = nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = noise
        tex.inputs["Detail"].default_value = 8
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.32
        ramp.color_ramp.elements[0].color = rgb(dark)
        ramp.color_ramp.elements[1].position = 0.62
        ramp.color_ramp.elements[1].color = rgb(color)
        links.new(coord.outputs["Position"], mapping.inputs["Vector"])
        links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        links.new(tex.outputs[0], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        if bump:
            b = nodes.new("ShaderNodeBump")
            b.inputs["Strength"].default_value = bump
            b.inputs["Distance"].default_value = 0.05
            links.new(tex.outputs[0], b.inputs["Height"])
            links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return m


WOOD_X = material("ไม้แนวนอน", "7a4e2e", 0.55, 0, "3c2415", (0.35, 5, 1), 0.5)
WOOD_Y = material("ไม้แนวตั้ง", "7a4e2e", 0.55, 0, "3c2415", (5, 0.35, 1), 0.5)
BRASS = material("ทองเหลือง", "e0a94a", 0.28, 1, "8a5a22", (1, 1, 1), 0.15, noise=3)
BOARD = material("กระดานดำ", "22382f", 0.85, 0, "182a23", (1, 1, 1), 0.1, noise=1.6)
NIGHT = material("พื้นแผง", "191c26", 0.8, 0, "12141c", (1, 1, 1), 0.05, noise=1.5)
RED = material("ไม้ทาแดง", "9c211b", 0.4, 0, "641210", (0.4, 4, 1), 0.25)
IRON = material("เหล็กเก่า", "7f8b92", 0.42, 0.85, "3d4248", (1, 1, 1), 0.3, noise=5)
DARKIRON = material("เหล็กดำ", "3a4048", 0.45, 0.7, "20242a", (1, 1, 1), 0.2, noise=5)
HEART = material("หัวใจ", "e0202c", 0.18)
EMPTY = material("หัวใจว่าง", "3c4049", 0.6)
BLUE = material("พลังวิ่ง", "2a9af0", 0.25)
PAPER = material("กระดาษยันต์", "ffd24d", 0.7, 0, "d99a26", (1, 1, 1), 0.2, noise=3)
INK = material("หมึกแดง", "b3141a", 0.6)
LENS = material("แสงไฟ", "fff0b8", 0.3, glow=2.5)
WHITE = material("ผีขาว", "cfd8e6", 0.55)
BLACK = material("ดำ", "0b0c10", 0.4)
CREAM = material("หน้าปัด", "f0e4c4", 0.6, 0, "cdb98c", (1, 1, 1), 0, noise=2)
STEEL = material("ตู้", "5f8593", 0.4, 0.5, "3e5a66", (1, 1, 1), 0.15, noise=3)
TORCH = material("ไฟฉายแดง", "d8402f", 0.3)
GREEN = material("แบต", "36b866", 0.3)
BONE = material("ตัวอักษร", "f1e6c8", 0.5, 0, "b9a878", (1, 1, 1), 0.25, noise=5)


# รูปทรง --------------------------------------------------------------------
class Part:
    """จุดกำเนิดอยู่กลางช่องของ sprite แกน z ชี้เข้าหากล้อง หน่วยเป็นพิกเซล"""

    def __init__(self, name):
        x, y, self.w, self.h = SPRITES[name]
        self.name = name
        self.root = bpy.data.objects.new(name, None)
        self.root.location = ((x + self.w / 2 - W / 2) / PX, (H / 2 - y - self.h / 2) / PX, 0)
        self.root.empty_display_size = 0.2
        scene.collection.objects.link(self.root)

    def place(self, obj, mat, x, y, z, rot=(0, 0, 0)):
        obj.name = f"{self.name}.{obj.type.lower()}"
        obj.parent = self.root
        obj.location = (x / PX, y / PX, z / PX)
        obj.rotation_euler = rot
        if mat:
            obj.data.materials.append(mat)
        return obj

    def box(self, mat, x, y, z, w, h, d, bevel=3, rot=0):
        bpy.ops.mesh.primitive_cube_add(size=1)
        o = bpy.context.object
        o.data.transform(Matrix.Diagonal((w / PX, h / PX, d / PX, 1)))
        if bevel:
            b = o.modifiers.new("ลบมุม", "BEVEL")
            b.width, b.segments = bevel / PX, 4
        for p in o.data.polygons:
            p.use_smooth = bool(bevel)
        return self.place(o, mat, x, y, z, (0, 0, rot))

    def cylinder(self, mat, x, y, z, r, depth, r2=None, rot=(0, 0, 0), bevel=2):
        bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r / PX, radius2=(r if r2 is None else r2) / PX, depth=depth / PX)
        o = bpy.context.object
        for p in o.data.polygons:
            p.use_smooth = len(p.vertices) == 4
        if bevel:
            b = o.modifiers.new("ลบมุม", "BEVEL")
            b.width, b.segments, b.limit_method = bevel / PX, 3, "ANGLE"
        return self.place(o, mat, x, y, z, rot)

    def ball(self, mat, x, y, z, r, squash=1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r / PX)
        o = bpy.context.object
        for p in o.data.polygons:
            p.use_smooth = True
        o.scale.z = squash
        return self.place(o, mat, x, y, z)

    def ring(self, mat, x, y, z, r, thick):
        bpy.ops.mesh.primitive_torus_add(major_radius=r / PX, minor_radius=thick / PX, major_segments=96, minor_segments=20)
        for p in bpy.context.object.data.polygons:
            p.use_smooth = True
        return self.place(bpy.context.object, mat, x, y, z)

    def shape(self, mat, points, z, depth, bevel=4, holes=(), rot=0):
        """แผ่นหนาจากเส้นขอบ 2 มิติ"""
        c = bpy.data.curves.new("shape", "CURVE")
        c.dimensions, c.fill_mode = "2D", "BOTH"
        c.extrude, c.bevel_depth, c.bevel_resolution = depth / PX / 2, bevel / PX, 5
        c.offset = -bevel / PX
        for outline in [points, *holes]:
            s = c.splines.new("POLY")
            s.points.add(len(outline) - 1)
            for p, (px, py) in zip(s.points, outline):
                p.co = (px / PX, py / PX, 0, 1)
            s.use_cyclic_u = True
        o = bpy.data.objects.new("shape", c)
        scene.collection.objects.link(o)
        return self.place(o, mat, 0, 0, z, (0, 0, rot))

    def puff(self, mat, points, z, depth, edge):
        """ก้อนนูนมน: ซ้อนเส้นขอบที่หดเข้ากลางทีละชั้น ใช้กับทรงที่มีรอยแหลมซึ่งลบมุมแบบปกติแล้วแตก"""
        n, layers = len(points), 10
        cx, cy = sum(q[0] for q in points) / n, sum(q[1] for q in points) / n
        verts, faces = [], []
        for i in range(layers + 1):
            q = i / layers * math.pi / 2
            k, lift = 1 - edge * (1 - math.cos(q)), depth * math.sin(q)
            verts += [((cx + (px - cx) * k) / PX, (cy + (py - cy) * k) / PX, lift / PX) for px, py in points]
        for i in range(layers):
            faces += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
        faces.append(tuple(range(layers * n, (layers + 1) * n)))
        me = bpy.data.meshes.new("puff")
        me.from_pydata(verts, [], faces)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        for f in me.polygons:
            f.use_smooth = True
        o = bpy.data.objects.new("puff", me)
        scene.collection.objects.link(o)
        return self.place(o, mat, 0, 0, z)

    def line(self, mat, points, z, thick):
        c = bpy.data.curves.new("line", "CURVE")
        c.dimensions, c.bevel_depth = "3D", thick / PX
        s = c.splines.new("POLY")
        s.points.add(len(points) - 1)
        for p, (px, py) in zip(s.points, points):
            p.co = (px / PX, py / PX, 0, 1)
        o = bpy.data.objects.new("line", c)
        scene.collection.objects.link(o)
        return self.place(o, mat, 0, 0, z)

    def text(self, mat, body, x, y, z, size, depth=10, bevel=1.5, rot=0):
        c = bpy.data.curves.new("text", "FONT")
        path = next((f for f in FONTS if os.path.exists(f)), None)
        if not path:
            raise SystemExit("ไม่พบฟอนต์ไทย เพิ่มที่อยู่ฟอนต์ใน FONTS")
        c.font = bpy.data.fonts.load(path, check_existing=True)
        c.body, c.size = body, size / PX
        c.extrude, c.bevel_depth, c.bevel_resolution = depth / PX / 2, bevel / PX, 3
        c.align_x, c.align_y = "CENTER", "CENTER"
        o = bpy.data.objects.new("text", c)
        scene.collection.objects.link(o)
        return self.place(o, mat, x, y, z, (0, 0, rot))


def rounded(w, h, r, n=10):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def heart(s):
    pts = []
    for i in range(96):
        t = i / 96 * math.tau
        pts.append((s * 16 * math.sin(t) ** 3, s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + s * 2.4))
    return pts


# ชิ้นส่วน UI ----------------------------------------------------------------
# แผงไม้: ขยายแบบ 9-slice ได้ ลายเด่นจึงอยู่เฉพาะมุม
p = Part("panel")
p.shape(NIGHT, rounded(226, 226, 10), 0, 8, 1)
for s in (-1, 1):
    p.box(WOOD_X, 0, s * 108, 8, 232, 24, 22, 5)
    p.box(WOOD_Y, s * 108, 0, 7, 24, 232, 22, 5)
    p.box(BRASS, 0, s * 93, 7, 190, 3, 14, 1)
    p.box(BRASS, s * 93, 0, 7, 3, 190, 14, 1)
for sx in (-1, 1):
    for sy in (-1, 1):
        p.shape(BRASS, [(sx * x, sy * y) for x, y in ((122, 122), (72, 122), (72, 112), (88, 96), (96, 88), (112, 72), (122, 72))], 20, 6, 2)
        p.ball(BRASS, sx * 106, sy * 106, 25, 8, 0.7)

# ป้ายบอกเป้าหมาย: ป้ายโรงเรียนสีเขียวขอบไม้
p = Part("plaque")
p.shape(BOARD, rounded(356, 100, 8), 0, 10, 1)
for s in (-1, 1):
    p.box(WOOD_X, 0, s * 50, 8, 366, 18, 20, 5)
    p.box(WOOD_Y, s * 176, 0, 9, 18, 112, 20, 5)
    p.box(BRASS, 0, s * 38, 6, 330, 2.5, 10, 1)
    for t in (-1, 1):
        p.ball(BRASS, s * 176, t * 50, 20, 7, 0.7)

# ปุ่มหลัก
p = Part("button")
p.shape(BRASS, rounded(368, 112, 26), 0, 14, 4)
p.shape(RED, rounded(350, 94, 20), 9, 16, 7)
for s in (-1, 1):
    p.ball(BRASS, s * 156, 0, 22, 8, 0.7)

# ปุ่มกลมมือถือ
p = Part("round")
p.cylinder(DARKIRON, 0, 0, 0, 54, 12)
p.ring(BRASS, 0, 0, 7, 53, 6)
for i in range(4):
    a = math.radians(45 + i * 90)
    p.ball(IRON, 53 * math.cos(a), 53 * math.sin(a), 12, 5, 0.8)

# กรอบหลอดพลัง: กลางโปร่งให้เห็นแถบสีข้างใต้
p = Part("bar")
p.shape(IRON, rounded(244, 52, 26), 0, 12, 4, [rounded(222, 30, 15)])
for s in (-1, 1):
    p.ball(BRASS, s * 114, 0, 11, 6, 0.7)

p = Part("heart")
p.puff(BRASS, heart(5.1), -6, 12, 0.12)
p.puff(HEART, heart(4.4), 4, 24, 0.6)
p = Part("heartEmpty")
p.puff(DARKIRON, heart(5.1), -6, 12, 0.12)
p.puff(EMPTY, heart(4.3), 4, 7, 0.2)
p.line(BLACK, [(6, 52), (-10, 24), (12, 4), (-8, -20), (4, -46)], 11, 3.5)

p = Part("stamina")
bolt = [(18, 84), (-50, -10), (-8, -10), (-22, -84), (52, 18), (8, 18)]
p.shape(BRASS, [(x * 1.06, y * 1.03) for x, y in bolt], -8, 14, 2)
p.shape(BLUE, [(x * 0.84, y * 0.86) for x, y in bolt], 6, 14, 5)

# ไฟฉายเอียง 45 องศา
p = Part("flashlight")
a = math.radians(-45)
d = Vector((math.sin(-a), math.cos(a)))
lie = (math.radians(-90), 0, a)
def along(t):
    return d.x * t, d.y * t
p.cylinder(TORCH, *along(-28), 6, 21, 92, rot=lie)
p.cylinder(BRASS, *along(-72), 6, 24, 10, rot=lie)
p.cylinder(BRASS, *along(16), 6, 25, 9, rot=lie)
p.cylinder(TORCH, *along(35), 6, 23, 34, r2=40, rot=lie)
p.cylinder(BRASS, *along(56), 6, 42, 12, rot=lie)
p.cylinder(LENS, *along(63), 6, 36, 6, rot=lie)
p.ball(BONE, *along(-20), 28, 7)

p = Part("talisman")
t = math.radians(-9)
p.shape(PAPER, [(-42, -84), (42, -84), (42, 74), (30, 84), (-30, 84), (-42, 74)], 0, 5, 1.5, rot=t)
marks = Part.__new__(Part)
marks.root, marks.name = bpy.data.objects.new("talisman.ink", None), "talisman"
marks.root.parent, marks.root.rotation_euler, marks.root.location = p.root, (0, 0, t), (0, 0, 5 / PX)
scene.collection.objects.link(marks.root)
marks.line(INK, [(-33, -74), (33, -74), (33, 70), (-33, 70), (-33, -74)], 0, 1.8)
# ลายคล้ายยันต์แบบสมมติ: อุณาโลมบนตาราง (ไม่ได้ลอกยันต์จริง)
marks.line(INK, [(0, 62), (3, 54), (-3, 47), (2, 41)], 0, 2.4)
marks.line(INK, [(r * math.cos(k / 6), 26 + r * math.sin(k / 6)) for k in range(0, 84) for r in [2 + k * 0.17]], 0, 2.2)
for k in range(4):
    marks.line(INK, [(-24 + k * 16, -8), (-24 + k * 16, -56)], 0, 1.6)
    marks.line(INK, [(-24, -8 - k * 16), (24, -8 - k * 16)], 0, 1.6)

p = Part("clock")
p.cylinder(WOOD_X, 0, 0, 0, 82, 16)
p.ring(BRASS, 0, 0, 8, 74, 9)
p.cylinder(CREAM, 0, 0, 8, 68, 6)
for k in range(12):
    q = math.radians(k * 30)
    p.box(BLACK, 56 * math.sin(q), 56 * math.cos(q), 12, 5 if k % 3 else 8, 14, 3, 1, -q)
p.box(BLACK, 0, 20, 15, 6, 46, 4, 1.5)
p.box(INK, 13, -11, 18, 5, 40, 4, 1.5, math.radians(50))
p.ball(BRASS, 0, 0, 18, 7, 0.8)

p = Part("ghost")
pts = [(62 * math.cos(math.radians(q)), 18 + 64 * math.sin(math.radians(q))) for q in range(0, 181, 6)]
for k in range(37):
    pts.append((-62 + 124 * k / 36, -66 - 14 * math.cos(k / 36 * math.tau * 3)))
p.puff(WHITE, pts, -4, 24, 0.55)
for s in (-1, 1):
    p.ball(BLACK, s * 22, 22, 19, 13, 0.6)
    p.ball(LENS, s * 20, 26, 27, 4)
p.ball(BLACK, 0, -12, 19, 11, 0.6)

p = Part("locker")
p.box(DARKIRON, 0, 0, 0, 104, 168, 24, 5)
p.box(STEEL, 0, 0, 12, 90, 154, 10, 4)
for k in range(4):
    p.box(BLACK, 0, 58 - k * 13, 17, 54, 5, 3, 1)
p.box(BRASS, 32, -8, 20, 8, 30, 10, 3)
p.box(CREAM, 0, -44, 18, 34, 18, 3, 1.5)

p = Part("battery")
p.cylinder(GREEN, 0, -12, 0, 38, 118, rot=(math.radians(-90), 0, 0), bevel=5)
p.cylinder(BRASS, 0, 56, 0, 38.5, 24, rot=(math.radians(-90), 0, 0), bevel=5)
p.cylinder(IRON, 0, 74, 0, 15, 16, rot=(math.radians(-90), 0, 0), bevel=3)
p.box(BONE, 0, -8, 40, 30, 8, 5, 1.5)
p.box(BONE, 0, -8, 40, 8, 30, 5, 1.5)

# โลโก้: แผ่นไม้ห้อยโซ่ เอียงเล็กน้อย ตัวอักษรนูน
p = Part("logo")
tilt = math.radians(-1.6)
for i, (y, w) in enumerate(((44, 556), (-12, 590), (-68, 560))):
    p.box(WOOD_X, random.uniform(-6, 6), y, 0, w, 52, 18, 5, tilt + random.uniform(-0.008, 0.008))
for s in (-1, 1):
    p.box(WOOD_Y, s * 238, -12, -12, 26, 180, 14, 4, tilt)
    for k in range(4):
        o = p.ring(IRON, s * 238, 82 + k * 13, 4, 7, 2.4)
        o.rotation_euler = (0, math.radians(75 * (k % 2)), 0)
    for y in (44, -12, -68):
        p.ball(IRON, s * 238, y - s * 6, 11, 7, 0.6)
p.text(BLACK, "โรงเรียนร้าง", 4, -17, 10, 132, 6, 5, tilt)
p.text(BONE, "โรงเรียนร้าง", 0, -12, 20, 132, 14, 2, tilt)

# แสง กล้อง เรนเดอร์ -----------------------------------------------------------
def area(name, loc, energy, size, color):
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.size, light.color = energy, size, color
    o = bpy.data.objects.new(name, light)
    o.location = loc
    o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


def sun(name, direction, energy, color, angle):
    light = bpy.data.lights.new(name, "SUN")
    light.energy, light.color, light.angle = energy, color, angle
    o = bpy.data.objects.new(name, light)
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


# แสงอาทิตย์ให้ทุกชิ้นสว่างเท่ากันทั้งแผ่น
sun("หลัก", (0.5, -0.8, -1), 3.2, (1, 0.93, 0.82), 0.25)
sun("เงาฟ้า", (-0.8, 0.5, -0.6), 0.9, (0.55, 0.7, 1), 0.6)
area("สะท้อน", (-3, 9, 12), 900, 12, (1, 1, 1))
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value, bg.inputs[1].default_value = (0.5, 0.56, 0.7, 1), 0.55

cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
cam.data.type, cam.data.ortho_scale = "ORTHO", W / PX
cam.location.z = 20
scene.collection.objects.link(cam)
scene.camera = cam

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.film_transparent = W, H, True
r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
r.filepath = os.path.join(HERE, "ui.png")
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.view_settings.view_transform = "Standard"

# แปลงตัวอักษรเป็น mesh เพื่อให้เปิดไฟล์ .blend บนเครื่องที่ไม่มีฟอนต์นี้ได้
for o in [o for o in scene.objects if o.type == "FONT"]:
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
r.filepath = "//ui.png"
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "ui.blend"), compress=True)
bpy.ops.render.render(write_still=True)

# เติมสีใต้พิกเซลโปร่งใส ไม่งั้น Roblox ย่อภาพแล้วขอบจะดำ
img = bpy.data.images.load(os.path.join(HERE, "ui.png"))
img.alpha_mode = "CHANNEL_PACKED"
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
known = px[..., 3] > 0.02
color = px[..., :3] * known[..., None]
for _ in range(10):
    total, count = np.zeros_like(color), np.zeros((H, W, 1), np.float32)
    for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
        k = np.roll(known, shift, axis)[..., None]
        total += np.roll(color, shift, axis) * k
        count += k
    fill = ~known & (count[..., 0] > 0)
    color[fill] = (total / np.maximum(count, 1))[fill]
    known = known | fill
px[..., :3] = color
img.pixels = px.ravel()
img.filepath_raw, img.file_format = os.path.join(HERE, "ui.png"), "PNG"
img.save()
print("เสร็จ", W, H, "samples", SAMPLES)
