-- Turns the three imported meshes into wearable Accessories.
-- 1. In Studio, import models/RedPandaHood.fbx, RedPandaTail.fbx, RedPandaScarf.fbx (they land in Workspace).
-- 2. Paste this whole file into the Command Bar and press Enter.
-- Result: ServerStorage.RedPandaOutfit. If the pieces face backwards, set FLIP = true and run it again.
local FLIP = false

local ITEMS = {
	RedPandaHood = { size = Vector3.new(2.1, 2.1651, 2.0741), center = Vector3.new(-0.0, -0.3278, -0.0291), kind = "Hat", attachment = "HatAttachment" },
	RedPandaTail = { size = Vector3.new(2.8698, 3.512, 2.0415), center = Vector3.new(-1.188, 0.2062, 0.8312), kind = "Back", attachment = "BodyBackAttachment" },
	RedPandaScarf = { size = Vector3.new(2.6706, 1.3581, 1.814), center = Vector3.new(0.0277, -0.3459, -0.058), kind = "Neck", attachment = "NeckAttachment" },
}

local old = game.ServerStorage:FindFirstChild("RedPandaOutfit")
local folder = Instance.new("Folder")
folder.Name = "RedPandaOutfit"

local function findMesh(name)
	for _, d in ipairs(workspace:GetDescendants()) do
		if d:IsA("MeshPart") then
			local p = d.Parent
			if d.Name == name or (p and p ~= workspace and p.Name == name) then return d end
		end
	end
end

local made = 0
for name, item in pairs(ITEMS) do
	local source = findMesh(name)
	if source then
		local handle = source:Clone()
		handle.Name = "Handle"
		handle.Size = item.size
		handle.Anchored, handle.CanCollide, handle.Massless = false, false, true

		local att = Instance.new("Attachment")
		att.Name = item.attachment
		local turn = FLIP and CFrame.Angles(0, math.pi, 0) or CFrame.new()
		att.CFrame = turn * CFrame.new(-item.center)
		att.Parent = handle

		local scale = Instance.new("StringValue")
		scale.Name = "AvatarPartScaleType"
		scale.Value = "Classic"
		scale.Parent = handle

		local acc = Instance.new("Accessory")
		acc.Name = name
		acc.AccessoryType = Enum.AccessoryType[item.kind]
		handle.Parent = acc
		acc.Parent = folder
		made = made + 1
	else
		warn("Not found in Workspace: " .. name)
	end
end

if made > 0 then
	if old then old:Destroy() end
	folder.Parent = game.ServerStorage
end
print("Red panda outfit: " .. made .. " of 3 accessories ready in ServerStorage")
