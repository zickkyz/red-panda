# โรงเรียนร้าง (Haunted School)

เกมหนีผีบน Roblox เล่นคนเดียวหรือกับเพื่อน หายันต์ให้ครบแล้วหนีออกประตูหน้าก่อนฟ้าสาง

## เปิดเกม
1. เปิด `HauntedSchool.rbxlx` ด้วย Roblox Studio
2. กด Play แล้วกด "เข้าโรงเรียน"
3. จะเซฟคะแนนได้ต้อง Publish เกมก่อน แล้วเปิด Game Settings > Security > Enable Studio Access to API Services

## วิธีเล่น
| | คอม | มือถือ |
|---|---|---|
| เก็บของ / ซ่อนในตู้ | E | แตะปุ่มที่ขึ้นบนของ |
| วิ่ง (ผีได้ยิน) | Shift | ปุ่มวิ่ง |
| ไฟฉาย (ผีเห็นไกลขึ้น) | F | ปุ่มไฟฉาย |

## แก้เกม
- ความยาก ผี อีเว้นต์ เวลา: `src/shared/Config.luau`
- เสียง: ตาราง `SOUNDS` ใน `src/client/Main.client.luau`
- ผังโรงเรียน: `src/shared/Layout.luau` ของตกแต่ง: `build/School.luau`

สร้างไฟล์เกมใหม่ (จะเขียนทับ `HauntedSchool.rbxlx` รวมถึงสิ่งที่แก้ไว้ใน Studio) และทดสอบ ต้องมี [Lune](https://github.com/lune-org/lune):

    lune run build/build.luau
    tests/run.sh
