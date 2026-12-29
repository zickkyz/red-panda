-- เล่นไฟล์เกมจริงตั้งแต่ต้นจนจบใน Roblox จำลอง:  lune run tests/play.luau [ไฟล์ json สำหรับดูหน้าจอ]
-- โหลดสคริปต์จาก HauntedSchool.rbxlx และฟ้องทันทีถ้าใช้ชื่อ property/method ที่ไม่มีใน API จริง (tests/api.json)
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local serde = require("@lune/serde")
local process = require("@lune/process")
local R = require("@lune/roblox")

local api = serde.decode("json", fs.readFile("tests/api.json"))
local V = R.Vector3.new
local clock = 0
local errors = {}
local function fail(text) if #errors < 20 then table.insert(errors, text) end end

-- ตัวจัดคิวงาน เวลาเสมือน
local queue = {}
local function resume(co, ...)
	local ok, err = coroutine.resume(co, ...)
	if not ok then fail(debug.traceback(co, tostring(err))) end
end
local task = {}
function task.spawn(f, ...) local co = if type(f) == "thread" then f else coroutine.create(f); resume(co, ...); return co end
function task.delay(t, f, ...) local co = if type(f) == "thread" then f else coroutine.create(f); table.insert(queue, { at = clock + (t or 0), co = co, args = { ... } }); return co end
function task.defer(f, ...) return task.delay(0, f, ...) end
function task.wait(t) local from = clock; task.delay(math.max(t or 0, 1e-3), coroutine.running()); coroutine.yield(); return clock - from end
local function runQueue()
	local due, keep = {}, {}
	for _, j in queue do table.insert(if j.at <= clock then due else keep, j) end
	queue = keep
	table.sort(due, function(a, b) return a.at < b.at end)
	for _, j in due do resume(j.co, table.unpack(j.args)) end
end
local function signal()
	local s = { list = {} }
	function s:Connect(f) table.insert(s.list, f); return { Disconnect = function() local i = table.find(s.list, f); if i then table.remove(s.list, i) end end } end
	function s:fire(...) for _, f in table.clone(s.list) do task.spawn(f, ...) end end
	return s
end

-- Instance จำลอง
local function member(class, key)
	while class do
		local info = api[class]
		if not info then return nil end
		if info.members[key] then return info.members[key] end
		class = info.base
	end
	return nil
end
local function isA(class, want)
	while class do if class == want then return true end; class = api[class] and api[class].base end
	return false
end
local DEFAULT = { boolean = false, number = 0, string = "", Vector3 = R.Vector3.zero, CFrame = R.CFrame.new(), Color3 = R.Color3.new(1, 1, 1), UDim2 = R.UDim2.new() }
local OVERRIDE = { Visible = true, Enabled = true, ZIndex = 1, CanCollide = true }
local services, Methods, Signals = {}, {}, {}
local meta = {}
local raw = setmetatable({}, { __mode = "k" })
local function new(class, name)
	assert(api[class], "ไม่รู้จัก class " .. class)
	local i = setmetatable({}, meta)
	raw[i] = { class = class, props = { Name = name or class }, children = {}, attributes = {}, signals = {} }
	return i
end
local function setParent(i, parent)
	local d = raw[i]
	if d.parent then local list = raw[d.parent].children; table.remove(list, table.find(list, i)) end
	d.parent = parent
	if parent then assert(raw[parent], "Parent ผิดชนิด"); table.insert(raw[parent].children, i) end
end
local function child(i, name) for _, c in raw[i].children do if raw[c].props.Name == name then return c end end return nil end
function meta.__index(i, key)
	local d = raw[i]
	if key == "Parent" then return d.parent elseif key == "ClassName" then return d.class end
	local kind = member(d.class, key)
	if kind == "function" then return Methods[key] or error("mock ไม่มี method " .. d.class .. ":" .. key, 2) end
	if kind == "signal" then d.signals[key] = d.signals[key] or signal(); return d.signals[key] end
	if not kind then
		local c = child(i, key)
		if c then return c end
		error(key .. " is not a valid member of " .. d.class, 2)
	end
	if key == "Position" and isA(d.class, "BasePart") then return (d.props.CFrame or DEFAULT.CFrame).Position end
	local v = d.props[key]
	if v == nil then v = if OVERRIDE[key] ~= nil then OVERRIDE[key] else DEFAULT[kind] end
	return v
end
function meta.__newindex(i, key, value)
	local d = raw[i]
	if key == "Parent" then return setParent(i, value) end
	local kind = member(d.class, key)
	if not kind or kind == "function" or kind == "signal" then error("ตั้งค่า " .. key .. " ไม่ได้ใน " .. d.class, 2) end
	if DEFAULT[kind] ~= nil and typeof(value) ~= kind then error(d.class .. "." .. key .. " ต้องเป็น " .. kind .. " แต่ได้ " .. typeof(value), 2) end
	if string.sub(kind, 1, 4) == "Enum" then
		local want = string.gsub(string.sub(kind, 5), "%?", "")
		if string.match(tostring(value), "^Enum%.(%w+)%.") ~= want then error(d.class .. "." .. key .. " ต้องเป็น Enum." .. want .. " แต่ได้ " .. tostring(value), 2) end
	end
	d.props[key] = value
end
meta.__tostring = function(i) return raw[i].props.Name end

function Methods.FindFirstChild(i, name) return child(i, name) end
function Methods.WaitForChild(i, name)
	for _ = 1, 100 do local c = child(i, name); if c then return c end; task.wait(0.05) end
	error("WaitForChild รอ " .. name .. " ไม่เจอใน " .. tostring(i), 2)
end
function Methods.FindFirstChildOfClass(i, class) for _, c in raw[i].children do if raw[c].class == class then return c end end return nil end
function Methods.GetChildren(i) return table.clone(raw[i].children) end
function Methods.GetDescendants(i) local out = {}; local function go(x) for _, c in raw[x].children do table.insert(out, c); go(c) end end go(i); return out end
function Methods.IsA(i, class) return isA(raw[i].class, class) end
function Methods.Destroy(i) for _, c in table.clone(raw[i].children) do c:Destroy() end; setParent(i, nil) end
function Methods.ClearAllChildren(i) for _, c in table.clone(raw[i].children) do c:Destroy() end end
function Methods.GetAttribute(i, k) return raw[i].attributes[k] end
function Methods.SetAttribute(i, k, v) assert(v == nil or table.find({ "string", "number", "boolean" }, typeof(v)), "attribute ผิดชนิด"); raw[i].attributes[k] = v end
function Methods.GetPivot(i) return child(i, "HumanoidRootPart").CFrame end
function Methods.PivotTo(i, cf) child(i, "HumanoidRootPart").CFrame = cf; child(i, "Head").CFrame = cf + V(0, 1.5, 0) end
function Methods.GetServerTimeNow() return 1e9 + clock end
function Methods.GetPlayers() local out = {}; for _, c in raw[services.Players].children do table.insert(out, c) end return out end
function Methods.GetPlayerByUserId(_, id) for _, p in Methods.GetPlayers() do if p.UserId == id then return p end end return nil end
function Methods.SetCoreGuiEnabled() end
function Methods.BindToRenderStep(_, _, _, f) table.insert(Signals, f) end
function Methods.BindToClose() end
function Methods.Create(_, i, info, goal) assert(raw[i] and info); return { Play = function() for k, v in goal do i[k] = v end end } end
function Methods.Play(i) assert(raw[i].class == "Sound") end
-- อาร์กิวเมนต์ที่ 3: "art" = ภาพ UI โหลดได้, "broken" = ใส่เลขแล้วแต่โหลดไม่ได้
local art = process.args[3]
function Methods.PreloadAsync(_, list, callback)
	task.wait(0.3)
	for _, i in list do callback(i.Image, if art == "art" then R.Enum.AssetFetchStatus.Success else R.Enum.AssetFetchStatus.Failure) end
end
local localPlayer
local saves = {}
function Methods.FireAllClients(r, ...) r.OnClientEvent:fire(...) end
function Methods.FireClient(r, p, ...) if p == localPlayer then r.OnClientEvent:fire(...) end end
function Methods.FireServer(r, ...) r.OnServerEvent:fire(localPlayer, ...) end
function Methods.GetDataStore() return new("DataStore") end
function Methods.GetAsync(_, k) task.wait(0.2); return saves[k] end
function Methods.SetAsync(_, k, v) task.wait(0.2); saves[k] = v end
function Methods.GetService(_, name) return services[name] or error("ไม่มี service " .. name, 2) end

-- โหลดไฟล์เกม
local place = R.deserializePlace(fs.readFile("HauntedSchool.rbxlx"))
local game = new("DataModel")
local sources = {}
local function import(from, parent)
	local i = new(from.ClassName, from.Name)
	if from:IsA("BasePart") then raw[i].props.CFrame = from.CFrame; raw[i].props.Size = from.Size end
	if from:IsA("LuaSourceContainer") then sources[i] = from.Source end
	setParent(i, parent)
	for _, c in from:GetChildren() do import(c, i) end
	return i
end
for _, name in { "Workspace", "Lighting", "ReplicatedStorage", "ServerScriptService", "StarterPlayer", "Players" } do services[name] = import(place:GetService(name), game) end
for _, name in { "RunService", "UserInputService", "TweenService", "StarterGui", "DataStoreService", "ProximityPromptService", "ContentProvider" } do services[name] = new(name); setParent(services[name], game) end
for k, v in { Density = 0.38 } do services.Lighting.Atmosphere[k] = v end
services.Workspace.CurrentCamera = new("Camera")
services.UserInputService.TouchEnabled = process.args[2] == "touch"
services.UserInputService.MouseEnabled = process.args[2] ~= "touch"

-- lookAt ของ lune หันกลับด้านกับ Roblox จริง จึงคำนวณเอง
local function lookAt(from, to)
	local look = (to - from).Unit
	local right = look:Cross(R.Vector3.new(0, 1, 0)).Unit
	return R.CFrame.fromMatrix(from, right, right:Cross(look), -look)
end
local CFrame = setmetatable({ lookAt = lookAt }, { __index = R.CFrame })

local Random = {}
function Random.new(seed)
	local state = seed % 2147483646 + 1
	local self = {}
	function self:NextNumber(a, b) state = state * 48271 % 2147483647; local n = state / 2147483647; return if a then a + n * (b - a) else n end
	function self:NextInteger(a, b) return math.min(b, a + math.floor(self:NextNumber() * (b - a + 1))) end
	function self:Shuffle(t) for i = #t, 2, -1 do local j = self:NextInteger(1, i); t[i], t[j] = t[j], t[i] end end
	return self
end
local modules = {}
local run
local function requireMock(m)
	if modules[m] == nil then modules[m] = run(m) end
	return modules[m]
end
function run(scriptInstance)
	return luau.load(luau.compile(sources[scriptInstance]), { debugName = tostring(scriptInstance), environment = {
		game = game, workspace = services.Workspace, script = scriptInstance, task = task, require = requireMock, Random = Random,
		os = { clock = function() return clock end, time = function() return 1234 end }, warn = function(...) if art == "broken" and tostring((...)):find("UiArt") then return end; fail(table.concat({ "warn", tostring((...)) }, " ")) end,
		Instance = { new = function(class) return new(class) end }, TweenInfo = { new = function(t) return { t = t } end },
		Vector3 = R.Vector3, Vector2 = R.Vector2, CFrame = CFrame, Color3 = R.Color3, Enum = R.Enum, UDim = R.UDim, UDim2 = R.UDim2,
		NumberSequence = R.NumberSequence, Rect = R.Rect, typeof = typeof,
	} })()
end

local players = services.Players
local function spawnCharacter(p)
	local c = new("Model", "Character")
	for _, n in { "Head", "HumanoidRootPart" } do setParent(new("Part", n), c) end
	setParent(new("Humanoid"), c)
	c:PivotTo(R.CFrame.new(0, 4, 150))
	setParent(c, services.Workspace)
	p.Character = c
	p.CharacterAdded:fire(c)
end
local function addPlayer(id, name)
	local p = new("Player", name)
	p.UserId = id; p.DisplayName = name
	setParent(new("PlayerGui"), p)
	setParent(p, players)
	players.PlayerAdded:fire(p)
	spawnCharacter(p)
	return p
end

local FRAME = 1 / 30
local function step(seconds, each)
	for _ = 1, math.max(1, math.floor(seconds / FRAME)) do
		clock += FRAME
		runQueue()
		services.RunService.Heartbeat:fire(FRAME)
		for _, f in Signals do task.spawn(f, FRAME) end
		if each and each() then return true end
	end
	return false
end

-- เก็บภาพหน้าจอเป็นข้อมูล
local shots = {}
local function shot(name)
	local function dump(i)
		local o = { class = i.ClassName, name = i.Name, kids = {} }
		if i:IsA("GuiObject") then
			local s, p, a, c = i.Size, i.Position, raw[i].props.AnchorPoint, i.BackgroundColor3
			o.s = { s.X.Scale, s.X.Offset, s.Y.Scale, s.Y.Offset }; o.p = { p.X.Scale, p.X.Offset, p.Y.Scale, p.Y.Offset }
			o.a = if a then { a.X, a.Y } else { 0, 0 }; o.c = { c.R, c.G, c.B }; o.t = i.BackgroundTransparency; o.v = i.Visible
			if i:IsA("TextLabel") or i:IsA("TextButton") then
				local tc = i.TextColor3
				o.text = i.Text; o.ts = i.TextSize; o.tc = { tc.R, tc.G, tc.B }; o.right = tostring(raw[i].props.TextXAlignment):find("Right") ~= nil
			end
			o.z = i.ZIndex
			if i:IsA("ImageLabel") then
				local o0, s0, tint = i.ImageRectOffset, i.ImageRectSize, i.ImageColor3
				o.img = { o0.X, o0.Y, s0.X, s0.Y }; o.tint = { tint.R, tint.G, tint.B }
				local c0 = raw[i].props.SliceCenter
				if c0 then o.slice = { c0.Min.X, c0.Min.Y, c0.Max.X, c0.Max.Y, i.SliceScale } end
			end
			local g = i:FindFirstChildOfClass("UIGradient"); if g then o.g = g.Rotation end
			local r = i:FindFirstChildOfClass("UICorner"); if r then o.r = r.CornerRadius.Offset end
		end
		for _, c in i:GetChildren() do table.insert(o.kids, dump(c)) end
		return o
	end
	local out = {}
	for _, g in localPlayer.PlayerGui:GetChildren() do table.insert(out, dump(g)) end
	shots[name] = out
end

local passed = 0
local function check(name, ok, detail) if ok then passed += 1 else fail("ไม่ผ่าน: " .. name .. " " .. tostring(detail)) end end

-- เริ่ม -------------------------------------------------------------------
saves.p1 = 9
localPlayer = addPlayer(1, "มะลิ")
players.LocalPlayer = localPlayer
task.spawn(run, services.ServerScriptService.Main)
local clientFolder = services.StarterPlayer:FindFirstChildOfClass("StarterPlayerScripts")
if art then requireMock(clientFolder.UiArt).ImageId = 123 end
task.spawn(run, clientFolder.Main)
step(1)
local friend = addPlayer(2, "ต้น")
step(1)
local state = services.ReplicatedStorage.State
local night = nil -- เข้าถึงกติกาผ่านโมดูลไม่ได้ จึงดูจากสิ่งที่ผู้เล่นเห็น
for _, e in errors do print("---", e) end
local gui = localPlayer.PlayerGui.Hud
local function hudText(a) return gui[a].Text end
check("โหลดเซฟ", localPlayer.leaderstats["หนีรอด"].Value == 9)
check("ยศ", localPlayer:GetAttribute("Rank") == "เด็กกล้า", localPlayer:GetAttribute("Rank"))
check("ล็อบบี้ขึ้น", gui.Lobby.Visible)
check("สลับภาพ UI เฉพาะเมื่อโหลดได้", (gui.Lobby:FindFirstChild("logo") ~= nil) == (art == "art"))
check("ปุ่มยังมองเห็น", art == "art" or gui.Lobby.Join.BackgroundTransparency == 0)
shot("1 lobby")
local action = services.ReplicatedStorage.Remotes.Action
-- ข้อมูลมั่วจากผู้โกงต้องไม่ทำให้เซิร์ฟเวอร์พัง
for _, junk in { "take", 5, "unhide", "sprint" } do action.OnServerEvent:fire(localPlayer, junk, {}) end
gui.Lobby.Join.Activated:fire()
action.OnServerEvent:fire(friend, "join")
step(1); check("นับถอยหลัง", state:GetAttribute("Phase") == "countdown"); shot("2 countdown")
step(9.5)
check("เริ่มคืน", state:GetAttribute("Phase") == "search")
check("ยันต์ตามจำนวนคน", state:GetAttribute("Need") == 4, state:GetAttribute("Need"))
local function root(p) return p.Character.HumanoidRootPart end
check("ถูกย้ายเข้าโถง", root(localPlayer).Position.Z < 70 and root(friend).Position.Z < 70)
check("มุมมองบุคคลที่หนึ่ง", tostring(localPlayer.CameraMode):find("LockFirstPerson") ~= nil)
step(0.5); shot("3 start")
check("ไฟฉาย", services.Workspace.Torch.SpotLight.Enabled)
action:FireServer("light"); step(0.3); check("ปิดไฟฉาย", not services.Workspace.Torch.SpotLight.Enabled); action:FireServer("light")

-- ซ่อนและออก
local locker = services.Workspace.Map.Lockers.Locker1
local Layout = requireMock(services.ReplicatedStorage.Shared.Layout)
localPlayer.Character:PivotTo(R.CFrame.new(Layout.Lockers[1].pos + Layout.Lockers[1].face * 3 + V(0, 3, 0))); step(0.2)
locker.Door.ProximityPrompt.Triggered:fire(localPlayer); step(0.3)
check("ซ่อน", localPlayer:GetAttribute("Locker") == 1 and gui.Unhide.Visible and root(localPlayer).Anchored); shot("4 locker")
gui.Unhide.Activated:fire(); step(0.3)
check("ออกจากตู้", localPlayer:GetAttribute("Locker") == nil and not root(localPlayer).Anchored)
check("กล้องกลับมา", tostring(services.Workspace.CurrentCamera.CameraType):find("Custom") ~= nil)

-- ประตูตู้ทุกใบต้องหันออกหาผู้เล่น
for i, l in Layout.Lockers do
	local model = services.Workspace.Map.Lockers["Locker" .. i]
	check("ตู้ " .. i .. " หันออก", (model.Door.Position - model.Body.Position):Dot(l.face) > 0.5)
end

-- รอให้ผีจับ เพื่อนยืนนิ่งๆ ให้จับ
local hearts = localPlayer:GetAttribute("Hearts")
check("หัวใจเต็ม", hearts == 3)
local seenEvents, caughtShot, chaseShot = {}, false, false
services.ReplicatedStorage.Remotes.Event.OnClientEvent:Connect(function(kind, d) if kind == "event" then seenEvents[d.id] = true end end)
localPlayer.Character:PivotTo(R.CFrame.new(0, 4, -27))
step(150, function()
	if gui.Banner.Visible and next(seenEvents) and not shots["5 event"] then shot("5 event") end
	if gui.Message.Visible and gui.Message.Text:find("เห็นคุณ") and not chaseShot then chaseShot = true; shot("6 chase") end
	return localPlayer:GetAttribute("Hearts") < 3
end)
check("ผีจับได้", localPlayer:GetAttribute("Hearts") == 2, localPlayer:GetAttribute("Hearts")); step(0.4); shot("7 caught")
check("มีหุ่นผี", services.Workspace:FindFirstChild("Ghost") ~= nil)

-- ตัวละครตายเองแล้วเกิดใหม่ในโรงเรียน
friend.Character.Humanoid.Died:fire(); friend.Character:Destroy(); spawnCharacter(friend); step(0.3)
check("ตายแล้วเสียหัวใจและเกิดในโรงเรียน", friend:GetAttribute("Hearts") < 3 and root(friend).Position.Z < 70)

step(60, function()
	if gui.Banner.Visible and next(seenEvents) and not shots["5 event"] then shot("5 event") end
	return shots["5 event"] ~= nil
end)

-- เก็บยันต์ให้ครบ
for _ = 1, 20 do
	local item = services.Workspace.Items:FindFirstChild("talisman")
	if not item then break end
	localPlayer.Character:PivotTo(R.CFrame.new(item.PrimaryPart.Position)); step(0.1)
	item.PrimaryPart.ProximityPrompt.Triggered:fire(localPlayer); step(0.1)
end
check("เข้าช่วงหนี", state:GetAttribute("Phase") == "escape", state:GetAttribute("Phase"))
step(0.2); shot("8 escape")
check("ประตูเปิด", not services.Workspace.Map.ExitDoor.CanCollide)
localPlayer.Character:PivotTo(R.CFrame.new(0, 4, 75)); step(0.5)
check("หนีรอด", localPlayer:GetAttribute("Status") == "escaped" and localPlayer.leaderstats["หนีรอด"].Value == 10)
check("ยศขึ้น", localPlayer:GetAttribute("Rank") == "นักล่าผี")
check("ดูเพื่อนได้", gui.Spectate.Visible); gui.Spectate.Activated:fire()
friend.Character:PivotTo(R.CFrame.new(0, 4, 75)); step(0.5)
check("จบคืน", state:GetAttribute("Phase") == "results" and state:GetAttribute("Won")); shot("9 results")
check("เซฟแล้ว", saves.p1 == 10 and saves.p2 == 1)
step(9)
check("กลับล็อบบี้", state:GetAttribute("Phase") == "idle" and not services.Workspace.Map.ExitDoor.CanCollide == false and services.Workspace:FindFirstChild("Ghost") == nil)
-- หน้าจอต้องรับอีเว้นต์ได้ทุกแบบ
for _, e in requireMock(services.ReplicatedStorage.Shared.Config).Events.List do
	services.ReplicatedStorage.Remotes.Event:FireAllClients("event", { id = e.id, name = e.name, hint = e.hint, time = e.time })
	step(0.3); check("อีเว้นต์ " .. e.id, gui.Banner.Visible and gui.Banner.Text:find(e.name, 1, true))
end
services.ReplicatedStorage.Remotes.Event:FireAllClients("eventEnd", {})
-- คืนที่สอง: ปล่อยให้แพ้ และเพื่อนออกจากเกมกลางคัน
gui.Lobby.Join.Activated:fire(); action.OnServerEvent:fire(friend, "join"); step(12)
check("เริ่มคืนสอง", state:GetAttribute("Phase") == "search")
players.PlayerRemoving:fire(friend); setParent(friend, nil)
step(500, function() return state:GetAttribute("Phase") == "results" end)
check("แพ้เมื่อหมดหัวใจหรือหมดเวลา", state:GetAttribute("Phase") == "results" and not state:GetAttribute("Won"))
step(10); check("พร้อมเล่นต่อ", gui.Lobby.Visible and state:GetAttribute("Phase") == "idle")

if process.args[1] then
	local GhostView = requireMock(clientFolder.GhostView)
	for _, kind in { "teacher", "krasue", "pret" } do
		local view, out = GhostView.new(kind), {}
		GhostView.place(view, V(0, 0, 0), V(0, 0, 1), 1)
		check("ผีหันหน้าถูกทาง " .. kind, view.bits[1].part.CFrame ~= nil and lookAt(V(0, 0, 0), V(0, 0, 1)).LookVector.Z > 0.9)
		for _, bit in view.bits do
			local p = bit.part
			local cf, sz, c = p.CFrame, p.Size, p.Color
			local a, r, u = cf.Position, cf.RightVector, cf.UpVector
			table.insert(out, { s = { sz.X, sz.Y, sz.Z }, m = { a.X, a.Y, a.Z, r.X, r.Y, r.Z, u.X, u.Y, u.Z }, c = { c.R, c.G, c.B }, k = p.Material.Name, t = p.Transparency, h = p.Shape.Name })
		end
		shots["ghost " .. kind] = out
	end
end
check("มีอีเว้นต์ระหว่างเล่น", next(seenEvents) ~= nil)
if process.args[1] then fs.writeFile(process.args[1], serde.encode("json", shots)) end
local names = {}; for id in seenEvents do table.insert(names, id) end
print("play: " .. passed .. " passed, " .. #errors .. " failed; events seen: " .. table.concat(names, ","))
for _, e in errors do print("---", e) end
if #errors > 0 then process.exit(1) end
