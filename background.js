'use strict';
/* NEXUS — service worker: quản lý phiên capture, offscreen document và chuyển tiếp dữ liệu. */
const YT_RE = /^https:\/\/(www|music)\.youtube\.com\//;
let busy = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (error) => ({ ok: false, error });
const toTab = (tabId, msg) => chrome.tabs.sendMessage(tabId, msg).catch(() => null);

async function getSession() {
  try { const o = await chrome.storage.session.get('nexusSession'); return o.nexusSession || null; } catch { return null; }
}
async function setSession(s) {
  try { if (s) await chrome.storage.session.set({ nexusSession: s }); else await chrome.storage.session.remove('nexusSession'); } catch {}
}
async function hasOffscreen() {
  try { return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0; } catch { return false; }
}
async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Phân tích và phát lại âm thanh của tab YouTube để điều khiển visualizer.'
  });
}
async function closeOffscreen() {
  if (await hasOffscreen()) { try { await chrome.offscreen.closeDocument(); } catch {} }
}
async function toOffscreen(msg, retries = 10) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await chrome.runtime.sendMessage({ ...msg, target: 'offscreen' });
      if (r) return r;
    } catch { /* offscreen chưa sẵn sàng */ }
    await sleep(120);
  }
  return null;
}
async function ensureContent(tabId) {
  const pong = await toTab(tabId, { type: 'nexus:ping' });
  if (pong && pong.ok) return true;
  try {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ['visualizer.css'] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['lib/three.min.js', 'visualizer.js', 'content.js'] });
    await sleep(100);
    return true;
  } catch { return false; }
}

async function startSession(tabId) {
  if (busy) return fail('NEXUS đang khởi động, vui lòng đợi giây lát.');
  busy = true;
  try {
    let tab;
    try { tab = await chrome.tabs.get(tabId); } catch { return fail('Không tìm thấy tab hiện tại.'); }
    if (!tab.url || !YT_RE.test(tab.url)) return fail('Tab hiện tại không phải YouTube / YouTube Music. Hãy mở YouTube rồi bấm START.');

    const cur = await getSession();
    if (cur && cur.tabId === tabId && (await hasOffscreen())) {
      await ensureContent(tabId);
      await toTab(tabId, { type: 'nexus:ui', action: 'show' });
      return { ok: true, already: true };
    }
    if (cur || (await hasOffscreen())) await stopSession('switch');

    if (!(await ensureContent(tabId))) return fail('Không chèn được overlay vào trang. Hãy tải lại (F5) tab YouTube rồi thử lại.');

    let streamId;
    try {
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    } catch (e) {
      const m = String(e && e.message || e);
      if (/activeTab|invoked/i.test(m)) return fail('Chưa có quyền capture. Hãy bấm vào biểu tượng NEXUS ngay trên tab YouTube này rồi bấm START.');
      if (/active stream/i.test(m)) return fail('Tab này đang được capture bởi một tiện ích khác hoặc phiên cũ. Hãy bấm STOP rồi START lại.');
      return fail('Không lấy được stream ID của tab: ' + m);
    }

    try { await ensureOffscreen(); } catch (e) { return fail('Không tạo được offscreen document: ' + (e.message || e)); }
    const r = await toOffscreen({ type: 'nexus:start', streamId, tabId });
    if (!r || !r.ok) {
      await closeOffscreen();
      return fail((r && r.error) || 'Offscreen document không phản hồi. Hãy tải lại extension và thử lại.');
    }
    await setSession({ tabId, startedAt: Date.now() });
    await toTab(tabId, { type: 'nexus:state', active: true });
    return { ok: true };
  } finally { busy = false; }
}

async function stopSession(reason) {
  const s = await getSession();
  const off = await hasOffscreen();
  if (!s && !off) return { ok: true, idle: true };
  await setSession(null);
  if (off) { await toOffscreen({ type: 'nexus:stop' }, 2); await closeOffscreen(); }
  if (s) {
    const msg = reason === 'ended' ? 'Luồng âm thanh của tab đã kết thúc.' : reason === 'navigated' ? 'Tab đã rời YouTube, NEXUS đã dừng.' : null;
    await toTab(s.tabId, { type: 'nexus:state', active: false, message: msg });
  }
  return { ok: true };
}

async function handlePopup(m) {
  switch (m.action) {
    case 'start': return startSession(m.tabId);
    case 'stop': return stopSession('user');
    case 'status': {
      const s = await getSession();
      let tab = null; try { tab = await chrome.tabs.get(m.tabId); } catch {}
      return { ok: true, running: !!s, thisTab: !!s && s.tabId === m.tabId, isYT: !!(tab && tab.url && YT_RE.test(tab.url)) };
    }
    default: {
      const s = await getSession();
      if (!s) return fail('NEXUS chưa chạy. Hãy bấm START VISUALIZER trước.');
      await toTab(s.tabId, { type: 'nexus:ui', action: m.action });
      return { ok: true };
    }
  }
}

chrome.runtime.onMessage.addListener((m, sender, sendResponse) => {
  if (!m || m.target === 'offscreen') return false;
  if (m.type === 'nexus:frame') { if (m.tabId != null) toTab(m.tabId, m); return false; }
  if (m.type === 'nexus:ended') { stopSession('ended'); return false; }
  if (m.type === 'nexus:popup') { handlePopup(m).then(sendResponse).catch((e) => sendResponse(fail(String(e && e.message || e)))); return true; }
  if (m.type === 'nexus:hello') {
    getSession().then((s) => sendResponse({ active: !!s && !!sender.tab && s.tabId === sender.tab.id }));
    return true;
  }
  return false;
});

chrome.tabs.onRemoved.addListener(async (tabId) => { const s = await getSession(); if (s && s.tabId === tabId) stopSession('closed'); });
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url) return;
  const s = await getSession();
  if (s && s.tabId === tabId && !YT_RE.test(info.url)) stopSession('navigated');
});

// Dọn offscreen mồ côi khi service worker khởi động lại mà không còn phiên.
(async () => { if (!(await getSession()) && !busy) await closeOffscreen(); })();
