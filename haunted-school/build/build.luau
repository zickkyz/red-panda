-- ประกอบไฟล์เกม:  lune run build/build.luau   ->  HauntedSchool.rbxlx
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local serde = require("@lune/serde")
local process = require("@lune/process")
local roblox = require("@lune/roblox")

local R = roblox
-- lookAt ของ lune หันกลับด้านกับ Roblox จริง จึงคำนวณเอง
local function lookAt(from, to)
	local look = (to - from).Unit
	local right = look:Cross(R.Vector3.new(0, 1, 0)).Unit
	return R.CFrame.fromMatrix(from, right, right:Cross(look), -look)
end
local env = { Instance = R.Instance, Vector3 = R.Vector3, CFrame = R.CFrame, Color3 = R.Color3, Enum = R.Enum, UDim2 = R.UDim2, lookAt = lookAt }
local function load(path)
	return luau.load(luau.compile(fs.readFile(path)), { debugName = path, environment = env })()
end

local Layout = load("src/shared/Layout.luau")
local game = R.Instance.new("DataModel")
local workspace = game:GetService("Workspace")
workspace.StreamingEnabled = false
workspace.FallenPartsDestroyHeight = -200

local map = load("build/School.luau")(env, Layout)
map.Parent = workspace

-- แสงกลางคืน
local Lighting = game:GetService("Lighting")
Lighting.TimeOfDay = "00:24:00"
Lighting.Brightness = 1
Lighting.Ambient = R.Color3.fromRGB(34, 38, 50)
Lighting.OutdoorAmbient = R.Color3.fromRGB(52, 60, 84)
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.3
Lighting.EnvironmentSpecularScale = 0.3
local function child(class, name, props)
	local i = R.Instance.new(class)
	i.Name = name
	for k, v in props do i[k] = v end
	i.Parent = Lighting
end
child("Atmosphere", "Atmosphere", { Density = 0.38, Offset = 0, Color = R.Color3.fromRGB(88, 100, 128), Decay = R.Color3.fromRGB(30, 34, 50), Glare = 0, Haze = 1.6 })
child("ColorCorrectionEffect", "Mood", { TintColor = R.Color3.fromRGB(225, 232, 255), Saturation = -0.18, Contrast = 0.08, Brightness = 0 })
child("BloomEffect", "Bloom", { Intensity = 0.5, Size = 20, Threshold = 1.4 })

local function script(class, name, path, parent)
	local s = R.Instance.new(class)
	s.Name = name
	s.Source = fs.readFile(path)
	s.Parent = parent
end
local shared = R.Instance.new("Folder")
shared.Name = "Shared"
shared.Parent = game:GetService("ReplicatedStorage")
script("ModuleScript", "Config", "src/shared/Config.luau", shared)
script("ModuleScript", "Layout", "src/shared/Layout.luau", shared)
local server = game:GetService("ServerScriptService")
script("ModuleScript", "Night", "src/server/Night.luau", server)
script("Script", "Main", "src/server/Main.server.luau", server)
local starter = game:GetService("StarterPlayer")
starter.CharacterWalkSpeed = 16
local client = R.Instance.new("StarterPlayerScripts")
client.Parent = starter
script("ModuleScript", "Hud", "src/client/Hud.luau", client)
script("ModuleScript", "UiArt", "src/client/UiArt.luau", client)
script("ModuleScript", "GhostView", "src/client/GhostView.luau", client)
script("LocalScript", "Main", "src/client/Main.client.luau", client)
local players = game:GetService("Players")
players.RespawnTime = 3

fs.writeFile("HauntedSchool.rbxlx", R.serializePlace(game, true))
local parts = 0
local dump = {}
for _, p in map:GetDescendants() do
	if p:IsA("BasePart") then
		parts += 1
		local light = p:FindFirstChildOfClass("PointLight")
		local gui = p:FindFirstChildOfClass("SurfaceGui")
		table.insert(dump, {
			n = p.Name, s = { p.Size.X, p.Size.Y, p.Size.Z }, m = { p.CFrame.Position.X, p.CFrame.Position.Y, p.CFrame.Position.Z, p.CFrame.RightVector.X, p.CFrame.RightVector.Y, p.CFrame.RightVector.Z, p.CFrame.UpVector.X, p.CFrame.UpVector.Y, p.CFrame.UpVector.Z },
			c = { p.Color.R, p.Color.G, p.Color.B }, k = p.Material.Name, t = p.Transparency, h = p:IsA("Part") and p.Shape.Name or "Block",
			l = light and { light.Color.R, light.Color.G, light.Color.B, light.Range, light.Brightness } or nil,
			x = gui and gui:FindFirstChildOfClass("TextLabel").Text or nil,
		})
	end
end
print("HauntedSchool.rbxlx", parts .. " parts")
-- ใส่ที่อยู่ไฟล์ต่อท้ายเพื่อส่งออกฉากเป็น JSON ไว้ดูภาพตัวอย่าง
if process.args[1] then
	fs.writeFile(process.args[1], serde.encode("json", dump))
end
