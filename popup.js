'use strict';
const $ = (id) => document.getElementById(id);
let busy = false;

async function activeTabId() { const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); return t && t.id; }
async function send(action) {
  const tabId = await activeTabId();
  try { return await chrome.runtime.sendMessage({ type: 'nexus:popup', action, tabId }); }
  catch (e) { return { ok: false, error: 'Không liên lạc được với tiện ích: ' + (e.message || e) }; }
}
function say(text, ok) { const m = $('msg'); m.textContent = text || ''; m.className = 'msg' + (ok ? ' ok' : ''); }
function setDot(cls, text) { $('dot').className = cls; $('stxt').textContent = text; }

async function refresh() {
  const s = await send('status');
  if (!s || !s.ok) { setDot('err', 'Lỗi trạng thái'); return; }
  const live = s.running && s.thisTab;
  $('start').disabled = busy || live; $('stop').disabled = busy || !s.running;
  ['show', 'hide', 'minimize', 'reset'].forEach((id) => { $(id).disabled = !s.running; });
  if (live) setDot('on', 'Đang chạy trên tab này');
  else if (s.running) setDot('on', 'Đang chạy trên tab YouTube khác');
  else if (!s.isYT) setDot('err', 'Hãy mở YouTube / YouTube Music');
  else setDot('off', 'Sẵn sàng — bật nhạc rồi bấm START');
}
async function run(action, okText) {
  if (busy) return; busy = true; say(''); $('start').disabled = true;
  const r = await send(action); busy = false;
  if (r && r.ok) say(r.idle ? 'NEXUS chưa chạy.' : okText, true); else say((r && r.error) || 'Có lỗi không xác định.');
  refresh();
}
$('start').onclick = () => run('start', 'NEXUS đã khởi động.');
$('stop').onclick = () => run('stop', 'Đã dừng và giải phóng tài nguyên.');
$('show').onclick = () => run('show', 'Đã hiện NEXUS.');
$('hide').onclick = () => run('hide', 'Đã ẩn NEXUS (vẫn đang phân tích).');
$('minimize').onclick = () => run('minimize', 'Đã thu nhỏ.');
$('reset').onclick = () => run('reset', 'Đã đặt lại vị trí.');
refresh();
