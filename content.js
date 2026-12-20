'use strict';
/* NEXUS — content script: chèn overlay trong suốt lên video YouTube, kéo thả, thu nhỏ, đồng bộ vị trí theo video. */
(() => {
  if (window.__nexusContent) return;
  window.__nexusContent = true;
  const STORE = 'nexusUI';
  const ui = { hidden: false, minimized: false, dx: 0, dy: 0 };
  let active = false, root, canvas, hud, orb, dot, stxt, viz = null;
  let lastFrame = 0, stoppedAt = 0, layoutTimer = 0, watchdog = 0, side = 0, lastKey = '', curStatus = '', vr = { w: 1, h: 1 };

  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const host = () => { const f = document.fullscreenElement; return f && f.tagName !== 'VIDEO' ? f : document.body; };
  const findVideo = () => document.querySelector('video.html5-main-video') || document.querySelector('video');
  const save = () => { try { chrome.storage.local.set({ [STORE]: { hidden: ui.hidden, minimized: ui.minimized, dx: ui.dx, dy: ui.dy } }); } catch {} };
  const loadUI = async () => { try { const o = await chrome.storage.local.get(STORE); Object.assign(ui, o[STORE] || {}); } catch {} };

  function toast(msg) {
    const t = el('div', 'nx-toast'); t.textContent = msg; host().appendChild(t); setTimeout(() => t.remove(), 5000);
  }
  function setStatus(kind, text) {
    if (!dot || curStatus === kind + text) return; curStatus = kind + text;
    dot.className = 'nx-dot nx-' + kind; stxt.textContent = text;
  }

  function layout() {
    if (!root) return;
    const v = findVideo(); let r = v ? v.getBoundingClientRect() : null;
    if (!r || r.width < 80 || r.height < 60) r = { left: 0, top: 0, width: innerWidth, height: innerHeight * 0.6 };
    vr = { w: r.width, h: r.height };
    let key;
    if (ui.minimized) {
      const x = Math.min(innerWidth - 64, Math.max(8, r.left + r.width - 70)), y = Math.min(innerHeight - 64, Math.max(8, r.top + 14));
      key = 'm' + x + ',' + y; if (key === lastKey) return; lastKey = key;
      root.style.cssText = `left:${x}px;top:${y}px;width:56px;height:56px`; return;
    }
    const s = Math.round(Math.max(220, Math.min(720, Math.min(r.width, r.height) * 0.8)));
    let cx = r.left + r.width / 2 + ui.dx * r.width, cy = r.top + r.height / 2 + ui.dy * r.height;
    cx = Math.min(Math.max(cx, s / 2 * 0.4), innerWidth - s / 2 * 0.4); cy = Math.min(Math.max(cy, s / 2 * 0.4), innerHeight - s / 2 * 0.4);
    const x = Math.round(cx - s / 2), y = Math.round(cy - s / 2);
    key = 'f' + x + ',' + y + ',' + s; if (key === lastKey) return; lastKey = key;
    root.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px`;
    if (s !== side && viz) { side = s; viz.resize(s, s); }
  }
  function applyState() {
    if (!root) return;
    root.style.display = ui.hidden ? 'none' : '';
    root.classList.toggle('nx-min', ui.minimized);
    lastKey = ''; layout();
    if (viz) viz.setActive(!ui.hidden && !ui.minimized && !document.hidden);
  }

  function build() {
    root = el('div', 'nexus-root'); canvas = el('canvas', 'nx-canvas');
    hud = el('div', 'nx-hud');
    const grip = el('div', 'nx-grip'); grip.textContent = '⠿ NEXUS'; grip.title = 'Kéo để di chuyển (nhấp đúp để đặt lại vị trí)';
    dot = el('span', 'nx-dot nx-wait'); stxt = el('span', 'nx-status'); stxt.textContent = 'Đang kết nối…';
    const bMin = el('button', 'nx-btn'); bMin.textContent = '–'; bMin.title = 'Thu nhỏ';
    const bClose = el('button', 'nx-btn'); bClose.textContent = '×'; bClose.title = 'Đóng (hiện lại từ popup NEXUS)';
    hud.append(grip, dot, stxt, bMin, bClose);
    orb = el('button', 'nx-orb'); orb.textContent = '◉'; orb.title = 'Hiện lại NEXUS';
    root.append(canvas, hud, orb); host().appendChild(root);
    ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'touchstart'].forEach((ev) => {
      hud.addEventListener(ev, (e) => e.stopPropagation()); orb.addEventListener(ev, (e) => e.stopPropagation());
    });
    bMin.addEventListener('click', () => { ui.minimized = true; save(); applyState(); });
    bClose.addEventListener('click', () => { ui.hidden = true; save(); applyState(); });
    orb.addEventListener('click', () => { ui.minimized = false; save(); applyState(); });
    grip.addEventListener('dblclick', () => { ui.dx = ui.dy = 0; save(); lastKey = ''; layout(); });
    let drag = null;
    grip.addEventListener('pointerdown', (e) => { grip.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, dx: ui.dx, dy: ui.dy }; });
    grip.addEventListener('pointermove', (e) => { if (!drag) return; ui.dx = drag.dx + (e.clientX - drag.x) / vr.w; ui.dy = drag.dy + (e.clientY - drag.y) / vr.h; layout(); });
    const end = () => { if (drag) { drag = null; save(); } };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    try { viz = new window.NexusVisualizer(canvas); } catch (e) { toast('NEXUS: trình duyệt không khởi tạo được WebGL (' + (e.message || e) + ').'); teardown(); return false; }
    side = 0; lastKey = ''; applyState(); return true;
  }
  function teardown() {
    clearInterval(layoutTimer); clearInterval(watchdog);
    window.removeEventListener('resize', layout); window.removeEventListener('scroll', layout, true);
    if (viz) { try { viz.dispose(); } catch {} viz = null; }
    if (root) { root.remove(); root = null; }
    active = false; curStatus = '';
  }
  function activate() {
    if (active) return; active = true;
    if (!build()) return;
    lastFrame = 0;
    window.addEventListener('resize', layout); window.addEventListener('scroll', layout, true);
    layoutTimer = setInterval(layout, 300);
    watchdog = setInterval(() => {
      if (!active) return;
      if (lastFrame && performance.now() - lastFrame > 2500) setStatus('bad', 'Mất kết nối bộ phân tích');
    }, 1500);
  }
  function deactivate(msg) { stoppedAt = performance.now(); const was = active; teardown(); if (msg && was) toast(msg); }

  function onFrame(m) {
    if (!active) { if (performance.now() - stoppedAt < 1500) return; activate(); }
    if (!viz) return;
    lastFrame = performance.now(); viz.feed(m);
    if (m.ac && m.ac !== 'running') setStatus('warn', 'AudioContext tạm dừng');
    else if (m.silent) setStatus('warn', 'Không có tín hiệu âm thanh');
    else setStatus('ok', 'Đang nhận âm thanh');
  }
  function onUI(a) {
    if (!active) activate();
    if (a === 'show') { ui.hidden = false; ui.minimized = false; }
    else if (a === 'hide') ui.hidden = true;
    else if (a === 'minimize') { ui.minimized = true; ui.hidden = false; }
    else if (a === 'reset') { ui.dx = ui.dy = 0; ui.hidden = false; }
    save(); applyState();
  }

  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    switch (m && m.type) {
      case 'nexus:ping': reply({ ok: true }); break;
      case 'nexus:frame': onFrame(m); break;
      case 'nexus:state': if (m.active) activate(); else deactivate(m.message); break;
      case 'nexus:ui': onUI(m.action); reply({ ok: true }); break;
    }
  });

  document.addEventListener('fullscreenchange', () => { if (root) { host().appendChild(root); lastKey = ''; setTimeout(layout, 50); } });
  document.addEventListener('yt-navigate-finish', () => { lastKey = ''; layout(); });
  document.addEventListener('visibilitychange', () => { if (viz) viz.setActive(!ui.hidden && !ui.minimized && !document.hidden); });

  (async () => {
    await loadUI();
    try { const r = await chrome.runtime.sendMessage({ type: 'nexus:hello' }); if (r && r.active) activate(); } catch {}
  })();
})();
