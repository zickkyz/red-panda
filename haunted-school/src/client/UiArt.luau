--!strict
-- ภาพ UI จาก Blender (ui/ui.png รวมทุกชิ้นไว้ในแผ่นเดียว)
-- 1) อัปโหลด ui/ui.png ใน Studio: View > Asset Manager > Images
-- 2) คลิกขวาที่ภาพ > Copy ID แล้ววางตัวเลขแทน 0 ข้างล่าง
-- ถ้ายังเป็น 0 หรือภาพโหลดไม่ได้ เกมจะใช้หน้าจอแบบเรียบแทน

local UiArt = {}

UiArt.ImageId = 0

-- x, y, กว้าง, สูง ในแผ่นภาพ ต้องตรงกับ SPRITES ใน ui/make_ui.py
UiArt.Sprites = {
	logo = { 0, 0, 640, 256 },
	panel = { 640, 0, 256, 256 },
	round = { 896, 0, 128, 128 },
	button = { 0, 256, 384, 128 },
	plaque = { 384, 256, 384, 128 },
	bar = { 768, 256, 256, 64 },
	heart = { 0, 384, 192, 192 },
	heartEmpty = { 192, 384, 192, 192 },
	stamina = { 384, 384, 192, 192 },
	flashlight = { 576, 384, 192, 192 },
	talisman = { 768, 384, 192, 192 },
	clock = { 0, 576, 192, 192 },
	ghost = { 192, 576, 192, 192 },
	locker = { 384, 576, 192, 192 },
	battery = { 576, 576, 192, 192 },
} :: { [string]: { number } }

-- ชิ้นที่ยืดได้: ขอบซ้าย บน ขวา ล่าง ที่ห้ามยืด และอัตราย่อของขอบ
UiArt.Slices = {
	panel = { 62, 62, 194, 194, 0.5 },
	button = { 64, 60, 320, 68, 0.5 },
	plaque = { 40, 40, 344, 88, 0.5 },
	bar = { 40, 31, 216, 33, 0.42 },
} :: { [string]: { number } }

function UiArt.image(): string
	return "rbxassetid://" .. UiArt.ImageId
end

function UiArt.apply(label: ImageLabel, sprite: string)
	local s = UiArt.Sprites[sprite]
	label.Image = UiArt.image()
	label.ImageRectOffset = Vector2.new(s[1], s[2])
	label.ImageRectSize = Vector2.new(s[3], s[4])
	local slice = UiArt.Slices[sprite]
	if slice then
		label.ScaleType = Enum.ScaleType.Slice
		label.SliceCenter = Rect.new(slice[1], slice[2], slice[3], slice[4])
		label.SliceScale = slice[5]
	else
		label.ScaleType = Enum.ScaleType.Fit
	end
end

return UiArt
