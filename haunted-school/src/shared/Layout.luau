--!strict
-- ผังโรงเรียน: ใช้ร่วมกันทั้งตัวสร้างแผนที่ สายตาผี และเส้นทางเดินของผี
-- ทางเดินเป็นวงรอบสนามกลาง ห้องอยู่ด้านนอก ทุกห้องมีสองประตู จึงไม่มีทางตัน

export type Wall = { x0: number, z0: number, x1: number, z1: number }
export type Gap = { pos: Vector3, normal: Vector3, width: number }
export type Room = { id: string, name: string, center: Vector3, size: Vector3 }

local Layout = {}

Layout.Height = 13
Layout.Thickness = 1
Layout.DoorHeight = 9

Layout.Rooms = {
	{ id = "class", name = "ห้อง ป.4/1", center = Vector3.new(-48, 0, -52), size = Vector3.new(32, 0, 36) },
	{ id = "science", name = "ห้องวิทยาศาสตร์", center = Vector3.new(-16, 0, -52), size = Vector3.new(32, 0, 36) },
	{ id = "music", name = "ห้องดนตรีไทย", center = Vector3.new(16, 0, -52), size = Vector3.new(32, 0, 36) },
	{ id = "toilet", name = "ห้องน้ำ", center = Vector3.new(48, 0, -52), size = Vector3.new(32, 0, 36) },
	{ id = "library", name = "ห้องสมุด", center = Vector3.new(-82, 0, -17), size = Vector3.new(36, 0, 34) },
	{ id = "nurse", name = "ห้องพยาบาล", center = Vector3.new(-82, 0, 17), size = Vector3.new(36, 0, 34) },
	{ id = "canteen", name = "โรงอาหาร", center = Vector3.new(82, 0, -17), size = Vector3.new(36, 0, 34) },
	{ id = "office", name = "ห้องครูใหญ่", center = Vector3.new(82, 0, 17), size = Vector3.new(36, 0, 34) },
	{ id = "computer", name = "ห้องคอมพิวเตอร์", center = Vector3.new(-39, 0, 52), size = Vector3.new(50, 0, 36) },
	{ id = "dance", name = "ห้องนาฏศิลป์", center = Vector3.new(39, 0, 52), size = Vector3.new(50, 0, 36) },
} :: { Room }

Layout.Hall = Vector3.new(0, 0, 52)
Layout.Nurse = Vector3.new(-82, 4, 17)
Layout.ExitZ = 73
Layout.LobbySpawn = Vector3.new(0, 4, 150)
Layout.LobbyGate = Vector3.new(0, 3, 84)
Layout.GhostStart = Vector3.new(0, 0, -27)

Layout.Walls = {} :: { Wall }
Layout.Gaps = {} :: { Gap }

local DOOR = 7

local function line(alongX: boolean, fixed: number, from: number, to: number, gaps: { { number } }?)
	local cursor = from
	local function add(a: number, b: number)
		if b - a > 0.01 then
			local h = Layout.Thickness / 2
			table.insert(Layout.Walls, if alongX
				then { x0 = a, x1 = b, z0 = fixed - h, z1 = fixed + h }
				else { x0 = fixed - h, x1 = fixed + h, z0 = a, z1 = b })
		end
	end
	for _, gap in gaps or {} do
		local at, width = gap[1], gap[2] or DOOR
		add(cursor, at - width / 2)
		cursor = at + width / 2
		table.insert(Layout.Gaps, {
			pos = if alongX then Vector3.new(at, 0, fixed) else Vector3.new(fixed, 0, at),
			normal = if alongX then Vector3.new(0, 0, 1) else Vector3.new(1, 0, 0),
			width = width,
		})
	end
	add(cursor, to)
end

-- แถวเหนือ
line(true, -70, -64, 64)
line(true, -34, -64, 64, { { -57 }, { -39 }, { -25 }, { -7 }, { 7 }, { 25 }, { 39 }, { 57 } })
for _, x in { -64, -32, 0, 32, 64 } do
	line(false, x, -70, -34)
end
-- ตะวันตก / ตะวันออก
for _, side in { -1, 1 } do
	line(false, 100 * side, -34, 34)
	line(false, 64 * side, -34, 34, { { -25 }, { -9 }, { 9 }, { 25 } })
	for _, z in { -34, 0, 34 } do
		line(true, z, math.min(64 * side, 100 * side), math.max(64 * side, 100 * side))
	end
end
-- แถวใต้ และโถงทางเข้า
line(true, 70, -64, 64, { { 0, 8 } })
line(true, 34, -64, 64, { { -51 }, { -27 }, { 0, 10 }, { 27 }, { 51 } })
for _, x in { -64, -14, 14, 64 } do
	line(false, x, 34, 70)
end
-- สนามกลาง
line(true, -20, -50, 50, { { 0, 10 } })
line(true, 20, -50, 50, { { 0, 10 } })
line(false, -50, -20, 20, { { 0, 8 } })
line(false, 50, -20, 20, { { 0, 8 } })

-- เส้นตรงจาก a ถึง b ไม่ชนกำแพงหรือไม่ (มองจากด้านบน) pad = เผื่อความกว้างตัว
function Layout.clear(a: Vector3, b: Vector3, pad: number?): boolean
	local p = pad or 0
	local dx, dz = b.X - a.X, b.Z - a.Z
	for _, w in Layout.Walls do
		local t0, t1 = 0, 1
		local hit = true
		for axis = 1, 2 do
			local o = if axis == 1 then a.X else a.Z
			local d = if axis == 1 then dx else dz
			local lo = (if axis == 1 then w.x0 else w.z0) - p
			local hi = (if axis == 1 then w.x1 else w.z1) + p
			if math.abs(d) < 1e-6 then
				if o <= lo or o >= hi then
					hit = false
					break
				end
			else
				local n, f = (lo - o) / d, (hi - o) / d
				if n > f then
					n, f = f, n
				end
				t0, t1 = math.max(t0, n), math.min(t1, f)
				if t0 >= t1 then
					hit = false
					break
				end
			end
		end
		if hit then
			return false
		end
	end
	return true
end

-- กราฟเส้นทางเดินผี
Layout.Nodes = {} :: { Vector3 }
Layout.Edges = {} :: { { { to: number, cost: number } } }

for _, room in Layout.Rooms do
	table.insert(Layout.Nodes, room.center)
end
for _, corner in { { -57, -27 }, { 57, -27 }, { -57, 27 }, { 57, 27 } } do
	table.insert(Layout.Nodes, Vector3.new(corner[1], 0, corner[2]))
end
table.insert(Layout.Nodes, Layout.Hall)
table.insert(Layout.Nodes, Vector3.new(0, 0, 0))
for _, gap in Layout.Gaps do
	if gap.pos.Z < 69 then -- ไม่รวมประตูทางออก
		table.insert(Layout.Nodes, gap.pos)
		table.insert(Layout.Nodes, gap.pos + gap.normal * 6)
		table.insert(Layout.Nodes, gap.pos - gap.normal * 6)
	end
end
for i in Layout.Nodes do
	Layout.Edges[i] = {}
end
for i, a in Layout.Nodes do
	for j = i + 1, #Layout.Nodes do
		local cost = (a - Layout.Nodes[j]).Magnitude
		if cost <= 45 and Layout.clear(a, Layout.Nodes[j], 1.5) then
			table.insert(Layout.Edges[i], { to = j, cost = cost })
			table.insert(Layout.Edges[j], { to = i, cost = cost })
		end
	end
end

function Layout.nearestNode(pos: Vector3): number
	local best, bestCost = 1, math.huge
	for i, node in Layout.Nodes do
		local cost = Vector3.new(node.X - pos.X, 0, node.Z - pos.Z).Magnitude
		if not Layout.clear(pos, node, 0.3) then
			cost += 1000 -- เลือกจุดที่เดินถึงกันได้ก่อน
		end
		if cost < bestCost then
			best, bestCost = i, cost
		end
	end
	return best
end

function Layout.path(from: Vector3, to: Vector3): { Vector3 }
	if Layout.clear(from, to, 1) then
		return { to }
	end
	local start, goal = Layout.nearestNode(from), Layout.nearestNode(to)
	local cost, previous, done = { [start] = 0 }, {} :: { [number]: number }, {}
	while true do
		local current, best = nil, math.huge
		for node, c in cost do
			if not done[node] and c < best then
				current, best = node, c
			end
		end
		if not current or current == goal then
			break
		end
		done[current] = true
		for _, edge in Layout.Edges[current] do
			local c = best + edge.cost
			if c < (cost[edge.to] or math.huge) then
				cost[edge.to] = c
				previous[edge.to] = current
			end
		end
	end
	local path = { to }
	local node: number? = goal
	while node do
		table.insert(path, 1, Layout.Nodes[node])
		node = previous[node]
	end
	return path
end

function Layout.roomAt(pos: Vector3): Room?
	for _, room in Layout.Rooms do
		if math.abs(pos.X - room.center.X) <= room.size.X / 2 and math.abs(pos.Z - room.center.Z) <= room.size.Z / 2 then
			return room
		end
	end
	return nil
end

-- จุดวางของ: ห้องละ 3 จุด (บนโต๊ะที่ตัวสร้างแผนที่วางไว้ให้ตรงกัน)
Layout.Spots = {} :: { { room: string, pos: Vector3 } }
for _, room in Layout.Rooms do
	local w, d = room.size.X / 2 - 6, room.size.Z / 2 - 6
	for _, o in { { -w, -d }, { w, d }, { w, -d } } do
		table.insert(Layout.Spots, { room = room.id, pos = room.center + Vector3.new(o[1], 3.6, o[2]) })
	end
end

-- ตู้ล็อกเกอร์ไว้ซ่อน: ห้องละตู้ และตามทางเดิน (face = ทิศที่หันออก)
Layout.Lockers = {} :: { { pos: Vector3, face: Vector3 } }
for _, room in Layout.Rooms do
	local alongX = math.abs(room.center.X) < 70
	local out = if alongX then Vector3.new(0, 0, math.sign(room.center.Z)) else Vector3.new(math.sign(room.center.X), 0, 0)
	local half = if alongX then room.size.Z / 2 else room.size.X / 2
	table.insert(Layout.Lockers, { pos = room.center + out * (half - 2.2), face = -out })
end
for _, side in { -1, 1 } do
	for _, x in { -30, 30 } do
		table.insert(Layout.Lockers, { pos = Vector3.new(x, 0, 22.2 * side), face = Vector3.new(0, 0, side) })
	end
end

return Layout
