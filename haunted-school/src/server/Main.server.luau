-- ต่อกติกา (Night) เข้ากับโลก Roblox: ตัวละคร ของในฉาก รีโมต และการเซฟ

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Layout = require(Shared:WaitForChild("Layout"))
local Night = require(script.Parent:WaitForChild("Night"))

local map = workspace:WaitForChild("Map")
local exitDoor = map:WaitForChild("ExitDoor")

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
local actionRemote = Instance.new("RemoteEvent")
actionRemote.Name = "Action"
actionRemote.Parent = remotes
local eventRemote = Instance.new("RemoteEvent")
eventRemote.Name = "Event"
eventRemote.Parent = remotes
local ghostRemote = Instance.new("UnreliableRemoteEvent")
ghostRemote.Name = "Ghost"
ghostRemote.Parent = remotes

-- สถานะรวม อ่านจาก attribute ได้เลย คนเข้าทีหลังจึงเห็นถูกต้อง
local state = Instance.new("Configuration")
state.Name = "State"
state:SetAttribute("Phase", "idle")
state:SetAttribute("EndsAt", 0)
state:SetAttribute("Found", 0)
state:SetAttribute("Need", 0)
state:SetAttribute("Streak", 0)
state:SetAttribute("Won", false)
state.Parent = ReplicatedStorage
remotes.Parent = ReplicatedStorage

local itemsFolder = Instance.new("Folder")
itemsFolder.Name = "Items"
itemsFolder.Parent = workspace

local night

local function rootOf(player: Player): BasePart?
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function teleport(player: Player, pos: Vector3, look: Vector3?)
	local character = player.Character
	local root = rootOf(player)
	if character and root then
		root.Anchored = false
		root.AssemblyLinearVelocity = Vector3.zero
		character:PivotTo(CFrame.lookAt(pos, pos + (look or Vector3.new(0, 0, -1))))
	end
end

-- เซฟ ----------------------------------------------------------------------

local store: DataStore? = nil
do
	-- ใน Studio ที่ยังไม่ publish จะใช้ DataStore ไม่ได้ เกมต้องเล่นต่อได้
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore("HauntedSchool_v1")
	end)
	if ok then
		store = result
	end
end
local escapes: { [Player]: number } = {}
local canSave: { [Player]: boolean } = {}

local function showRank(player: Player)
	local stats = player:FindFirstChild("leaderstats")
	local count = escapes[player] or 0
	if stats then
		(stats:FindFirstChild("หนีรอด") :: IntValue).Value = count
	end
	player:SetAttribute("Rank", Config.rankFor(count))
end

local function save(player: Player)
	if store and canSave[player] then
		local count = escapes[player]
		local ok, err = pcall(function()
			(store :: DataStore):SetAsync("p" .. player.UserId, count)
		end)
		if not ok then
			warn("เซฟไม่สำเร็จ", player.UserId, err)
		end
	end
end

-- ของในฉาก ------------------------------------------------------------------

local itemModels: { [number]: Model } = {}

local function part(parent: Instance, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function buildItem(item)
	local model = Instance.new("Model")
	model.Name = item.kind
	local cf = CFrame.new(item.pos)
	local main
	if item.kind == "talisman" then
		main = part(model, Vector3.new(0.9, 1.7, 0.08), cf * CFrame.Angles(-0.25, 0.4, 0), Color3.fromRGB(255, 214, 92), Enum.Material.Neon)
		for i = -1, 1 do
			part(model, Vector3.new(0.5, 0.1, 0.12), main.CFrame * CFrame.new(0, i * 0.4, 0), Color3.fromRGB(190, 30, 30), Enum.Material.SmoothPlastic)
		end
		local light = Instance.new("PointLight")
		light.Color = Color3.fromRGB(255, 200, 90)
		light.Range = 9
		light.Brightness = 1.2
		light.Parent = main
	else
		main = part(model, Vector3.new(0.6, 1.1, 0.6), cf, Color3.fromRGB(70, 200, 110), Enum.Material.SmoothPlastic)
		part(model, Vector3.new(0.3, 0.2, 0.3), cf * CFrame.new(0, 0.65, 0), Color3.fromRGB(230, 230, 230), Enum.Material.Metal)
	end
	model.PrimaryPart = main
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = if item.kind == "talisman" then "ยันต์โบราณ" else "แบตเตอรี่"
	prompt.ActionText = "เก็บ"
	prompt.HoldDuration = if item.kind == "talisman" then 1 else 0.3
	prompt.MaxActivationDistance = 8
	prompt.RequiresLineOfSight = false
	prompt.Parent = main
	prompt.Triggered:Connect(function(player)
		night:take(player.UserId, item.id)
	end)
	model.Parent = itemsFolder
	itemModels[item.id] = model
end

local lockerPrompts: { ProximityPrompt } = {}
for index in Layout.Lockers do
	local locker = map:WaitForChild("Lockers"):WaitForChild("Locker" .. index)
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = "ตู้ล็อกเกอร์"
	prompt.ActionText = "ซ่อน"
	prompt.HoldDuration = 0.25
	prompt.MaxActivationDistance = 8
	prompt.RequiresLineOfSight = false
	prompt.Parent = locker:WaitForChild("Door")
	prompt.Triggered:Connect(function(player)
		night:hide(player.UserId, index)
	end)
	lockerPrompts[index] = prompt
end

local doorHome = exitDoor.CFrame
local function setExit(open: boolean)
	exitDoor.CFrame = if open then doorHome + Vector3.new(0, 9.5, 0) else doorHome
	exitDoor.CanCollide = not open
end

-- กติกา --------------------------------------------------------------------

night = Night.new({
	emit = function(kind, data)
		eventRemote:FireAllClients(kind, data)
	end,
	teleport = function(id, pos)
		local player = Players:GetPlayerByUserId(id)
		if player then
			teleport(player, pos, if pos.X < -60 then Vector3.new(1, 0, 0) else nil)
		end
	end,
	setSpeed = function(id, speed)
		local player = Players:GetPlayerByUserId(id)
		local humanoid = player and player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if humanoid then
			humanoid.WalkSpeed = speed
		end
	end,
	onHide = function(id, index)
		local player = Players:GetPlayerByUserId(id)
		if not player then
			return
		end
		local root = rootOf(player)
		if index then
			local spot = Layout.Lockers[index]
			player:SetAttribute("Locker", index)
			teleport(player, spot.pos + Vector3.new(0, 3.2, 0), spot.face)
			if root then
				root.Anchored = true
			end
		else
			local old = player:GetAttribute("Locker")
			player:SetAttribute("Locker", nil)
			if old then
				local spot = Layout.Lockers[old]
				teleport(player, spot.pos + spot.face * 3.5 + Vector3.new(0, 3.2, 0), spot.face)
			end
		end
	end,
	onItems = function(items)
		itemsFolder:ClearAllChildren()
		table.clear(itemModels)
		for _, item in items do
			buildItem(item)
		end
	end,
	onTaken = function(item)
		local model = itemModels[item.id]
		if model then
			model:Destroy()
			itemModels[item.id] = nil
		end
	end,
	onPhase = function(phase)
		setExit(phase == "escape")
		if phase == "idle" or phase == "results" then
			itemsFolder:ClearAllChildren()
			table.clear(itemModels)
		end
		if phase == "results" then
			for _, player in Players:GetPlayers() do
				local s = night.students[player.UserId]
				if s and s.status == "in" then
					teleport(player, Layout.LobbySpawn)
				end
			end
		end
	end,
	onOut = function(id, escaped)
		local player = Players:GetPlayerByUserId(id)
		if not player then
			return
		end
		if escaped then
			escapes[player] = (escapes[player] or 0) + 1
			showRank(player)
			task.spawn(save, player)
		end
		teleport(player, Layout.LobbySpawn)
		local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if humanoid then
			humanoid.WalkSpeed = 16
		end
	end,
}, os.time())

-- ผู้เล่น --------------------------------------------------------------------

local function onCharacter(player: Player, character: Model)
	local humanoid = character:WaitForChild("Humanoid") :: Humanoid
	local head = character:WaitForChild("Head") :: BasePart
	character:WaitForChild("HumanoidRootPart")

	-- ไฟฉายให้คนอื่นเห็น (เจ้าตัวใช้ไฟจากกล้องของตัวเอง)
	local light = Instance.new("SpotLight")
	light.Name = "Flashlight"
	light.Face = Enum.NormalId.Front
	light.Angle = 55
	light.Range = 45
	light.Brightness = 2.5
	light.Color = Color3.fromRGB(255, 240, 210)
	light.Enabled = false
	light.Parent = head

	humanoid.Died:Connect(function()
		night:died(player.UserId)
	end)
	task.wait()
	local s = night.students[player.UserId]
	if s and s.status == "in" and night:playing() then
		teleport(player, s.pos)
		humanoid.WalkSpeed = Config.Player.Walk
	end
end

local function onPlayer(player: Player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local value = Instance.new("IntValue")
	value.Name = "หนีรอด"
	value.Parent = stats
	stats.Parent = player

	player.CharacterAdded:Connect(function(character)
		onCharacter(player, character)
	end)
	if player.Character then
		task.spawn(onCharacter, player, player.Character)
	end

	escapes[player] = 0
	showRank(player)
	if store then
		local ok, saved = pcall(function()
			return (store :: DataStore):GetAsync("p" .. player.UserId)
		end)
		-- โหลดไม่ได้ = ไม่เซฟทับของเดิม
		if ok and player.Parent then
			canSave[player] = true
			escapes[player] += if type(saved) == "number" then saved else 0
			showRank(player)
		end
	end
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayer, player)
end
Players.PlayerRemoving:Connect(function(player)
	night:leave(player.UserId)
	save(player)
	escapes[player] = nil
	canSave[player] = nil
end)
game:BindToClose(function()
	local left = 0
	for _, player in Players:GetPlayers() do
		left += 1
		task.spawn(function()
			save(player)
			left -= 1
		end)
	end
	local deadline = os.clock() + 20
	while left > 0 and os.clock() < deadline do
		task.wait(0.1)
	end
end)

actionRemote.OnServerEvent:Connect(function(player, action, value)
	local id = player.UserId
	if action == "join" then
		local ok, reason = night:join(id, player.DisplayName)
		if not ok and reason then
			eventRemote:FireClient(player, "notice", { text = reason })
		end
	elseif action == "sprint" then
		local s = night.students[id]
		if s then
			s.wantSprint = value == true
		end
	elseif action == "light" then
		night:toggleLight(id)
	elseif action == "unhide" then
		local s = night.students[id]
		if s and s.locker then
			night:hide(id, s.locker)
		end
	end
end)

-- ลูปหลัก ------------------------------------------------------------------

local sinceGhost, sinceState = 0, 0

local function publish()
	local serverNow = workspace:GetServerTimeNow()
	state:SetAttribute("Phase", night.phase)
	state:SetAttribute("EndsAt", math.round(serverNow + night.endsAt - night.now))
	state:SetAttribute("Found", night.found)
	state:SetAttribute("Need", night.need)
	state:SetAttribute("Streak", night.streak)
	state:SetAttribute("Won", night.won)
	for _, player in Players:GetPlayers() do
		local s = night.students[player.UserId]
		player:SetAttribute("Status", if s then s.status else "lobby")
		player:SetAttribute("Hearts", if s then s.hearts else 0)
		player:SetAttribute("Stamina", if s then math.round(s.stamina) else 100)
		player:SetAttribute("Battery", if s then math.round(s.battery) else 100)
		local lit = s ~= nil and s.light and s.status == "in" and night:playing()
		player:SetAttribute("Light", lit)
		local head = player.Character and player.Character:FindFirstChild("Head")
		local light = head and head:FindFirstChild("Flashlight")
		if light then
			light.Enabled = lit
		end
	end
	for index, prompt in lockerPrompts do
		prompt.Enabled = night:playing() and night.lockers[index] == nil
	end
end

RunService.Heartbeat:Connect(function(dt)
	dt = math.min(dt, 0.1)
	for _, player in Players:GetPlayers() do
		local s = night.students[player.UserId]
		local root = rootOf(player)
		if s and root and not s.locker and night:playing() then
			local v = root.AssemblyLinearVelocity
			s.moving = Vector3.new(v.X, 0, v.Z).Magnitude > 2
			s.pos = root.Position
			if s.status == "in" and s.pos.Y < -20 then
				teleport(player, Layout.Hall + Vector3.new(0, 4, 0))
			end
		end
	end
	night:step(dt)

	sinceGhost += dt
	sinceState += dt
	if sinceGhost >= 1 / 15 then
		sinceGhost = 0
		if night:playing() then
			local g = night.ghost
			ghostRemote:FireAllClients(g.kind.id, g.pos, g.dir, g.state, g.target)
		end
	end
	if sinceState >= 0.1 then
		sinceState = 0
		publish()
	end
end)
