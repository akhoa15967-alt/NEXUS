'use strict';
/* NEXUS — offscreen: nhận stream của tab, phát lại ra loa, phân tích và gửi dữ liệu về background. */
let ctx = null, stream = null, src = null, engine = null, timer = 0, curTab = null;

function stop() {
  if (timer) { clearInterval(timer); timer = 0; }
  try { if (src) src.disconnect(); } catch {}
  try { if (engine) engine.dispose(); } catch {}
  if (stream) stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
  if (ctx) { try { ctx.close(); } catch {} }
  ctx = stream = src = engine = null; curTab = null;
}

async function start(streamId, tabId) {
  if (ctx) stop();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
      video: false
    });
  } catch (e) {
    throw new Error('Không có quyền hoặc không thể capture âm thanh tab (' + (e.name || 'lỗi') + '). Hãy bật nhạc trên tab rồi thử lại.');
  }
  const track = stream.getAudioTracks()[0];
  if (!track) { stop(); throw new Error('Tab không có luồng âm thanh để capture.'); }
  curTab = tabId;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state === 'suspended') { try { await ctx.resume(); } catch {} }
  src = ctx.createMediaStreamSource(stream);
  src.connect(ctx.destination);        // giữ âm thanh ra loa (tab bị mute khi capture)
  engine = new NexusAudioEngine(ctx);
  src.connect(engine.input);           // nhánh phân tích, KHÔNG nối ra output -> không vòng lặp âm thanh
  track.addEventListener('ended', () => { chrome.runtime.sendMessage({ type: 'nexus:ended', tabId }).catch(() => {}); });
  timer = setInterval(tick, 30);
}

function tick() {
  if (!engine) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const f = engine.analyze();
  f.type = 'nexus:frame'; f.tabId = curTab;
  try { chrome.runtime.sendMessage(f).catch(() => {}); } catch { stop(); }
}

chrome.runtime.onMessage.addListener((m, _s, sendResponse) => {
  if (!m || m.target !== 'offscreen') return false;
  if (m.type === 'nexus:start') {
    start(m.streamId, m.tabId).then(() => sendResponse({ ok: true })).catch((e) => { stop(); sendResponse({ ok: false, error: e.message || String(e) }); });
    return true;
  }
  if (m.type === 'nexus:stop') { stop(); sendResponse({ ok: true }); return false; }
  return false;
});
