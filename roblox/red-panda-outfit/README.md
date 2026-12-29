# ชุดแพนด้าแดงสำหรับ Roblox

![preview](preview/all.png)

| ไฟล์ | คืออะไร |
|---|---|
| `red-panda-outfit.blend` | ไฟล์ Blender รวมทุกชิ้น พร้อมหุ่นลอง (texture ฝังในไฟล์) |
| `models/*.fbx` | ฮู้ด หาง ผ้าพันคอ สำหรับนำเข้า Studio (`.glb` คือชุดเดียวกัน) |
| `RedPandaShirt.png`, `RedPandaPants.png` | เสื้อและกางเกงคลาสสิก 585×559 |
| `studio-setup.lua` | แปลงโมเดลที่นำเข้าให้เป็น Accessory |
| `wear-outfit.server.lua` | ให้ผู้เล่นทุกคนเกิดมาพร้อมชุด (สำหรับเกมของคุณ) |

## ใส่ใน Studio

1. **Import 3D** ไฟล์ `.fbx` ทั้งสาม: World Forward = Front, World Up = Top, Scale Unit = Stud
2. เปิด Command Bar วางเนื้อหา `studio-setup.lua` ทั้งไฟล์ แล้วกด Enter จะได้ `ServerStorage.RedPandaOutfit`
3. อัปโหลด PNG ทั้งสองเป็น Shirt / Pants
4. วาง `wear-outfit.server.lua` เป็น Script ใน `ServerScriptService` แล้วใส่ template id ของเสื้อและกางเกง

ถ้าชิ้นส่วนหันกลับหลัง ให้แก้ `FLIP = true` แล้วรันข้อ 2 ใหม่ ชุดนี้ปรับขนาดตามตัวละครแบบ Classic ถ้าใช้กับตัวแบบ Rthro ให้ปรับด้วย Accessory Fitting Tool

## สร้างใหม่

`pip install bpy pillow` แล้ว `python build.py` (เพิ่ม `--no-render` เพื่อข้ามภาพ) สคริปต์จะหยุดถ้าชิ้นไหนเกินขีดจำกัดของ Roblox: 4,000 สามเหลี่ยม, mesh ปิดสนิท, ขนาดแบบ Classic
