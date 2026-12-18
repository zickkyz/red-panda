// OWNER: builder-4. Placeholder. All DOM and CSS of the interface (Thai). Not created for ?t= shots unless ?ui=1.
export function createUI(ctx) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:12px;text-align:center;color:#fff;font:16px sans-serif';
  const text = document.createElement('div'); box.append(text);
  for (const [kind, label] of [['apple', 'แอปเปิล'], ['bamboo', 'ไผ่'], ['ball', 'ลูกบอล'], ['leaf', 'ใบไม้'], ['brush', 'แปรงขน']]) {
    const b = document.createElement('button'); b.textContent = label; b.style.touchAction = 'none';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.releasePointerCapture?.(e.pointerId); ctx.input.grab(kind, e); }); box.append(b);
  }
  const light = document.createElement('button'); light.textContent = 'ปิด/เปิดไฟ'; light.onclick = () => ctx.brain.setLights(!ctx.brain.lights); box.append(light);
  document.body.append(box);
  return { // once per displayed frame
    render() { const s = ctx.state.stats; text.textContent = `${ctx.state.name}: อิ่ม ${s.food | 0} สุข ${s.joy | 0} พลัง ${s.energy | 0} สะอาด ${s.clean | 0}`; },
  };
}
