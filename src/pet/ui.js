// OWNER: builder-4. All DOM and CSS of the interface (Thai). Not created for ?t= shots unless ?ui=1.
// Sets ctx.uiInsets = { top, right, bottom, left } in px, the edges covered by panels; view.js frames the panda between them.
import { Vector3 } from 'three';

const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const ICON = {
  food: svg('<path fill="#d9532c" d="M3 12h18a9 8 0 0 1-5 7.2V21H8v-1.800A9 8 0 0 1 3 12z"/><path fill="none" stroke="#7fa03f" stroke-width="2.200" stroke-linecap="round" d="M9 9c0-3 1-5 3-6M13 9c0-2 1.500-3.500 4-4"/>'),
  joy: svg('<path fill="#e2577a" d="M12 20.500C5 15.500 2.500 12 2.500 8.600A4.900 4.900 0 0 1 12 6.800a4.900 4.900 0 0 1 9.500 1.800c0 3.400-2.500 6.900-9.500 11.900z"/>'),
  energy: svg('<path fill="#f0a520" stroke="#f0a520" stroke-width="1.500" stroke-linejoin="round" d="M13.500 3 5.500 13.500h5L9.500 21l9-11.500h-5.500z"/>'),
  clean: svg('<path fill="#3f9cc9" d="M12 2.500c4 5 6.500 8.200 6.500 11.700a6.500 6.500 0 0 1-13 0C5.500 10.700 8 7.500 12 2.500z"/><path fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" d="M9 14.500a3.200 3.200 0 0 0 2.500 3"/>'),
  apple: svg('<path fill="#d63a2c" d="M12 8c-2-1.600-7-1.500-7.500 4C4 17 7.500 21.500 10 21.300c.9-.1 1.200-.5 2-.5s1.100.4 2 .5c2.500.2 6-4.300 5.500-9.300C19 6.500 14 6.400 12 8z"/><path fill="none" stroke="#6b4226" stroke-width="1.800" stroke-linecap="round" d="M12 8c0-2 .4-3.500 1.500-5"/><path fill="#7aa63c" d="M13.500 6c.5-2.500 2.800-3.300 5-3-.3 2.300-2.200 3.800-5 3z"/>'),
  bamboo: svg('<path stroke="#6f9f38" stroke-width="5" stroke-linecap="round" d="M8 20.500V4"/><path stroke="#4d7626" stroke-width="1.600" d="M5.200 9.500h5.600M5.200 15.500h5.600"/><path fill="#8dbb4a" d="M11 10c1-4 5-6 10-5.500-1 4.500-5 6.500-10 5.500zM11 15.500c2.500-2 6-1.800 9 .8-3 2.400-6.700 2.200-9-.8z"/>'),
  ball: svg('<circle cx="12" cy="12" r="9" fill="#3c8fcb"/><path fill="none" stroke="#fff3dc" stroke-width="2.200" d="M4 8c5 3 11 3 16 0M4 16c5-3 11-3 16 0"/>'),
  leaf: svg('<path fill="#e09a28" d="M4 20C3 10 9 3.500 20.500 3.500 21 14 14.500 21 6 18.500z"/><path fill="none" stroke="#9a5f14" stroke-width="1.600" stroke-linecap="round" d="M3.500 21C7 15 11 11 16 8"/>'),
  brush: svg('<path fill="#b5773f" d="M14.200 8.200 18.500 3a1.900 1.900 0 0 1 2.700 2.700L16 10z"/><rect x="5" y="8.500" width="13" height="5.500" rx="2.700" transform="rotate(45 11.500 11.200)" fill="#8d552b"/><path stroke="#e3b98a" stroke-width="1.800" stroke-linecap="round" d="m6.500 10-3 3M9 12.500l-3 3M11.500 15l-3 3M14 17.500l-3 3"/>'),
  moon: svg('<path fill="#6d73b8" d="M20 14.800A8.700 8.700 0 1 1 9.600 3.600 7 7 0 0 0 20 14.800z"/><path fill="#f0b63a" d="m17 3 .8 2.200L20 6l-2.200.8L17 9l-.8-2.200L14 6l2.200-.8z"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.800" fill="#f2a71e"/><path stroke="#f2a71e" stroke-width="2.200" stroke-linecap="round" d="M12 2.500v1.800M12 19.700v1.800M2.500 12h1.800M19.700 12h1.800M5.300 5.300l1.300 1.300M17.400 17.400l1.300 1.300M5.300 18.700l1.300-1.300M17.400 6.600l1.300-1.300"/>'),
  pen: svg('<path fill="currentColor" d="m4 16.500-.8 4.300 4.300-.8L19 8.500 15.500 5zM16.600 3.900l1.200-1.200a1.500 1.500 0 0 1 2.100 0l1.400 1.400a1.500 1.500 0 0 1 0 2.100l-1.200 1.200z"/>'),
};
const STATS = [['food', 'อิ่ม', 'หิวแล้ว'], ['joy', 'ความสุข', 'เหงาจัง'], ['energy', 'พลังงาน', 'ง่วงแล้ว'], ['clean', 'ความสะอาด', 'มอมแมม']];
const ITEMS = [['apple', 'แอปเปิล', 'ให้แอปเปิล'], ['bamboo', 'ไผ่', 'ให้ไผ่'], ['ball', 'ลูกบอล', 'เล่นลูกบอล'], ['leaf', 'ใบไม้', 'เล่นใบไม้'], ['brush', 'แปรงขน', 'แปรงขนให้']];
const HINTS = [['ate', 'แตะแอปเปิล หรือลากไปให้น้องกินได้เลย'], ['pet', 'ลองลูบตัวน้องเบา ๆ ดูสิ'], ['swat', 'ลากลูกบอลไปใกล้ ๆ ชวนน้องเล่นกัน']];
const LOW = 30;

const CSS = `
.pet{--panel:rgba(255,248,236,.93);--ink:#4b2b1c;--soft:#7d5a45;--track:#ecd9c2;--good:#86a843;--bad:#cf3f24;
  position:fixed;inset:0;pointer-events:none;color:var(--ink);line-height:1.35;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;
  font-family:"Sukhumvit Set","Leelawadee UI","Noto Sans Thai","Noto Sans Thai UI",Thonburi,Tahoma,sans-serif;
  --t:max(10px,env(safe-area-inset-top));--r:max(10px,env(safe-area-inset-right));--b:max(10px,env(safe-area-inset-bottom));--l:max(10px,env(safe-area-inset-left))}
.pet *{box-sizing:border-box;font-family:inherit}
.pet.night{--panel:rgba(46,39,58,.92);--ink:#fdeeda;--soft:#d3bfb5;--track:#665a72;--good:#a5c45f;--bad:#ff8a68}
.pet section,.pet nav,.pet .say{pointer-events:auto;background:var(--panel);border-radius:22px;box-shadow:0 4px 18px rgba(40,24,10,.22);transition:background .8s,color .8s}
.pet .card{position:absolute;top:var(--t);left:var(--l);right:var(--r);max-width:520px;margin:auto;padding:6px 14px 10px}
.pet button{border:0;background:none;color:inherit;cursor:pointer;touch-action:manipulation}
.pet :focus-visible{outline:3px solid #2f7fd1;outline-offset:2px}
.pet.night :focus-visible{outline-color:#9fd0ff}
.pet .name{display:flex;align-items:center;gap:6px;max-width:100%;min-height:44px;margin:0;padding:0 8px 0 2px;font-size:19px;font-weight:700;border-radius:12px}
.pet .name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.6}
.pet .name svg{width:16px;height:16px;flex:none;color:var(--soft)}
.pet .edit{display:flex;gap:6px;min-height:44px;align-items:center}
.pet .edit input{flex:1;min-width:0;height:38px;padding:0 12px;font-size:17px;color:var(--ink);background:transparent;border:2px solid var(--soft);border-radius:12px;user-select:text;-webkit-user-select:text}
.pet .edit button{height:44px;padding:0 12px;font-size:15px;font-weight:700}
.pet [hidden]{display:none!important}
.pet .stats{display:grid;grid-template-columns:1fr 1fr;gap:6px 16px}
.pet .stat{display:grid;grid-template-columns:22px 1fr;gap:0 7px;align-items:center;font-size:13px}
.pet .stat svg{width:22px;height:22px;grid-row:span 2}
.pet .stat b{font-weight:600;white-space:nowrap}
.pet .bar{height:9px;border-radius:9px;background:var(--track);overflow:hidden}
.pet .bar i{display:block;height:100%;border-radius:9px;background:var(--good);transform-origin:0 50%;transition:transform .5s,background .5s}
.pet .low b{color:var(--bad);font-weight:700}.pet .low .bar i{background:var(--bad)}.pet .low svg{animation:pet-beat 1.3s ease-in-out infinite}
@keyframes pet-beat{50%{transform:scale(1.18)}}
.pet nav{position:absolute;left:var(--l);right:var(--r);bottom:var(--b);width:fit-content;max-width:calc(100% - var(--l) - var(--r));margin:auto;display:grid;grid-template-columns:repeat(6,minmax(0,64px));gap:2px;padding:5px}
.pet nav button{min-height:60px;padding:4px 0 3px;border-radius:17px;font-size:12px;font-weight:600;white-space:nowrap;transition:background .2s,transform .12s}
.pet nav svg{display:block;width:30px;height:30px;margin:0 auto 1px;pointer-events:none}
.pet nav button[data-kind]{touch-action:none;cursor:grab}
.pet nav button:hover{background:rgba(217,130,60,.18)}.pet nav button:active{transform:scale(.93)}
.pet nav button[aria-disabled=true]{opacity:.45;cursor:default}
.pet .light{border-left:0}
.pet .say{position:absolute;left:var(--l);right:var(--r);bottom:calc(var(--b) + 80px);width:fit-content;max-width:min(420px,calc(100% - var(--l) - var(--r)));margin:auto;display:flex;align-items:center;gap:4px;padding:2px 4px 2px 16px;font-size:15px}
.pet .say p{margin:8px 0;flex:1;text-wrap:balance}
.pet .say button{min-width:44px;min-height:44px;font-size:15px;font-weight:700;border-radius:14px}
.pet .say .do{padding:0 12px;color:#fff;background:#b9481f;white-space:nowrap;margin:4px 0}
@media (min-aspect-ratio:6/5){
  .pet .card{right:auto;width:212px;margin:0}.pet .stats{grid-template-columns:1fr;gap:8px}
  .pet .say{right:auto;bottom:auto;top:calc(var(--t) + 232px);width:212px;margin:0;flex-wrap:wrap;padding:2px 4px 6px 14px}
  .pet .say p{flex:1 1 130px}.pet .say .do{order:3;flex:1 0 90%}
}
@media (min-aspect-ratio:6/5) and (max-height:520px){
  .pet .card{width:176px;padding:2px 12px 8px}.pet .stats{gap:4px}.pet .name{font-size:17px}
  .pet nav{left:auto;top:0;bottom:0;margin:auto 0;height:fit-content;grid-template-columns:repeat(2,60px)}
  .pet .say{top:auto;bottom:var(--b);width:176px;font-size:13px;padding-left:12px}.pet .say p{margin:4px 0;flex-basis:100px}
}
@media (prefers-reduced-motion:reduce){.pet *{animation:none!important;transition:none!important}}
`;

const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const duration = (s) => s < 3600 ? `${Math.max(1, Math.round(s / 60))} นาที` : s < 86400 ? `${Math.round(s / 3600)} ชั่วโมง` : `${Math.round(s / 86400)} วัน`;

export function createUI(ctx) {
  const { state, brain } = ctx;
  document.head.append(make('style', { textContent: CSS }));
  const root = make('div', { className: 'pet' });

  // --- name and stats ---
  const label = make('span'), nameButton = make('button', { className: 'name', type: 'button' }, label); nameButton.insertAdjacentHTML('beforeend', ICON.pen);
  const input = make('input', { type: 'text', maxLength: 40, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); input.setAttribute('aria-label', 'ชื่อของน้อง');
  const form = make('form', { className: 'edit', hidden: true }, input, make('button', { type: 'submit', textContent: 'ตกลง' }));
  const stop = (store, focus) => {
    if (form.hidden) return;
    if (store) state.rename(input.value);
    form.hidden = true; nameButton.hidden = false; if (focus) nameButton.focus();
  };
  nameButton.onclick = () => { input.value = state.name; nameButton.hidden = true; form.hidden = false; input.focus(); input.select(); };
  form.onsubmit = (e) => { e.preventDefault(); stop(true, true); };
  input.onkeydown = (e) => { if (e.key === 'Escape') stop(false, true); };
  form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) stop(true, false); });

  const meters = STATS.map(([key, good, bad]) => {
    const text = make('b', { textContent: good }), fill = make('i'), bar = make('div', { className: 'bar' }, fill), box = make('div', { className: 'stat' });
    box.innerHTML = ICON[key]; box.append(text, bar);
    for (const [k, v] of [['role', 'meter'], ['aria-label', good], ['aria-valuemin', 0], ['aria-valuemax', 100]]) bar.setAttribute(k, v);
    return { key, good, bad, text, fill, bar, box, value: -1, low: null };
  });
  const card = make('section', { className: 'card' }, nameButton, form, make('div', { className: 'stats' }, ...meters.map((m) => m.box)));
  card.setAttribute('aria-label', 'สถานะของน้อง');

  // --- one message at a time: notices first, hints for new players when there is nothing else to say ---
  const words = make('p'), act = make('button', { className: 'do', type: 'button', hidden: true }), close = make('button', { type: 'button', textContent: '✕' });
  close.setAttribute('aria-label', 'ปิดข้อความ');
  const say = make('div', { className: 'say', hidden: true }, words, act, close); words.setAttribute('role', 'status');
  let notice = null, timer = 0, hint = null;
  function show() {
    const m = notice ?? (brain.lights && hint ? { text: hint[1] } : null);
    say.hidden = !m; if (!m) return;
    if (words.textContent !== m.text) words.textContent = m.text;
    act.hidden = !m.button; act.textContent = m.button ?? ''; act.onclick = () => { m.run(); hush(); };
  }
  function tell(text, { button, run, seconds = 7 } = {}) {
    clearTimeout(timer); notice = { text, button, run }; show();
    if (state.live) timer = setTimeout(hush, seconds * 1000);
  }
  function hush() { clearTimeout(timer); notice = null; show(); }
  const nextHint = () => { hint = HINTS.find(([k]) => !state.tips[k]) ?? null; show(); };
  close.onclick = () => { if (notice) return hush(); for (const [k] of HINTS) state.tips[k] = true; nextHint(); };
  for (const [event] of HINTS) brain.on(event, () => { if (!state.tips[event]) { state.tips[event] = true; nextHint(); } });
  brain.on('refuse', () => tell('อิ่มแปล้แล้ว กินไม่ไหวจ้า', { seconds: 4 }));

  // --- buttons ---
  let brushing = 0, drawnAt = ctx.time; // seconds of brushing left; ctx.time at the last render
  const spot = new Vector3();
  function ready(kind) {
    if (!brain.lights) { tell('น้องหลับอยู่ อยากปลุกไหม', { button: 'เปิดไฟ', run: () => light(true) }); return false; }
    if ((kind === 'ball' || kind === 'leaf') && state.stats.energy <= 4) { tell('น้องเหนื่อยแล้ว ปิดไฟให้นอนพักหน่อยนะ'); return false; }
    return true;
  }
  // A tap or the keyboard: hand it over without dragging.
  function give(kind) {
    if (kind === 'brush') { brushing = 1.3; return; }
    const food = kind === 'apple' || kind === 'bamboo';
    ctx.joints.pelvis.localToWorld(spot.set(food ? 0.1 : 0.45, food ? 1.1 : 1.55, food ? 0.85 : 0.75));
    const prop = ctx.props.spawn(kind, spot); if (prop) prop.state = 'free';
  }
  const dock = make('nav'); dock.setAttribute('aria-label', 'ดูแลน้อง');
  const tools = ITEMS.map(([kind, text, aria]) => {
    const b = make('button', { type: 'button' }); b.innerHTML = ICON[kind]; b.append(text); b.dataset.kind = kind; b.setAttribute('aria-label', aria);
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      e.preventDefault(); if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
      if (!ready(kind)) return;
      ctx.input.grab(kind, e);
      const { clientX: x, clientY: y, timeStamp: t, pointerId: id } = e, ends = new AbortController();
      const end = (u) => {
        if (u.pointerId !== id) return; ends.abort();
        // after input.js has let go: a short tap means "give it"
        if (u.type === 'pointerup' && u.timeStamp - t < 450 && Math.hypot(u.clientX - x, u.clientY - y) < 12) setTimeout(() => { if (brain.lights) give(kind); }, 0);
      };
      for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end, { signal: ends.signal });
    });
    b.addEventListener('click', (e) => { if (e.detail === 0 && ready(kind)) give(kind); }); // keyboard and screen readers
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    dock.append(b); return b;
  });
  const lamp = make('button', { type: 'button', className: 'light' }), lampIcon = make('span'), lampText = make('span'); lamp.append(lampIcon, lampText); dock.append(lamp);
  // The player's own choice; at night "on" is remembered, so the page does not switch it off again.
  function light(on) { brain.setLights(on); state.stayUp = on && state.nightId ? state.nightId : ''; }
  lamp.onclick = () => light(!brain.lights);

  root.append(card, say, dock); document.body.append(root);

  // --- layout: which edges are covered ---
  const insets = ctx.uiInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  function measure() {
    const a = card.getBoundingClientRect(), d = dock.getBoundingClientRect(), side = innerWidth / innerHeight >= 1.2;
    const column = side && innerHeight <= 520;
    insets.top = side ? 0 : a.bottom; insets.left = column ? a.right : 0;
    insets.right = column ? innerWidth - d.left : 0; insets.bottom = column ? 0 : innerHeight - d.top;
  }
  addEventListener('resize', measure); measure(); // registered before main.js's own resize handler

  // --- arriving ---
  let away = null, night = null, lit = null, shownName = null, saving = true;
  function welcome() {
    const { seconds, asleep } = away = state.away, s = state.stats;
    const needs = [['food', 'หิว'], ['joy', 'คิดถึงคุณ'], ['energy', 'ง่วง'], ['clean', 'มอมแมม']].filter(([k]) => s[k] < 35).map(([, w]) => w);
    const mood = needs.length ? `ตอนนี้น้อง${needs.join('และ')}` : asleep ? 'น้องหลับสบายเลย' : 'น้องสบายดี';
    tell(`คุณหายไป ${duration(seconds)} ${mood}`, { seconds: 10 });
  }
  if (state.live) {
    if (state.asleep) brain.setLights(false);
    if (state.away) welcome();
    night = state.nightId;
    if (night && brain.lights && state.stayUp !== night) {
      const later = { button: 'ปิดไฟ', run: () => light(false), seconds: 20 };
      if (state.isNew || !state.away) tell('ดึกแล้ว ปิดไฟให้น้องนอนไหม', later);
      else { brain.setLights(false); tell(`${words.textContent} ดึกแล้วเลยปิดไฟให้น้องนอนนะ`, { button: 'เปิดไฟ', run: () => light(true), seconds: 14 }); }
    }
  }
  nextHint();

  return { // once per displayed frame
    render() {
      const passed = Math.min(ctx.time - drawnAt, 0.1); drawnAt = ctx.time; // scene time: the same at any frame rate
      for (const m of meters) {
        const value = Math.round(state.stats[m.key]), low = value < LOW;
        if (value === m.value) continue;
        m.value = value; m.fill.style.transform = `scaleX(${value / 100})`;
        m.bar.setAttribute('aria-valuenow', value); m.bar.setAttribute('aria-valuetext', low ? `${value} จาก 100 ${m.bad}` : `${value} จาก 100`);
        if (low !== m.low) { m.low = low; m.box.classList.toggle('low', low); m.text.textContent = low ? m.bad : m.good; }
      }
      if (state.name !== shownName) { shownName = label.textContent = state.name; nameButton.setAttribute('aria-label', `ชื่อ ${shownName} แตะเพื่อเปลี่ยน`); }
      if (state.lightsWanted !== null) { brain.setLights(state.lightsWanted); state.lightsWanted = null; }
      if (brain.lights !== lit) {
        lit = brain.lights; root.classList.toggle('night', !lit); lampIcon.innerHTML = lit ? ICON.moon : ICON.sun; lampText.textContent = lit ? 'ปิดไฟ' : 'เปิดไฟ';
        lamp.setAttribute('aria-label', lit ? 'ปิดไฟให้น้องนอน' : 'เปิดไฟปลุกน้อง');
        for (const b of tools) b.setAttribute('aria-disabled', !lit);
        if (!lit) brushing = 0; show();
      }
      if (brushing > 0 && passed > 0) { const part = Math.min(passed, brushing); brushing -= part; brain.stroke('brush', 'body', part); }
      if (!state.live) return;
      if (state.away !== away) welcome();
      if (state.nightId !== night) {
        night = state.nightId;
        if (night && lit) tell('ดึกแล้ว ปิดไฟให้น้องนอนไหม', { button: 'ปิดไฟ', run: () => light(false), seconds: 20 });
        else if (!night && !lit) tell('เช้าแล้ว ปลุกน้องกันไหม', { button: 'เปิดไฟ', run: () => light(true), seconds: 20 });
      }
      if (state.saving !== saving) { saving = state.saving; if (!saving) tell('เบราว์เซอร์นี้บันทึกข้อมูลไม่ได้ ปิดหน้าแล้วค่าจะหายนะ', { seconds: 10 }); }
    },
  };
}
