-- หน้าจอผู้เล่น: สร้างครั้งเดียวแล้วอัปเดตค่า

local Players = game:GetService("Players")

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

local function button(props: { [string]: any }, radius: number): any
	local base = {
		Font = Enum.Font.GothamBold, TextColor3 = PAPER, BackgroundColor3 = INK,
		BackgroundTransparency = 0.2, AutoButtonColor = true,
	} :: { [string]: any }
	for key, value in props do
		base[key] = value
	end
	return make("TextButton", base, { corner(radius) })
end

local function bar(parent: Instance, y: number, name: string, color: Color3)
	label({ Parent = parent, Text = name, TextSize = 15, TextXAlignment = Enum.TextXAlignment.Right,
		Position = UDim2.fromOffset(0, y), Size = UDim2.fromOffset(74, 18) })
	local back = make("Frame", { Parent = parent, BackgroundColor3 = INK, BackgroundTransparency = 0.35,
		Position = UDim2.fromOffset(82, y + 3), Size = UDim2.fromOffset(200, 12) }, { corner(6) })
	return make("Frame", { Parent = back, BackgroundColor3 = color, Size = UDim2.fromScale(1, 1) }, { corner(6) })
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
	local goal = label({ Parent = top, TextSize = 19, TextColor3 = GOLD, Position = UDim2.fromOffset(8, 5), Size = UDim2.new(1, -16, 0, 26) })
	local sub = label({ Parent = top, TextSize = 14, Font = Enum.Font.Gotham, Position = UDim2.fromOffset(8, 31), Size = UDim2.new(1, -16, 0, 20) })

	local banner = label({ Name = "Banner", Parent = gui, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 72),
		Size = UDim2.new(0.8, 0, 0, 52), TextSize = 20, RichText = true, TextStrokeTransparency = 0.2, Visible = false })
	local message = label({ Name = "Message", Parent = gui, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.4),
		Size = UDim2.new(0.85, 0, 0, 90), TextSize = 30, RichText = true, TextStrokeTransparency = 0.1, Visible = false })

	local vitals = make("Frame", { Name = "Vitals", Parent = gui, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -8),
		Size = UDim2.fromOffset(290, 76), BackgroundTransparency = 1 })
	local hearts = label({ Parent = vitals, TextSize = 24, TextColor3 = RED, Position = UDim2.fromOffset(82, 0), Size = UDim2.fromOffset(200, 28) })
	local stamina = bar(vitals, 30, "แรง", Color3.fromRGB(110, 200, 255))
	local battery = bar(vitals, 52, "ไฟฉาย", GOLD)

	-- หน้าล็อบบี้
	local lobby = make("Frame", { Name = "Lobby", Parent = gui, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -12),
		Size = UDim2.fromOffset(360, 178), BackgroundColor3 = INK, BackgroundTransparency = 0.15 }, { corner(14) })
	local rank = label({ Parent = lobby, TextSize = 16, TextColor3 = GOLD, Position = UDim2.fromOffset(12, 8), Size = UDim2.new(1, -24, 0, 22) })
	label({ Parent = lobby, TextSize = 14, Font = Enum.Font.Gotham, Position = UDim2.fromOffset(12, 30), Size = UDim2.new(1, -24, 0, 66),
		Text = if touch then "หายันต์ให้ครบ แล้วหนีออกประตูหน้า\nได้ยินเสียงหัวใจ = ผีอยู่ใกล้ ซ่อนในตู้ได้\nอย่าวิ่งถ้าไม่จำเป็น ผีได้ยิน"
			else "หายันต์ให้ครบ แล้วหนีออกประตูหน้า ซ่อนในตู้ได้\nShift วิ่ง (ผีได้ยิน)   F ไฟฉาย   E เก็บของ/ซ่อน\nได้ยินเสียงหัวใจ = ผีอยู่ใกล้" })
	local join = button({ Name = "Join", Parent = lobby, Text = "เข้าโรงเรียน", TextSize = 22, BackgroundColor3 = Color3.fromRGB(176, 44, 40),
		BackgroundTransparency = 0, Position = UDim2.fromOffset(12, 104), Size = UDim2.new(1, -24, 0, 62) }, 10)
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
		sub.Text = v.sub
		vitals.Visible = v.inside
		pad.Visible = v.inside and touch and not v.hidden
		lobby.Visible = v.lobby
		spectate.Visible = v.canSpectate
		unhide.Visible = v.hidden
		slits.Visible = v.hidden
		rank.Text = v.rank
		join.Text = v.joinText
		join.Active = v.canJoin
		join.AutoButtonColor = v.canJoin
		join.BackgroundColor3 = if v.canJoin then Color3.fromRGB(176, 44, 40) else Color3.fromRGB(70, 72, 84)
		hearts.Text = string.rep("♥ ", v.hearts)
		stamina.Size = UDim2.fromScale(math.clamp(v.stamina / 100, 0, 1), 1)
		battery.Size = UDim2.fromScale(math.clamp(v.battery / 100, 0, 1), 1)
		run.BackgroundColor3 = if v.sprint then Color3.fromRGB(60, 130, 190) else INK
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
