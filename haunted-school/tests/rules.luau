-- ทดสอบกติกาและสมองผีนอก Studio
--   lune run tests/rules.luau                      กติกาทั้งหมด (เร็ว)
--   lune run tests/rules.luau sim <คน> <จาก> <ถึง>   จำลองเล่นจริงหลายคืน วัดความยาก
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")

-- Random ของ Roblox ไม่มีใน lune จึงทำตัวแทน
local Random = {}
function Random.new(seed)
	local state = (seed or 1) % 2147483647
	if state == 0 then state = 1 end
	local self = {}
	function self:NextNumber(a, b)
		state = state * 48271 % 2147483647
		local n = state / 2147483647
		return if a then a + n * (b - a) else n
	end
	function self:NextInteger(a, b) return math.min(b, a + math.floor(self:NextNumber() * (b - a + 1))) end
	function self:Shuffle(t) for i = #t, 2, -1 do local j = self:NextInteger(1, i); t[i], t[j] = t[j], t[i] end end
	return self
end

local cache = {}
local function load(path)
	if not cache[path] then
		local shared = { WaitForChild = function(_, name) return "src/shared/" .. name .. ".luau" end }
		cache[path] = luau.load(luau.compile(fs.readFile(path)), {
			debugName = path,
			environment = setmetatable({
				Vector3 = roblox.Vector3, Random = Random,
				game = { GetService = function() return { WaitForChild = function() return shared end } end },
				require = load,
			}, { __index = getfenv() }),
		})()
	end
	return cache[path]
end
local Config, Layout, Night = load("src/shared/Config.luau"), load("src/shared/Layout.luau"), load("src/server/Night.luau")
local V = roblox.Vector3.new

local passed, failed = 0, 0
local function check(name, ok, detail)
	if ok then passed += 1 else failed += 1; print("FAIL", name, detail) end
end

local function make(seed, players)
	local log = { events = {}, tp = {}, speed = {}, out = {} }
	local night
	night = Night.new({
		emit = function(kind, data) log.events[kind] = (log.events[kind] or 0) + 1 end,
		teleport = function(id, pos) night.students[id].pos = pos end,
		setSpeed = function(id, v) log.speed[id] = v end,
		onHide = function() end, onItems = function() end, onTaken = function() end,
		onPhase = function() end,
		onOut = function(id, e) log.out[id] = e end,
	}, seed)
	for i = 1, players or 1 do night:join(i, "P" .. i) end
	return night, log
end
local function run(night, seconds, each)
	for _ = 1, math.floor(seconds * 20) do night:step(0.05); if each then each() end end
end

local args = require("@lune/process").args
if args[1] ~= "sim" then
-- ผัง: ทุกห้องเดินถึงกัน ทุกจุดวางของอยู่ในห้อง ตู้ไม่ฝังกำแพง
for i in Layout.Nodes do
	local path = Layout.path(Layout.GhostStart, Layout.Nodes[i])
	local at, ok = Layout.GhostStart, true
	for _, p in path do ok = ok and Layout.clear(at, p, 0.4); at = p end
	check("path to node " .. i, ok, tostring(Layout.Nodes[i]))
end
for i, spot in Layout.Spots do
	local room = Layout.roomAt(spot.pos)
	check("spot " .. i, room and room.id == spot.room)
end
for i, l in Layout.Lockers do
	local front = l.pos + l.face * 3
	check("locker reachable " .. i, Layout.clear(l.pos, front) and #Layout.path(Layout.Hall, front) > 0)
end
check("wall blocks sight", not Layout.clear(V(-48, 0, -52), V(-16, 0, -52)))

-- เริ่มคืน
do
	local n = make(1)
	check("countdown", n.phase == "countdown")
	run(n, 10.2)
	check("search", n.phase == "search")
	local t, b, rooms = 0, 0, {}
	for _, item in n.items do
		if item.kind == "talisman" then t += 1; rooms[Layout.roomAt(item.pos).id] = true else b += 1 end
	end
	local count = 0; for _ in rooms do count += 1 end
	check("solo talismans, own rooms", t == 3 and count == 3 and b == 5)
	-- เก็บของจากไกลไม่ได้
	n.students[1].pos = V(0, 4, 52)
	local far; for _, item in n.items do if item.kind == "talisman" then far = item; break end end
	check("no remote pickup", not n:take(1, far.id) and not n:take(1, 999) and not n:take(77, 1))
	-- เก็บครบแล้วหนีได้
	n.ghost.state = "rest"; n.ghost.untilTime = 1e9
	n.students[1].pos = V(0, 4, 80); run(n, 0.2)
	check("cannot escape early", n.students[1].status == "in")
	for _, item in n.items do n.students[1].pos = item.pos; n:take(1, item.id) end
	check("escape phase", n.phase == "escape")
	check("no double pickup", not n:take(1, 1))
	n.students[1].pos = V(0, 4, 74); run(n, 0.1)
	check("won", n.phase == "results" and n.won and n.streak == 1)
	run(n, 8.2)
	check("back to idle", n.phase == "idle" and next(n.students) == nil)
	check("can join again", (n:join(1, "P1")))
end

-- ผีไล่จับ ห้องพยาบาล หมดหัวใจ
do
	local n, log = make(2); run(n, 10.2)
	local s, g = n.students[1], n.ghost
	run(n, 12.5)
	for h = 2, 0, -1 do
		s.safeUntil = 0; s.locker = nil
		g.pos = V(-40, 0, -27); g.dir = V(1, 0, 0); g.state = "patrol"; g.path = {}
		s.pos = V(0, 4, -27)
		run(n, 0.05); check("chases", g.state == "chase", g.state)
		run(n, 5)
		check("hearts " .. h, s.hearts == h, s.hearts)
	end
	check("lost", n.phase == "results" and not n.won and log.out[1] == false)
end

-- ซ่อนในตู้
do
	local n = make(3); run(n, 23)
	local s, g = n.students[1], n.ghost
	g.state = "rest"; g.untilTime = n.now + 1; s.safeUntil = 0
	local spot = Layout.Lockers[1]
	s.pos = V(spot.pos.X, 4, spot.pos.Z) + spot.face * 3
	check("hide", n:hide(1, 1) and s.locker == 1)
	g.pos = spot.pos + spot.face * 12; g.dir = -spot.face; g.state = "search"; g.untilTime = n.now + 2
	run(n, 1.5); check("hidden is not seen", s.hearts == 3 and g.state ~= "chase")
	g.state = "rest"; g.untilTime = 1e9
	run(n, 15); check("cannot hide forever", s.locker == nil)
	check("hide cooldown", not n:hide(1, 1))
	-- มุดตู้ต่อหน้าผี = โดนลากออกมา
	n.now += 10; g.pos = spot.pos + spot.face * 12; g.dir = -spot.face; g.state = "chase"; g.target = 1; g.lastSeen = n.now
	n:hide(1, 1); run(n, 0.1); check("dragged out", s.hearts == 2, s.hearts)
end

-- วิ่ง: เหนื่อยแล้วหยุด
do
	local n, log = make(4); run(n, 10.2)
	local s = n.students[1]; n.ghost.untilTime = 1e9
	s.wantSprint = true; s.moving = true; run(n, 1); check("sprint", log.speed[1] == Config.Player.Sprint)
	run(n, 4); check("tired", log.speed[1] == Config.Player.Walk)
	s.battery = 1; s.light = true; run(n, 2); check("battery dies", not s.light)
	n:toggleLight(1); check("no light when empty", not s.light)
	n:leave(1); run(n, 0.1); check("leave -> idle", n.phase == "idle")
end

-- หมดเวลา + อีเว้นต์สุ่ม + ผีเร็วไม่เกินคนวิ่ง
do
	local n, log = make(5); run(n, 10.2); n.streak = 50
	local seen, fastest = {}, 0
	run(n, 481, function()
		n.students[1].safeUntil = n.now + 1
		if n.event then seen[n.event.id] = true end
		if n:playing() then fastest = math.max(fastest, n:ghostSpeed()) end
	end)
	local kinds = 0; for _ in seen do kinds += 1 end
	check("time up = lose", n.phase == "results" and not n.won, n.phase)
	check("events vary", (log.events.event or 0) >= 6 and kinds >= 4, kinds)
	check("ghost never outruns sprint", fastest < Config.Player.Sprint, fastest)
end

-- หมดเวลาตอนอยู่ในตู้: ต้องออกจากตู้ก่อนถูกส่งกลับ ไม่ใช่กลับกัน
do
	local n = make(9); run(n, 10.2)
	local order = {}
	n.env.onHide = function(_, l) table.insert(order, if l then "in" else "out") end
	n.env.onOut = function() table.insert(order, "lobby") end
	n.ghost.untilTime = 1e9; n.students[1].pos = Layout.Lockers[1].pos; n:hide(1, 1); n.endsAt = n.now; run(n, 0.1)
	check("time up in locker", table.concat(order, " ") == "in out lobby", table.concat(order, " "))
end

-- เข้าทีหลัง
do
	local n = make(6); run(n, 10.2)
	check("late join ok", (n:join(2, "B")) and n.students[2].pos.Z < 70)
	n.ghost.untilTime = 1e9; run(n, 61); check("too late", not n:join(3, "C"))
end

else
-- เล่นจริง 200 คืนด้วยผู้เล่นจำลอง: ใช้วัดความยาก และดูว่าไม่มีเกมค้าง
do
	local setup = { tonumber(args[2]), args[2] .. " players" }
	local from, to = tonumber(args[3]), tonumber(args[4])
	local wins, total, caught, seconds = 0, to - from + 1, 0, 0
	local byGhost = {}
	for seed = from, to do
		local n, log = make(seed * 7919, setup[1])
		local rng = Random.new(seed + 5)
		run(n, 10.1)
		local kind = n.ghost.kind.id
		local plan = {}
		local guard = 0
		while n:playing() and guard < 12000 do
			guard += 1
			for id, s in n.students do
				if s.status == "in" and not s.locker then
					local p = plan[id] or { path = {}, visited = {} }; plan[id] = p
					local g = n.ghost
					local danger = (V(g.pos.X, 0, g.pos.Z) - V(s.pos.X, 0, s.pos.Z)).Magnitude
					local chased = g.state == "chase" and g.target == id
					s.wantSprint = chased or (danger < 35 and Layout.clear(g.pos, s.pos))
					if s.wantSprint and not p.flee then p.flee = true; p.path = {} elseif not s.wantSprint and p.flee and danger > 40 then p.flee = false; p.path = {} end
					-- ซ่อนเมื่อพ้นสายตา
					if chased and not n:canSee(s) then for i, l in Layout.Lockers do if (V(l.pos.X, 0, l.pos.Z) - V(s.pos.X, 0, s.pos.Z)).Magnitude < 8 then n:hide(id, i) end end end
					for _, item in n.items do if not item.taken and (item.pos - s.pos).Magnitude < 7 and Layout.clear(item.pos, s.pos) then n:take(id, item.id) end end
					if #p.path == 0 then
						local goal
						if p.flee then
							local best = -1
							for i = 1, #Layout.Rooms do local node = Layout.Nodes[i]; local score = (node - g.pos).Magnitude - (node - s.pos).Magnitude * 0.6; if score > best then best, goal = score, node end end
						elseif n.phase == "escape" then goal = V(0, 0, 76)
						else
							-- ผู้เล่นไม่รู้ว่าของอยู่ไหน: สุ่มเดินห้องที่ยังไม่ได้ค้น
							local left = {}
							for i, spot in Layout.Spots do if not p.visited[i] then table.insert(left, i) end end
							if #left == 0 then p.visited = {}; left = { 1 } end
							table.sort(left, function(a, b) return (Layout.Spots[a].pos - s.pos).Magnitude < (Layout.Spots[b].pos - s.pos).Magnitude end)
							local pick = left[rng:NextInteger(1, math.min(4, #left))]; p.visited[pick] = true; goal = Layout.Spots[pick].pos
						end
						p.path = Layout.path(V(s.pos.X, 0, s.pos.Z), V(goal.X, 0, goal.Z))
					end
					s.moving = #p.path > 0
					local budget = (s.sprinting and Config.Player.Sprint or Config.Player.Walk) * 0.05
					local o = p.path[1] and p.path[1] - V(s.pos.X, 0, s.pos.Z)
					if o then
						if o.Magnitude <= budget then s.pos = V(p.path[1].X, 4, p.path[1].Z); table.remove(p.path, 1) else s.pos += o.Unit * budget end
					end
				end
			end
			n:step(0.05)
		end
		check("night ends " .. seed, n.phase == "results", n.phase)
		byGhost[kind] = byGhost[kind] or { 0, 0 }; byGhost[kind][2] += 1
		if n.won then wins += 1; byGhost[kind][1] += 1 end
		caught += log.events.caught or 0; seconds += n.now - n.startedAt
	end
	local parts = {}; for k, v in byGhost do table.insert(parts, k .. " " .. v[1] .. "/" .. v[2]) end
	print(setup[2], "win", wins .. "/" .. total, "caught/night", caught / total, "avg sec", math.floor(seconds / total), table.concat(parts, ", "))
end
end
print(passed .. " passed, " .. failed .. " failed")
if failed > 0 then require("@lune/process").exit(1) end
