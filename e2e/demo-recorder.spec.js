'use strict';

/**
 * 《桂见广西》国赛演示自动录屏脚本（独立 Node 脚本，直接 `node e2e/demo-recorder.spec.js` 执行）。
 *
 * 设计说明：
 * - 使用 Playwright 启动 Chromium 内核浏览器（优先本机 Chrome channel，失败回退 Playwright 自带 Chromium），
 *   视口与录屏尺寸均为 1920x1080，原生 recordVideo 输出 webm（页面视口内容，不含地址栏 / 浏览器外壳）。
 * - 关键操作前统一等待 500ms；操作后一律使用 waitFor / waitForFunction / 断言等待 UI 稳定，不使用固定 sleep 等待 UI。
 * - 演示节奏停留使用页面 requestAnimationFrame 计时（非 UI 等待），保证成片可读性。
 * - 为在录屏中看清 SSE 流式效果，脚本注入浏览器端 fetch 包装：仅对 /api/chat、/api/plan、/api/narrate
 *   的真实 SSE 响应按帧节流（不改变后端 stub 返回内容与事件顺序）。
 * - 注入可见鼠标光标与隐藏 dev-only 性能面板（.gx-stats-panel），避免开发工具元素进入成片。
 * - 所有关键步骤的时间戳写入 demo-recordings/timeline.json，供阶段 4 剪辑与字幕对齐使用。
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require('../frontend/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'demo-recordings');
const BASE_URL = process.env.DEMO_BASE_URL || 'http://localhost:5173';
const VIDEO_SIZE = { width: 1920, height: 1080 };
const SSE_FRAME_DELAY_MS = Number(process.env.DEMO_SSE_DELAY_MS || 420);
const STUB_REPLY = '骨架就绪：这是 stub 模式下的占位回复。';
const BROWSER_CHANNEL = process.env.DEMO_BROWSER_CHANNEL || 'chrome';

const SEL = {
  map3d: '[data-testid="map-3d"]',
  map3dCanvas: '[data-testid="map-3d"] canvas',
  map2d: '[data-testid="map-2d"]',
  fallbackNotice: '[data-testid="fallback-2d-notice"]',
  attractionView: '[data-testid="attraction-view"]',
  narratorBox: '[data-testid="narrator-box"]',
  narratorPlay: '[data-testid="narrator-play"]',
  ttsMode: '[data-testid="tts-mode-local"], [data-testid="tts-mode-subtitle"]',
  awakenVideo: '[data-testid="awaken-video"]',
  chatFab: '[data-testid="chat-panel"] .fab',
  chatClose: '[data-testid="chat-panel"] .p-close',
  chatInput: '[data-testid="chat-input"]',
  chatSend: '[data-testid="chat-send"]',
  chatAssistant: '[data-testid="chat-message-assistant"]',
  chatSource: '[data-testid="chat-source-item"]',
  planCard: '[data-testid="plan-card"]',
  screenView: '[data-testid="screen-view"]',
  screenStageCanvas: '[data-testid="screen-view"] .stage canvas',
  bootOverlay: '.boot-overlay',
};

const timeline = {
  startedAt: null,
  endedAt: null,
  baseUrl: BASE_URL,
  viewport: VIDEO_SIZE,
  browser: null,
  events: [],
  rawVideo: null,
  error: null,
};

let t0 = Date.now();
function mark(label, extra) {
  const atSec = Number(((Date.now() - t0) / 1000).toFixed(3));
  const event = { label, atSec };
  if (extra !== undefined) event.extra = extra;
  timeline.events.push(event);
  console.log(`[demo +${atSec.toFixed(2)}s] ${label}${extra !== undefined ? ' ' + JSON.stringify(extra) : ''}`);
}

/** 关键操作前固定等待 500ms（需求明确要求；不用于等待 UI 就绪） */
async function preAction(page) {
  await page.waitForTimeout(500);
}

/** 演示镜头停留：页面 rAF 计时并给光标轻微呼吸动画，仅用于给观众阅读/观看时间并保持录屏帧持续刷新 */
async function holdForDemo(page, ms) {
  await page.evaluate((duration) => new Promise((resolve) => {
    const start = performance.now();
    const tick = () => {
      const elapsed = performance.now() - start;
      const cursor = document.getElementById('__demo_cursor');
      if (cursor) cursor.style.setProperty('--demo-pulse', (1 + 0.08 * Math.sin(elapsed / 180)).toFixed(3));
      if (elapsed >= duration) resolve(true);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), ms);
}

/** 浏览器端注入：可见光标 + 隐藏 dev-only FPS 面板 */
function injectCursorAndHideDevPanel() {
  const mount = () => {
    if (!document.getElementById('__demo_cursor')) {
      const style = document.createElement('style');
      style.id = '__demo_style';
      style.textContent = [
        '.gx-stats-panel{display:none !important}',
        '#__demo_cursor{position:fixed;left:-100px;top:-100px;z-index:2147483647;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid rgba(214,48,49,.95);background:rgba(214,48,49,.22);box-shadow:0 0 0 4px rgba(244,240,230,.55),0 0 16px rgba(214,48,49,.65);pointer-events:none;transform:scale(var(--demo-pulse,1));transition:width .12s ease,height .12s ease,margin .12s ease,background .12s ease}',
        '#__demo_cursor.is-down{width:36px;height:36px;margin:-18px 0 0 -18px;background:rgba(214,48,49,.38)}',
      ].join('');
      document.head.appendChild(style);
      const cursor = document.createElement('div');
      cursor.id = '__demo_cursor';
      cursor.setAttribute('aria-hidden', 'true');
      document.body.appendChild(cursor);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
  window.addEventListener('mousemove', (event) => {
    const cursor = document.getElementById('__demo_cursor');
    if (!cursor) return;
    cursor.style.left = `${event.clientX}px`;
    cursor.style.top = `${event.clientY}px`;
  }, true);
  window.addEventListener('mousedown', () => {
    document.getElementById('__demo_cursor')?.classList.add('is-down');
  }, true);
  window.addEventListener('mouseup', () => {
    const cursor = document.getElementById('__demo_cursor');
    if (!cursor) return;
    setTimeout(() => cursor.classList.remove('is-down'), 150);
  }, true);
}

/** 浏览器端注入：对真实 SSE 响应按帧节流，仅用于让录屏呈现流式输出效果 */
function injectSsePacing(frameDelayMs) {
  const originalFetch = window.fetch.bind(window);
  window.__gxDemoSseEvents = [];
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const isSsePath = /\/api\/(chat|plan|narrate)(\?|$)/.test(url);
    const contentType = response.headers.get('content-type') || '';
    if (!isSsePath || !response.ok || !response.body || !contentType.includes('text/event-stream')) {
      return response;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = '';
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
            let cut;
            while ((cut = buffer.indexOf('\n\n')) >= 0) {
              const frame = buffer.slice(0, cut + 2);
              buffer = buffer.slice(cut + 2);
              const eventMatch = /^event:\s*([^\n]+)/m.exec(frame);
              if (eventMatch) window.__gxDemoSseEvents.push(eventMatch[1].trim());
              controller.enqueue(encoder.encode(frame));
              await new Promise((resolve) => setTimeout(resolve, frameDelayMs));
            }
          }
          buffer += decoder.decode();
          if (buffer) controller.enqueue(encoder.encode(buffer));
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });
    return new Response(stream, {
      status: response.status,
      statusText: response.statusText,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  };
}

async function waitHome3D(page) {
  await page.locator(SEL.map3d).waitFor({ state: 'visible', timeout: 45000 });
  await page.locator(SEL.map3dCanvas).waitFor({ state: 'visible', timeout: 30000 });
  await page.locator(SEL.bootOverlay).waitFor({ state: 'detached', timeout: 45000 });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="map-3d"] canvas');
    return Boolean(canvas) && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 20000 });
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid^="city-node-"]').length === 4,
    null,
    { timeout: 30000 },
  );
}

async function openHome(page) {
  await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
  await waitHome3D(page);
}

async function enterCity(page, cityId) {
  const node = page.locator(`[data-testid="city-node-${cityId}"]`).first();
  await node.waitFor({ state: 'visible', timeout: 30000 });
  await preAction(page);
  await node.click();
}

async function waitCity3D(page, minSpots) {
  await page.locator('.city-map .back-btn').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.city-map .map-canvas canvas').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction(
    (expected) => document.querySelectorAll('[data-testid^="attraction-node-"]').length >= expected,
    minSpots,
    { timeout: 25000 },
  );
}

async function enterAttractionFromCity(page, attractionId) {
  const spot = page.locator(`[data-testid="attraction-node-${attractionId}"]`).first();
  await spot.waitFor({ state: 'visible', timeout: 30000 });
  await preAction(page);
  await spot.click();
  await page.locator(SEL.attractionView).waitFor({ state: 'visible', timeout: 25000 });
  await page.locator('.attraction-view .hero-meta h1').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.attraction-view .awaken-btn').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => {
    const img = document.querySelector('.attraction-view .bg-img');
    return !img || (img.complete && img.naturalWidth > 0);
  }, null, { timeout: 15000 }).catch(() => {});
}

async function readSseEvents(page) {
  return page.evaluate(() => (Array.isArray(window.__gxDemoSseEvents) ? window.__gxDemoSseEvents.slice() : []));
}

async function runNarrator(page, prefix) {
  await page.locator(SEL.narratorBox).waitFor({ state: 'visible', timeout: 10000 });
  const playBtn = page.locator(SEL.narratorPlay);
  await playBtn.waitFor({ state: 'visible', timeout: 10000 });
  await page.evaluate(() => { window.__gxDemoSseEvents = []; });
  mark(`${prefix}-narrator-click`);
  await preAction(page);
  await playBtn.click();

  await page.locator(SEL.narratorBox).waitFor({ state: 'visible', timeout: 10000 });
  const modeLoc = page.locator(SEL.ttsMode).first();
  await modeLoc.waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction((reply) => {
    const el = document.querySelector('.narrator .n-subtitle');
    const events = Array.isArray(window.__gxDemoSseEvents) ? window.__gxDemoSseEvents : [];
    return Boolean(el) && (el.textContent || '').includes(reply) && events.includes('done');
  }, STUB_REPLY, { timeout: 25000 });

  const mode = await modeLoc.getAttribute('data-testid');
  const modeText = ((await modeLoc.textContent()) || '').trim();
  assert.ok(mode === 'tts-mode-local' || mode === 'tts-mode-subtitle', `未出现预期的 TTS 模式提示：${mode}`);
  if (mode === 'tts-mode-local') {
    await page.waitForFunction(
      () => Array.isArray(window.__gxVoiceFallbackLog) && window.__gxVoiceFallbackLog.length > 0,
      null,
      { timeout: 5000 },
    );
  }
  const subtitle = ((await page.locator('.narrator .n-subtitle').textContent()) || '').trim();
  const sse = await readSseEvents(page);
  return { mode, modeText, subtitle, sse };
}

async function runAwaken(page, prefix) {
  mark(`${prefix}-awaken-click`);
  await preAction(page);
  await page.locator('.attraction-view .awaken-btn').click();
  await page.locator(SEL.awakenVideo).waitFor({ state: 'visible', timeout: 10000 });

  const handle = await page.waitForFunction(() => {
    const fallback = document.querySelector('[data-testid="awaken-fallback"]');
    if (fallback) return { ok: false, reason: 'awaken-fallback', text: (fallback.textContent || '').trim() };
    const video = document.querySelector('[data-testid="awaken-video"]');
    if (!video) return false;
    if (video.error) return { ok: false, reason: 'video-error', code: video.error.code };
    if (video.classList.contains('ready') && !video.paused && video.readyState >= 2 && video.currentTime > 0.5) {
      return { ok: true, currentTime: video.currentTime };
    }
    return false;
  }, null, { timeout: 30000 });
  const startState = await handle.jsonValue();
  assert.equal(startState.ok, true, `唤醒风景未进入动态播放：${JSON.stringify(startState)}`);

  await page.waitForFunction(() => {
    const video = document.querySelector('[data-testid="awaken-video"]');
    return Boolean(video) && video.currentTime >= 3.4;
  }, null, { timeout: 25000 });

  const state = await page.evaluate(() => {
    const video = document.querySelector('[data-testid="awaken-video"]');
    return {
      currentTime: Number((video?.currentTime ?? 0).toFixed(2)),
      duration: Number((video?.duration ?? 0).toFixed(2)),
      paused: video?.paused ?? true,
      readyState: video?.readyState ?? 0,
      className: video?.className ?? '',
      fallback: Boolean(document.querySelector('[data-testid="awaken-fallback"]')),
    };
  });
  assert.equal(state.fallback, false, '唤醒风景回退到了静照');
  assert.equal(state.paused, false, '唤醒视频未播放');
  return state;
}

async function ensureChatOpen(page) {
  const input = page.locator(SEL.chatInput);
  if (!(await input.isVisible().catch(() => false))) {
    const fab = page.locator(SEL.chatFab);
    await fab.waitFor({ state: 'visible', timeout: 10000 });
    await preAction(page);
    await fab.click();
    await input.waitFor({ state: 'visible', timeout: 10000 });
  }
}

async function typeAndSendChat(page, prompt, sendMark) {
  await ensureChatOpen(page);
  const input = page.locator(SEL.chatInput);
  await preAction(page);
  await input.click();
  await input.fill('');
  await input.pressSequentially(prompt, { delay: 70 });
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-testid="chat-send"]');
    return Boolean(button) && !button.disabled;
  }, null, { timeout: 5000 });
  await page.evaluate(() => { window.__gxDemoSseEvents = []; });
  if (sendMark) mark(sendMark, { prompt });
  await preAction(page);
  await page.locator(SEL.chatSend).click();
}

async function waitPlanDone(page, expectedDays) {
  const planCards = page.locator(SEL.planCard);
  await planCards.last().waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(({ days, reply }) => {
    const cards = [...document.querySelectorAll('[data-testid="plan-card"]')];
    const lastCard = cards[cards.length - 1];
    if (!lastCard) return false;
    if (lastCard.querySelectorAll('.plan-day').length !== days) return false;
    const messages = [...document.querySelectorAll('[data-testid="chat-message-assistant"]')];
    const lastMessage = messages[messages.length - 1];
    const events = Array.isArray(window.__gxDemoSseEvents) ? window.__gxDemoSseEvents : [];
    return Boolean(lastMessage)
      && (lastMessage.textContent || '').includes(reply)
      && events.includes('done')
      && !document.querySelector('.p-body .thinking');
  }, { days: expectedDays, reply: STUB_REPLY }, { timeout: 30000 });
  const info = await planCards.last().evaluate((el) => ({
    days: el.querySelectorAll('.plan-day').length,
    text: (el.innerText || '').replace(/\s+/g, ' ').trim(),
  }));
  return { ...info, sse: await readSseEvents(page) };
}

async function waitQaDone(page, previousAssistantCount) {
  await page.waitForFunction(({ previous, reply }) => {
    const messages = [...document.querySelectorAll('[data-testid="chat-message-assistant"]')];
    if (messages.length < previous + 1) return false;
    const last = messages[messages.length - 1];
    if (!last || !(last.textContent || '').includes(reply)) return false;
    const events = Array.isArray(window.__gxDemoSseEvents) ? window.__gxDemoSseEvents : [];
    if (!events.includes('done')) return false;
    if (document.querySelector('.p-body .thinking')) return false;
    return last.querySelectorAll('[data-testid="chat-source-item"]').length > 0;
  }, { previous: previousAssistantCount, reply: STUB_REPLY }, { timeout: 30000 });
  const info = await page.evaluate(() => {
    const messages = [...document.querySelectorAll('[data-testid="chat-message-assistant"]')];
    const last = messages[messages.length - 1];
    return {
      text: (last?.innerText || '').replace(/\s+/g, ' ').trim(),
      sources: last ? last.querySelectorAll('[data-testid="chat-source-item"]').length : 0,
    };
  });
  return { ...info, sse: await readSseEvents(page) };
}

async function closeChatIfOpen(page) {
  const input = page.locator(SEL.chatInput);
  if (await input.isVisible().catch(() => false)) {
    await preAction(page);
    await page.locator(SEL.chatClose).click();
    await input.waitFor({ state: 'detached', timeout: 5000 });
  }
}

/** 在 3D 城市地图 canvas 上执行 WEBGL_lose_context，等待 2D SVG 地图与降级提示出现 */
async function triggerWebglLoss(page, label) {
  const canvasLoc = page.locator('.city-map canvas').first();
  await canvasLoc.waitFor({ state: 'visible', timeout: 20000 });
  await preAction(page);
  const box = await canvasLoc.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  mark(label);
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('.city-map canvas') || document.querySelector('[data-testid="map-3d"] canvas');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { ok: false, reason: 'no gl context' };
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return { ok: false, reason: 'no WEBGL_lose_context extension' };
    ext.loseContext();
    return { ok: true };
  });
  assert.equal(result.ok, true, `WEBGL_lose_context 执行失败：${JSON.stringify(result)}`);

  await page.locator(SEL.map2d).waitFor({ state: 'visible', timeout: 15000 });
  const tag = await page.locator(SEL.map2d).evaluate((el) => el.tagName.toLowerCase());
  assert.equal(tag, 'svg', '降级后的 map-2d 必须为 svg 标签');
  await page.locator(SEL.fallbackNotice).waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="map-2d"] .attraction-node').length > 0,
    null,
    { timeout: 15000 },
  );
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="map-2d"] path.district').length > 0,
    null,
    { timeout: 15000 },
  );
  await page.waitForFunction(() => !document.querySelector('.city-map canvas'), null, { timeout: 10000 });
  // 将光标移到 2D 地图景点节点上，既展示 2D 交互又强制合成新帧，避免录屏停留在降级提示初帧
  const nodeBox = await page.locator('[data-testid="map-2d"] .attraction-node').first().boundingBox();
  if (nodeBox) {
    await page.mouse.move(nodeBox.x + nodeBox.width / 2, nodeBox.y + nodeBox.height / 2, { steps: 20 });
  }
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
  }));
  return page.evaluate(() => ({
    map2dTag: document.querySelector('[data-testid="map-2d"]')?.tagName.toLowerCase() || '',
    notice: (document.querySelector('[data-testid="fallback-2d-notice"]')?.textContent || '').trim(),
    nodes: document.querySelectorAll('[data-testid="map-2d"] .attraction-node').length,
    districts: document.querySelectorAll('[data-testid="map-2d"] path.district').length,
  }));
}

async function launchBrowser() {
  const launchOptions = {
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-swiftshader',
      '--autoplay-policy=no-user-gesture-required',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
    ],
  };
  if (BROWSER_CHANNEL && BROWSER_CHANNEL !== 'default') {
    try {
      const browser = await chromium.launch({ ...launchOptions, channel: BROWSER_CHANNEL });
      return { browser, desc: `chromium channel=${BROWSER_CHANNEL}` };
    } catch (error) {
      console.warn(`[demo] 启动浏览器 channel=${BROWSER_CHANNEL} 失败，回退自带 Chromium：${error.message}`);
    }
  }
  const browser = await chromium.launch(launchOptions);
  return { browser, desc: 'playwright bundled chromium' };
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const file of fs.readdirSync(OUT_DIR)) {
    if (file.endsWith('.webm') || file === 'timeline.json' || file === 'demo-error.png') {
      fs.unlinkSync(path.join(OUT_DIR, file));
    }
  }

  let browser = null;
  let context = null;
  let page = null;
  let video = null;
  let failure = null;

  try {
    const launched = await launchBrowser();
    browser = launched.browser;
    timeline.browser = launched.desc;
    console.log(`[demo] browser: ${launched.desc}`);

    context = await browser.newContext({
      viewport: VIDEO_SIZE,
      screen: VIDEO_SIZE,
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      recordVideo: { dir: OUT_DIR, size: VIDEO_SIZE },
    });
    await context.addInitScript(injectCursorAndHideDevPanel);
    await context.addInitScript(injectSsePacing, SSE_FRAME_DELAY_MS);

    timeline.startedAt = new Date().toISOString();
    t0 = Date.now();
    mark('video-record-start');
    page = await context.newPage();
    video = page.video();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (error) => console.warn(`[browser pageerror] ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') console.warn(`[browser console.error] ${message.text()}`);
    });

    // ========== 1. 首页 3D 省图 ==========
    await openHome(page);
    const webglInfo = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="map-3d"] canvas');
      const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
      const debugInfo = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return {
        canvas: Boolean(canvas),
        width: canvas?.width ?? 0,
        height: canvas?.height ?? 0,
        renderer: debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'unknown',
      };
    });
    assert.equal(webglInfo.canvas, true, '首页 3D canvas 未渲染');
    mark('feature1-home-3d', webglInfo);
    await holdForDemo(page, 6000);

    // ========== 2. 百色城市视图 ==========
    await enterCity(page, 'baise');
    await waitCity3D(page, 3);
    const baiseSpot = page.locator('[data-testid="attraction-node-baise-qiyi-jinianguan"]').first();
    await baiseSpot.waitFor({ state: 'visible', timeout: 25000 });
    mark('feature2-baise-city');
    await holdForDemo(page, 5000);

    // ========== 3. 百色起义纪念馆：讲解 + 唤醒风景 ==========
    await enterAttractionFromCity(page, 'baise-qiyi-jinianguan');
    assert.equal(((await page.locator('.attraction-view .hero-meta h1').innerText()) || '').trim(), '百色起义纪念馆');
    mark('feature3-baise-attraction');
    await holdForDemo(page, 4500);

    const narrator1 = await runNarrator(page, 'baise');
    mark('feature3-baise-narrator', narrator1);
    await holdForDemo(page, 5000);

    const awaken1 = await runAwaken(page, 'baise');
    mark('feature3-baise-awaken', awaken1);
    await holdForDemo(page, 3500);

    // ========== 4. 行程规划卡片（百色） ==========
    await typeAndSendChat(page, '帮我规划3天百色行程', 'baise-plan-send');
    const plan1 = await waitPlanDone(page, 3);
    assert.equal(plan1.days, 3, '百色行程规划卡片应有 3 天');
    assert.ok(plan1.text.includes('3 天主题行程'), 'plan-card 未显示 3 天主题行程');
    mark('feature4-plan-baise', { days: plan1.days, sse: plan1.sse, text: plan1.text });
    await holdForDemo(page, 5000);
    await closeChatIfOpen(page);

    // 返回百色城市视图，准备触发 WebGL 丢失
    await preAction(page);
    await page.locator('.attraction-view .back-btn').click();
    await waitCity3D(page, 3);
    await page.locator('[data-testid="attraction-node-baise-qiyi-jinianguan"]').waitFor({ state: 'visible', timeout: 20000 });
    await holdForDemo(page, 1500);

    // ========== 5. 2D 降级机制（WEBGL_lose_context） ==========
    const fallback1 = await triggerWebglLoss(page, 'baise-webgl-lost-trigger');
    mark('feature5-2d-fallback', fallback1);
    await holdForDemo(page, 6000);

    // ========== 6. inkTheme=false 切换（Playwright 路由改写 feature.flags.js，不改磁盘源码） ==========
    const themePattern = '**/src/config/feature.flags.js*';
    let themeRewriteHits = 0;
    const themeHandler = async (route) => {
      const response = await route.fetch();
      const original = await response.text();
      const rewritten = original.replace(/inkTheme:\s*true/, 'inkTheme: false');
      assert.notEqual(rewritten, original, 'feature.flags.js 中未匹配到 inkTheme: true');
      themeRewriteHits += 1;
      await route.fulfill({ response, body: rewritten });
    };
    await page.route(themePattern, themeHandler);
    mark('inktheme-false-switch');
    await preAction(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('ink-theme'), null, { timeout: 15000 });
    await waitHome3D(page);
    const themeOffState = await page.evaluate(() => ({
      hasInkThemeClass: document.documentElement.classList.contains('ink-theme'),
      inkCssLoaded: Boolean(document.querySelector('style[data-vite-dev-id*="ink.css"], link[href*="ink.css"]')),
    }));
    assert.equal(themeOffState.hasInkThemeClass, false, 'inkTheme=false 时 html 不应挂 ink-theme 类');
    assert.ok(themeRewriteHits > 0, '未拦截到 feature.flags.js 模块请求');
    mark('feature6-inktheme-false', { rewriteHits: themeRewriteHits, ...themeOffState });
    await holdForDemo(page, 6000);

    await page.unroute(themePattern);
    await preAction(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('ink-theme'), null, { timeout: 15000 });
    await waitHome3D(page);
    mark('feature6-inktheme-restored');
    await holdForDemo(page, 4000);

    // ========== 7. 完整 AI 问答流程（stub 固定回复 + SSE 流式） ==========
    const prevAssistQa1 = await page.locator(SEL.chatAssistant).count();
    await typeAndSendChat(page, '广西有什么美食', 'ai-qa-send');
    const qa1 = await waitQaDone(page, prevAssistQa1);
    assert.ok(qa1.text.includes(STUB_REPLY), 'AI 问答未返回 stub 固定回复');
    mark('feature7-ai-qa-sse', { sources: qa1.sources, sse: qa1.sse, text: qa1.text });
    await holdForDemo(page, 5000);
    await closeChatIfOpen(page);

    // ========== 8. 数据大屏 ==========
    mark('screen-entry-click');
    await preAction(page);
    await page.locator('.screen-entry').click();
    await page.locator(SEL.screenView).waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => location.pathname === '/screen', null, { timeout: 5000 });
    await page.locator(SEL.screenStageCanvas).waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-testid="screen-view"] .stage canvas');
      return Boolean(canvas) && canvas.width > 0 && canvas.height > 0;
    }, null, { timeout: 15000 });
    const screenInfo = await page.evaluate(() => ({
      path: location.pathname,
      header: (document.querySelector('.screen-root .hd h1')?.textContent || '').trim(),
      canvas: Boolean(document.querySelector('.screen-root .stage canvas')),
    }));
    mark('feature8-data-screen', screenInfo);
    await holdForDemo(page, 7000);

    await preAction(page);
    await page.locator('.screen-root .back').click();
    await page.waitForFunction(() => location.pathname === '/', null, { timeout: 5000 });
    await waitHome3D(page);
    await holdForDemo(page, 2000);

    // ========== 9. 桂林 - 象鼻山全流程 ==========
    await enterCity(page, 'guilin');
    await waitCity3D(page, 2);
    await page.locator('[data-testid="attraction-node-guilin-xiangbishan"]').waitFor({ state: 'visible', timeout: 25000 });
    mark('feature9-guilin-city');
    await holdForDemo(page, 5000);

    await enterAttractionFromCity(page, 'guilin-xiangbishan');
    assert.equal(((await page.locator('.attraction-view .hero-meta h1').innerText()) || '').trim(), '象鼻山');
    mark('feature9-guilin-attraction');
    await holdForDemo(page, 4500);

    const narrator2 = await runNarrator(page, 'guilin');
    mark('feature9-guilin-narrator', narrator2);
    await holdForDemo(page, 5000);

    const awaken2 = await runAwaken(page, 'guilin');
    mark('feature9-guilin-awaken', awaken2);
    await holdForDemo(page, 3500);

    const prevAssistGuilinPlan = await page.locator(SEL.chatAssistant).count();
    await typeAndSendChat(page, '帮我规划3天广西行程', 'guilin-plan-send');
    const plan2 = await waitPlanDone(page, 3);
    assert.equal(plan2.days, 3, '桂林行程规划卡片应有 3 天');
    assert.ok(plan2.text.includes('3 天主题行程'), '桂林 plan-card 未显示 3 天主题行程');
    mark('feature9-guilin-plan', { days: plan2.days, sse: plan2.sse, text: plan2.text, prevAssistGuilinPlan });
    await holdForDemo(page, 5000);

    const prevAssistGuilinQa = await page.locator(SEL.chatAssistant).count();
    await typeAndSendChat(page, '漓江为什么甲天下？', 'guilin-qa-send');
    const qa2 = await waitQaDone(page, prevAssistGuilinQa);
    assert.ok(qa2.text.includes(STUB_REPLY), '桂林问答未返回 stub 固定回复');
    mark('feature9-guilin-qa', { sources: qa2.sources, sse: qa2.sse, text: qa2.text });
    await holdForDemo(page, 4500);
    await closeChatIfOpen(page);

    await preAction(page);
    await page.locator('.attraction-view .back-btn').click();
    await waitCity3D(page, 2);
    await page.locator('[data-testid="attraction-node-guilin-xiangbishan"]').waitFor({ state: 'visible', timeout: 20000 });
    await holdForDemo(page, 2500);

    const fallback2 = await triggerWebglLoss(page, 'guilin-webgl-lost-trigger');
    assert.equal(fallback2.nodes, 2, '桂林 2D 降级地图应显示 2 个景点节点');
    mark('feature9-guilin-2d-fallback', fallback2);
    await holdForDemo(page, 6000);

    mark('end');
    console.log('[demo] 全部演示步骤完成');
  } catch (error) {
    failure = error;
    timeline.error = String((error && error.stack) || error);
    console.error('[demo] 执行失败：', timeline.error);
    if (page) {
      await page.screenshot({ path: path.join(OUT_DIR, 'demo-error.png') }).catch(() => {});
    }
  } finally {
    timeline.endedAt = new Date().toISOString();
    if (context) await context.close().catch(() => {});
    if (video) {
      try {
        const source = await video.path();
        const target = path.join(OUT_DIR, 'guijian-demo-raw.webm');
        if (fs.existsSync(target)) fs.unlinkSync(target);
        if (source && fs.existsSync(source)) {
          fs.renameSync(source, target);
          timeline.rawVideo = target;
        } else {
          const found = fs.readdirSync(OUT_DIR).find((file) => file.endsWith('.webm'));
          if (found) timeline.rawVideo = path.join(OUT_DIR, found);
        }
      } catch (error) {
        console.error('[demo] 保存录屏失败：', error.message);
      }
    }
    if (browser) await browser.close().catch(() => {});
    fs.writeFileSync(path.join(OUT_DIR, 'timeline.json'), `${JSON.stringify(timeline, null, 2)}\n`, 'utf8');
    console.log(`[demo] timeline: ${path.join(OUT_DIR, 'timeline.json')}`);
    if (timeline.rawVideo) console.log(`[demo] raw video: ${timeline.rawVideo}`);
    if (failure) process.exitCode = 1;
  }
}

run().catch((error) => {
  console.error('[demo] 未捕获异常：', error);
  process.exit(1);
});
