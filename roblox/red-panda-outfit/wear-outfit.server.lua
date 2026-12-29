-- Script for ServerScriptService: every player spawns wearing the outfit.
-- Upload RedPandaShirt.png / RedPandaPants.png first, then put the template ids here (0 = leave as is).
local SHIRT_ID, PANTS_ID = 0, 0

local Players = game:GetService("Players")
local outfit = game:GetService("ServerStorage"):WaitForChild("RedPandaOutfit")

local function cloth(character, class, property, id)
	if id == 0 then return end
	local item = character:FindFirstChildOfClass(class) or Instance.new(class)
	item[property] = "rbxassetid://" .. id
	item.Parent = character
end

local function dress(player, character)
	local humanoid = character:WaitForChild("Humanoid")
	if not player:HasAppearanceLoaded() then player.CharacterAppearanceLoaded:Wait() end
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Accessory") then child:Destroy() end -- hair and hats would poke through the hood
	end
	cloth(character, "Shirt", "ShirtTemplate", SHIRT_ID)
	cloth(character, "Pants", "PantsTemplate", PANTS_ID)
	for _, acc in ipairs(outfit:GetChildren()) do humanoid:AddAccessory(acc:Clone()) end
end

local function onPlayer(player)
	player.CharacterAdded:Connect(function(character) dress(player, character) end)
	if player.Character then dress(player, player.Character) end
end
Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do task.spawn(onPlayer, player) end
