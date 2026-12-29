--!strict
-- กติกาทั้งคืน + สมองผี เซิร์ฟเวอร์ตัดสินทุกอย่าง
-- ไม่แตะ Instance ของ Roblox โดยตรง จึงทดสอบนอก Studio ได้

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Layout = require(Shared:WaitForChild("Layout"))

export type Student = {
	id: number,
	name: string,
	pos: Vector3,
	status: string, -- in | out | escaped
	hearts: number,
	stamina: number,
	battery: number,
	light: boolean,
	wantSprint: boolean,
	moving: boolean,
	sprinting: boolean,
	tired: boolean,
	locker: number?,
	hideUntil: number,
	hideReady: number,
	safeUntil: number,
	found: number,
}

export type Item = { id: number, kind: string, pos: Vector3, taken: boolean }

export type Env = {
	emit: (kind: string, data: any) -> (), -- (แจ้งทุกคน)
	teleport: (id: number, pos: Vector3) -> (),
	setSpeed: (id: number, speed: number) -> (),
	onHide: (id: number, locker: number?) -> (),
	onItems: (items: { Item }) -> (),
	onTaken: (item: Item) -> (),
	onPhase: (phase: string) -> (),
	onOut: (id: number, escaped: boolean) -> (),
}

local Night = {}
Night.__index = Night

local function flat(v: Vector3): Vector3
	return Vector3.new(v.X, 0, v.Z)
end

function Night.new(env: Env, seed: number)
	local self = setmetatable({}, Night)
	self.env = env
	self.rng = Random.new(seed)
	self.now = 0
	self.phase = "idle" -- idle | countdown | search | escape | results
	self.endsAt = 0
	self.startedAt = 0
	self.streak = 0
	self.won = false
	self.found = 0
	self.need = 0
	self.crowd = 1
	self.students = {} :: { [number]: Student }
	self.items = {} :: { Item }
	self.lockers = {} :: { [number]: number }
	self.event = nil :: any
	self.eventEnds = 0
	self.nextEvent = 0
	self.lastEvent = ""
	self.ghost = {
		kind = Config.Ghosts[1],
		pos = Layout.GhostStart,
		dir = Vector3.new(0, 0, 1),
		state = "rest", -- rest | patrol | investigate | chase | search
		target = nil :: number?,
		lastSeen = 0,
		lastPos = Layout.GhostStart,
		untilTime = 0,
		path = {} :: { Vector3 },
		repathAt = 0,
	}
	return self
end

export type Night = typeof(Night.new((nil :: any) :: Env, 0))

function Night.playing(self: Night): boolean
	return self.phase == "search" or self.phase == "escape"
end

function Night.active(self: Night): { Student }
	local list = {}
	for _, s in self.students do
		if s.status == "in" then
			table.insert(list, s)
		end
	end
	return list
end

function Night.hallSpot(self: Night): Vector3
	return Layout.Hall + Vector3.new(self.rng:NextNumber(-8, 8), 4, self.rng:NextNumber(-6, 8))
end

function Night.join(self: Night, id: number, name: string): (boolean, string?)
	if self.students[id] then
		return false, "เข้าร่วมแล้ว"
	end
	local late = self:playing()
	if self.phase == "results" or self.phase == "escape" or (late and self.now - self.startedAt > Config.Round.LateJoin) then
		return false, "คืนนี้เริ่มไปแล้ว รอคืนถัดไปนะ"
	end
	self.students[id] = {
		id = id, name = name, pos = Layout.LobbySpawn, status = "in",
		hearts = Config.Player.Hearts, stamina = 100, battery = 100,
		light = false, wantSprint = false, moving = false, sprinting = false, tired = false,
		locker = nil, hideUntil = 0, hideReady = 0, safeUntil = 0, found = 0,
	}
	if late then
		self:enter(self.students[id])
	elseif self.phase == "idle" then
		self:setPhase("countdown", Config.Round.Countdown)
	end
	return true, nil
end

function Night.leave(self: Night, id: number)
	local s = self.students[id]
	if s then
		self:unhide(s)
		self.students[id] = nil
	end
end

function Night.setPhase(self: Night, phase: string, seconds: number)
	self.phase = phase
	self.endsAt = self.now + seconds
	self.env.onPhase(phase)
end

function Night.enter(self: Night, s: Student)
	s.pos = self:hallSpot()
	s.safeUntil = self.now + Config.Player.SafeTime
	s.light = true
	s.hearts = if self.crowd >= 3 then Config.Player.GroupHearts else Config.Player.Hearts
	self.env.teleport(s.id, s.pos)
	self.env.setSpeed(s.id, Config.Player.Walk)
end

function Night.begin(self: Night)
	self.startedAt = self.now
	self.found = 0
	self.won = false
	self.crowd = #self:active()
	self.need = math.min(Config.Round.TalismansBase + self.crowd, Config.Round.TalismansMax)
	self.event = nil
	self.nextEvent = self.now + self.rng:NextNumber(Config.Events.Every[1], Config.Events.Every[2])
	table.clear(self.lockers)

	-- สุ่มของ: ยันต์ไม่ซ้ำห้อง แบตเตอรี่ลงจุดที่เหลือ
	local spots = table.clone(Layout.Spots)
	self.rng:Shuffle(spots)
	table.clear(self.items)
	local usedRooms = {}
	local rest = {}
	local talismans, batteries = 0, 0
	for _, spot in spots do
		if talismans < self.need and not usedRooms[spot.room] then
			usedRooms[spot.room] = true
			talismans += 1
			table.insert(self.items, { id = #self.items + 1, kind = "talisman", pos = spot.pos, taken = false })
		else
			table.insert(rest, spot)
		end
	end
	for _, spot in rest do
		if batteries < Config.Round.Batteries then
			batteries += 1
			table.insert(self.items, { id = #self.items + 1, kind = "battery", pos = spot.pos, taken = false })
		end
	end
	self.env.onItems(self.items)

	local g = self.ghost
	g.kind = Config.Ghosts[self.rng:NextInteger(1, #Config.Ghosts)]
	g.pos = Layout.GhostStart
	g.state = "rest"
	g.untilTime = self.now + Config.Ghost.StartDelay
	g.target = nil
	g.path = {}

	self:setPhase("search", Config.Round.Length)
	for _, s in self:active() do
		self:enter(s)
	end
	self.env.emit("ghost", { id = g.kind.id, name = g.kind.name, hint = g.kind.hint })
end

function Night.finish(self: Night, won: boolean)
	self.won = won
	self.streak = if won then self.streak + 1 else 0
	self.event = nil
	for _, s in self.students do
		self:unhide(s)
	end
	self:setPhase("results", Config.Round.Results)
end

-- การกดของผู้เล่น ---------------------------------------------------------

function Night.take(self: Night, id: number, itemId: number): boolean
	local s, item = self.students[id], self.items[itemId]
	if not s or s.status ~= "in" or s.locker or not self:playing() or not item or item.taken then
		return false
	end
	if (s.pos - item.pos).Magnitude > Config.Player.Reach then
		return false
	end
	item.taken = true
	self.env.onTaken(item)
	if item.kind == "battery" then
		s.battery = math.min(100, s.battery + Config.Player.BatteryPickup)
		self.env.emit("battery", { id = id })
		return true
	end
	self.found += 1
	s.found += 1
	self.env.emit("talisman", { id = id, name = s.name, found = self.found })
	if self.found >= self.need then
		-- เปลี่ยนช่วงแต่เวลาเดิมยังเดินต่อ
		self.phase = "escape"
		self.env.onPhase("escape")
	end
	return true
end

function Night.hide(self: Night, id: number, locker: number): boolean
	local s, spot = self.students[id], Layout.Lockers[locker]
	if not s or s.status ~= "in" or not self:playing() then
		return false
	end
	if s.locker then
		self:unhide(s)
		return true
	end
	if not spot or self.lockers[locker] or self.now < s.hideReady or flat(s.pos - spot.pos).Magnitude > Config.Player.Reach then
		return false
	end
	s.locker = locker
	s.hideUntil = self.now + Config.Player.MaxHide
	s.light = false
	self.lockers[locker] = id
	self.env.onHide(id, locker)
	return true
end

function Night.unhide(self: Night, s: Student)
	if s.locker then
		self.lockers[s.locker] = nil
		s.locker = nil
		s.hideReady = self.now + Config.Player.HideCooldown
		self.env.onHide(s.id, nil)
	end
end

function Night.toggleLight(self: Night, id: number)
	local s = self.students[id]
	if s and s.status == "in" and self:playing() and not s.locker then
		s.light = not s.light and s.battery > 0
	end
end

-- ผี ---------------------------------------------------------------------

function Night.canSee(self: Night, s: Student): boolean
	local g = self.ghost
	if s.status ~= "in" or s.locker or self.now < s.safeUntil then
		return false
	end
	local offset = flat(s.pos - g.pos)
	local distance = offset.Magnitude
	local range = g.kind.sight + (if s.light then Config.Ghost.LightBonus else 0)
	if self.event and self.event.sight then
		range *= self.event.sight
	end
	if distance > range then
		return false
	end
	-- ใกล้มากๆ รู้ตัวเสมอ ไม่งั้นต้องอยู่ในมุมมอง
	if distance > 9 and offset.Unit:Dot(g.dir) < math.cos(math.rad(Config.Ghost.HalfView)) then
		return false
	end
	return Layout.clear(g.pos, s.pos)
end

function Night.ghostSpeed(self: Night): number
	local g = self.ghost
	local speed = if g.state == "chase" then g.kind.chase
		elseif g.state == "investigate" then (g.kind.patrol + g.kind.chase) / 2
		else g.kind.patrol
	speed *= 1 + Config.Ghost.NightSpeed * math.min(self.streak, Config.Ghost.MaxNightBonus)
	speed *= if self.crowd <= 1 then Config.Ghost.SoloSpeed else 1 + Config.Ghost.CrowdSpeed * (self.crowd - 1)
	if self.phase == "escape" then
		speed *= Config.Ghost.EscapeSpeed
	end
	if self.event and self.event.speed then
		speed *= self.event.speed
	end
	-- ไม่ให้เร็วกว่าคนวิ่งเต็มที่ จะได้มีทางหนีเสมอ
	return math.min(speed, Config.Player.Sprint - 0.5)
end

function Night.goTo(self: Night, state: string, pos: Vector3)
	local g = self.ghost
	g.state = state
	g.path = Layout.path(g.pos, flat(pos))
	g.repathAt = self.now + 0.4
end

function Night.patrol(self: Night)
	local active = self:active()
	local goal = Layout.Nodes[self.rng:NextInteger(1, #Layout.Rooms)]
	-- ครึ่งหนึ่งเดินไปแถวๆ คน เกมจะได้ไม่เงียบเกินไป
	if #active > 0 and self.rng:NextNumber() < 0.5 then
		local near = active[self.rng:NextInteger(1, #active)].pos
		local best = math.huge
		for i, room in Layout.Rooms do
			local distance = flat(room.center - near).Magnitude + self.rng:NextNumber(0, 45)
			if distance < best then
				goal, best = Layout.Nodes[i], distance
			end
		end
	end
	self:goTo("patrol", goal)
end

-- ตัวละครตายเอง (กดรีเซ็ต) เสียหัวใจเหมือนถูกจับ จะได้ใช้หนีผีฟรีๆ ไม่ได้
function Night.died(self: Night, id: number)
	local s = self.students[id]
	if not s or s.status ~= "in" or not self:playing() then
		return
	end
	self:unhide(s)
	s.hearts -= 1
	s.pos = Layout.Nurse
	s.safeUntil = self.now + Config.Player.SafeTime
	if s.hearts <= 0 then
		s.status = "out"
		self.env.onOut(id, false)
	end
end

function Night.catch(self: Night, s: Student)
	local g = self.ghost
	self:unhide(s)
	s.hearts -= 1
	self.env.emit("caught", { id = s.id, name = s.name, hearts = s.hearts, ghost = g.kind.id })
	g.state = "rest"
	g.target = nil
	g.untilTime = self.now + Config.Ghost.RestAfterCatch
	if s.hearts <= 0 then
		s.status = "out"
		self.env.onOut(s.id, false)
	else
		-- ตื่นที่ห้องพยาบาล ถ้าถูกจับแถวนั้นให้ไปโถงแทน
		local wake = if flat(g.pos - Layout.Nurse).Magnitude < 45 then self:hallSpot() else Layout.Nurse
		s.pos = wake
		s.stamina = 100
		s.safeUntil = self.now + Config.Player.SafeTime
		self.env.teleport(s.id, wake)
	end
end

function Night.stepGhost(self: Night, dt: number)
	local g, now = self.ghost, self.now
	if g.state == "rest" then
		if now >= g.untilTime then
			self:patrol()
		end
		return
	end

	-- มองหา: เลือกคนที่ใกล้สุดที่เห็น
	local seen: Student? = nil
	local best = math.huge
	for _, s in self:active() do
		local distance = flat(s.pos - g.pos).Magnitude
		if distance < best and self:canSee(s) then
			seen, best = s, distance
		end
	end
	if seen then
		if g.state ~= "chase" or g.target ~= seen.id then
			self.env.emit("spotted", { id = seen.id })
		end
		g.state = "chase"
		g.target = seen.id
		g.lastSeen = now
		g.lastPos = seen.pos
	elseif g.state == "chase" then
		local target = if g.target then self.students[g.target] else nil
		if target and target.locker then
			-- เห็นตอนมุดเข้าตู้พอดี = โดนลากออกมา ไม่งั้นตามไปที่สุดท้ายที่เห็น
			if now - (target.hideUntil - Config.Player.MaxHide) < 1.5 and best > 0 and now - g.lastSeen < 0.3
				and flat(target.pos - g.pos).Magnitude < 14 then
				self:catch(target)
				return
			end
			self:goTo("investigate", g.lastPos)
		elseif now - g.lastSeen > Config.Ghost.LoseTime or not target or target.status ~= "in" or now < target.safeUntil then
			self:goTo("investigate", g.lastPos)
		else
			g.lastPos = target.pos -- ยังได้กลิ่นอยู่ช่วงสั้นๆ
		end
	end

	-- ได้ยินเสียงวิ่ง
	if g.state == "patrol" or g.state == "search" then
		for _, s in self:active() do
			if s.sprinting and now >= s.safeUntil and flat(s.pos - g.pos).Magnitude <= g.kind.hearing then
				self:goTo("investigate", s.pos)
				break
			end
		end
	end

	if g.state == "chase" and now >= g.repathAt then
		g.path = Layout.path(g.pos, flat(g.lastPos))
		g.repathAt = now + 0.25
	end

	-- เดินตามเส้นทาง
	local budget = self:ghostSpeed() * dt
	while budget > 0 and #g.path > 0 do
		local offset = flat(g.path[1] - g.pos)
		local distance = offset.Magnitude
		if distance > 0.05 then
			g.dir = offset.Unit
		end
		if distance <= budget then
			g.pos = flat(g.path[1])
			table.remove(g.path, 1)
			budget -= distance
		else
			g.pos += offset.Unit * budget
			budget = 0
		end
	end

	for _, s in self:active() do
		if not s.locker and now >= s.safeUntil and flat(s.pos - g.pos).Magnitude <= Config.Ghost.CatchRange
			and Layout.clear(g.pos, s.pos) then
			self:catch(s)
			return
		end
	end

	if #g.path == 0 then
		if g.state == "patrol" then
			self:patrol()
		elseif g.state == "investigate" then
			g.state = "search"
			g.untilTime = now + Config.Ghost.SearchTime
		elseif g.state == "search" then
			-- หันมองรอบๆ
			local a = now * 1.8
			g.dir = Vector3.new(math.cos(a), 0, math.sin(a))
			if now >= g.untilTime then
				self:patrol()
			end
		end
	end
end

-- อีเว้นต์ -----------------------------------------------------------------

function Night.startEvent(self: Night, id: string?)
	local options = {}
	for _, event in Config.Events.List do
		if if id then event.id == id else event.id ~= self.lastEvent and not (event.id == "bless" and self.phase == "escape") then
			table.insert(options, event)
		end
	end
	local event: any = options[self.rng:NextInteger(1, #options)]
	self.event = event
	self.lastEvent = event.id
	self.eventEnds = self.now + event.time
	local data = { id = event.id, name = event.name, hint = event.hint, time = event.time } :: any
	if event.id == "bell" then
		local room = Layout.Rooms[self.rng:NextInteger(1, #Layout.Rooms)]
		data.pos = room.center
		data.hint = "ผีกำลังไปที่" .. room.name
		if self.ghost.state ~= "chase" and self.ghost.state ~= "rest" then
			self:goTo("investigate", room.center)
		end
	end
	self.env.emit("event", data)
end

function Night.stepEvents(self: Night)
	if self.event and self.now >= self.eventEnds then
		self.event = nil
		self.nextEvent = self.now + self.rng:NextNumber(Config.Events.Every[1], Config.Events.Every[2])
		self.env.emit("eventEnd", {})
	elseif not self.event and self.now >= self.nextEvent then
		self:startEvent()
	end
end

-- ผู้เล่น -------------------------------------------------------------------

function Night.stepStudent(self: Night, s: Student, dt: number)
	local sprint = s.wantSprint and s.moving and not s.tired and not s.locker
	if sprint then
		s.stamina = math.max(0, s.stamina - Config.Player.StaminaDrain * dt)
		if s.stamina <= 0 then
			s.tired = true -- ต้องพักถึง 30 ก่อนวิ่งใหม่
			sprint = false
		end
	else
		s.stamina = math.min(100, s.stamina + Config.Player.StaminaRegen * dt)
		if s.stamina >= 30 then
			s.tired = false
		end
	end
	if sprint ~= s.sprinting then
		s.sprinting = sprint
		self.env.setSpeed(s.id, if sprint then Config.Player.Sprint else Config.Player.Walk)
	end
	if s.light then
		s.battery = math.max(0, s.battery - Config.Player.BatteryDrain * dt)
		if s.battery <= 0 then
			s.light = false
		end
	end
	if s.locker and self.now >= s.hideUntil then
		self:unhide(s)
	end
	if self.phase == "escape" and s.pos.Z > Layout.ExitZ and math.abs(s.pos.X) < 20 then
		s.status = "escaped"
		self.env.emit("escaped", { id = s.id, name = s.name })
		self.env.onOut(s.id, true)
	end
end

function Night.step(self: Night, dt: number)
	self.now += dt
	if self.phase ~= "idle" and next(self.students) == nil then
		self.event = nil
		self:setPhase("idle", 0)
		return
	end
	if self.phase == "countdown" then
		if self.now >= self.endsAt then
			self:begin()
		end
	elseif self.phase == "results" then
		if self.now >= self.endsAt then
			-- ทุกคนกลับไปหน้าโรงเรียน เลือกเองว่าจะเข้าอีกคืนไหม
			table.clear(self.students)
			self:setPhase("idle", 0)
		end
	elseif self:playing() then
		for _, s in self:active() do
			self:stepStudent(s, dt)
		end
		self:stepEvents()
		self:stepGhost(dt)
		if #self:active() == 0 then
			local won = false
			for _, s in self.students do
				won = won or s.status == "escaped"
			end
			self:finish(won)
		elseif self.now >= self.endsAt then
			local won = false
			for _, s in self.students do
				won = won or s.status == "escaped"
				if s.status == "in" then
					self:unhide(s) -- ออกจากตู้ก่อน แล้วค่อยย้ายออกจากโรงเรียน
					s.status = "out"
					self.env.onOut(s.id, false)
				end
			end
			self:finish(won)
		end
	end
end

return Night
