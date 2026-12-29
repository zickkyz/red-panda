-- สร้างตัวโรงเรียนจากผังใน Layout (รันตอน build แล้วฝังลงไฟล์เกม จึงเห็นและแก้ใน Studio ได้เลย)
return function(env, Layout)
	local Instance, Vector3, CFrame, Color3, Enum, UDim2 = env.Instance, env.Vector3, env.CFrame, env.Color3, env.Enum, env.UDim2
	local V, C, RGB, M = Vector3.new, CFrame.new, Color3.fromRGB, Enum.Material
	local H = Layout.Height
	local rng = 7
	local function rand(a, b)
		rng = rng * 48271 % 2147483647
		return a + (b - a) * rng / 2147483647
	end

	local map = Instance.new("Folder")
	map.Name = "Map"
	local function folder(name)
		local f = Instance.new("Folder")
		f.Name = name
		f.Parent = map
		return f
	end
	local building, props, lamps, lockers, yard = folder("Building"), folder("Props"), folder("Lamps"), folder("Lockers"), folder("Yard")

	local function part(parent, name, size, cf, color, material, o)
		o = o or {}
		local p = Instance.new("Part")
		p.Name = name
		p.Anchored = true
		p.CanCollide = o.collide ~= false
		p.Size = size
		p.CFrame = cf
		p.Color = color
		p.Material = material or M.SmoothPlastic
		p.Transparency = o.transparency or 0
		if o.shape then
			p.Shape = o.shape
		end
		p.CastShadow = o.shadow ~= false
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Parent = parent
		return p
	end
	-- กล่องจากมุมถึงมุม
	local function box(parent, name, x0, x1, y0, y1, z0, z1, color, material, o)
		return part(parent, name, V(x1 - x0, y1 - y0, z1 - z0), C((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color, material, o)
	end
	local UP = CFrame.Angles(0, 0, math.pi / 2)
	local function cylinder(parent, name, radius, height, pos, color, material, o)
		o = o or {}
		o.shape = Enum.PartType.Cylinder
		return part(parent, name, V(height, radius * 2, radius * 2), C(pos) * UP, color, material, o)
	end
	local function sign(parent, text, size, cf, back, ink)
		local p = part(parent, "Sign", size, cf, back, M.Wood, { collide = false })
		for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
			local gui = Instance.new("SurfaceGui")
			gui.Face = face
			gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
			gui.PixelsPerStud = 40
			gui.LightInfluence = 0.6
			local label = Instance.new("TextLabel")
			label.Size = UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 1
			label.Text = text
			label.TextColor3 = ink
			label.TextScaled = true
			label.Font = Enum.Font.GothamBold
			label.Parent = gui
			gui.Parent = p
		end
		return p
	end

	local CREAM, TEAL, WOOD, DARK = RGB(188, 180, 156), RGB(72, 108, 104), RGB(98, 68, 44), RGB(52, 38, 30)
	local GREY, STEEL = RGB(98, 98, 94), RGB(104, 118, 124)

	-- กำแพง: ครีมด้านบน เขียวหม่นด้านล่าง แบบโรงเรียนไทยเก่า
	for _, w in Layout.Walls do
		box(building, "Wall", w.x0, w.x1, 0, H, w.z0, w.z1, CREAM, M.Plaster)
		box(building, "WallBand", w.x0 - 0.06, w.x1 + 0.06, 0, 4, w.z0 - 0.06, w.z1 + 0.06, TEAL, M.Plaster, { collide = false, shadow = false })
	end
	for _, gap in Layout.Gaps do
		local alongX = gap.normal.Z ~= 0
		local half, t = gap.width / 2, Layout.Thickness / 2
		local hx, hz = if alongX then half else t, if alongX then t else half
		box(building, "Lintel", gap.pos.X - hx, gap.pos.X + hx, Layout.DoorHeight, H, gap.pos.Z - hz, gap.pos.Z + hz, CREAM, M.Plaster)
		for _, side in { -1, 1 } do
			local at = gap.pos + (if alongX then V(side * (half - 0.2), 0, 0) else V(0, 0, side * (half - 0.2)))
			part(building, "Frame", if alongX then V(0.4, 9, 1.4) else V(1.4, 9, 0.4), C(at + V(0, 4.5, 0)), WOOD, M.Wood, { collide = false })
		end
	end
	-- พื้นและเพดาน (สนามกลางเปิดโล่ง)
	local slabs = { { -64, 64, -70, -20 }, { -64, 64, 20, 70 }, { -100, -64, -34, 34 }, { 64, 100, -34, 34 }, { -64, -50, -20, 20 }, { 50, 64, -20, 20 } }
	for _, s in slabs do
		box(building, "Floor", s[1], s[2], -0.8, 0.1, s[3], s[4], RGB(112, 100, 84), M.WoodPlanks)
		box(building, "Ceiling", s[1], s[2], H, H + 1, s[3], s[4], RGB(120, 116, 104), M.Concrete)
	end
	-- หน้าต่างด้านนอก
	local function window(x, z, alongX)
		part(building, "Window", if alongX then V(6, 4.5, 1.3) else V(1.3, 4.5, 6), C(x, 7, z), RGB(58, 78, 108), M.Glass, { collide = false, shadow = false })
		part(building, "WindowBar", if alongX then V(6.4, 0.3, 1.5) else V(1.5, 0.3, 6.4), C(x, 7, z), WOOD, M.Wood, { collide = false })
		part(building, "WindowBar", if alongX then V(0.3, 4.9, 1.5) else V(1.5, 4.9, 0.3), C(x, 7, z), WOOD, M.Wood, { collide = false })
	end
	for _, x in { -56, -40, -24, -8, 8, 24, 40, 56 } do
		window(x, -70, true)
		if math.abs(x) > 20 then
			window(x, 70, true)
		end
	end
	for _, z in { -25, -9, 9, 25 } do
		window(-100, z, false)
		window(100, z, false)
	end
	-- หลังคาจั่วเหนือโถง และชายคา
	box(building, "Eave", -66, 66, H + 1, H + 1.6, 68, 74, RGB(110, 48, 36), M.Slate)
	for i = 0, 7 do
		box(building, "Gable", -16 + i * 2, 16 - i * 2, H + 1.6 + i * 1.3, H + 2.9 + i * 1.3, 60, 74 - i * 0.2, RGB(118 - i * 3, 52, 38), M.Slate)
	end
	sign(building, "โรงเรียนบ้านหนองเงียบ", V(24, 3, 0.4), C(0, 11.4, 71), RGB(44, 70, 58), RGB(240, 226, 170))

	-- ป้ายชื่อห้อง เหนือประตูที่ติดทางเดิน
	for _, gap in Layout.Gaps do
		for _, side in { -1, 1 } do
			local room = Layout.roomAt(gap.pos + gap.normal * (3 * side))
			if room then
				local at = gap.pos - gap.normal * (0.75 * side) + V(0, 10.3, 0)
				sign(building, room.name, V(6.4, 1.3, 0.2), env.lookAt(at, at + gap.normal), RGB(40, 56, 50), RGB(238, 232, 210))
			end
		end
	end

	-- หลอดไฟ
	local function lamp(x, z, alongX, warm)
		local p = part(lamps, "Lamp", if alongX then V(5, 0.35, 0.7) else V(0.7, 0.35, 5), C(x, H - 0.3, z), warm or RGB(206, 226, 214), M.Neon, { collide = false, shadow = false })
		local light = Instance.new("PointLight")
		light.Color = warm or RGB(196, 222, 206)
		light.Range = 24
		light.Brightness = 0.75
		light.Parent = p
	end
	for _, side in { -1, 1 } do
		for _, x in { -48, -16, 16, 48 } do
			lamp(x, 27 * side, true)
		end
		lamp(57 * side, 0, false)
	end
	for i, room in Layout.Rooms do
		if i % 3 ~= 0 then -- บางห้องหลอดขาด
			lamp(room.center.X, room.center.Z, true)
		end
	end
	lamp(0, 52, true, RGB(255, 206, 140))

	-- ตู้ล็อกเกอร์
	for i, l in Layout.Lockers do
		local model = Instance.new("Model")
		model.Name = "Locker" .. i
		local cf = env.lookAt(l.pos, l.pos + l.face)
		part(model, "Body", V(4, 7.4, 2.2), cf * C(0, 3.8, 0.1), STEEL, M.Metal)
		part(model, "Door", V(3.6, 6.8, 0.2), cf * C(0, 3.9, -1.1), RGB(84, 104, 116), M.Metal, { collide = false })
		for k = 0, 3 do
			part(model, "Slit", V(2.2, 0.12, 0.1), cf * C(0, 5.6 + k * 0.35, -1.23), RGB(18, 20, 24), M.Metal, { collide = false, shadow = false })
		end
		part(model, "Handle", V(0.2, 0.9, 0.3), cf * C(1.3, 3.8, -1.3), RGB(180, 180, 170), M.Metal, { collide = false })
		model.Parent = lockers
	end

	-- เฟอร์นิเจอร์ -----------------------------------------------------------
	local function tableAt(pos, w, d, h, color)
		box(props, "TableTop", pos.X - w / 2, pos.X + w / 2, h - 0.35, h, pos.Z - d / 2, pos.Z + d / 2, color or WOOD, M.Wood)
		for _, sx in { -1, 1 } do
			for _, sz in { -1, 1 } do
				part(props, "Leg", V(0.35, h - 0.35, 0.35), C(pos.X + sx * (w / 2 - 0.3), (h - 0.35) / 2, pos.Z + sz * (d / 2 - 0.3)), DARK, M.Wood, { collide = false })
			end
		end
	end
	local function chair(x, z, tilt)
		local cf = C(x, 0, z) * CFrame.Angles(0, tilt or rand(-0.5, 0.5), 0)
		part(props, "Seat", V(1.6, 0.25, 1.6), cf * C(0, 1.8, 0), WOOD, M.Wood, { collide = false })
		part(props, "Back", V(1.6, 1.9, 0.2), cf * C(0, 2.9, 0.75), WOOD, M.Wood, { collide = false })
		part(props, "ChairLegs", V(1.3, 1.7, 1.3), cf * C(0, 0.85, 0), DARK, M.Wood, { collide = false, transparency = 0.15 })
	end
	-- โต๊ะรองใต้จุดวางของทุกจุด
	for _, spot in Layout.Spots do
		tableAt(spot.pos, 4, 3, 2.7, RGB(120, 84, 54))
	end
	local function row(cx, cz, nx, nz, dx, dz, each)
		for i = 0, nx - 1 do
			for j = 0, nz - 1 do
				each(cx + (i - (nx - 1) / 2) * dx, cz + (j - (nz - 1) / 2) * dz)
			end
		end
	end
	local room = {}
	for _, r in Layout.Rooms do
		room[r.id] = r.center
	end

	-- ป.4/1: โต๊ะเรียนเรียงแถว กระดานดำ
	row(room.class.X, room.class.Z, 3, 2, 6, 7, function(x, z)
		tableAt(V(x, 0, z), 3, 2, 2.6)
		chair(x + rand(-0.4, 0.4), z + 2)
	end)
	part(props, "Blackboard", V(0.3, 5, 12), C(-63.2, 6.6, -52), RGB(28, 52, 44), M.Slate, { collide = false })
	do
		local at = V(-62.9, 6.6, -52)
		sign(props, "ห้ามอยู่หลังหกโมงเย็น", V(10, 1.8, 0.1), env.lookAt(at, at + V(1, 0, 0)), RGB(28, 52, 44), RGB(230, 230, 220))
	end
	-- วิทยาศาสตร์: โต๊ะแล็บ ขวดเรืองแสง
	row(room.science.X, room.science.Z, 2, 1, 11, 0, function(x, z)
		tableAt(V(x, 0, z), 4, 12, 3.2, GREY)
		for k = -2, 2 do
			cylinder(props, "Flask", 0.35, 1.1, V(x + rand(-1, 1), 3.75, z + k * 2.2), ({ RGB(90, 230, 150), RGB(110, 170, 255), RGB(230, 120, 220) })[(k + 2) % 3 + 1], M.Glass, { collide = false, transparency = 0.25 })
		end
	end)
	-- ดนตรีไทย: ฆ้องวง ระนาด กลองทัด
	for i = 0, 11 do
		local a = i / 12 * math.pi * 1.6 + 0.6
		cylinder(props, "Gong", 0.7, 0.5, room.music + V(math.cos(a) * 4 - 4, 1.9, math.sin(a) * 4), RGB(190, 146, 58), M.Metal, { collide = false })
	end
	for i = 0, 13 do
		part(props, "Ranat", V(0.55, 0.2, 2.6 - i * 0.08), C(room.music + V(3 + i * 0.65, 2.2 + math.abs(i - 6.5) * 0.09, 3)), RGB(132, 72, 40), M.Wood, { collide = false })
	end
	part(props, "RanatBase", V(9.4, 1.5, 1.6), C(room.music + V(7.2, 1.1, 3)), RGB(150, 40, 34), M.Wood)
	for _, x in { 3, 7.5 } do
		cylinder(props, "Drum", 1.7, 3.4, room.music + V(x, 1.8, -5), RGB(140, 34, 30), M.Wood)
		cylinder(props, "DrumSkin", 1.6, 0.1, room.music + V(x, 3.55, -5), RGB(226, 212, 182), M.Fabric, { collide = false })
	end
	-- ห้องน้ำ: ฉากกั้น อ่างล้างหน้า กระจก
	for i = 0, 4 do
		box(props, "Stall", 40 + i * 4, 40.3 + i * 4, 0, 7.5, -60, -53, RGB(126, 146, 140), M.Plastic)
	end
	box(props, "Sink", 41, 55, 2.6, 3.2, -45.4, -43.6, RGB(200, 204, 200), M.Marble)
	box(props, "SinkBase", 42, 54, 0, 2.6, -44.8, -44.2, GREY, M.Concrete)
	-- ห้องสมุด: ชั้นหนังสือ
	for _, z in { -24, -17, -10 } do
		box(props, "Shelf", -89, -75, 0.1, 8, z - 0.7, z + 0.7, WOOD, M.Wood)
		for level = 0, 2 do
			local x = -88.6
			while x < -76 do
				local w = rand(0.5, 1.3)
				box(props, "Book", x, x + w - 0.08, 1 + level * 2.4, 2.3 + level * 2.4 + rand(0, 0.4), z - 0.95, z + 0.95,
					({ RGB(120, 44, 40), RGB(44, 70, 104), RGB(60, 92, 60), RGB(150, 120, 60), RGB(80, 56, 90) })[math.floor(rand(1, 5.99))], M.Fabric, { collide = false, shadow = false })
				x += w + (if rand(0, 1) < 0.18 then 1.4 else 0)
			end
		end
	end
	-- ห้องพยาบาล: เตียง ม่าน (กลางห้องว่างไว้ให้ผู้เล่นตื่น)
	for _, x in { -90, -74 } do
		box(props, "Bed", x - 2, x + 2, 1.4, 2.2, 21, 29, RGB(206, 208, 200), M.Fabric)
		box(props, "Pillow", x - 1.2, x + 1.2, 2.2, 2.7, 27, 28.6, RGB(230, 230, 224), M.Fabric, { collide = false })
		box(props, "BedFrame", x - 2.1, x + 2.1, 0.1, 1.4, 21, 29, STEEL, M.Metal, { transparency = 0.1 })
		box(props, "Curtain", x + 2.8, x + 2.95, 0.6, 8, 20, 30, RGB(120, 160, 150), M.Fabric, { collide = false })
	end
	-- โรงอาหาร: โต๊ะยาวกับม้านั่ง
	for _, x in { 75, 82, 89 } do
		box(props, "LongTable", x - 1.3, x + 1.3, 2.5, 2.9, -24, -10, RGB(142, 146, 146), M.Metal)
		box(props, "LongLeg", x - 0.2, x + 0.2, 0.1, 2.5, -22, -12, STEEL, M.Metal)
		for _, side in { -1, 1 } do
			box(props, "Bench", x + side * 2.3 - 0.5, x + side * 2.3 + 0.5, 1.4, 1.7, -23, -11, WOOD, M.Wood, { collide = false })
		end
	end
	-- ห้องครูใหญ่: โต๊ะทำงาน พรม นาฬิกาตาย
	box(props, "Rug", 75, 89, 0.1, 0.18, 10, 24, RGB(110, 34, 34), M.Fabric, { collide = false })
	tableAt(V(84, 0, 17), 4, 9, 3.2, DARK)
	chair(88, 17, -math.pi / 2)
	part(props, "Clock", V(3, 9, 1.6), C(76, 4.6, 1.6), DARK, M.Wood)
	part(props, "ClockFace", V(0.15, 2, 2), C(76, 7.4, 2.45) * CFrame.Angles(0, math.pi / 2, 0), RGB(226, 216, 184), M.SmoothPlastic, { shape = Enum.PartType.Cylinder, collide = false })
	-- คอมพิวเตอร์: จอเก่า บางจอยังติด
	row(room.computer.X, room.computer.Z, 5, 2, 7, 9, function(x, z)
		tableAt(V(x, 0, z), 4, 2.4, 2.7, GREY)
		part(props, "Monitor", V(2.2, 1.9, 1.8), C(x, 3.7, z), RGB(170, 164, 142), M.Plastic, { collide = false })
		local on = rand(0, 1) < 0.3
		part(props, "Screen", V(1.8, 1.4, 0.1), C(x, 3.75, z + 0.93), if on then RGB(70, 130, 220) else RGB(16, 20, 24), if on then M.Neon else M.Glass, { collide = false, shadow = false })
		chair(x, z + 2.6)
	end)
	-- นาฏศิลป์: กระจกยาว หุ่นใส่ชฎา
	for _, x in { 28, 50 } do
		part(props, "Mirror", V(14, 8, 0.2), C(x, 5, 69.3), RGB(150, 170, 184), M.Glass, { collide = false })
	end
	for i, x in { 28, 39, 50 } do
		local z = 50 + (i % 2) * 3
		cylinder(props, "Stand", 0.9, 0.3, V(x, 0.25, z), DARK, M.Wood)
		cylinder(props, "Skirt", 1.1, 2.6, V(x, 1.8, z), ({ RGB(150, 30, 60), RGB(30, 90, 80), RGB(80, 40, 120) })[i], M.Fabric)
		part(props, "Body", V(1.7, 2, 1), C(x, 4.1, z), RGB(196, 152, 60), M.Fabric)
		part(props, "Head", V(1.2, 1.2, 1.2), C(x, 5.8, z), RGB(220, 210, 194), M.SmoothPlastic, { shape = Enum.PartType.Ball })
		for k = 0, 4 do
			cylinder(props, "Chada", 0.62 - k * 0.12, 0.45, V(x, 6.5 + k * 0.42, z), RGB(224, 178, 70), M.Metal, { collide = false })
		end
	end
	-- โถง: ตู้รางวัล ป้ายประกาศ
	box(props, "Trophies", -13.4, -11.6, 0.1, 6, 44, 60, DARK, M.Wood)
	for i = 0, 5 do
		cylinder(props, "Cup", 0.4, 1.2, V(-12.4, 6.6, 46 + i * 2.4), RGB(206, 166, 70), M.Metal, { collide = false })
	end

	-- สนามกลาง: ต้นโพธิ์ผูกผ้าสามสี กับศาล
	box(yard, "Courtyard", -50, 50, -0.8, 0.1, -20, 20, RGB(56, 66, 44), M.Grass)
	cylinder(yard, "TreeBase", 7, 1, V(-22, 0.5, 0), GREY, M.Cobblestone)
	cylinder(yard, "Trunk", 2.6, 16, V(-22, 8, 0), RGB(74, 58, 44), M.Wood)
	for i, c in { RGB(230, 70, 90), RGB(240, 200, 70), RGB(70, 170, 110) } do
		cylinder(yard, "Sash", 2.75, 0.8, V(-22, 3 + i * 0.85, 0), c, M.Fabric, { collide = false })
	end
	for i = 0, 8 do
		local a, r = i * 2.4, if i == 0 then 0 else rand(4, 8)
		local s = rand(8, 13)
		part(yard, "Leaves", V(s, s * 0.7, s), C(-22 + math.cos(a) * r, 18 + rand(-2, 4), math.sin(a) * r) * CFrame.Angles(0, a, 0), RGB(34 + i * 2, 56 + i * 3, 36), M.Grass, { shape = Enum.PartType.Ball, collide = false })
	end
	cylinder(yard, "ShrinePole", 0.6, 4, V(24, 2, 0), RGB(200, 190, 170), M.Marble)
	box(yard, "ShrineFloor", 21, 27, 4, 4.5, -3, 3, RGB(200, 60, 50), M.Wood)
	box(yard, "ShrineRoom", 22.4, 25.6, 4.5, 7, -1.6, 1.6, RGB(226, 190, 90), M.Wood)
	for i = 0, 4 do
		box(yard, "ShrineRoof", 21.6 + i * 0.5, 26.4 - i * 0.5, 7 + i * 0.5, 7.5 + i * 0.5, -2.4 + i * 0.4, 2.4 - i * 0.4, RGB(176, 48, 40), M.Slate)
	end
	for _, z in { -2.3, 2.3 } do
		local candle = cylinder(yard, "Candle", 0.18, 0.8, V(22, 4.9, z), RGB(255, 190, 90), M.Neon, { collide = false })
		local light = Instance.new("PointLight")
		light.Color = RGB(255, 160, 70)
		light.Range = 14
		light.Brightness = 1.2
		light.Parent = candle
	end

	-- ลานหน้าโรงเรียน (ล็อบบี้)
	box(yard, "Ground", -190, 190, -3, -0.05, -150, 210, RGB(48, 58, 40), M.Grass)
	box(yard, "Path", -7, 7, -0.05, 0.08, 74, 176, RGB(104, 98, 88), M.Concrete)
	box(yard, "Step", -12, 12, -0.05, 0.1, 70, 78, GREY, M.Concrete)
	cylinder(yard, "FlagPole", 0.3, 28, V(26, 14, 110), RGB(190, 190, 186), M.Metal)
	for i, c in { RGB(170, 40, 46), RGB(220, 220, 220), RGB(44, 48, 104), RGB(220, 220, 220), RGB(170, 40, 46) } do
		local y0 = ({ 24.9, 24, 22.2, 21.3, 20.4 })[i]
		box(yard, "Flag", 26.3, 34, y0, y0 + (if i == 3 then 1.8 else 0.9), 109.95, 110.05, c, M.Fabric, { collide = false })
	end
	for _, side in { -1, 1 } do
		box(yard, "GatePost", side * 11 - 1.5, side * 11 + 1.5, 0, 14, 171, 174, CREAM, M.Concrete)
		for i = 0, 8 do
			local x = side * (18 + i * 10)
			box(yard, "Fence", x - 4.7, x + 4.7, 0, 5, 172, 173, TEAL, M.Concrete)
		end
		-- เสาไฟหน้าโรงเรียน
		for _, z in { 92, 132 } do
			cylinder(yard, "LampPost", 0.35, 12, V(side * 13, 6, z), DARK, M.Metal)
			local bulb = part(yard, "Bulb", V(1.6, 1.6, 1.6), C(side * 13, 12.6, z), RGB(255, 208, 140), M.Neon, { shape = Enum.PartType.Ball, collide = false })
			local light = Instance.new("PointLight")
			light.Color = RGB(255, 196, 120)
			light.Range = 34
			light.Brightness = 1.4
			light.Parent = bulb
		end
	end
	sign(yard, "โรงเรียนบ้านหนองเงียบ", V(26, 3.4, 0.6), C(0, 13.4, 172.5), RGB(44, 70, 58), RGB(240, 226, 170))
	for i = 1, 26 do
		local side = if i % 2 == 0 then 1 else -1
		local x, z = side * rand(38, 130), rand(84, 168)
		local h = rand(12, 22)
		cylinder(yard, "TreeTrunk", 0.9, h, V(x, h / 2, z), RGB(60, 48, 38), M.Wood)
		for k = 0, 2 do
			local s = rand(7, 11) - k * 1.6
			part(yard, "TreeLeaves", V(s, s * 0.8, s), C(x + rand(-1.5, 1.5), h + k * 3, z + rand(-1.5, 1.5)), RGB(28, 46 + k * 5, 32), M.Grass, { shape = Enum.PartType.Ball, collide = false })
		end
	end
	-- กำแพงล่องหนกันเดินออกนอกฉาก
	for _, w in { { -140, 140, 176, 178 }, { -140, -138, 60, 178 }, { 138, 140, 60, 178 }, { -140, -100, 60, 62 }, { 100, 140, 60, 62 }, { -100, -64, 60, 62 }, { 64, 100, 60, 62 } } do
		box(yard, "Bounds", w[1], w[2], 0, 40, w[3], w[4], GREY, M.SmoothPlastic, { transparency = 1, shadow = false })
	end

	-- ประตูทางออก (เซิร์ฟเวอร์เลื่อนขึ้นเมื่อเก็บยันต์ครบ)
	local door = box(map, "ExitDoor", -4, 4, 0.1, 9, 69.6, 70.4, RGB(122, 46, 34), M.Metal)
	local at = Instance.new("SpawnLocation")
	at.Name = "Spawn"
	at.Anchored = true
	at.Neutral = true
	at.Size = V(12, 0.4, 12)
	at.CFrame = C(Layout.LobbySpawn.X, 0.1, Layout.LobbySpawn.Z)
	at.Color = RGB(104, 98, 88)
	at.Material = M.Concrete
	at.TopSurface = Enum.SurfaceType.Smooth
	at.Parent = map
	return map, door
end
