--!strict
-- หุ่นผีฝั่งผู้เล่น: เซิร์ฟเวอร์ส่งมาแค่ตำแหน่ง ฝั่งนี้วาดและทำให้เคลื่อนที่ลื่น

local GhostView = {}

export type View = { model: Model, bits: { { part: BasePart, offset: CFrame, sway: number } }, pos: Vector3, dir: Vector3 }

local function add(view: View, size: Vector3, offset: CFrame, color: Color3, options: any?): Part
	local o = options or {}
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Size = size
	p.Shape = o.shape or Enum.PartType.Block
	p.Color = color
	p.Material = o.material or Enum.Material.Fabric
	p.Transparency = o.transparency or 0
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = view.model
	table.insert(view.bits, { part = p, offset = offset, sway = o.sway or 0 })
	return p
end

local function glow(parent: Instance, color: Color3, range: number, brightness: number)
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = range
	light.Brightness = brightness
	light.Parent = parent
end

local UP = CFrame.Angles(0, 0, math.pi / 2) -- ทรงกระบอกของ Roblox นอนตามแกน X
local BLACK = Color3.fromRGB(12, 12, 16)

local function eyes(view: View, y: number, z: number, gap: number, color: Color3)
	for _, side in { -1, 1 } do
		add(view, Vector3.new(0.28, 0.28, 0.28), CFrame.new(gap * side, y, z), color,
			{ shape = Enum.PartType.Ball, material = Enum.Material.Neon })
	end
end

function GhostView.new(kind: string): View
	local model = Instance.new("Model")
	model.Name = "Ghost"
	local view: View = { model = model, bits = {}, pos = Vector3.zero, dir = Vector3.new(0, 0, -1) }
	if kind == "krasue" then
		-- หัวลอย มีดวงไฟแดงไล่ตามเป็นหาง (ไม่มีเลือด)
		local head = add(view, Vector3.new(2.2, 2.2, 2.2), CFrame.new(0, 6, 0), Color3.fromRGB(214, 205, 190), { shape = Enum.PartType.Ball, material = Enum.Material.SmoothPlastic })
		glow(head, Color3.fromRGB(255, 50, 30), 26, 3)
		add(view, Vector3.new(2.5, 2.6, 1.6), CFrame.new(0, 6.1, 0.75), BLACK, { sway = 0.1 })
		add(view, Vector3.new(2.3, 2.6, 0.5), CFrame.new(0, 4.2, 1.2), BLACK, { sway = 0.35 })
		eyes(view, 6.15, -0.95, 0.42, Color3.fromRGB(255, 40, 20))
		for i = 1, 6 do
			local size = 1 - i * 0.1
			add(view, Vector3.new(size, size, size), CFrame.new(0, 5.1 - i * 0.55, 0.2 + i * 0.22), Color3.fromRGB(255, 70 - i * 6, 30),
				{ shape = Enum.PartType.Ball, material = Enum.Material.Neon, sway = i * 0.12, transparency = i * 0.08 })
		end
	elseif kind == "pret" then
		-- สูงเกือบชนเพดาน แขนยาว หัวเล็ก
		local skin = Color3.fromRGB(74, 70, 62)
		for _, side in { -1, 1 } do
			add(view, Vector3.new(0.7, 5.2, 0.7), CFrame.new(0.7 * side, 2.6, 0), skin)
			add(view, Vector3.new(0.5, 6.6, 0.5), CFrame.new(1.6 * side, 5.9, -0.3) * CFrame.Angles(0.08, 0, 0.07 * side), skin, { sway = 0.25 })
			add(view, Vector3.new(1, 1.2, 0.4), CFrame.new(1.8 * side, 2.3, -0.5), skin, { sway = 0.3 })
		end
		local body = add(view, Vector3.new(2.3, 4.4, 1.1), CFrame.new(0, 7.2, 0), skin)
		glow(body, Color3.fromRGB(110, 140, 90), 16, 1.2)
		for i = 0, 3 do
			add(view, Vector3.new(2.4, 0.15, 1.2), CFrame.new(0, 6 + i * 0.75, 0), Color3.fromRGB(48, 45, 40))
		end
		add(view, Vector3.new(0.5, 1.4, 0.5), CFrame.new(0, 9.9, -0.1), skin)
		add(view, Vector3.new(1.3, 1.5, 1.3), CFrame.new(0, 11, -0.2), skin)
		eyes(view, 11.1, -0.9, 0.3, Color3.fromRGB(255, 240, 160))
	else
		-- ครูเวรชุดขาว ผมยาวปิดหน้า
		local white = Color3.fromRGB(214, 218, 222)
		for i = 0, 4 do
			local w = 3 - i * 0.32
			add(view, Vector3.new(0.95, w, w), CFrame.new(0, 0.9 + i * 0.85, 0) * UP, white,
				{ shape = Enum.PartType.Cylinder, sway = (4 - i) * 0.05, transparency = if i == 0 then 0.45 else 0 })
		end
		local torso = add(view, Vector3.new(1.9, 1.7, 1), CFrame.new(0, 5.4, 0), white)
		glow(torso, Color3.fromRGB(170, 200, 255), 18, 1.4)
		for _, side in { -1, 1 } do
			add(view, Vector3.new(0.5, 0.5, 2.6), CFrame.new(1.15 * side, 5.5, -1.1), white, { sway = 0.12 })
			add(view, Vector3.new(0.42, 0.3, 0.8), CFrame.new(1.15 * side, 5.45, -2.7), Color3.fromRGB(200, 200, 190), { sway = 0.12 })
		end
		add(view, Vector3.new(1.4, 1.5, 1.3), CFrame.new(0, 7, 0), Color3.fromRGB(225, 222, 212), { material = Enum.Material.SmoothPlastic })
		add(view, Vector3.new(1.7, 1.1, 1.6), CFrame.new(0, 7.5, 0.05), BLACK)
		add(view, Vector3.new(1.7, 3.6, 0.35), CFrame.new(0, 6.1, 0.75), BLACK, { sway = 0.12 })
		for _, side in { -1, 1 } do
			add(view, Vector3.new(0.5, 2.7, 0.2), CFrame.new(0.55 * side, 6.4, -0.75), BLACK, { sway = 0.06 })
		end
		eyes(view, 7.05, -0.68, 0.18, Color3.fromRGB(235, 245, 255))
	end
	return view
end

function GhostView.place(view: View, pos: Vector3, dir: Vector3, t: number)
	view.pos, view.dir = pos, dir
	local base = CFrame.lookAt(pos, pos + dir) * CFrame.new(0, 0.3 + math.sin(t * 2.2) * 0.25, 0)
	for i, bit in view.bits do
		local s = bit.sway
		bit.part.CFrame = base * bit.offset * CFrame.new(math.sin(t * 3 + i * 0.6) * s, 0, math.cos(t * 2.3 + i * 0.6) * s)
	end
end

return GhostView
