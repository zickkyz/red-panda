-- ฝั่งผู้เล่น: กล้อง ไฟฉาย เสียง ปุ่ม และบรรยากาศ

local ContentProvider = game:GetService("ContentProvider")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Layout = require(Shared:WaitForChild("Layout"))
local Hud = require(script.Parent:WaitForChild("Hud"))
local UiArt = require(script.Parent:WaitForChild("UiArt"))
local GhostView = require(script.Parent:WaitForChild("GhostView"))

local player = Players.LocalPlayer
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local actionRemote = remotes:WaitForChild("Action")
local state = ReplicatedStorage:WaitForChild("State")
local lamps = workspace:WaitForChild("Map"):WaitForChild("Lamps")
local items = workspace:WaitForChild("Items")

pcall(function()
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Health, false)
end)

local touch = UserInputService.TouchEnabled and not UserInputService.MouseEnabled
local sprint = false
local spectating = 0
local event: string? = nil
local ghost: any = nil -- { kind, view, pos, dir, state, target, at }
local scareUntil = 0

-- เสียง: ใช้ไฟล์ที่ติดมากับ Roblox เท่านั้น เปลี่ยนเป็นเสียงของคุณเองได้ที่นี่
local SOUNDS = {
	pickup = { "rbxasset://sounds/electronicpingshort.wav", 0.6, 1.2 },
	beat = { "rbxasset://sounds/action_footsteps_plastic.mp3", 0.9, 0.45 },
	scare = { "rbxasset://sounds/impact_explosion_03.mp3", 1, 0.7 },
	alert = { "rbxasset://sounds/swordlunge.wav", 0.8, 0.35 },
	bell = { "rbxasset://sounds/electronicpingshort.wav", 1, 0.5 },
	click = { "rbxasset://sounds/switch.wav", 0.5, 1 },
}
local sounds: { [string]: Sound } = {}
for name, info in SOUNDS do
	local sound = Instance.new("Sound")
	sound.Name = name
	sound.SoundId = info[1]
	sound.Volume = info[2]
	sound.PlaybackSpeed = info[3]
	sound.Parent = workspace
	sounds[name] = sound
end
local function play(name: string)
	sounds[name]:Play()
end

local function cycleSpectate()
	local others = {}
	for _, other in Players:GetPlayers() do
		if other ~= player and other:GetAttribute("Status") == "in" and other.Character then
			table.insert(others, other)
		end
	end
	if #others == 0 then
		spectating = 0
		return
	end
	spectating = spectating % #others + 1
	workspace.CurrentCamera.CameraSubject = others[spectating].Character:FindFirstChildOfClass("Humanoid")
end

local function act(action: string)
	if action == "spectate" then
		cycleSpectate()
	elseif action == "sprint" then
		sprint = not sprint
		actionRemote:FireServer("sprint", sprint)
	else
		if action == "light" then
			play("click")
		end
		actionRemote:FireServer(action)
	end
end

local hud = Hud.new(touch, act)
if UiArt.ImageId ~= 0 then
	task.spawn(function()
		-- โหลดภาพให้เสร็จก่อนค่อยสลับ ถ้าโหลดไม่ได้จะคงหน้าจอเรียบไว้ ไม่ให้ปุ่มหาย
		local loaded = false
		local probe = Instance.new("ImageLabel")
		probe.Image = UiArt.image()
		ContentProvider:PreloadAsync({ probe }, function(_, status)
			loaded = status == Enum.AssetFetchStatus.Success
		end)
		probe:Destroy()
		if loaded then
			hud.skin()
		else
			warn("โหลดภาพ UI ไม่ได้ ตรวจ ImageId ใน UiArt")
		end
	end)
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	local key = input.KeyCode
	if key == Enum.KeyCode.LeftShift or key == Enum.KeyCode.ButtonL3 then
		sprint = true
		actionRemote:FireServer("sprint", true)
	elseif key == Enum.KeyCode.F or key == Enum.KeyCode.ButtonY then
		act("light")
	elseif (key == Enum.KeyCode.E or key == Enum.KeyCode.ButtonX) and player:GetAttribute("Locker") then
		act("unhide")
	end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.LeftShift or input.KeyCode == Enum.KeyCode.ButtonL3 then
		sprint = false
		actionRemote:FireServer("sprint", false)
	end
end)

-- บรรยากาศ -----------------------------------------------------------------

local atmosphere = Lighting:WaitForChild("Atmosphere")
local color = Lighting:WaitForChild("Mood")
local baseDensity = atmosphere.Density
local baseAmbient = Lighting.Ambient

local lampLights: { { light: PointLight, part: BasePart, seed: number, on: boolean } } = {}
for index, lamp in lamps:GetChildren() do
	local light = lamp:FindFirstChildOfClass("PointLight")
	if light then
		table.insert(lampLights, { light = light, part = lamp, seed = index * 7.3, on = true })
	end
end

local function setEvent(id: string?)
	event = id
	local info = TweenInfo.new(1.5)
	TweenService:Create(atmosphere, info, { Density = if id == "fog" then 0.72 else baseDensity }):Play()
	TweenService:Create(color, info, { TintColor = if id == "redmoon" then Color3.fromRGB(255, 135, 125) else Color3.fromRGB(225, 232, 255) }):Play()
	TweenService:Create(Lighting, info, { Ambient = if id == "blackout" then Color3.fromRGB(6, 7, 10) else baseAmbient }):Play()
end

local function highlightTalismans(seconds: number)
	for _, item in items:GetChildren() do
		if item.Name == "talisman" then
			local h = Instance.new("Highlight")
			h.FillColor = Color3.fromRGB(255, 214, 92)
			h.OutlineColor = Color3.fromRGB(255, 255, 255)
			h.FillTransparency = 0.2
			h.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
			h.Parent = item
			task.delay(seconds, function()
				h:Destroy()
			end)
		end
	end
end

local function dropGhost()
	if ghost then
		ghost.view.model:Destroy()
		ghost = nil
	end
end

local handlers: { [string]: (any) -> () } = {
	notice = function(d)
		hud.show("message", d.text, 3)
	end,
	ghost = function(d)
		if player:GetAttribute("Status") ~= "lobby" then
			hud.show("message", "คืนนี้คือ... <b>" .. d.name .. "</b>\n<font size=\"20\">" .. d.hint .. "</font>", 5, Color3.fromRGB(255, 120, 110))
			play("alert")
		end
	end,
	talisman = function(d)
		play("pickup")
		hud.show("banner", d.name .. " เจอยันต์แล้ว! (" .. d.found .. "/" .. tostring(state:GetAttribute("Need")) .. ")", 3, Color3.fromRGB(255, 208, 96))
	end,
	battery = function(d)
		if d.id == player.UserId then
			play("pickup")
			hud.show("banner", "ได้แบตเตอรี่ +50", 2)
		end
	end,
	spotted = function(d)
		if d.id == player.UserId then
			play("alert")
			hud.show("message", "มันเห็นคุณแล้ว... วิ่ง!", 1.6, Color3.fromRGB(255, 90, 80))
		end
	end,
	caught = function(d)
		if d.id == player.UserId then
			scareUntil = os.clock() + 0.9
			play("scare")
			hud.show("message", if d.hearts > 0 then "คุณถูกจับ! ตื่นมาที่ห้องพยาบาล..." else "คุณไม่รอดคืนนี้", 3, Color3.fromRGB(255, 90, 80))
		else
			hud.show("banner", d.name .. " ถูกจับ!", 3, Color3.fromRGB(255, 120, 110))
		end
	end,
	escaped = function(d)
		hud.show("banner", d.name .. " หนีรอดแล้ว!", 4, Color3.fromRGB(130, 240, 160))
	end,
	event = function(d)
		setEvent(d.id)
		hud.show("banner", "<b>" .. d.name .. "</b>\n<font size=\"16\">" .. d.hint .. "</font>", 6, Color3.fromRGB(255, 170, 120))
		if d.id == "bell" then
			for i = 0, 5 do
				task.delay(i * 0.35, play, "bell")
			end
		elseif d.id == "bless" then
			highlightTalismans(d.time)
			play("pickup")
		else
			play("alert")
		end
	end,
	eventEnd = function()
		setEvent(nil)
	end,
}
remotes:WaitForChild("Event").OnClientEvent:Connect(function(kind, data)
	local handler = handlers[kind]
	if handler then
		handler(data)
	end
end)

remotes:WaitForChild("Ghost").OnClientEvent:Connect(function(kind, pos, dir, mode, target)
	if not ghost or ghost.kind ~= kind then
		dropGhost()
		local view = GhostView.new(kind)
		view.model.Parent = workspace
		ghost = { kind = kind, view = view, pos = pos, dir = dir }
	end
	ghost.goal, ghost.goalDir, ghost.state, ghost.target = pos, dir, mode, target
end)

local lastPhase = ""
local function onPhase(phase: string)
	if phase == lastPhase then
		return
	end
	lastPhase = phase
	if phase == "escape" then
		hud.show("message", "ประตูหน้าเปิดแล้ว!\nรีบหนีออกจากโรงเรียน!", 4, Color3.fromRGB(130, 240, 160))
		play("bell")
	elseif phase == "results" then
		setEvent(nil)
		dropGhost()
		local won = state:GetAttribute("Won")
		hud.show("message", if won then "รอดแล้ว! หนีได้ " .. tostring(state:GetAttribute("Streak")) .. " คืนติด" else "คืนนี้ไม่มีใครรอด...", 6,
			if won then Color3.fromRGB(130, 240, 160) else Color3.fromRGB(255, 120, 110))
	elseif phase == "idle" then
		setEvent(nil)
		dropGhost()
	end
end

-- ไฟฉายจากกล้องของเราเอง
local torch = Instance.new("Part")
torch.Name = "Torch"
torch.Anchored = true
torch.CanCollide = false
torch.CanQuery = false
torch.CanTouch = false
torch.Transparency = 1
torch.Size = Vector3.new(0.2, 0.2, 0.2)
local torchLight = Instance.new("SpotLight")
torchLight.Face = Enum.NormalId.Front
torchLight.Angle = 58
torchLight.Range = 55
torchLight.Brightness = 3
torchLight.Color = Color3.fromRGB(255, 240, 210)
torchLight.Shadows = true
torchLight.Enabled = false
torchLight.Parent = torch
torch.Parent = workspace

local wasInside, wasHidden = false, false
local nextBeat = 0
local hudAt = 0

local function clockText(seconds: number): string
	seconds = math.max(0, math.ceil(seconds))
	return string.format("%d:%02d", seconds // 60, seconds % 60)
end

local GOALS = {
	idle = "โรงเรียนร้าง", countdown = "ประตูกำลังจะเปิด", escape = "หนีออกประตูหน้า!", results = "ฟ้าสางแล้ว",
}

local function refreshHud(inside: boolean, hidden: boolean)
	local phase = state:GetAttribute("Phase")
	onPhase(phase)
	local left = state:GetAttribute("EndsAt") - workspace:GetServerTimeNow()
	local status = player:GetAttribute("Status")
	local playing = phase == "search" or phase == "escape"
	local sub = ""
	if phase == "idle" then
		sub = "กดเข้าโรงเรียนเพื่อเริ่มคืนใหม่"
	elseif phase == "countdown" then
		sub = "เริ่มใน " .. clockText(left)
	elseif playing then
		local character = player.Character
		local room = inside and character and Layout.roomAt(character:GetPivot().Position)
		sub = "ฟ้าสางใน " .. clockText(left) .. (if inside then "  •  " .. (if room then room.name else "ทางเดิน") else "")
	end
	local waiting = status == "in" and phase == "countdown"
	local canJoin = status == "lobby" and (phase == "idle" or phase == "countdown" or phase == "search")
	local friends = false
	for _, other in Players:GetPlayers() do
		friends = friends or (other ~= player and other:GetAttribute("Status") == "in")
	end
	hud.update({
		goal = if phase == "search" then "หายันต์ " .. state:GetAttribute("Found") .. "/" .. state:GetAttribute("Need") else GOALS[phase] or "",
		sub = sub,
		idle = phase == "idle",
		inside = inside, hidden = hidden, lobby = not inside,
		canSpectate = not inside and playing and friends,
		canJoin = canJoin,
		joinText = if waiting then "รอประตูเปิด..." elseif canJoin then "เข้าโรงเรียน" else "รอคืนถัดไป",
		rank = "ยศ: " .. tostring(player:GetAttribute("Rank") or ""),
		hearts = player:GetAttribute("Hearts") or 0,
		stamina = player:GetAttribute("Stamina") or 100,
		battery = player:GetAttribute("Battery") or 100,
		sprint = sprint,
	})
end

RunService:BindToRenderStep("HauntedSchool", Enum.RenderPriority.Camera.Value + 1, function(dt)
	local now = os.clock()
	local camera = workspace.CurrentCamera
	local phase = state:GetAttribute("Phase")
	local playing = phase == "search" or phase == "escape"
	local inside = player:GetAttribute("Status") == "in" and playing
	local locker = player:GetAttribute("Locker")
	local hidden = inside and locker ~= nil

	if inside ~= wasInside then
		wasInside = inside
		-- ในโรงเรียนเป็นมุมมองบุคคลที่หนึ่ง
		player.CameraMode = if inside then Enum.CameraMode.LockFirstPerson else Enum.CameraMode.Classic
		if not inside then
			player.CameraMinZoomDistance = 8
			task.delay(0.2, function()
				player.CameraMinZoomDistance = 0.5
			end)
			sprint = false
		end
		local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if humanoid then
			camera.CameraSubject = humanoid
		end
		spectating = 0
	end
	if hidden ~= wasHidden then
		wasHidden = hidden
		ProximityPromptService.Enabled = not hidden
		-- ปล่อยเมาส์ตอนอยู่ในตู้ จะได้กดปุ่มออกได้
		camera.CameraType = if hidden then Enum.CameraType.Scriptable else Enum.CameraType.Custom
	end
	if hidden then
		local spot = Layout.Lockers[locker]
		local eye = spot.pos + spot.face * 1.6 + Vector3.new(0, 5, 0)
		camera.CFrame = CFrame.lookAt(eye, eye + spot.face + Vector3.new(math.sin(now * 0.7) * 0.25, 0, 0))
	end

	-- ผี
	local danger = 0
	if ghost and playing then
		local follow = 1 - math.exp(-12 * dt)
		ghost.pos = if (ghost.goal - ghost.pos).Magnitude > 30 then ghost.goal else ghost.pos:Lerp(ghost.goal, follow)
		local dir = ghost.dir:Lerp(ghost.goalDir, follow)
		ghost.dir = if dir.Magnitude > 0.05 then dir.Unit else ghost.goalDir
		if now < scareUntil then
			-- โผล่ใส่หน้ากล้องแวบเดียว
			local look = camera.CFrame.LookVector
			local height = if ghost.kind == "pret" then 11 elseif ghost.kind == "krasue" then 6 else 7
			local at = camera.CFrame.Position + look * (2.6 + (scareUntil - now) * 3) - Vector3.new(0, height, 0)
			local face = Vector3.new(-look.X, 0, -look.Z)
			GhostView.place(ghost.view, at, if face.Magnitude > 0.01 then face.Unit else Vector3.new(0, 0, 1), now * 9)
		else
			GhostView.place(ghost.view, ghost.pos, ghost.dir, now)
		end
		if inside then
			local distance = (ghost.pos - camera.CFrame.Position).Magnitude
			danger = math.clamp(1 - (distance - 8) / 50, 0, 1)
			if ghost.state == "chase" and ghost.target == player.UserId then
				danger = math.max(danger, 0.75)
			end
			if danger > 0 and now >= nextBeat then
				nextBeat = now + 1.15 - danger * 0.8
				sounds.beat.Volume = 0.25 + danger * 0.75
				play("beat")
			end
		end
	end
	hud.danger(danger * (0.75 + 0.25 * math.sin(now * (3 + danger * 7))))
	hud.dark(if now < scareUntil and scareUntil - now < 0.25 then 1 else 0)

	-- ไฟฉาย
	local lit = inside and player:GetAttribute("Light") == true and not hidden
	torchLight.Enabled = lit
	if lit then
		torch.CFrame = camera.CFrame * CFrame.new(0.6, -0.5, 0)
		local low = (player:GetAttribute("Battery") or 100) < 15
		torchLight.Brightness = if low and math.noise(now * 9) > 0.1 then 0.6 else 3
		local head = player.Character and player.Character:FindFirstChild("Head")
		local shared = head and head:FindFirstChild("Flashlight")
		if shared then
			shared.Enabled = false
		end
	end

	if now >= hudAt then
		hudAt = now + 0.1
		refreshHud(inside, hidden)
		-- หลอดไฟกะพริบ และดับเมื่อผีเข้าใกล้
		for _, lamp in lampLights do
			local on = event ~= "blackout" and math.noise(now * 2.5, lamp.seed) > -0.38
			if ghost and (ghost.pos - lamp.part.Position).Magnitude < 24 then
				on = on and math.noise(now * 9, lamp.seed) > 0
			end
			if on ~= lamp.on then
				lamp.on = on
				lamp.light.Enabled = on
				lamp.part.Material = if on then Enum.Material.Neon else Enum.Material.SmoothPlastic
			end
		end
	end
end)
