-- หน้าจอผู้เล่น: สร้างครั้งเดียวแล้วอัปเดตค่า

local Players = game:GetService("Players")

local UiArt = require(script.Parent:WaitForChild("UiArt"))

local Hud = {}

local GOLD = Color3.fromRGB(255, 208, 96)
local INK = Color3.fromRGB(16, 18, 26)
local PAPER = Color3.fromRGB(238, 234, 222)
local RED = Color3.fromRGB(226, 62, 58)

local function make(class: string, props: { [string]: any }, children: { Instance }?): any
	local instance = Instance.new(class) :: any
	if instance:IsA("GuiObject") then
		instance.BorderSizePixel = 0
	end
	for key, value in props do
		if key ~= "Parent" then
			instance[key] = value
		end
	end
	for _, child in children or {} do
		child.Parent = instance
	end
	instance.Parent = props.Parent
	return instance
end

local function corner(radius: number): Instance
	return make("UICorner", { CornerRadius = UDim.new(0, radius) })
end

local function label(props: { [string]: any }): any
	local base = {
		BackgroundTransparency = 1, Font = Enum.Font.GothamBold, TextColor3 = PAPER,
		TextStrokeTransparency = 0.6, TextWrapped = true,
	} :: { [string]: any }
	for key, value in props do
		base[key] = value
	end
	return make("TextLabel", base)
end

-- ข้อความอยู่ใน Caption แยกจากปุ่ม จะได้วางภาพไว้ใต้ตัวอักษรได้
local function button(props: { [string]: any }, radius: number): any
	local base = {
		Text = "", BackgroundColor3 = INK, BackgroundTransparency = 0.2, AutoButtonColor = true,
	} :: { [string]: any }
	local text, size = props.Text, props.TextSize
	for key, value in props do
		if key ~= "Text" and key ~= "TextSize" then
			base[key] = value
		end
	end
	return make("TextButton", base, {
		corner(radius),
		label({ Name = "Caption", Text = text, TextSize = size, Size = UDim2.fromScale(1, 1), ZIndex = 3 }),
	})
end

local function picture(parent: Instance, sprite: string, props: { [string]: any }): any
	local base = { Name = sprite, Parent = parent, BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1) } :: { [string]: any }
	for key, value in props do
		base[key] = value
	end
	local image = make("ImageLabel", base)
	UiArt.apply(image, sprite)
	return image
end

local function bar(parent: Instance, y: number, name: string, color: Color3)
	local title = label({ Parent = parent, Text = name, TextSize = 15, TextXAlignment = Enum.TextXAlignment.Right,
		Position = UDim2.fromOffset(0, y), Size = UDim2.fromOffset(74, 18) })
	local back = make("Frame", { Parent = parent, BackgroundColor3 = INK, BackgroundTransparency = 0.35,
		Position = UDim2.fromOffset(82, y + 3), Size = UDim2.fromOffset(200, 12) }, { corner(6) })
	local fill = make("Frame", { Parent = back, BackgroundColor3 = color, Size = UDim2.fromScale(1, 1) }, { corner(6) })
	return fill, back, title
end

function Hud.new(touch: boolean, act: (string) -> ())
	local gui = make("ScreenGui", { Name = "Hud", ResetOnSpawn = false, DisplayOrder = 5,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	-- ขอบจอมืด/แดง และจอดำ อยู่คนละชั้นเพื่อคลุมเต็มจอรวมแถบบน
	local cover = make("ScreenGui", { Name = "Cover", ResetOnSpawn = false, DisplayOrder = 1, IgnoreGuiInset = true })
	local edges = {}
	for _, e in {
		{ UDim2.fromScale(0, 0), UDim2.fromScale(1, 0.35), 90 }, { UDim2.fromScale(0, 0.65), UDim2.fromScale(1, 0.35), -90 },
		{ UDim2.fromScale(0, 0), UDim2.fromScale(0.25, 1), 0 }, { UDim2.fromScale(0.75, 0), UDim2.fromScale(0.25, 1), 180 },
	} do
		local frame = make("Frame", { Parent = cover, Position = e[1], Size = e[2], BackgroundColor3 = Color3.fromRGB(120, 0, 0), BackgroundTransparency = 1 }, {
			make("UIGradient", { Rotation = e[3], Transparency = NumberSequence.new(0, 1) }),
		})
		table.insert(edges, frame)
	end
	local black = make("Frame", { Parent = cover, Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 1, ZIndex = 5 })
	-- ช่องมองจากในตู้
	local slits = make("Frame", { Name = "Slits", Parent = cover, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false, ZIndex = 4 })
	for i = 0, 5 do
		make("Frame", { Parent = slits, BackgroundColor3 = Color3.fromRGB(8, 9, 12), Position = UDim2.fromScale(0, i * 0.18 - 0.01), Size = UDim2.fromScale(1, 0.115), ZIndex = 4 })
	end

	local top = make("Frame", { Name = "Top", Parent = gui, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 6),
		Size = UDim2.fromOffset(330, 58), BackgroundColor3 = INK, BackgroundTransparency = 0.3 }, { corner(10) })
	local goal = label({ Parent = top, TextSize = 19, TextColor3 = GOLD, Position = UDim2.fromOffset(8, 5), Size = UDim2.new(1, -16, 0, 26), ZIndex = 3 })
	local sub = label({ Parent = top, TextSize = 14, Font = Enum.Font.Gotham, Position = UDim2.fromOffset(8, 31), Size = UDim2.new(1, -16, 0, 20), ZIndex = 3 })

	local banner = label({ Name = "Banner", Parent = gui, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 72),
		Size = UDim2.new(0.8, 0, 0, 52), TextSize = 20, RichText = true, TextStrokeTransparency = 0.2, Visible = false })
	local message = label({ Name = "Message", Parent = gui, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.4),
		Size = UDim2.new(0.85, 0, 0, 90), TextSize = 30, RichText = true, TextStrokeTransparency = 0.1, Visible = false })

	local vitals = make("Frame", { Name = "Vitals", Parent = gui, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -8),
		Size = UDim2.fromOffset(290, 76), BackgroundTransparency = 1 })
	local hearts = label({ Parent = vitals, TextSize = 24, TextColor3 = RED, Position = UDim2.fromOffset(82, 0), Size = UDim2.fromOffset(200, 28) })
	local stamina, staminaBack, staminaTitle = bar(vitals, 30, "แรง", Color3.fromRGB(110, 200, 255))
	local battery, batteryBack, batteryTitle = bar(vitals, 52, "ไฟฉาย", GOLD)

	-- หน้าล็อบบี้
	local lobby = make("Frame", { Name = "Lobby", Parent = gui, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -12),
		Size = UDim2.fromOffset(360, 178), BackgroundColor3 = INK, BackgroundTransparency = 0.15 }, { corner(14) })
	local rank = label({ Parent = lobby, TextSize = 16, TextColor3 = GOLD, Position = UDim2.fromOffset(12, 8), Size = UDim2.new(1, -24, 0, 22), ZIndex = 3 })
	local help = label({ Parent = lobby, ZIndex = 3, TextSize = 14, Font = Enum.Font.Gotham, Position = UDim2.fromOffset(12, 30), Size = UDim2.new(1, -24, 0, 66),
		Text = if touch then "หายันต์ให้ครบ แล้วหนีออกประตูหน้า\nได้ยินเสียงหัวใจ = ผีอยู่ใกล้ ซ่อนในตู้ได้\nอย่าวิ่งถ้าไม่จำเป็น ผีได้ยิน"
			else "หายันต์ให้ครบ แล้วหนีออกประตูหน้า ซ่อนในตู้ได้\nShift วิ่ง (ผีได้ยิน)   F ไฟฉาย   E เก็บของ/ซ่อน\nได้ยินเสียงหัวใจ = ผีอยู่ใกล้" })
	local join = button({ Name = "Join", Parent = lobby, Text = "เข้าโรงเรียน", TextSize = 22, BackgroundColor3 = Color3.fromRGB(176, 44, 40),
		BackgroundTransparency = 0, Position = UDim2.fromOffset(12, 104), Size = UDim2.new(1, -24, 0, 62), ZIndex = 3 }, 10)
	join.Activated:Connect(function()
		act("join")
	end)
	local spectate = button({ Name = "Spectate", Parent = gui, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -200),
		Size = UDim2.fromOffset(220, 44), Text = "ดูเพื่อนที่ยังอยู่ข้างใน", TextSize = 16, Visible = false }, 10)
	spectate.Activated:Connect(function()
		act("spectate")
	end)

	local unhide = button({ Name = "Unhide", Parent = gui, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.62),
		Size = UDim2.fromOffset(200, 50), Text = if touch then "ออกจากตู้" else "[E] ออกจากตู้", TextSize = 19, Visible = false }, 10)
	unhide.Activated:Connect(function()
		act("unhide")
	end)

	-- ปุ่มมือถือ วางเลี่ยงปุ่มกระโดด
	local pad = make("Frame", { Name = "Pad", Parent = gui, AnchorPoint = Vector2.new(1, 1), Position = UDim2.fromScale(1, 1),
		Size = UDim2.fromOffset(200, 200), BackgroundTransparency = 1, Visible = false })
	local run = button({ Name = "Run", Parent = pad, Text = "วิ่ง", TextSize = 18, Position = UDim2.fromOffset(24, 110), Size = UDim2.fromOffset(70, 70) }, 35)
	local lamp = button({ Name = "Lamp", Parent = pad, Text = "ไฟฉาย", TextSize = 15, Position = UDim2.fromOffset(112, 30), Size = UDim2.fromOffset(64, 64) }, 32)
	run.Activated:Connect(function()
		act("sprint")
	end)
	lamp.Activated:Connect(function()
		act("light")
	end)

	cover.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	gui.Parent = Players.LocalPlayer.PlayerGui

	local self = {}
	local bannerToken, messageToken = 0, 0
	local joinArt: any, runArt: any, logoArt: any = nil, nil, nil
	local heartArt: { any } = {}
	local maxHearts = 0

	-- เปลี่ยนหน้าจอแบบเรียบเป็นภาพจาก Blender เรียกเมื่อภาพโหลดสำเร็จแล้วเท่านั้น
	function self.skin()
		top.BackgroundTransparency = 1
		top.Size = UDim2.fromOffset(350, 70)
		picture(top, "plaque", {})
		picture(top, "talisman", { Position = UDim2.fromOffset(10, 9), Size = UDim2.fromOffset(48, 52), ZIndex = 2 })
		goal.Position, goal.Size = UDim2.fromOffset(58, 10), UDim2.new(1, -76, 0, 26)
		sub.Position, sub.Size = UDim2.fromOffset(58, 36), UDim2.new(1, -76, 0, 20)
		banner.Position = UDim2.new(0.5, 0, 0, 82)

		lobby.BackgroundTransparency = 1
		lobby.Size = UDim2.fromOffset(390, 206)
		picture(lobby, "panel", {})
		rank.Position = UDim2.fromOffset(24, 22)
		rank.Size = UDim2.new(1, -48, 0, 22)
		help.Position = UDim2.fromOffset(24, 45)
		help.Size = UDim2.new(1, -48, 0, 62)
		join.Position = UDim2.fromOffset(28, 112)
		join.Size = UDim2.new(1, -56, 0, 68)
		local logo = if touch then Vector2.new(200, 80) else Vector2.new(350, 140)
		logoArt = picture(lobby, "logo", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 0, 2), Size = UDim2.fromOffset(logo.X, logo.Y) })

		for _, b in { join, spectate, unhide } do
			b.BackgroundTransparency = 1
			local art = picture(b, "button", {})
			if b == join then
				joinArt = art
			end
		end
		for b, sprite in { [run] = "stamina", [lamp] = "flashlight" } do
			b.BackgroundTransparency = 1
			b.Caption.Visible = false
			local art = picture(b, "round", {})
			picture(b, sprite, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.72, 0.72), ZIndex = 2 })
			if b == run then
				runArt = art
			end
		end

		hearts.Visible = false
		for i = 1, 3 do
			heartArt[i] = picture(vitals, "heart", { Position = UDim2.fromOffset(82 + (i - 1) * 36, -8), Size = UDim2.fromOffset(34, 34), Visible = false })
		end
		for back, sprite in { [staminaBack] = "stamina", [batteryBack] = "flashlight" } do
			back.BackgroundTransparency = 0.2
			picture(back, "bar", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.new(1, 14, 1, 11), ZIndex = 2 })
			picture(back, sprite, { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(0, -10, 0.5, 0), Size = UDim2.fromOffset(24, 24) })
		end
		staminaTitle.Visible = false
		batteryTitle.Visible = false
	end

	function self.show(item: any, text: string, seconds: number, color: Color3?)
		local isBanner = item == "banner"
		local target = if isBanner then banner else message
		local token
		if isBanner then
			bannerToken += 1
			token = bannerToken
		else
			messageToken += 1
			token = messageToken
		end
		target.Text = text
		target.TextColor3 = color or PAPER
		target.Visible = true
		task.delay(seconds, function()
			if token == (if isBanner then bannerToken else messageToken) then
				target.Visible = false
			end
		end)
	end

	function self.update(v: any)
		goal.Text = v.goal
		if logoArt then
			-- จอมือถือเตี้ย โชว์โลโก้หรือป้ายสถานะทีละอย่าง
			top.Visible = not v.idle
			logoArt.Visible = v.idle or not touch
		end
		sub.Text = v.sub
		vitals.Visible = v.inside
		pad.Visible = v.inside and touch and not v.hidden
		lobby.Visible = v.lobby
		spectate.Visible = v.canSpectate
		unhide.Visible = v.hidden
		slits.Visible = v.hidden
		rank.Text = v.rank
		join.Caption.Text = v.joinText
		join.Active = v.canJoin
		join.AutoButtonColor = v.canJoin
		if joinArt then
			joinArt.ImageColor3 = if v.canJoin then Color3.new(1, 1, 1) else Color3.fromRGB(120, 122, 134)
		else
			join.BackgroundColor3 = if v.canJoin then Color3.fromRGB(176, 44, 40) else Color3.fromRGB(70, 72, 84)
		end
		hearts.Text = string.rep("♥ ", v.hearts)
		-- หัวใจที่เสียไปแสดงเป็นดวงแตก
		maxHearts = if v.inside then math.max(maxHearts, v.hearts) else 0
		for i, icon in heartArt do
			icon.Visible = i <= maxHearts
			UiArt.apply(icon, if i <= v.hearts then "heart" else "heartEmpty")
		end
		stamina.Size = UDim2.fromScale(math.clamp(v.stamina / 100, 0, 1), 1)
		battery.Size = UDim2.fromScale(math.clamp(v.battery / 100, 0, 1), 1)
		if runArt then
			runArt.ImageColor3 = if v.sprint then Color3.fromRGB(120, 200, 255) else Color3.new(1, 1, 1)
		else
			run.BackgroundColor3 = if v.sprint then Color3.fromRGB(60, 130, 190) else INK
		end
	end

	function self.danger(amount: number)
		for _, edge in edges do
			edge.BackgroundTransparency = 1 - math.clamp(amount, 0, 1) * 0.75
		end
	end

	function self.dark(amount: number)
		black.BackgroundTransparency = 1 - amount
	end

	return self
end

return Hud
