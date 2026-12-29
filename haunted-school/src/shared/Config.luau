--!strict
-- ค่าปรับความยากทั้งหมดของเกมอยู่ที่นี่

local Config = {}

Config.Title = "โรงเรียนร้าง"

Config.Round = {
	Countdown = 10,
	Length = 480, -- วินาที ถ้าฟ้าสางก่อนหนีได้ = แพ้
	Results = 8,
	LateJoin = 60, -- เข้าร่วมทันได้ภายในกี่วินาทีแรก
	TalismansBase = 2, -- จำนวนยันต์ = ฐาน + จำนวนคน
	TalismansMax = 8,
	Batteries = 5,
}

Config.Player = {
	Walk = 11,
	Sprint = 19,
	Hearts = 3,
	GroupHearts = 2, -- มากัน 3 คนขึ้นไป หัวใจน้อยลง
	StaminaDrain = 22,
	StaminaRegen = 14,
	BatteryDrain = 0.8, -- ต่อวินาที ตอนเปิดไฟฉาย
	BatteryPickup = 50,
	SafeTime = 6, -- ผีมองไม่เห็นหลังถูกจับ
	MaxHide = 15, -- ซ่อนได้นานสุด
	HideCooldown = 5,
	Reach = 14, -- ระยะไกลสุดที่เซิร์ฟเวอร์ยอมให้กดเก็บของ
}

-- ผีสุ่มมาคืนละตัว นิสัยไม่เหมือนกัน
Config.Ghosts = {
	{ id = "teacher", name = "ครูเวรชุดขาว", hint = "ตาดี เดินตรวจทุกห้อง", patrol = 9, chase = 15.5, sight = 48, hearing = 28 },
	{ id = "krasue", name = "กระสือ", hint = "เร็วมาก แต่ตาไม่ดี สังเกตแสงสีแดง", patrol = 11, chase = 17.2, sight = 32, hearing = 24 },
	{ id = "pret", name = "เปรต", hint = "ช้า แต่หูไวมาก อย่าวิ่งใกล้มัน", patrol = 8, chase = 13.8, sight = 40, hearing = 60 },
}

Config.Ghost = {
	HalfView = 80, -- องศา
	LightBonus = 14, -- เปิดไฟฉายแล้วเห็นจากไกลขึ้น
	CatchRange = 4.5,
	LoseTime = 3.5,
	SearchTime = 5,
	RestAfterCatch = 5,
	StartDelay = 12, -- ให้เวลาตั้งตัวตอนเริ่มคืน
	CrowdSpeed = 0.035, -- เร็วขึ้นต่อผู้เล่นที่เพิ่มมา 1 คน
	SoloSpeed = 0.9, -- เล่นคนเดียวผีช้าลง
	NightSpeed = 0.03, -- เร็วขึ้นคืนละ 3% เมื่อหนีรอดติดกัน
	MaxNightBonus = 5,
	EscapeSpeed = 1.08, -- โกรธขึ้นเมื่อครบยันต์
}

Config.Events = {
	Every = { 35, 55 }, -- สุ่มช่วงห่างระหว่างอีเว้นต์
	List = {
		{ id = "blackout", name = "ไฟดับทั้งโรงเรียน!", hint = "ใช้ไฟฉายให้ดี", time = 18 },
		{ id = "redmoon", name = "พระจันทร์สีเลือด", hint = "ผีเร็วขึ้น หาที่ซ่อนด่วน", time = 16, speed = 1.12 },
		{ id = "fog", name = "หมอกลงจัด", hint = "ผีมองเห็นใกล้ลงครึ่งหนึ่ง", time = 20, sight = 0.5 },
		{ id = "bell", name = "กริ่งเลิกเรียนดัง...", hint = "ผีกำลังไปที่ห้องที่กริ่งดัง", time = 12 },
		{ id = "bless", name = "แสงพระคุ้มครอง", hint = "ยันต์ที่เหลือส่องแสงทะลุกำแพง", time = 12 },
	},
}

Config.Ranks = {
	{ escapes = 0, name = "นักเรียนใหม่" },
	{ escapes = 3, name = "เด็กกล้า" },
	{ escapes = 10, name = "นักล่าผี" },
	{ escapes = 30, name = "หมอผีประจำโรงเรียน" },
	{ escapes = 100, name = "ตำนานโรงเรียนร้าง" },
}

function Config.rankFor(escapes: number): string
	local best = Config.Ranks[1].name
	for _, rank in Config.Ranks do
		if escapes >= rank.escapes then
			best = rank.name
		end
	end
	return best
end

return Config
